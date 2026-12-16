/* The boot briefing and the assistant's one-line reactions. Scripted (no AI):
 * every line is built from the plan or the event, so it can never contain an answer.
 * On-screen lines stay short; the spoken text is the same lines as plain text. */
import type { PlanItem, Readouts, SkillId, TodayPlan } from '../types';
import { MASTERY_CONTEXTS, MASTERY_STREAK } from '../types';
import { MISTAKE_BEAT_STREAK } from './mastery';
import {
  apNumber, countOf, firstThatFits, lowerFirst, monthDay, numberWord, roundToFive, shortPlanSummary, speakable,
  upperFirst, warmupLead, weekdayName,
} from './engine-text';

/** Things the assistant reacts to with one short line. */
export type AssistantEvent =
  | { kind: 'session-start'; planKind: TodayPlan['kind'] }
  | { kind: 'lesson-start'; skillTitle: string }
  | { kind: 'correct-solo'; streak: number }
  | { kind: 'confirming'; skillTitle: string; nextTitle?: string }
  | { kind: 'solid'; skillTitle: string }
  | { kind: 'unlocked'; skillTitle: string }
  /** `fromTitle`: the skill being practised. Pass it so a step back to the same skill
   *  (a root skill: "re-read this lesson") is worded as going back over the lesson. */
  | { kind: 'step-back'; toTitle: string; fromTitle?: string }
  | { kind: 'mistake-beaten'; mistakeName: string }
  | { kind: 'hint'; rung: 1 | 2 | 3 }
  | { kind: 'solution-shown' }
  | { kind: 'solo-check' }
  | { kind: 'session-done'; solo: number; total: number; minutes: number; nextReview?: string }
  | { kind: 'welcome-back' };

export interface BriefingContext {
  name: string;
  plan: TodayPlan;
  readouts: Readouts;
  skillTitle: (id: SkillId) => string;
  now: Date;
}

const LINE_MAX = 140;
const SPOKEN_MAX = 2000;
const EVENT_MAX = 90;
const BRIEFING_LINES = 3;
const READY = 'Ready when you are.';

/* ── Briefing ──────────────────────────────────────────────────────────── */

interface PlanFacts {
  /** Review items in the warm-up. */
  reviews: number;
  /** Plan length in words, rounded to five ("forty"), or '' for an empty plan. */
  minutes: string;
  title?: string;
  lesson?: PlanItem;
  practice?: PlanItem;
  warmup?: PlanItem;
}

/** A title lookup must never break the boot screen: a missing title just drops the lines that need it. */
function titleOf(ctx: BriefingContext, id: SkillId | undefined): string | undefined {
  if (!id) return undefined;
  try {
    return ctx.skillTitle(id) || undefined;
  } catch {
    return undefined;
  }
}

function factsOf(ctx: BriefingContext): PlanFacts {
  const { items, totalMinutes, focusSkill } = ctx.plan;
  const warmup = items.find((i) => i.kind === 'warmup');
  const lesson = items.find((i) => i.kind === 'lesson');
  const practice = items.find((i) => i.kind === 'practice');
  const rounded = roundToFive(totalMinutes);
  return {
    reviews: warmup?.reviews?.length ?? 0,
    minutes: rounded ? numberWord(rounded) : '',
    title: titleOf(ctx, lesson?.skillId ?? practice?.skillId ?? focusSkill),
    lesson, practice, warmup,
  };
}

const fit = (...candidates: (string | undefined)[]) => firstThatFits(LINE_MAX, ...candidates);
const about = (f: PlanFacts, tail = '') => (f.minutes ? ` About ${f.minutes} minutes${tail}.` : '');

/** As much of `text` as fits on one line, cut only at sentence ends. */
function fitSentences(text: string): string | undefined {
  const sentences = text.trim().replace(/([.!?])\s+/g, '$1\u0000').split('\u0000').filter(Boolean);
  let out = '';
  for (const s of sentences) {
    const next = out ? `${out} ${s}` : s;
    if (next.length > LINE_MAX) break;
    out = next;
  }
  return out || undefined;
}

/** The plan's reason without its review count, which the briefing has already said. */
function reasonAfterReviews(why: string, reviews: number): string {
  const lead = `${warmupLead(reviews)} `;
  return reviews && why.startsWith(lead) ? why.slice(lead.length) : why;
}

