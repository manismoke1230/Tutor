import { describe, expect, it } from 'vitest';
import type { AttemptRecord, ContextId, PlanItem, ReviewItem, SkillDef, SkillId, SkillState } from '../types';
import { buildTodayPlan, dueReviews, nextFocusSkill, pickPracticeTemplate, pickTemplateForTag, type PlanInput } from './scheduler';
import {
  BACK, deepFreeze, fakeTemplate, FOT, iso, localTime, mkAttempt, mkDay, mkMeta, mkMistake, mkState, MULT, RATIO, SIMP,
  skillById, SKILLS, SPEED, TEMPLATES, TODAY,
} from './engine-fixtures';

const FAR = '2027-06-01'; // a review date that is nowhere near due

function planInput(over: Partial<PlanInput> = {}): PlanInput {
  return { now: localTime(TODAY, 9), skills: SKILLS, states: [], mistakes: [], meta: mkMeta(), recent: [], templates: TEMPLATES, ...over };
}

/** A skill Robiel has worked on: lesson done, some attempts. */
const learned = (id: SkillId, patch: Partial<SkillState> = {}): SkillState =>
  mkState(id, { lessonDone: true, attempts: 6, lastPracticed: '2026-12-01', ...patch });
const solidNotDue = (id: SkillId, patch: Partial<SkillState> = {}): SkillState =>
  learned(id, { status: 'solid', solidOn: '2026-11-20', nextReview: FAR, ...patch });

const minutes = (items: PlanItem[]) => items.reduce((n, i) => n + i.minutes, 0);
const shape = (items: PlanItem[]) => items.map((i) => `${i.kind}:${i.skillId ?? '-'}:${i.minutes}`);

describe('nextFocusSkill', () => {
  it('starts with the first skill when nothing is stored', () => {
    expect(nextFocusSkill(SKILLS, [])).toBe(FOT);
  });

  it('skips confirming and solid skills and takes the first ready or learning one in teaching order', () => {
    const states = [mkState(FOT, { status: 'solid' }), mkState(SIMP, { status: 'confirming' }), mkState(MULT, { status: 'ready' }), mkState(RATIO, { status: 'learning' })];
    expect(nextFocusSkill(SKILLS, states)).toBe(RATIO);
  });

  it('treats a missing state as locked unless the skill has no prereqs', () => {
    expect(nextFocusSkill(SKILLS, [mkState(FOT, { status: 'solid' })])).toBeNull();
    expect(nextFocusSkill(SKILLS, [mkState(FOT, { status: 'solid' }), mkState(SIMP, { status: 'ready' })])).toBe(SIMP);
    expect(nextFocusSkill(SKILLS, [mkState(FOT, { status: 'locked' })])).toBeNull();
  });

  it('is null when everything open is confirming or solid', () => {
    expect(nextFocusSkill(SKILLS, SKILLS.map((s) => mkState(s.id, { status: s.id === BACK ? 'confirming' : 'solid' })))).toBeNull();
  });
});

