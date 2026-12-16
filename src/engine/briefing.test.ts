import { describe, expect, it } from 'vitest';
import type { Readouts, SkillId, SkillState, TodayPlan } from '../types';
import { assistantLine, buildBriefing, type AssistantEvent, type BriefingContext } from './briefing';
import { buildTodayPlan, type PlanInput } from './scheduler';
import {
  FOT, localTime, mkMeta, mkMistake, mkState, MULT, RATIO, SIMP, skillById, SKILLS, SPEED, TEMPLATES, TODAY,
} from './engine-fixtures';

const READOUTS: Readouts = { soloRate: 0.62, sessionsThisWeek: 3, skillsSolid: 2, reviewsDue: 3 };
const FAR = '2027-06-01';

function brief(plan: TodayPlan, over: Partial<BriefingContext> = {}) {
  return buildBriefing({ name: 'Robiel', plan, readouts: READOUTS, skillTitle: (id: SkillId) => skillById(id).title, now: localTime(TODAY, 9), ...over });
}

function plan(over: Partial<PlanInput> = {}): TodayPlan {
  return buildTodayPlan({ now: localTime(TODAY, 9), skills: SKILLS, states: [], mistakes: [], meta: mkMeta(), recent: [], templates: TEMPLATES, ...over });
}

const learned = (id: SkillId, patch: Partial<SkillState> = {}) => mkState(id, { lessonDone: true, attempts: 6, lastPracticed: '2026-12-01', ...patch });
const solid = (id: SkillId, patch: Partial<SkillState> = {}) => learned(id, { status: 'solid', solidOn: '2026-11-20', nextReview: FAR, ...patch });

/** Realistic plans for every kind of day, built by the scheduler. */
const PLANS: Record<string, TodayPlan> = {
  firstDay: plan(),
  lessonWithWarmup: plan({
    states: [
      learned(FOT, { status: 'solid', solidOn: '2026-11-20', nextReview: '2026-12-08' }),
      learned(SIMP, { status: 'solid', solidOn: '2026-11-28', nextReview: '2026-12-09' }),
      learned(RATIO, { status: 'solid', solidOn: '2026-12-07', nextReview: TODAY }),
      mkState(MULT, { status: 'ready' }),
    ],
  }),
  practiceDay: plan({ states: [solid(FOT), learned(SIMP)] }),
  practiceWithWarmup: plan({ states: [solid(FOT, { nextReview: TODAY }), learned(SIMP)], mistakes: [mkMistake('flipped-fraction', { nextReview: TODAY, lastSkillId: FOT, lastTemplateId: 'w1.fot.teeth' })] }),
  shortReviews: plan({ mode: 'short', states: [solid(FOT, { nextReview: '2026-12-01' }), solid(SIMP, { nextReview: '2026-12-02' }), solid(RATIO, { nextReview: '2026-12-03' }), solid(MULT, { nextReview: '2026-12-04' }), learned(SPEED)] }),
  shortPractice: plan({ mode: 'short', states: [solid(FOT), learned(SIMP)] }),
  shortFirstDay: plan({ mode: 'short' }),
  lateNight: plan({ now: localTime(TODAY, 23, 40), states: [solid(FOT, { nextReview: '2026-12-01' }), solid(SIMP, { nextReview: '2026-12-02' }), solid(RATIO, { nextReview: '2026-12-03' }), solid(MULT, { nextReview: '2026-12-04' }), learned(SPEED)] }),
  lateFirstDay: plan({ now: localTime(TODAY, 0, 30) }),
  welcomeBack: plan({
    states: [
      learned(FOT, { status: 'solid', lastPracticed: '2026-11-20', nextReview: '2026-11-25' }),
      learned(SIMP, { status: 'solid', lastPracticed: '2026-11-24', nextReview: '2026-12-01' }),
      learned(RATIO, { status: 'confirming', confirmAfter: '2026-11-27', lastPracticed: '2026-11-26' }),
      learned(MULT, { status: 'learning', lastPracticed: '2026-11-27' }),
    ],
    meta: mkMeta({ prevVisit: '2026-11-27' }),
  }),
  welcomeBackNoRecheck: plan({ states: [mkState(FOT, { lessonDone: true })], meta: mkMeta({ prevVisit: '2026-11-01' }) }),
  caughtUp: plan({ states: SKILLS.map((s) => solid(s.id)) }),
  caughtUpReviews: plan({ states: SKILLS.map((s, i) => solid(s.id, { nextReview: i < 2 ? TODAY : FAR })) }),
};

