/* Today's plan and the review queue (docs/SPEC.md §5). Pure and deterministic:
 * the clock comes in as `now`, and the same input always gives the same plan. */
import type {
  AttemptRecord, ContextId, DayLog, LocalDate, Meta, MistakeState, MistakeTag, PlanItem, ProblemTemplate, ReviewItem,
  SkillDef, SkillId, SkillState, SkillStatus, TodayPlan,
} from '../types';
import { MASTERY_CONTEXTS, MASTERY_STREAK } from '../types';
import { addDays, daysBetween, toLocalDate } from './dates';
import { countOf, lowerFirst, numberWord, relativeDay, shortPlanSummary, upperFirst, warmupLead } from './engine-text';

export interface PlanInput {
  now: Date;
  skills: SkillDef[];
  states: SkillState[];
  mistakes: MistakeState[];
  meta: Meta;
  /** Recent day logs, newest first (store.recentDays(14)). */
  recent: DayLog[];
  templates: ProblemTemplate[];
  mode?: 'normal' | 'short';
}

/* Plan sizes, in minutes and items. */
const WARMUP_MINUTES = 5;
const LESSON_MINUTES = 25;
const PRACTICE_MINUTES = 28; // a practice day has no corner, so practice takes its three minutes
const CORNER_MINUTES = 3;
const CHECK_MINUTES = 5;
const FIRST_LESSON_SHORT_MINUTES = 10;
const SHORT_PRACTICE_MINUTES = 5;
const RECHECK_MINUTES = 10;
const NORMAL_WARMUP_CAP = 3;
const SHORT_WARMUP_CAP = 5;
const SHORT_PRACTICE_IF_FEWER_THAN = 3;
const RECHECK_SKILLS = 3;
const RECHECK_CAP = 10;
const WELCOME_BACK_DAYS = 7;
const LATE_FROM_HOUR = 23;
const LATE_UNTIL_HOUR = 5;
/** How many recent answers decide which template is "fresh". */
const TEMPLATE_WINDOW = 4;
const FALLBACK_CONTEXT: ContextId = 'robot';

/** Hand-written reasons for the very first day, keyed by the first skill. Others are built from facts. */
const FIRST_DAY_WHY: Partial<Record<SkillId, string>> = {
  'w1.fraction-of-turn': 'Everything about gears starts with fractions. Today: how far one gear turns another.',
};

type StateMap = Map<SkillId, SkillState>;

function indexStates(states: SkillState[]): StateMap {
  return new Map(states.map((s) => [s.skillId, s]));
}

/** A skill without a stored state is open only if it has nothing to wait for. */
function statusOf(skill: SkillDef, byId: StateMap): SkillStatus {
  return byId.get(skill.id)?.status ?? (skill.prereqs.length ? 'locked' : 'ready');
}

/** Learned enough to be checked solo: lesson done, or already at confirming/solid. */
function isLearned(st: SkillState): boolean {
  return st.lessonDone || st.status === 'confirming' || st.status === 'solid';
}

function instant(a: AttemptRecord): number {
  const t = Date.parse(a.at);
  return Number.isFinite(t) ? t : -Infinity;
}

/** Newest first, by time (callers pass logs in any order); ties keep the given order. */
function newestFirst(attempts: AttemptRecord[]): AttemptRecord[] {
  return attempts
    .map((a, i) => ({ a, i, t: instant(a) }))
    .sort((x, y) => (y.t === x.t ? x.i - y.i : y.t - x.t))
    .map((x) => x.a);
}

/** "Never" sorts after every real position. */
const NEVER = Number.MAX_SAFE_INTEGER;

/* ── Focus ─────────────────────────────────────────────────────────────── */

/** The skill to work on next: the first unlocked skill that isn't solid/confirming, in teaching order. */
export function nextFocusSkill(skills: SkillDef[], states: SkillState[]): SkillId | null {
  const byId = indexStates(states);
  const open = skills.find((s) => {
    const status = statusOf(s, byId);
    return status === 'ready' || status === 'learning';
  });
  return open?.id ?? null;
}

/* ── Choosing problems ─────────────────────────────────────────────────── */