describe('pickPracticeTemplate', () => {
  const simp = skillById(SIMP);
  const tries = (...xs: [string, ContextId, number][]): AttemptRecord[] =>
    xs.map(([templateId, context, minute]) => mkAttempt({ skillId: SIMP, templateId, context, at: iso(TODAY, 10, minute) }));

  it('starts with the first template in its first context', () => {
    expect(pickPracticeTemplate(simp, TEMPLATES, [])).toEqual({ templateId: 'w1.simp.fraction', context: 'robot' });
  });

  it('moves to the other template, in a fresh context, after one problem', () => {
    expect(pickPracticeTemplate(simp, TEMPLATES, tries(['w1.simp.fraction', 'robot', 0]))).toEqual({ templateId: 'w1.simp.teeth', context: 'lego' });
  });

  it('favours the template used least in the last four answers, even if it was used last', () => {
    const recent = tries(
      ['w1.simp.teeth', 'lego', 3], ['w1.simp.fraction', 'robot', 2], ['w1.simp.fraction', 'printer', 1], ['w1.simp.fraction', 'robot', 0],
      // Older than the last four: must not count.
      ['w1.simp.teeth', 'bike', -30], ['w1.simp.teeth', 'lego', -31], ['w1.simp.teeth', 'bike', -32],
    );
    // teeth 1 vs fraction 3 in the window → teeth; its contexts lego (just used) and bike → bike.
    expect(pickPracticeTemplate(simp, TEMPLATES, recent)).toEqual({ templateId: 'w1.simp.teeth', context: 'bike' });
  });

  it('breaks a tie by avoiding the template used last', () => {
    const recent = tries(['w1.simp.fraction', 'printer', 1], ['w1.simp.teeth', 'lego', 0]);
    expect(pickPracticeTemplate(simp, TEMPLATES, recent)).toEqual({ templateId: 'w1.simp.teeth', context: 'bike' });
  });

  it('ignores lesson answers and other skills', () => {
    const recent = [
      mkAttempt({ skillId: SIMP, templateId: 'w1.simp.fraction', mode: 'lesson', at: iso(TODAY, 11) }),
      mkAttempt({ skillId: RATIO, templateId: 'w1.ratio.turns', context: 'bike', at: iso(TODAY, 10) }),
    ];
    expect(pickPracticeTemplate(simp, TEMPLATES, recent)).toEqual({ templateId: 'w1.simp.fraction', context: 'robot' });
  });

  it('reads attempts in any order (it sorts by time itself)', () => {
    const newestFirst = tries(['w1.simp.teeth', 'lego', 2], ['w1.simp.fraction', 'robot', 1], ['w1.simp.fraction', 'printer', 0]);
    const chronological = [...newestFirst].reverse();
    expect(pickPracticeTemplate(simp, TEMPLATES, chronological)).toEqual(pickPracticeTemplate(simp, TEMPLATES, newestFirst));
    expect(pickPracticeTemplate(simp, TEMPLATES, chronological)).toEqual({ templateId: 'w1.simp.teeth', context: 'bike' });
  });

  it('picks the context used least recently for the skill, never-used ones first', () => {
    const fot = skillById(FOT);
    const recent = ([
      ['w1.fot.degrees', 'car', 5], ['w1.fot.teeth', 'bike', 4], ['w1.fot.teeth', 'robot', 3], ['w1.fot.degrees', 'car', 2], ['w1.fot.teeth', 'lego', 1],
    ] as [string, ContextId, number][]).map(([templateId, context, m]) => mkAttempt({ skillId: FOT, templateId, context, at: iso(TODAY, 10, m) }));
    // Window: degrees, teeth, teeth, degrees → tie → not degrees (last) → teeth. Of robot/lego/bike, lego is the stalest.
    expect(pickPracticeTemplate(fot, TEMPLATES, recent)).toEqual({ templateId: 'w1.fot.teeth', context: 'lego' });
  });

  it('never repeats the last context when the template has two or more', () => {
    const only = { ...skillById(SIMP), templateIds: ['one'] };
    const templates = [fakeTemplate('one', SIMP, ['robot', 'car'], ['arithmetic'])];
    const at = (context: ContextId, m: number) => mkAttempt({ skillId: SIMP, templateId: 'one', context, at: iso(TODAY, 10, m) });
    expect(pickPracticeTemplate(only, templates, [at('robot', 1)]).context).toBe('car');
    expect(pickPracticeTemplate(only, templates, [at('car', 2), at('robot', 1)]).context).toBe('robot');
    const single = [fakeTemplate('one', SIMP, ['bike', 'bike'], ['arithmetic'])];
    expect(pickPracticeTemplate(only, single, [at('bike', 1)]).context).toBe('bike');
  });

  it('falls back to the first listed template id and the robot context when no template exists', () => {
    expect(pickPracticeTemplate({ ...simp, templateIds: ['missing.a', 'missing.b'] }, TEMPLATES, [])).toEqual({ templateId: 'missing.a', context: 'robot' });
  });

  /** Simulates a practice run: each pick is answered, then the next one is picked. */
  function simulate(skill: SkillDef, n: number): { templateId: string; context: ContextId }[] {
    const recent: AttemptRecord[] = [];
    const picks: { templateId: string; context: ContextId }[] = [];
    for (let i = 0; i < n; i++) {
      const p = pickPracticeTemplate(skill, TEMPLATES, recent);
      picks.push(p);
      recent.unshift(mkAttempt({ skillId: skill.id, templateId: p.templateId, context: p.context, at: iso(TODAY, 10, i) }));
    }
    return picks;
  }

  it('alternates templates and contexts over a practice run (worked out by hand for Pl. 01)', () => {
    expect(simulate(skillById(FOT), 6).map((p) => `${p.templateId} ${p.context}`)).toEqual([
      'w1.fot.teeth robot', 'w1.fot.degrees car', 'w1.fot.teeth lego', 'w1.fot.degrees robot', 'w1.fot.teeth bike', 'w1.fot.degrees car',
    ]);
  });

  it.each(SKILLS.map((s) => [s.id, s] as const))('reaches two contexts within three problems for %s', (_id, skill) => {
    const contexts = new Set(simulate(skill, 3).map((p) => p.context));
    expect(contexts.size).toBeGreaterThanOrEqual(2);
  });
});