/** Odd plans the scheduler never makes, to prove the briefing never breaks. */
const ODD: TodayPlan[] = (['normal', 'short', 'welcome-back', 'late-night', 'all-caught-up'] as const).flatMap((kind) => [
  { kind, items: [], totalMinutes: 0, why: '', reviewsDue: 0 },
  { kind, items: [{ kind: 'check', title: 'Solo check', minutes: 5, skillId: SIMP }], totalMinutes: 5, why: 'One problem on your own.', focusSkill: SIMP, reviewsDue: 0 },
]);

describe('buildBriefing · shape', () => {
  it('covers every kind of day', () => {
    expect(new Set(Object.values(PLANS).map((p) => p.kind))).toEqual(new Set(['normal', 'short', 'welcome-back', 'late-night', 'all-caught-up']));
  });

  it.each([...Object.entries(PLANS), ...ODD.map((p, i) => [`odd ${p.kind} ${i}`, p] as const)])(
    'gives one to three short lines and a clean script: %s', (_name, p) => {
      const { lines, spoken } = brief(p);
      expect(lines.length).toBeGreaterThanOrEqual(1);
      expect(lines.length).toBeLessThanOrEqual(3);
      for (const l of lines) {
        expect(l.trim().length).toBeGreaterThan(0);
        expect(l.length).toBeLessThanOrEqual(140);
      }
      expect(spoken.length).toBeLessThanOrEqual(2000);
      expect(spoken).toBe(lines.join(' '));
      expect(`${lines.join(' ')} ${spoken}`).not.toMatch(/undefined|NaN|null|[{}*_`#$·—]/);
    },
  );

  it('keeps every line short with very long titles, and keeps symbols out of the script', () => {
    const long = (id: SkillId) => `${skillById(id).title} · with a much longer subtitle — that goes on and on and on, far past any sensible length for a title`;
    for (const p of Object.values(PLANS)) {
      const { lines, spoken } = brief(p, { skillTitle: long, name: 'Robiel' });
      expect(lines.length).toBeGreaterThanOrEqual(1);
      expect(lines.length).toBeLessThanOrEqual(3);
      for (const l of lines) expect(l.length).toBeLessThanOrEqual(140);
      expect(spoken).not.toMatch(/[·—]/);
    }
  });

  it('speaks counts and minutes as words', () => {
    for (const key of ['firstDay', 'lessonWithWarmup', 'practiceDay', 'practiceWithWarmup', 'shortReviews', 'shortPractice', 'shortFirstDay', 'lateNight', 'lateFirstDay', 'welcomeBack']) {
      expect(brief(PLANS[key]).spoken).not.toMatch(/\d/);
    }
  });
});

describe('buildBriefing · what it says', () => {
  it('briefs a lesson day: counts, the skill, the time, the reason, and a gentle nudge', () => {
    expect(brief(PLANS.lessonWithWarmup).lines).toEqual([
      'Three reviews and one new skill today, Robiel: multiplying by a fraction. About forty minutes.',
      'You finished gear ratios as ratios on your own Monday. Multiplying by a fraction is next, and two later skills build on it.',
      "I'd start with the warm-up. Ready when you are.",
    ]);
  });

  it('briefs the very first day', () => {
    expect(brief(PLANS.firstDay).lines).toEqual([
      'One new skill today, Robiel: fractions as parts of a turn. About thirty-five minutes.',
      'Everything about gears starts with fractions. Today: how far one gear turns another.',
      'Ready when you are.',
    ]);
  });

  it('briefs a practice day', () => {
    expect(brief(PLANS.practiceDay).lines).toEqual([
      'Today is practice on simplifying fractions, Robiel. About thirty-five minutes.',
      "Three right in a row, in two settings, and it's yours.",
      'Ready when you are.',
    ]);
    expect(brief(PLANS.practiceWithWarmup).lines[0]).toBe('Two reviews, then practice on simplifying fractions today, Robiel. About forty minutes.');
  });

  it('briefs a short day', () => {
    expect(brief(PLANS.shortReviews).lines).toEqual([
      'Short day, Robiel: four reviews and one problem on your own.',
      'No new material. About fifteen minutes.',
      'Ready when you are.',
    ]);
    expect(brief(PLANS.shortFirstDay).lines[0]).toBe('Short day, Robiel: ten minutes to start fractions as parts of a turn.');
  });

  it('briefs late at night', () => {
    expect(brief(PLANS.lateNight).lines).toEqual([
      "It's late, Robiel, so just the short version tonight.",
      'Four reviews and one problem on your own. About fifteen minutes.',
      'New material can wait until tomorrow.',
    ]);
    expect(brief(PLANS.lateFirstDay).lines[1]).toBe('Ten minutes to start fractions as parts of a turn, picture first.');
  });

  it('welcomes back without a guilt counter', () => {
    const { lines } = brief(PLANS.welcomeBack);
    expect(lines).toEqual([
      'Welcome back, Robiel. About forty-five minutes today.',
      'First a ten-minute re-check to see what stuck, then we pick up multiplying by a fraction.',
      'No pressure. It only shows what to refresh.',
    ]);
    expect(brief(PLANS.welcomeBackNoRecheck).lines[1]).toBe('We pick up fractions as parts of a turn where you left off.');
  });

  it('says when everything is caught up', () => {
    expect(brief(PLANS.caughtUp).lines).toEqual([
      "You're all caught up, Robiel.",
      'Build 01 is done. Nothing is due today, and reviews will keep it fresh until Build 02 arrives.',
      'The library is open if you want to revisit a lesson.',
    ]);
    expect(brief(PLANS.caughtUpReviews).lines[2]).toBe('About five minutes. Ready when you are.');
  });
});

describe('assistantLine', () => {
  const kinds: Record<AssistantEvent['kind'], true> = {
    'session-start': true, 'lesson-start': true, 'correct-solo': true, confirming: true, solid: true, unlocked: true, 'step-back': true,
    'mistake-beaten': true, hint: true, 'solution-shown': true, 'solo-check': true, 'session-done': true, 'welcome-back': true,
  };
  const t = 'Simplifying fractions';
  const events: AssistantEvent[] = [
    ...(['normal', 'short', 'welcome-back', 'late-night', 'all-caught-up'] as const).map((planKind): AssistantEvent => ({ kind: 'session-start', planKind })),
    { kind: 'lesson-start', skillTitle: t },
    ...[0, 1, 2, 3, 4, 9, 25, 120].map((streak): AssistantEvent => ({ kind: 'correct-solo', streak })),
    { kind: 'confirming', skillTitle: t, nextTitle: 'Gear ratios as ratios' }, { kind: 'confirming', skillTitle: t },
    { kind: 'solid', skillTitle: t }, { kind: 'unlocked', skillTitle: t },
    { kind: 'step-back', toTitle: 'Fractions as parts of a turn' },
    { kind: 'mistake-beaten', mistakeName: 'Flipped the ratio' },
    { kind: 'hint', rung: 1 }, { kind: 'hint', rung: 2 }, { kind: 'hint', rung: 3 },
    { kind: 'solution-shown' }, { kind: 'solo-check' },
    { kind: 'session-done', solo: 4, total: 5, minutes: 38 }, { kind: 'session-done', solo: 0, total: 0, minutes: 0 },
    { kind: 'session-done', solo: 23, total: 27, minutes: 45, nextReview: '2026-09-30' },
    { kind: 'welcome-back' },
  ];

  it('has a line for every event kind, each short and clean', () => {
    expect(new Set(events.map((e) => e.kind))).toEqual(new Set(Object.keys(kinds)));
    for (const e of events) {
      const line = assistantLine(e, 'Robiel');
      expect(line.trim().length).toBeGreaterThan(0);
      expect(line.length).toBeLessThanOrEqual(90);
      expect(line).not.toMatch(/undefined|NaN|null|[{}]/);
    }
  });

  it('stays within 90 characters with very long titles and names', () => {
    const long = 'A very long skill title that keeps going well past anything the catalogue would ever print';
    const longEvents: AssistantEvent[] = [
      { kind: 'lesson-start', skillTitle: long }, { kind: 'confirming', skillTitle: long, nextTitle: long },
      { kind: 'solid', skillTitle: long }, { kind: 'unlocked', skillTitle: long }, { kind: 'step-back', toTitle: long },
      { kind: 'mistake-beaten', mistakeName: long }, { kind: 'welcome-back' }, { kind: 'session-start', planKind: 'normal' },
    ];
    for (const e of longEvents) {
      const line = assistantLine(e, 'Robiel Alexander Bartholomew Montgomery-Featherstonehaugh the Third of Columbus Ohio');
      expect(line.length).toBeGreaterThan(0);
      expect(line.length).toBeLessThanOrEqual(90);
    }
  });

  it('says the brief’s lines', () => {
    const say = (e: AssistantEvent) => assistantLine(e, 'Robiel');
    expect(say({ kind: 'lesson-start', skillTitle: t })).toBe('Starting simplifying fractions. Picture first.');
    expect(say({ kind: 'solid', skillTitle: t })).toBe('Simplifying fractions is solid. It goes on the review schedule now.');
    expect(say({ kind: 'mistake-beaten', mistakeName: 'Flipped the ratio' })).toBe("You've beaten 'Flipped the ratio'. Three right in a row.");
    expect(say({ kind: 'hint', rung: 1 })).toBe('Big idea first.');
    expect(say({ kind: 'hint', rung: 2 })).toBe("Here's just the first step.");
    expect(say({ kind: 'hint', rung: 3 })).toBe('Same idea, different numbers.');
    expect(say({ kind: 'solution-shown' })).toBe('Read it once, then try a twin problem on your own.');
    expect(say({ kind: 'solo-check' })).toBe('Solo check. No hints this time.');
    expect(say({ kind: 'welcome-back' })).toBe('Welcome back, Robiel.');
  });

  it('counts a solo streak', () => {
    const streak = (n: number) => assistantLine({ kind: 'correct-solo', streak: n }, 'Robiel');
    expect([streak(1), streak(2), streak(3), streak(7)]).toEqual(['On your own. Nice.', 'Two in a row.', 'Three in a row, on your own.', 'Seven in a row, on your own.']);
  });

  it('announces confirming, with or without an unlocked skill, shortening long titles to fit', () => {
    expect(assistantLine({ kind: 'confirming', skillTitle: 'Ratios', nextTitle: 'Speed' }, 'Robiel'))
      .toBe("That's three on your own. Speed is unlocked. One more check tomorrow makes ratios solid.");
    expect(assistantLine({ kind: 'confirming', skillTitle: t, nextTitle: 'Gear ratios as ratios' }, 'Robiel'))
      .toBe("That's three on your own. Gear ratios as ratios is unlocked. One more check tomorrow.");
    expect(assistantLine({ kind: 'confirming', skillTitle: t }, 'Robiel'))
      .toBe("That's three on your own. One more check tomorrow makes simplifying fractions solid.");
  });

  it('offers a step back, and words it for re-reading when the target is the same skill', () => {
    expect(assistantLine({ kind: 'step-back', toTitle: 'Ratios' }, 'Robiel'))
      .toBe("Two misses in a row. Let's take five minutes on ratios. It's what this one stands on.");
    expect(assistantLine({ kind: 'step-back', toTitle: 'Fractions as parts of a turn' }, 'Robiel'))
      .toBe("Two misses in a row. Let's take five minutes on fractions as parts of a turn.");
    expect(assistantLine({ kind: 'step-back', toTitle: t, fromTitle: t }, 'Robiel'))
      .toBe("Two misses in a row. Let's go back over the lesson for five minutes.");
    expect(assistantLine({ kind: 'step-back', toTitle: 'Ratios', fromTitle: 'Speed' }, 'Robiel'))
      .toBe("Two misses in a row. Let's take five minutes on ratios. It's what this one stands on.");
    // Real titles are too long for the line above; when we know it is a prereq, the reason still fits.
    expect(assistantLine({ kind: 'step-back', toTitle: 'Simplifying fractions', fromTitle: 'Gear ratios as ratios' }, 'Robiel'))
      .toBe('Two misses in a row. Five minutes on simplifying fractions: this one stands on it.');
    // Without fromTitle it may be the same skill (a root skill), so no claim about what it stands on.
    expect(assistantLine({ kind: 'step-back', toTitle: 'Simplifying fractions' }, 'Robiel'))
      .toBe("Two misses in a row. Let's take five minutes on simplifying fractions.");
  });

  it('sums up a session', () => {
    const done = (solo: number, total: number, minutes: number, nextReview?: string) =>
      assistantLine({ kind: 'session-done', solo, total, minutes, nextReview }, 'Robiel');
    expect(done(4, 5, 38)).toBe('Four of five on your own in 38 minutes.');
    expect(done(4, 5, 38, 'tomorrow')).toBe('Four of five on your own in 38 minutes. Next review tomorrow.');
    expect(done(4, 5, 38, '2026-12-11')).toBe('Four of five on your own in 38 minutes. Next review Friday, Dec 11.');
    expect(done(5, 5, 12)).toBe('All five on your own in 12 minutes.');
    expect(done(1, 3, 1)).toBe('One of three on your own in one minute.');
    expect(done(12, 14, 40)).toBe('12 of 14 on your own in 40 minutes.');
    expect(done(0, 0, 0)).toBe('Session done.');
    expect(done(1, 1, 5)).toBe('One problem, on your own, in five minutes.');
    expect(done(1, 1, 0)).toBe('One problem, on your own.');
    expect(done(2, 3, 0)).toBe('Two of three on your own.');
    // No "zero of three" counter: a session done with help is still a session done.
    expect(done(0, 3, 12)).toBe('Three problems done in 12 minutes.');
    expect(done(0, 1, 4, 'tomorrow')).toBe('One problem done in four minutes. Next review tomorrow.');
  });

  it('varies the session start by the kind of day', () => {
    const starts = (['normal', 'short', 'welcome-back', 'late-night', 'all-caught-up'] as const).map((planKind) => assistantLine({ kind: 'session-start', planKind }, 'Robiel'));
    expect(new Set(starts).size).toBe(5);
  });
});

describe('buildBriefing · shop test day', () => {
  it('names the shop test and promises a printout, not a grade', () => {
    const shopPlan: TodayPlan = {
      kind: 'normal',
      items: [
        { kind: 'shop', title: 'Shop test', minutes: 15, mixed: Array.from({ length: 8 }, () => ({ skillId: 'w1.simplify', templateId: 'w1.simp.fraction', reason: 'skill-review' as const })) },
        { kind: 'practice', title: 'Gear ratios', minutes: 13, skillId: 'w1.gear-speed' },
      ],
      totalMinutes: 28,
      why: 'Shop test day.',
      reviewsDue: 0,
    };
    const lines = brief(shopPlan).lines;
    expect(lines[0]).toMatch(/^Shop test day, Robiel: eight mixed problems/);
    expect(lines.join(' ')).toContain('printout');
    expect(lines.join(' ')).not.toMatch(/%|grade:/i);
  });
});