function normalLines(ctx: BriefingContext, f: PlanFacts): (string | undefined)[] {
  const { name, plan } = ctx;
  const t = f.title;
  const nudge = f.reviews ? `I'd start with the warm-up. ${READY}` : READY;
  if (f.lesson) {
    const lead = f.reviews ? `${countOf(f.reviews, 'review')} and one new skill today` : 'one new skill today';
    return [
      fit(t && upperFirst(`${lead}, ${name}: ${lowerFirst(t)}.${about(f)}`), upperFirst(`${lead}, ${name}.${about(f)}`), upperFirst(`${lead}.${about(f)}`)),
      fitSentences(reasonAfterReviews(plan.why, f.reviews)),
      nudge,
    ];
  }
  const shop = plan.items.find((i) => i.kind === 'shop');
  if (shop) {
    const n = shop.mixed?.length ?? 0;
    return [
      fit(
        n ? `Shop test day, ${name}: ${countOf(n, 'mixed problem')} from everything you've made yours.${about(f)}` : undefined,
        `Shop test day, ${name}.${about(f)}`,
        `Shop test day.${about(f)}`,
      ),
      'Hints are there if you need them. No grade, just a printout.',
      nudge,
    ];
  }
  if (f.practice) {
    const reviews = upperFirst(countOf(f.reviews, 'review'));
    const head = f.reviews
      ? fit(t && `${reviews}, then practice on ${lowerFirst(t)} today, ${name}.${about(f)}`, `${reviews}, then practice today, ${name}.${about(f)}`, `${reviews}, then practice today.${about(f)}`)
      : fit(t && `Today is practice on ${lowerFirst(t)}, ${name}.${about(f)}`, `Practice day today, ${name}.${about(f)}`, `Practice day today.${about(f)}`);
    return [head, `${upperFirst(numberWord(MASTERY_STREAK))} right in a row, in ${numberWord(MASTERY_CONTEXTS)} settings, and it's yours.`, nudge];
  }
  return [fitSentences(plan.why), READY];
}

function shortLines(ctx: BriefingContext, f: PlanFacts): (string | undefined)[] {
  const { name, plan } = ctx;
  if (f.lesson) {
    // The one exception to "no new material": the very first day starts the first lesson.
    const span = countOf(f.lesson.minutes, 'minute');
    return [
      fit(f.title && `Short day, ${name}: ${span} to start ${lowerFirst(f.title)}.`, `Short day, ${name}: ${span} on the first lesson.`, `Short day: ${span} on the first lesson.`),
      'Picture first, then the idea behind it.',
      READY,
    ];
  }
  return [
    fit(`Short day, ${name}: ${shortPlanSummary(plan.items)}.`, `Short day, ${name}.`, 'Short day today.'),
    `No new material.${about(f)}`,
    READY,
  ];
}

function lateLines(ctx: BriefingContext, f: PlanFacts): (string | undefined)[] {
  const head = fit(`It's late, ${ctx.name}, so just the short version tonight.`, "It's late, so just the short version tonight.");
  if (f.lesson) {
    const span = upperFirst(countOf(f.lesson.minutes, 'minute'));
    return [head, fit(f.title && `${span} to start ${lowerFirst(f.title)}, picture first.`, `${span} on the first lesson, picture first.`), READY];
  }
  return [head, fit(`${upperFirst(shortPlanSummary(ctx.plan.items))}.${about(f)}`), 'New material can wait until tomorrow.'];
}

function welcomeBackLines(ctx: BriefingContext, f: PlanFacts): (string | undefined)[] {
  const head = fit(`Welcome back, ${ctx.name}.${about(f, ' today')}`, `Welcome back.${about(f, ' today')}`);
  if (f.warmup) {
    const recheck = `First a ${numberWord(f.warmup.minutes)}-minute re-check to see what stuck`;
    return [
      head,
      fit(f.title && `${recheck}, then we pick up ${lowerFirst(f.title)}.`, `${recheck}, then we carry on.`, `${recheck}.`),
      // Never a guilt counter: the re-check is framed as information, not a test.
      'No pressure. It only shows what to refresh.',
    ];
  }
  return [head, f.title ? fit(`We pick up ${lowerFirst(f.title)} where you left off.`, 'We pick up where you left off.') : undefined, READY];
}

function caughtUpLines(ctx: BriefingContext, f: PlanFacts): (string | undefined)[] {
  return [
    fit(`You're all caught up, ${ctx.name}.`, "You're all caught up."),
    fitSentences(ctx.plan.why),
    f.reviews ? `${about(f).trim()} ${READY}`.trim() : 'The library is open if you want to revisit a lesson.',
  ];
}

const LINES_BY_KIND: Record<TodayPlan['kind'], (ctx: BriefingContext, f: PlanFacts) => (string | undefined)[]> = {
  normal: normalLines,
  short: shortLines,
  'late-night': lateLines,
  'welcome-back': welcomeBackLines,
  'all-caught-up': caughtUpLines,
};

/** The boot/home briefing. `lines` show on screen; `spoken` is the text to speak (≤ 2,000 chars). */
export function buildBriefing(ctx: BriefingContext): { lines: string[]; spoken: string } {
  const lines = LINES_BY_KIND[ctx.plan.kind](ctx, factsOf(ctx))
    .filter((l): l is string => !!l && l.length <= LINE_MAX)
    .slice(0, BRIEFING_LINES);
  if (!lines.length) lines.push(READY);
  return { lines, spoken: speakable(lines.join(' ')).slice(0, SPOKEN_MAX) };
}

/* ── Assistant lines ───────────────────────────────────────────────────── */