describe('pickTemplateForTag', () => {
  // flipped-ratio is targeted by ratio.turns (RATIO), speed.slow-down + speed.speed-up (SPEED), back.* (BACK).
  const all = [learned(RATIO), learned(SPEED), learned(BACK)];

  it('only offers templates from skills that have been learned (unlocked and practiced or lesson done)', () => {
    const states = [
      learned(RATIO, { status: 'locked' }), // locked never counts
      mkState(SPEED, { status: 'learning', lessonDone: false, attempts: 0 }), // opened but never practiced
      mkState(BACK, { status: 'ready', lessonDone: false, attempts: 1 }), // one attempt is enough
    ];
    expect(pickTemplateForTag('flipped-ratio', TEMPLATES, states)).toBe('w1.back.teeth-for-ratio');
    expect(pickTemplateForTag('flipped-ratio', TEMPLATES, [])).toBeNull();
    expect(pickTemplateForTag('flipped-ratio', TEMPLATES, [mkState(SPEED, { status: 'learning', lessonDone: true })])).toBe('w1.speed.slow-down');
  });

  it('prefers a different skill and a different template, in skill order', () => {
    expect(pickTemplateForTag('flipped-ratio', TEMPLATES, all, { templateId: 'w1.speed.slow-down', skillId: SPEED })).toBe('w1.ratio.turns');
    expect(pickTemplateForTag('flipped-ratio', TEMPLATES, all, { templateId: 'w1.ratio.turns', skillId: RATIO })).toBe('w1.speed.slow-down');
  });

  it('falls back to another template of the same skill', () => {
    expect(pickTemplateForTag('flipped-ratio', TEMPLATES, [learned(SPEED)], { templateId: 'w1.speed.slow-down', skillId: SPEED })).toBe('w1.speed.speed-up');
  });

  it('uses the very same template only as a last resort', () => {
    // added-instead: only back.input-speed targets it.
    expect(pickTemplateForTag('added-instead', TEMPLATES, all, { templateId: 'w1.back.input-speed', skillId: BACK })).toBe('w1.back.input-speed');
  });

  it('without anything to avoid, takes the first candidate', () => {
    expect(pickTemplateForTag('not-simplified', TEMPLATES, [learned(SIMP), learned(RATIO)])).toBe('w1.simp.fraction');
  });

  it('orders skills by where they first appear in the template list, then by template order', () => {
    const templates = [
      fakeTemplate('a', SPEED, ['robot'], ['arithmetic']),
      fakeTemplate('b', RATIO, ['robot'], ['flipped-ratio']),
      fakeTemplate('c', SPEED, ['car'], ['flipped-ratio']),
    ];
    expect(pickTemplateForTag('flipped-ratio', templates, all, { templateId: 'x', skillId: BACK })).toBe('c');
  });
});

describe('dueReviews', () => {
  const states = [
    learned(FOT, { status: 'solid', nextReview: '2026-12-08' }), // two days overdue
    learned(SIMP, { status: 'solid', nextReview: TODAY }), // due today
    learned(RATIO, { status: 'solid', nextReview: '2026-12-11' }), // not yet
    learned(MULT, { status: 'confirming', confirmAfter: TODAY }), // ready to confirm
    mkState(SPEED, { status: 'ready' }), // open but not learned
  ];
  const mistakes = [
    mkMistake('flipped-fraction', { nextReview: '2026-12-09', count: 3, lastSkillId: FOT, lastTemplateId: 'w1.fot.teeth' }),
    mkMistake('not-simplified', { nextReview: '2026-12-07', count: 2, lastSkillId: SIMP, lastTemplateId: 'w1.simp.fraction' }),
    mkMistake('numerator-only', { nextReview: '2026-12-09', count: 1, lastSkillId: MULT, lastTemplateId: 'w1.mult.rpm' }),
    mkMistake('used-one-count', { nextReview: '2026-12-08', lastSkillId: SPEED, lastTemplateId: 'w1.speed.slow-down' }), // no learned template
    mkMistake('ratio-order', { nextReview: '2026-12-11', lastSkillId: RATIO, lastTemplateId: 'w1.ratio.turns' }), // not yet
    mkMistake('arithmetic', { nextReview: '2026-12-01', status: 'beaten' }), // beaten
  ];
  const recent = [
    mkDay('2026-12-09', [mkAttempt({ skillId: MULT, templateId: 'w1.mult.rpm', at: iso('2026-12-09', 18) })]),
    mkDay('2026-12-08', [mkAttempt({ skillId: SIMP, templateId: 'w1.simp.fraction', at: iso('2026-12-08', 18) })]),
  ];
  const input = planInput({ states, mistakes, recent });

  it('lists confirm checks, then mistakes (oldest first), then skill reviews (most overdue first)', () => {
    expect(dueReviews(input, 99)).toEqual<ReviewItem[]>([
      { skillId: MULT, templateId: 'w1.mult.teeth', reason: 'confirm' },
      { skillId: RATIO, templateId: 'w1.ratio.gear-ratio', reason: 'mistake', tag: 'not-simplified' },
      { skillId: FOT, templateId: 'w1.fot.degrees', reason: 'mistake', tag: 'flipped-fraction' }, // same day as numerator-only, seen more often
      { skillId: MULT, templateId: 'w1.mult.teeth', reason: 'mistake', tag: 'numerator-only' },
      { skillId: FOT, templateId: 'w1.fot.teeth', reason: 'skill-review' },
      { skillId: SIMP, templateId: 'w1.simp.teeth', reason: 'skill-review' },
    ]);
  });

  it('returns at most `cap` items', () => {
    expect(dueReviews(input, 2).map((r) => r.reason)).toEqual(['confirm', 'mistake']);
    expect(dueReviews(input, 0)).toEqual([]);
  });

  it('waits for confirmAfter before a confirm check', () => {
    const later = planInput({ states: [learned(MULT, { status: 'confirming', confirmAfter: '2026-12-11' })] });
    expect(dueReviews(later, 99)).toEqual([]);
  });

  it('treats a confirming skill without confirmAfter, or a solid one without nextReview, as due', () => {
    const odd = planInput({ states: [learned(FOT, { status: 'solid', nextReview: undefined }), learned(SIMP, { status: 'confirming' })] });
    expect(dueReviews(odd, 99).map((r) => `${r.reason}:${r.skillId}`)).toEqual([`confirm:${SIMP}`, `skill-review:${FOT}`]);
  });

  it('never lists one skill twice', () => {
    const dup = planInput({ states: [learned(FOT, { status: 'confirming', confirmAfter: TODAY }), learned(FOT, { status: 'solid', nextReview: TODAY })] });
    expect(dueReviews(dup, 99).filter((r) => r.skillId === FOT)).toHaveLength(1);
  });
});