/** Fewest uses in the last few answers, then not the one just used, then declaration order. */
function chooseTemplate(own: ProblemTemplate[], mine: AttemptRecord[]): ProblemTemplate {
  const lastFew = mine.slice(0, TEMPLATE_WINDOW);
  const uses = (t: ProblemTemplate) => lastFew.filter((a) => a.templateId === t.id).length;
  const justUsed = (t: ProblemTemplate) => (t.id === mine[0]?.templateId ? 1 : 0);
  return [...own].sort((x, y) => uses(x) - uses(y) || justUsed(x) - justUsed(y))[0];
}

/** Never-used contexts first (template order), else the one used longest ago; never the last one
 *  when there is a choice, so a solo streak can span two settings. */
function chooseContext(t: ProblemTemplate, mine: AttemptRecord[]): ContextId {
  const contexts = [...new Set(t.contexts)];
  if (!contexts.length) return FALLBACK_CONTEXT;
  const pool = contexts.length >= 2 ? contexts.filter((c) => c !== mine[0]?.context) : contexts;
  const lastUse = (c: ContextId) => {
    const i = mine.findIndex((a) => a.context === c);
    return i < 0 ? NEVER : i;
  };
  return [...pool].sort((x, y) => lastUse(y) - lastUse(x))[0];
}

/** Next practice problem for a skill: alternate templates and contexts so a streak can span ≥2 contexts.
 *  `recent` may come in any order; lesson walk-throughs and other skills are ignored. */
export function pickPracticeTemplate(skill: SkillDef, templates: ProblemTemplate[], recent: AttemptRecord[]): { templateId: string; context: ContextId } {
  const own = skill.templateIds
    .map((id) => templates.find((t) => t.id === id))
    .filter((t): t is ProblemTemplate => t !== undefined);
  if (!own.length) return { templateId: skill.templateIds[0] ?? '', context: FALLBACK_CONTEXT };
  const mine = newestFirst(recent.filter((a) => a.skillId === skill.id && a.mode !== 'lesson'));
  const template = chooseTemplate(own, mine);
  return { templateId: template.id, context: chooseContext(template, mine) };
}

/** Teaching order as the template list implies it: the order skills first appear. */
function skillRankIn(templates: ProblemTemplate[]): (id: SkillId) => number {
  const rank = new Map<SkillId, number>();
  for (const t of templates) if (!rank.has(t.skillId)) rank.set(t.skillId, rank.size);
  return (id) => rank.get(id) ?? rank.size;
}

/** A template (from an unlocked skill) whose `targets` include `tag`, preferring a different template/skill than `avoid`. */
export function pickTemplateForTag(
  tag: MistakeTag, templates: ProblemTemplate[], states: SkillState[], avoid?: { templateId?: string; skillId?: SkillId },
): string | null {
  const byId = indexStates(states);
  const learnedSkill = (id: SkillId) => {
    const st = byId.get(id);
    return !!st && st.status !== 'locked' && (st.lessonDone || st.attempts > 0);
  };
  // 0: new skill and new template ("same idea in a new setting"), 1: same skill, new template, 2: anything else.
  const preference = (t: ProblemTemplate) => {
    const newTemplate = t.id !== avoid?.templateId;
    if (newTemplate && t.skillId !== avoid?.skillId) return 0;
    return newTemplate ? 1 : 2;
  };
  const rank = skillRankIn(templates);
  const best = templates
    .map((t, i) => ({ t, i }))
    .filter(({ t }) => t.targets.includes(tag) && learnedSkill(t.skillId))
    .sort((x, y) => preference(x.t) - preference(y.t) || rank(x.t.skillId) - rank(y.t.skillId) || x.i - y.i)[0];
  return best?.t.id ?? null;
}

/* ── Reviews ───────────────────────────────────────────────────────────── */

/** Oldest due date first; a pattern seen more often goes first on the same day; then by name, so
 *  the order never depends on how the store happens to list mistakes. */
function mistakeUrgency(a: MistakeState, b: MistakeState): number {
  if (a.nextReview !== b.nextReview) return a.nextReview < b.nextReview ? -1 : 1;
  if (a.count !== b.count) return b.count - a.count;
  return a.tag < b.tag ? -1 : a.tag > b.tag ? 1 : 0;
}