const SESSION_START: Record<TodayPlan['kind'], (name: string) => string[]> = {
  normal: (name) => [`Let's begin, ${name}. One step at a time.`, "Let's begin. One step at a time."],
  short: () => ["Short one today. Let's make it count."],
  'welcome-back': () => ['Good to have you back. Re-check first, no pressure.'],
  'late-night': () => ['Quick one tonight, then rest.'],
  'all-caught-up': () => ['Reviews only today. Nice and steady.'],
};

const HINT_LINES: Record<1 | 2 | 3, string> = {
  1: 'Big idea first.',
  2: "Here's just the first step.",
  3: 'Same idea, different numbers.',
};

function soloStreakLine(streak: number): string {
  if (!(streak > 1)) return 'On your own. Nice.';
  if (streak === 2) return 'Two in a row.';
  return `${upperFirst(numberWord(streak))} in a row, on your own.`;
}

/** "Friday, Dec 11" for a LocalDate; anything else ("tomorrow") is used as given. */
function reviewDay(when: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(when) ? `${weekdayName(when)}, ${monthDay(when)}` : when;
}

/** "Four of five on your own in 38 minutes." Never a "zero of three" counter: a session done
 *  with help is reported as work done. */
function sessionDoneCore(solo: number, total: number, minutes: number): string {
  const time = minutes > 0 ? ` in ${minutes === 1 ? 'one minute' : `${apNumber(minutes)} minutes`}` : '';
  if (!(total > 0)) return 'Session done.';
  if (!(solo > 0)) return `${upperFirst(apNumber(total))} ${total === 1 ? 'problem' : 'problems'} done${time}.`;
  if (solo === total) {
    if (total > 1) return `All ${apNumber(total)} on your own${time}.`;
    return time ? `One problem, on your own,${time}.` : 'One problem, on your own.';
  }
  return `${upperFirst(apNumber(solo))} of ${apNumber(total)} on your own${time}.`;
}

function sessionDoneLines(solo: number, total: number, minutes: number, nextReview?: string): string[] {
  const core = sessionDoneCore(solo, total, minutes);
  return nextReview ? [`${core} Next review ${reviewDay(nextReview)}.`, core] : [core];
}

/** Candidate lines, best first; each list ends with one that has no outside text in it. */
function eventLines(ev: AssistantEvent, name: string): string[] {
  switch (ev.kind) {
    case 'session-start':
      return SESSION_START[ev.planKind](name);
    case 'lesson-start':
      return [`Starting ${lowerFirst(ev.skillTitle)}. Picture first.`, 'New lesson. Picture first.'];
    case 'correct-solo':
      return [soloStreakLine(ev.streak)];
    case 'confirming': {
      const head = `That's ${numberWord(MASTERY_STREAK)} on your own.`;
      const unlocked = ev.nextTitle ? ` ${upperFirst(ev.nextTitle)} is unlocked.` : '';
      return [
        `${head}${unlocked} One more check tomorrow makes ${lowerFirst(ev.skillTitle)} solid.`,
        `${head}${unlocked} One more check tomorrow.`,
        `${head} One more check tomorrow makes ${lowerFirst(ev.skillTitle)} solid.`,
        `${head} One more check tomorrow makes it solid.`,
      ];
    }
    case 'solid':
      return [`${upperFirst(ev.skillTitle)} is solid. It goes on the review schedule now.`, 'Solid. It goes on the review schedule now.'];
    case 'unlocked':
      return [`${upperFirst(ev.skillTitle)} is unlocked. It's in the library now.`, `${upperFirst(ev.skillTitle)} is unlocked.`, "A new skill is unlocked. It's in the library now."];
    case 'step-back': {
      const head = 'Two misses in a row.';
      const to = lowerFirst(ev.toTitle);
      if (ev.fromTitle && ev.fromTitle === ev.toTitle) return [`${head} Let's go back over the lesson for five minutes.`];
      // Only claim "this one stands on it" when we know the target is a different skill.
      const prereq = ev.fromTitle ? `${head} Five minutes on ${to}: this one stands on it.` : undefined;
      return [
        `${head} Let's take five minutes on ${to}. It's what this one stands on.`,
        ...(prereq ? [prereq] : []),
        `${head} Let's take five minutes on ${to}.`,
        `${head} Let's take five minutes on what this one stands on.`,
      ];
    }
    case 'mistake-beaten': {
      const inARow = `${upperFirst(numberWord(MISTAKE_BEAT_STREAK))} right in a row.`;
      return [`You've beaten '${ev.mistakeName}'. ${inARow}`, `You've beaten that mistake. ${inARow}`];
    }
    case 'hint':
      return [HINT_LINES[ev.rung]];
    case 'solution-shown':
      return ['Read it once, then try a twin problem on your own.'];
    case 'solo-check':
      return ['Solo check. No hints this time.'];
    case 'session-done':
      return sessionDoneLines(ev.solo, ev.total, ev.minutes, ev.nextReview);
    case 'welcome-back':
      return [`Welcome back, ${name}.`, 'Welcome back.'];
  }
}

/** One short assistant line for an event. Never contains an answer. */
export function assistantLine(ev: AssistantEvent, name: string): string {
  return firstThatFits(EVENT_MAX, ...eventLines(ev, name)) ?? 'Keep going.';
}