describe('buildTodayPlan · kind by the clock and the mode', () => {
  const midweek = [learned(FOT, { status: 'learning' })];

  it.each<[number, number, string]>([
    [22, 59, 'normal'], [23, 0, 'late-night'], [4, 59, 'late-night'], [5, 0, 'normal'],
  ])('at %i:%i it is %s', (hh, mm, kind) => {
    expect(buildTodayPlan(planInput({ now: localTime(TODAY, hh, mm), states: midweek })).kind).toBe(kind);
  });

  it('honours a short day, but late night wins', () => {
    expect(buildTodayPlan(planInput({ mode: 'short', states: midweek })).kind).toBe('short');
    expect(buildTodayPlan(planInput({ mode: 'short', states: midweek, now: localTime(TODAY, 23, 30) })).kind).toBe('late-night');
  });
});

describe('buildTodayPlan · the very first day', () => {
  it('opens with the first lesson, its corner and a solo check, and no warm-up', () => {
    const plan = buildTodayPlan(planInput());
    expect(plan).toEqual({
      kind: 'normal',
      items: [
        { kind: 'lesson', title: 'Fractions as parts of a turn', minutes: 25, skillId: FOT },
        { kind: 'corner', title: "Engineer's corner", minutes: 3, skillId: FOT },
        { kind: 'check', title: 'Solo check', minutes: 5, skillId: FOT },
      ],
      totalMinutes: 33,
      why: 'Everything about gears starts with fractions. Today: how far one gear turns another.',
      focusSkill: FOT,
      reviewsDue: 0,
    });
  });

  it.each<[string, Partial<PlanInput>]>([
    ['a short day', { mode: 'short' }],
    ['late at night', { now: localTime(TODAY, 23, 15) }],
  ])('still starts the first lesson, for ten minutes, on %s', (_label, over) => {
    const plan = buildTodayPlan(planInput(over));
    expect(plan.items).toEqual([{ kind: 'lesson', title: 'Fractions as parts of a turn', minutes: 10, skillId: FOT }]);
    expect(plan.totalMinutes).toBe(10);
    expect(plan.why).toContain('fractions as parts of a turn');
  });

  it('explains a different first skill from its own facts', () => {
    const skills = [{ ...skillById(SIMP), prereqs: [] }, skillById(RATIO)];
    expect(buildTodayPlan(planInput({ skills })).why).toBe('Simplifying fractions comes first, and one later skill builds on it.');
  });
});