/** Every due item, uncapped, in order: confirm checks, mistakes, skill reviews. */
function allDue(input: PlanInput, recent: AttemptRecord[]): ReviewItem[] {
  const today = toLocalDate(input.now);
  const byId = indexStates(input.states);
  const practiceTemplate = (s: SkillDef) => pickPracticeTemplate(s, input.templates, recent).templateId;

  // A missing date would otherwise keep the item out of the queue forever: treat it as due.
  const confirms: ReviewItem[] = input.skills
    .filter((s) => {
      const st = byId.get(s.id);
      return st?.status === 'confirming' && (!st.confirmAfter || st.confirmAfter <= today);
    })
    .map((s) => ({ skillId: s.id, templateId: practiceTemplate(s), reason: 'confirm' }));

  const mistakes: ReviewItem[] = input.mistakes
    .filter((m) => m.status === 'active' && m.nextReview <= today)
    .sort(mistakeUrgency)
    .flatMap((m): ReviewItem[] => {
      const id = pickTemplateForTag(m.tag, input.templates, input.states, { templateId: m.lastTemplateId, skillId: m.lastSkillId });
      const t = input.templates.find((x) => x.id === id);
      return t ? [{ skillId: t.skillId, templateId: t.id, reason: 'mistake', tag: m.tag }] : [];
    });

  const reviews: ReviewItem[] = input.skills
    .map((s, i) => ({ s, i, st: byId.get(s.id) }))
    .filter(({ st }) => st?.status === 'solid' && (!st.nextReview || st.nextReview <= today))
    .map(({ s, i, st }) => ({ s, i, due: st?.nextReview ?? today }))
    .sort((x, y) => (x.due === y.due ? x.i - y.i : x.due < y.due ? -1 : 1))
    .map(({ s }) => ({ skillId: s.id, templateId: practiceTemplate(s), reason: 'skill-review' }));

  // One state per skill (the map), and a skill is either confirming or solid: never listed twice.
  return [...confirms, ...mistakes, ...reviews];
}

function recentAttempts(input: PlanInput): AttemptRecord[] {
  return newestFirst(input.recent.flatMap((d) => d.attempts));
}

/** Due review items (confirming skills, solid skills, mistakes), most important first, at most `cap`. */
export function dueReviews(input: PlanInput, cap: number): ReviewItem[] {
  return allDue(input, recentAttempts(input)).slice(0, Math.max(0, cap));
}

/* ── Today's plan ──────────────────────────────────────────────────────── */

interface PlanContext {
  input: PlanInput;
  today: LocalDate;
  byId: StateMap;
  /** All attempts in the recent logs, newest first. */
  recent: AttemptRecord[];
  /** Every due item, uncapped. */
  due: ReviewItem[];
  focus: SkillDef | null;
  learnedAny: boolean;
}

function planContext(input: PlanInput): PlanContext {
  const recent = recentAttempts(input);
  const focusId = nextFocusSkill(input.skills, input.states);
  return {
    input,
    today: toLocalDate(input.now),
    byId: indexStates(input.states),
    recent,
    due: allDue(input, recent),
    focus: input.skills.find((s) => s.id === focusId) ?? null,
    learnedAny: input.states.some((s) => s.lessonDone || s.attempts > 0),
  };
}

/** The last day before today with practice logged on any device. Day logs merge across devices;
 *  prevVisit does not always: a device fills it in at boot from its own cache, which may predate
 *  visits made on the other device since. */
function lastActiveBefore(ctx: PlanContext): LocalDate | undefined {
  let best: LocalDate | undefined;
  for (const d of ctx.input.recent) {
    if (d.date < ctx.today && (d.attempts.length > 0 || d.sessions.length > 0) && (!best || d.date > best)) best = d.date;
  }
  return best;
}