describe('buildTodayPlan · lesson and practice days', () => {
  it('teaches the next skill once the previous one is confirming, and says why', () => {
    const states = [learned(FOT, { status: 'confirming', confirmAfter: '2026-12-11' }), mkState(SIMP, { status: 'ready' })];
    const plan = buildTodayPlan(planInput({ states }));
    expect(shape(plan.items)).toEqual([`lesson:${SIMP}:25`, `corner:${SIMP}:3`, `check:${SIMP}:5`]);
    expect(plan.why).toBe('You finished fractions as parts of a turn on your own today. Simplifying fractions is next, and four later skills build on it.');
    expect(plan.focusSkill).toBe(SIMP);
  });

  it('practises (no corner) once the lesson is done', () => {
    const plan = buildTodayPlan(planInput({ states: [solidNotDue(FOT), learned(SIMP)] }));
    expect(plan.items).toMatchObject([
      { kind: 'practice', title: 'Simplifying fractions', minutes: 28, skillId: SIMP },
      { kind: 'check', title: 'Solo check', minutes: 5, skillId: SIMP },
    ]);
    // The one made skill is mixed in between the practice problems.
    expect(plan.items[0].mixed?.map((r) => [r.skillId, r.reason])).toEqual([[FOT, 'skill-review']]);
    expect(plan.totalMinutes).toBe(33);
    expect(plan.why).toBe("You've learned simplifying fractions. Today is about doing it alone: three right in a row, in two different settings, makes it yours.");
  });

  it.each<[Partial<SkillState>, string]>([
    [{ status: 'confirming', confirmAfter: TODAY }, 'yesterday'], // confirming since yesterday (and due: warm-up first)
    [{ status: 'solid', solidOn: '2026-12-07' }, 'Monday'],
    [{ status: 'solid', solidOn: '2026-12-01' }, 'on Dec 1'],
  ])('says when the previous skill was finished (%o → %s)', (patch, when) => {
    const plan = buildTodayPlan(planInput({ states: [solidNotDue(FOT, patch), mkState(SIMP, { status: 'ready' })] }));
    expect(plan.why).toContain(`You finished fractions as parts of a turn on your own ${when}.`);
  });

  it('names the most recently finished skill, and drops the clause when nothing builds on the focus', () => {
    const states = [
      solidNotDue(FOT, { solidOn: '2026-11-20' }), solidNotDue(SIMP, { solidOn: '2026-11-25' }), solidNotDue(RATIO, { solidOn: '2026-12-02' }),
      solidNotDue(MULT, { solidOn: '2026-12-01' }), solidNotDue(SPEED, { solidOn: '2026-12-09' }), mkState(BACK, { status: 'ready' }),
    ];
    expect(buildTodayPlan(planInput({ states })).why).toBe(
      'You finished gear ratios: how fast the wheel spins on your own yesterday. Working backward from a target speed is next.',
    );
  });

  it('names the later skill in teaching order when two were finished on the same day', () => {
    const states = [solidNotDue(FOT, { solidOn: '2026-12-07' }), solidNotDue(SIMP, { solidOn: '2026-12-07' }), mkState(RATIO, { status: 'ready' })];
    expect(buildTodayPlan(planInput({ states })).why).toBe(
      'You finished simplifying fractions on your own Monday. Gear ratios as ratios is next, and two later skills build on it.',
    );
  });

  it('starts with a warm-up of at most three reviews when something is due, and counts all of them', () => {
    const states = [
      learned(FOT, { status: 'solid', solidOn: '2026-11-20', nextReview: '2026-12-08' }),
      learned(SIMP, { status: 'solid', solidOn: '2026-11-28', nextReview: '2026-12-09' }),
      learned(RATIO, { status: 'solid', solidOn: '2026-12-07', nextReview: TODAY }),
      mkState(MULT, { status: 'ready' }),
    ];
    const mistakes = [
      mkMistake('flipped-fraction', { nextReview: '2026-12-08', lastSkillId: FOT, lastTemplateId: 'w1.fot.teeth' }),
      mkMistake('not-simplified', { nextReview: '2026-12-09', lastSkillId: SIMP, lastTemplateId: 'w1.simp.teeth' }),
    ];
    const plan = buildTodayPlan(planInput({ states, mistakes }));
    expect(plan.items[0]).toEqual({
      kind: 'warmup', title: 'Warm-up', minutes: 5,
      reviews: [
        { skillId: FOT, templateId: 'w1.fot.degrees', reason: 'mistake', tag: 'flipped-fraction' },
        { skillId: RATIO, templateId: 'w1.ratio.gear-ratio', reason: 'mistake', tag: 'not-simplified' },
        { skillId: FOT, templateId: 'w1.fot.teeth', reason: 'skill-review' },
      ],
    });
    expect(shape(plan.items.slice(1))).toEqual([`lesson:${MULT}:25`, `corner:${MULT}:3`, `check:${MULT}:5`]);
    expect(plan.totalMinutes).toBe(38);
    expect(plan.reviewsDue).toBe(5);
    expect(plan.why).toBe(
      'Three reviews first, so it sticks. You finished gear ratios as ratios on your own Monday. Multiplying by a fraction is next, and two later skills build on it.',
    );
  });
});

describe('buildTodayPlan · welcome back', () => {
  const states = [
    learned(FOT, { status: 'solid', lastPracticed: '2026-11-20', nextReview: '2026-11-25' }),
    learned(SIMP, { status: 'solid', lastPracticed: '2026-11-24', nextReview: '2026-12-01' }),
    learned(RATIO, { status: 'confirming', confirmAfter: '2026-11-27', lastPracticed: '2026-11-26' }),
    learned(MULT, { status: 'learning', lastPracticed: '2026-11-27' }),
  ];
  const mistakes = [mkMistake('flipped-fraction', { nextReview: '2026-11-28', lastSkillId: FOT, lastTemplateId: 'w1.fot.teeth' })];

  it.each<[string, string]>([['2026-12-04', 'normal'], ['2026-12-03', 'welcome-back']])('after a last visit on %s the day is %s', (prevVisit, kind) => {
    expect(buildTodayPlan(planInput({ states, meta: mkMeta({ prevVisit }) })).kind).toBe(kind);
  });

  it('is not used before anything has been learned', () => {
    expect(buildTodayPlan(planInput({ meta: mkMeta({ prevVisit: '2026-10-01' }) })).kind).toBe('normal');
  });

  it('is not used when the other device logged practice since (a stale prevVisit from this device’s cache)', () => {
    const recent = [mkDay('2026-12-09', [mkAttempt({ skillId: MULT, templateId: 'w1.mult.rpm', at: iso('2026-12-09', 18) })])];
    expect(buildTodayPlan(planInput({ states, recent, meta: mkMeta({ prevVisit: '2026-11-27' }) })).kind).toBe('normal');
    // Practice older than the visit gap changes nothing; neither does today's own log.
    const old = [mkDay('2026-11-26', [mkAttempt({ skillId: MULT, at: iso('2026-11-26', 18) })]), mkDay(TODAY, [mkAttempt({ skillId: MULT, at: iso(TODAY, 8) })])];
    expect(buildTodayPlan(planInput({ states, recent: old, meta: mkMeta({ prevVisit: '2026-11-27' }) })).kind).toBe('welcome-back');
  });

  it('re-checks the last three practised skills, then the other due items, then carries on', () => {
    const plan = buildTodayPlan(planInput({ states, mistakes, meta: mkMeta({ prevVisit: '2026-11-27' }) }));
    expect(plan.kind).toBe('welcome-back');
    expect(plan.items).toEqual([
      {
        kind: 'warmup', title: 'Re-check', minutes: 10,
        reviews: [
          { skillId: MULT, templateId: 'w1.mult.rpm', reason: 'skill-review' },
          { skillId: RATIO, templateId: 'w1.ratio.gear-ratio', reason: 'skill-review' },
          { skillId: SIMP, templateId: 'w1.simp.fraction', reason: 'skill-review' },
          { skillId: FOT, templateId: 'w1.fot.degrees', reason: 'mistake', tag: 'flipped-fraction' },
          { skillId: FOT, templateId: 'w1.fot.teeth', reason: 'skill-review' },
        ],
      },
      { kind: 'practice', title: 'Multiplying by a fraction', minutes: 28, skillId: MULT },
      { kind: 'check', title: 'Solo check', minutes: 5, skillId: MULT },
    ]);
    expect(plan.totalMinutes).toBe(43);
    expect(plan.reviewsDue).toBe(4);
    expect(plan.why).toBe('Welcome back. Ten minutes to see what stuck, then we pick up multiplying by a fraction.');
  });

  it('keeps a due mistake even when its problem comes from a skill being re-checked', () => {
    // partly-simplified is only targeted by Pl. 02 templates, so its item lands on SIMP, which is re-checked.
    const ps = mkMistake('partly-simplified', { nextReview: '2026-11-29', lastSkillId: SIMP, lastTemplateId: 'w1.simp.fraction' });
    const plan = buildTodayPlan(planInput({ states, mistakes: [...mistakes, ps], meta: mkMeta({ prevVisit: '2026-11-27' }) }));
    expect(plan.items[0].reviews).toContainEqual({ skillId: SIMP, templateId: 'w1.simp.teeth', reason: 'mistake', tag: 'partly-simplified' });
    expect(plan.items[0].reviews?.filter((r) => r.skillId === SIMP && r.reason === 'skill-review')).toHaveLength(1);
  });

  it('caps the re-check at ten items', () => {
    const allSolid = SKILLS.map((s, i) => learned(s.id, { status: 'solid', lastPracticed: `2026-11-1${i}`, nextReview: '2026-11-20' }));
    const tags = ['flipped-fraction', 'one-part-only', 'not-simplified', 'ratio-order', 'numerator-only', 'used-one-count'] as const;
    const many = tags.map((tag) => mkMistake(tag, { nextReview: '2026-11-21', lastSkillId: FOT, lastTemplateId: 'none' }));
    const plan = buildTodayPlan(planInput({ states: allSolid, mistakes: many, meta: mkMeta({ prevVisit: '2026-11-19' }) }));
    expect(plan.kind).toBe('welcome-back');
    expect(plan.items).toHaveLength(1); // nothing left to learn: just the re-check
    expect(plan.items[0].reviews).toHaveLength(10);
    expect(plan.reviewsDue).toBe(12);
  });

  it('skips an empty re-check and picks up where it left off', () => {
    const plan = buildTodayPlan(planInput({ states: [mkState(FOT, { lessonDone: true })], meta: mkMeta({ prevVisit: '2026-11-01' }) }));
    expect(shape(plan.items)).toEqual([`practice:${FOT}:28`, `check:${FOT}:5`]);
    expect(plan.why).toBe('Welcome back. We pick up fractions as parts of a turn where you left off.');
  });
});