function planKind(ctx: PlanContext): TodayPlan['kind'] {
  const hour = ctx.input.now.getHours();
  if (hour >= LATE_FROM_HOUR || hour < LATE_UNTIL_HOUR) return 'late-night';
  if (ctx.input.mode === 'short') return 'short';
  // registerVisit has already moved the previous visit day into prevVisit.
  const prev = ctx.input.meta.prevVisit;
  const active = lastActiveBefore(ctx);
  const last = prev && active && active > prev ? active : prev;
  if (ctx.learnedAny && last && daysBetween(last, ctx.today) >= WELCOME_BACK_DAYS) return 'welcome-back';
  return ctx.focus ? 'normal' : 'all-caught-up';
}

function lessonDone(ctx: PlanContext, id: SkillId): boolean {
  return ctx.byId.get(id)?.lessonDone ?? false;
}

function warmup(title: string, minutes: number, reviews: ReviewItem[]): PlanItem {
  return { kind: 'warmup', title, minutes, reviews };
}

function checkItem(skillId: SkillId): PlanItem {
  return { kind: 'check', title: 'Solo check', minutes: CHECK_MINUTES, skillId };
}

/** Short warm-ups take about two minutes a review, never less than three. */
function shortWarmup(reviews: ReviewItem[]): PlanItem[] {
  return reviews.length ? [warmup('Warm-up', Math.max(3, 2 * reviews.length), reviews)] : [];
}

/** The focus block: a lesson with its corner, or a practice block, then the solo check. */
function focusItems(ctx: PlanContext): PlanItem[] {
  const f = ctx.focus;
  if (!f) return [];
  const main: PlanItem[] = lessonDone(ctx, f.id)
    ? [{ kind: 'practice', title: f.title, minutes: PRACTICE_MINUTES, skillId: f.id }]
    : [
        { kind: 'lesson', title: f.title, minutes: LESSON_MINUTES, skillId: f.id },
        { kind: 'corner', title: "Engineer's corner", minutes: CORNER_MINUTES, skillId: f.id },
      ];
  return [...main, checkItem(f.id)];
}

/** Practised skills, most recent first: lastPracticed, then the newest attempt, then later in teaching order. */
function practisedByRecency(ctx: PlanContext, keep: (st: SkillState) => boolean): SkillId[] {
  const newest = (id: SkillId) => {
    const i = ctx.recent.findIndex((a) => a.skillId === id);
    return i < 0 ? NEVER : i;
  };
  return ctx.input.skills
    .map((s, i) => ({ id: s.id, i, st: ctx.byId.get(s.id) }))
    .flatMap(({ id, i, st }) => (st?.lastPracticed && keep(st) ? [{ id, i, on: st.lastPracticed }] : []))
    .sort((x, y) => (x.on !== y.on ? (x.on < y.on ? 1 : -1) : newest(x.id) - newest(y.id) || y.i - x.i))
    .map((x) => x.id);
}

/** Solo check on a short day: the focus if its lesson is done, else the most recently practised
 *  skill that is actually learned (a half-finished lesson would be new material). */
function shortCheckSkill(ctx: PlanContext): SkillId | undefined {
  const f = ctx.focus;
  if (f && lessonDone(ctx, f.id)) return f.id;
  return practisedByRecency(ctx, isLearned)[0]
    ?? practisedByRecency(ctx, () => true)[0]
    ?? ctx.input.skills.find((s) => {
      const st = ctx.byId.get(s.id);
      return !!st && isLearned(st);
    })?.id;
}

function practiceTemplateFor(ctx: PlanContext, id: SkillId): string {
  const skill = ctx.input.skills.find((s) => s.id === id);
  return skill ? pickPracticeTemplate(skill, ctx.input.templates, ctx.recent).templateId : '';
}

function normalItems(ctx: PlanContext): PlanItem[] {
  const warm = ctx.learnedAny && ctx.due.length ? [warmup('Warm-up', WARMUP_MINUTES, ctx.due.slice(0, NORMAL_WARMUP_CAP))] : [];
  return [...warm, ...focusItems(ctx)];
}

/** Short day and late night: at most fifteen minutes and no new material, except that the very
 *  first day may start the first lesson. */