describe('buildTodayPlan · short day and late night', () => {
  /** n skill reviews due (solid skills), focus SPEED with its lesson done. */
  function withDue(n: number): SkillState[] {
    const ids = [FOT, SIMP, RATIO, MULT];
    return [
      ...ids.map((id, i) => (i < n ? learned(id, { status: 'solid', nextReview: `2026-12-0${i + 1}` }) : solidNotDue(id))),
      learned(SPEED, { status: 'learning' }),
    ];
  }
  const mistakesDue = (n: number) =>
    (['flipped-fraction', 'not-simplified', 'ratio-order', 'numerator-only'] as const).slice(0, n)
      .map((tag) => mkMistake(tag, { nextReview: '2026-12-05', lastSkillId: FOT, lastTemplateId: 'none' }));

  it('does reviews and one solo problem, and no new material', () => {
    const plan = buildTodayPlan(planInput({ mode: 'short', states: withDue(4) }));
    expect(shape(plan.items)).toEqual([`warmup:-:8`, `check:${SPEED}:5`]);
    expect(plan.items[0].reviews).toHaveLength(4);
    expect(plan.why).toBe('Short day: four reviews and one problem on your own. No new material.');
  });

  it('adds five minutes of practice when fewer than three reviews are due', () => {
    const plan = buildTodayPlan(planInput({ mode: 'short', states: withDue(1) }));
    expect(shape(plan.items)).toEqual([`warmup:-:3`, `practice:${SPEED}:5`, `check:${SPEED}:5`]);
    expect(plan.why).toBe('Short day: one review, five minutes of practice and one problem on your own. No new material.');
    const none = buildTodayPlan(planInput({ mode: 'short', states: withDue(0) }));
    expect(shape(none.items)).toEqual([`practice:${SPEED}:5`, `check:${SPEED}:5`]);
    expect(none.why).toBe('Short day: five minutes of practice and one problem on your own. No new material.');
  });

  it('caps the warm-up at five reviews', () => {
    const plan = buildTodayPlan(planInput({ mode: 'short', states: withDue(4), mistakes: mistakesDue(3) }));
    expect(plan.items[0]).toMatchObject({ kind: 'warmup', minutes: 10 });
    expect(plan.items[0].reviews).toHaveLength(5);
    expect(plan.reviewsDue).toBe(7);
    expect(plan.totalMinutes).toBe(15);
  });

  it('never runs past fifteen minutes', () => {
    for (let skillsDue = 0; skillsDue <= 4; skillsDue++) {
      for (let tagsDue = 0; tagsDue <= 4; tagsDue++) {
        for (const now of [localTime(TODAY, 9), localTime(TODAY, 23, 30)]) {
          const plan = buildTodayPlan(planInput({ mode: 'short', now, states: withDue(skillsDue), mistakes: mistakesDue(tagsDue) }));
          expect(plan.totalMinutes).toBeLessThanOrEqual(15);
          expect(plan.totalMinutes).toBe(minutes(plan.items));
          expect(plan.items.some((i) => i.kind === 'lesson' || i.kind === 'corner')).toBe(false);
        }
      }
    }
  });

  it('checks the most recently practised learned skill when the focus lesson is not done yet', () => {
    const states = [
      solidNotDue(FOT, { lastPracticed: '2026-12-08' }),
      mkState(SIMP, { status: 'learning', lessonDone: false, attempts: 2, lastPracticed: '2026-12-09' }), // half a lesson: not learned
    ];
    const plan = buildTodayPlan(planInput({ mode: 'short', states }));
    expect(shape(plan.items)).toEqual([`check:${FOT}:5`]);
  });

  it('breaks a tie in last-practised dates by the newest attempt', () => {
    const states = [solidNotDue(FOT, { lastPracticed: '2026-12-09' }), solidNotDue(SIMP, { lastPracticed: '2026-12-09' }), mkState(RATIO, { status: 'ready' })];
    const day = (fotHour: number, simpHour: number) => [mkDay('2026-12-09', [
      mkAttempt({ skillId: FOT, templateId: 'w1.fot.teeth', at: iso('2026-12-09', fotHour) }),
      mkAttempt({ skillId: SIMP, templateId: 'w1.simp.teeth', at: iso('2026-12-09', simpHour) }),
    ])];
    expect(buildTodayPlan(planInput({ mode: 'short', states, recent: day(10, 18) })).items.at(-1)?.skillId).toBe(SIMP);
    expect(buildTodayPlan(planInput({ mode: 'short', states, recent: day(18, 10) })).items.at(-1)?.skillId).toBe(FOT);
  });

  it('runs the same short plan late at night, and says so', () => {
    const plan = buildTodayPlan(planInput({ now: localTime(TODAY, 23, 40), states: withDue(4) }));
    expect(plan.kind).toBe('late-night');
    expect(shape(plan.items)).toEqual([`warmup:-:8`, `check:${SPEED}:5`]);
    expect(plan.why).toBe("It's late, so just the short version tonight. Four reviews and one problem on your own.");
  });
});

describe('buildTodayPlan · all caught up', () => {
  const allSolid = SKILLS.map((s) => solidNotDue(s.id));

  it('has nothing to do when nothing is due', () => {
    const plan = buildTodayPlan(planInput({ states: allSolid }));
    expect(plan).toMatchObject({ kind: 'all-caught-up', items: [], totalMinutes: 0, reviewsDue: 0 });
    expect(plan.focusSkill).toBeUndefined();
    expect(plan.why).toBe('Build 01 is done. Nothing is due today, and reviews will keep it fresh until Build 02 arrives.');
  });

  it('keeps up to five reviews', () => {
    const states = allSolid.map((s, i) => (i < 2 ? { ...s, nextReview: TODAY } : s));
    const plan = buildTodayPlan(planInput({ states }));
    expect(shape(plan.items)).toEqual(['warmup:-:4']);
    expect(plan.items[0].reviews).toHaveLength(2);
    expect(plan.why).toBe('Build 01 is done. Two reviews keep it fresh until Build 02 arrives.');
  });
});

describe('buildTodayPlan · purity', () => {
  it('gives the same plan for the same input and never mutates it', () => {
    const input = deepFreeze(planInput({
      states: [learned(FOT, { status: 'solid', nextReview: TODAY }), learned(SIMP)],
      mistakes: [mkMistake('flipped-fraction', { nextReview: TODAY, lastSkillId: FOT, lastTemplateId: 'w1.fot.teeth' })],
      recent: [mkDay(TODAY, [mkAttempt({ skillId: SIMP, at: iso(TODAY, 8) })])],
    }));
    expect(buildTodayPlan(input)).toEqual(buildTodayPlan(input));
  });

  it('copes with an empty skill list', () => {
    expect(() => buildTodayPlan(planInput({ skills: [], templates: [] }))).not.toThrow();
  });
});

describe('buildTodayPlan · more than one build', () => {
  const W2A: SkillId = 'w2.compare-fractions';
  const W2B: SkillId = 'w2.add-fractions';
  const W2: SkillDef[] = [
    { ...skillById(FOT), id: W2A, week: 2, plate: 'Pl. 07', title: 'Comparing fractions', prereqs: [BACK], templateIds: ['w2.a1', 'w2.a2'] },
    { ...skillById(FOT), id: W2B, week: 2, plate: 'Pl. 08', title: 'Adding fractions', prereqs: [W2A], templateIds: ['w2.b1', 'w2.b2'] },
  ];
  const skills = [...SKILLS, ...W2];
  const templates = [
    ...TEMPLATES,
    fakeTemplate('w2.a1', W2A, ['kart'], ['across-add']), fakeTemplate('w2.a2', W2A, ['shop'], ['across-add']),
    fakeTemplate('w2.b1', W2B, ['kart'], ['across-add']), fakeTemplate('w2.b2', W2B, ['shop'], ['across-add']),
  ];
  const weeks = [
    { week: 1, code: 'Build 01', title: 'Fractions as ratios', blurb: '' },
    { week: 2, code: 'Build 02', title: 'Fraction operations', blurb: '' },
  ];
  const week1Solid = SKILLS.map((s) => solidNotDue(s.id));
  const input = (over: Partial<PlanInput>) => planInput({ skills, templates, weeks, ...over });

  it('moves the focus into Build 02 and says the build starts today', () => {
    const plan = buildTodayPlan(input({ states: [...week1Solid, mkState(W2A, { status: 'ready' })] }));
    expect(plan.items[0]).toMatchObject({ kind: 'lesson', skillId: W2A });
    expect(plan.why).toContain('Build 02 starts today: fraction operations.');
  });

  it('mixes two or three older skills into practice, never the focus itself', () => {
    const plan = buildTodayPlan(input({ states: [...week1Solid, learned(W2A, { status: 'learning' })] }));
    const practice = plan.items.find((i) => i.kind === 'practice')!;
    expect(practice.skillId).toBe(W2A);
    expect(practice.mixed!.length).toBeGreaterThanOrEqual(2);
    expect(practice.mixed!.length).toBeLessThanOrEqual(3);
    expect(practice.mixed!.every((r) => r.skillId !== W2A && r.skillId.startsWith('w1.'))).toBe(true);
  });

  it('offers the first shop test once two builds have made skills, then weekly', () => {
    const states = [...week1Solid, learned(W2A, { status: 'confirming', confirmAfter: FAR }), learned(W2B, { status: 'learning' })];
    const first = buildTodayPlan(input({ states }));
    const shop = first.items.find((i) => i.kind === 'shop')!;
    expect(shop.mixed!.length).toBeGreaterThanOrEqual(8);
    expect(shop.mixed!.length).toBeLessThanOrEqual(10);
    // Never the same skill twice in a row.
    shop.mixed!.forEach((r, i) => i && expect(r.skillId).not.toBe(shop.mixed![i - 1].skillId));
    expect(first.why).toContain('Shop test day');
    expect(first.why).toContain('Build 01 and Build 02');
    const soon = buildTodayPlan(input({ states, meta: mkMeta({ lastShopTest: '2026-12-06' }) }));
    expect(soon.items.some((i) => i.kind === 'shop')).toBe(false);
    const later = buildTodayPlan(input({ states, meta: mkMeta({ lastShopTest: '2026-12-03' }) }));
    expect(later.items.some((i) => i.kind === 'shop')).toBe(true);
  });

  it('keeps the shop test off lesson days and short days', () => {
    const states = [...week1Solid, learned(W2A, { status: 'confirming', confirmAfter: FAR }), mkState(W2B, { status: 'ready' })];
    expect(buildTodayPlan(input({ states })).items.some((i) => i.kind === 'shop')).toBe(false);
    const short = buildTodayPlan(input({ states: [...week1Solid, learned(W2A, { status: 'confirming', confirmAfter: FAR }), learned(W2B)], mode: 'short' }));
    expect(short.items.some((i) => i.kind === 'shop')).toBe(false);
  });
});