function shortItems(ctx: PlanContext): PlanItem[] {
  if (!ctx.learnedAny) {
    const first = ctx.focus ?? ctx.input.skills[0];
    return first ? [{ kind: 'lesson', title: first.title, minutes: FIRST_LESSON_SHORT_MINUTES, skillId: first.id }] : [];
  }
  const items = shortWarmup(ctx.due.slice(0, SHORT_WARMUP_CAP));
  const f = ctx.focus;
  if (f && lessonDone(ctx, f.id) && ctx.due.length < SHORT_PRACTICE_IF_FEWER_THAN) {
    items.push({ kind: 'practice', title: f.title, minutes: SHORT_PRACTICE_MINUTES, skillId: f.id });
  }
  const check = shortCheckSkill(ctx);
  if (check) items.push(checkItem(check));
  return items;
}

/** Re-check the last few practised skills, then whatever else is due, then carry on as normal. */
function welcomeBackItems(ctx: PlanContext): PlanItem[] {
  const recheckIds = practisedByRecency(ctx, () => true).slice(0, RECHECK_SKILLS);
  const recheck: ReviewItem[] = recheckIds.map((id) => ({ skillId: id, templateId: practiceTemplateFor(ctx, id), reason: 'skill-review' }));
  // A re-check item already covers that skill's own review or confirm check (any solo answer confirms).
  const rest = ctx.due.filter((r) => r.reason === 'mistake' || !recheckIds.includes(r.skillId));
  const reviews = [...recheck, ...rest].slice(0, RECHECK_CAP);
  return [...(reviews.length ? [warmup('Re-check', RECHECK_MINUTES, reviews)] : []), ...focusItems(ctx)];
}

function caughtUpItems(ctx: PlanContext): PlanItem[] {
  return shortWarmup(ctx.due.slice(0, SHORT_WARMUP_CAP));
}

/* ── Why today ─────────────────────────────────────────────────────────── */

/** How many skills build on `id`, directly or through other skills. */
function dependentsOf(id: SkillId, skills: SkillDef[]): number {
  const found = new Set<SkillId>([id]);
  let frontier: SkillId[] = [id];
  while (frontier.length) {
    const next = skills.filter((s) => !found.has(s.id) && s.prereqs.some((p) => frontier.includes(p))).map((s) => s.id);
    for (const n of next) found.add(n);
    frontier = next;
  }
  return found.size - 1;
}

function buildsOn(n: number): string {
  return countOf(n, 'later skill builds', 'later skills build');
}

/** When a skill was finished on its own: the confirming day (the day before confirmAfter), or the solid day. */
function finishedOn(st: SkillState): LocalDate | undefined {
  if (st.status === 'confirming') return st.confirmAfter ? addDays(st.confirmAfter, -1) : undefined;
  if (st.status === 'solid') return st.solidOn;
  return undefined;
}

/** The most recently finished skill; on the same day, the later one in teaching order. */
function lastFinished(ctx: PlanContext): { skill: SkillDef; on: LocalDate } | undefined {
  let best: { skill: SkillDef; on: LocalDate } | undefined;
  for (const skill of ctx.input.skills) {
    const st = ctx.byId.get(skill.id);
    const on = st ? finishedOn(st) : undefined;
    if (on && (!best || on >= best.on)) best = { skill, on };
  }
  return best;
}

function firstDayWhy(ctx: PlanContext, f: SkillDef): string {
  const n = dependentsOf(f.id, ctx.input.skills);
  return FIRST_DAY_WHY[f.id]
    ?? (n > 0 ? `${upperFirst(f.title)} comes first, and ${buildsOn(n)} on it.` : `Today starts with ${lowerFirst(f.title)}.`);
}

function lessonWhy(ctx: PlanContext, f: SkillDef): string {
  const n = dependentsOf(f.id, ctx.input.skills);
  const prev = lastFinished(ctx);
  if (prev) {
    const builds = n > 0 ? `, and ${buildsOn(n)} on it` : '';
    return `You finished ${lowerFirst(prev.skill.title)} on your own ${relativeDay(prev.on, ctx.today)}. ${upperFirst(f.title)} is next${builds}.`;
  }
  return `Today: the lesson on ${lowerFirst(f.title)}.${n > 0 ? ` ${upperFirst(buildsOn(n))} on it.` : ''}`;
}

function practiceWhy(f: SkillDef): string {
  return `You've learned ${lowerFirst(f.title)}. Today is about doing it alone: ${numberWord(MASTERY_STREAK)} right in a row, `
    + `in ${numberWord(MASTERY_CONTEXTS)} different settings, makes it yours.`;
}

function warmupCount(items: PlanItem[]): number {
  return items.find((i) => i.kind === 'warmup')?.reviews?.length ?? 0;
}

function normalWhy(ctx: PlanContext, f: SkillDef, items: PlanItem[]): string {
  const reason = !ctx.learnedAny ? firstDayWhy(ctx, f) : lessonDone(ctx, f.id) ? practiceWhy(f) : lessonWhy(ctx, f);
  const n = warmupCount(items);
  return n ? `${warmupLead(n)} ${reason}` : reason;
}

function firstLessonShort(ctx: PlanContext): string {
  const first = ctx.focus ?? ctx.input.skills[0];
  return `${countOf(FIRST_LESSON_SHORT_MINUTES, 'minute')} to start ${first ? lowerFirst(first.title) : 'the first lesson'}`;
}

function welcomeBackWhy(ctx: PlanContext, items: PlanItem[]): string {
  const f = ctx.focus;
  if (items.some((i) => i.kind === 'warmup')) {
    const recheck = `${upperFirst(countOf(RECHECK_MINUTES, 'minute'))} to see what stuck`;
    return f ? `Welcome back. ${recheck}, then we pick up ${lowerFirst(f.title)}.` : `Welcome back. ${recheck}.`;
  }
  return f ? `Welcome back. We pick up ${lowerFirst(f.title)} where you left off.` : 'Welcome back. Nothing is due today.';
}

function caughtUpWhy(ctx: PlanContext, items: PlanItem[]): string {
  const week = Math.max(1, ...ctx.input.skills.map((s) => s.week));
  const build = (n: number) => `Build ${String(n).padStart(2, '0')}`;
  const n = warmupCount(items);
  const keep = n ? `${upperFirst(countOf(n, 'review keeps', 'reviews keep'))} it fresh` : 'Nothing is due today, and reviews will keep it fresh';
  return `${build(week)} is done. ${keep} until ${build(week + 1)} arrives.`;
}

const LATE_LEAD = "It's late, so just the short version tonight.";

function whyFor(kind: TodayPlan['kind'], ctx: PlanContext, items: PlanItem[]): string {
  switch (kind) {
    case 'late-night':
      return `${LATE_LEAD} ${upperFirst(ctx.learnedAny ? shortPlanSummary(items) : firstLessonShort(ctx))}.`;
    case 'short':
      return ctx.learnedAny ? `Short day: ${shortPlanSummary(items)}. No new material.` : `Short day: ${firstLessonShort(ctx)}, the first lesson.`;
    case 'welcome-back':
      return welcomeBackWhy(ctx, items);
    case 'all-caught-up':
      return caughtUpWhy(ctx, items);
    case 'normal':
      return ctx.focus ? normalWhy(ctx, ctx.focus, items) : caughtUpWhy(ctx, items);
  }
}

function itemsFor(kind: TodayPlan['kind'], ctx: PlanContext): PlanItem[] {
  switch (kind) {
    case 'late-night':
    case 'short':
      return shortItems(ctx);
    case 'welcome-back':
      return welcomeBackItems(ctx);
    case 'all-caught-up':
      return caughtUpItems(ctx);
    case 'normal':
      return normalItems(ctx);
  }
}

/** Today's plan (see docs/SPEC.md §5). */
export function buildTodayPlan(input: PlanInput): TodayPlan {
  const ctx = planContext(input);
  const kind = planKind(ctx);
  const items = itemsFor(kind, ctx);
  return {
    kind,
    items,
    totalMinutes: items.reduce((sum, i) => sum + i.minutes, 0),
    why: whyFor(kind, ctx, items),
    focusSkill: ctx.focus?.id,
    reviewsDue: ctx.due.length,
  };
}
