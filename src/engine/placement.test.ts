import { describe, expect, it } from 'vitest';
import type { PlacementProbe, PlacementRun, ProblemTemplate, SkillDef, SkillId, SkillState } from '../types';
import { content } from '../content';
import { defaultSkillState } from './mastery';
import {
  PLACEMENT_BUDGET_MS, PLACEMENT_MAX_PROBES, PROBE_MS_CAP, nextProbe, placementOutcome, placementProgress, placementStop,
  recordProbe, sanitizePlacementRun, skillVerdicts, startPlacement, type PlacementWorld, type ProbeSpec,
} from './placement';

const NOW = '2026-12-16T15:00:00.000Z';
const TODAY = '2026-12-16';

const skill = (name: string, week: number, prereqs: string[], extra: Partial<SkillDef> = {}): SkillDef => ({
  id: name as SkillId, week, plate: `Pl. ${name}`, title: `Skill ${name}`, summary: '', prereqs: prereqs as SkillId[], lessonId: `lesson.${name}`,
  templateIds: [`${name}.one`, `${name}.two`], engineerUse: '', estMinutes: 20, ...extra,
});
const template = (id: string, skillId: string): ProblemTemplate =>
  ({ id, skillId, contexts: ['robot', 'car', 'bike'], targets: [], generate: () => { throw new Error('not used'); } }) as unknown as ProblemTemplate;

// Build 1: a → b → c, a → d.  Build 2: e (needs c), f (needs d).  Build 3: g (needs nothing).
const SKILLS: SkillDef[] = [
  skill('a', 1, [], { placementTemplate: 'a.two' }),
  skill('b', 1, ['a']),
  skill('c', 1, ['b']),
  skill('d', 1, ['a']),
  skill('e', 2, ['c']),
  skill('f', 2, ['d']),
  skill('g', 3, []),
];
const TEMPLATES = SKILLS.flatMap((s) => s.templateIds.map((t) => template(t, s.id)));

const states = (over: Record<string, Partial<SkillState>> = {}): SkillState[] =>
  SKILLS.map((s, i) => ({ ...defaultSkillState(s.id, i === 0 ? 'ready' : 'locked', NOW), ...(over[s.id] ?? {}) }));
const world = (st = states()): PlacementWorld => ({ skills: SKILLS, states: st, templates: TEMPLATES });

/** Answer whatever comes next. */
function answer(run: PlacementRun, w: PlacementWorld, a: PlacementProbe['answer'], correct = true, ms = 30_000): { run: PlacementRun; spec: ProbeSpec } {
  const spec = nextProbe(run, w);
  if (!spec) throw new Error('run is over');
  return { run: recordProbe(run, { skillId: spec.skillId, templateId: spec.templateId, seed: spec.seed, context: spec.context, answer: a, correct, ms }), spec };
}

describe('placement: probing order and verdicts', () => {
  it('starts with the first skill, from its placement template, with a seed ≥ 10', () => {
    const spec = nextProbe(startPlacement(42, NOW), world());
    expect(spec).toMatchObject({ skillId: 'a', templateId: 'a.two', n: 1 });
    expect(spec!.seed).toBeGreaterThanOrEqual(10);
    expect(['robot', 'car', 'bike']).toContain(spec!.context);
  });

  it('one correct answer marked sure places a skill and moves on', () => {
    const w = world();
    const { run } = answer(startPlacement(42, NOW), w, 'sure');
    expect(skillVerdicts(run, SKILLS, w.states).get('a' as SkillId)).toBe('known');
    expect(nextProbe(run, w)?.skillId).toBe('b');
  });

  it('a guessed correct answer asks once more, from another template and setting', () => {
    const w = world();
    const first = answer(startPlacement(42, NOW), w, 'guess');
    expect(skillVerdicts(first.run, SKILLS, w.states).get('a' as SkillId)).toBe('open');
    const second = nextProbe(first.run, w)!;
    expect(second).toMatchObject({ skillId: 'a', n: 2, templateId: 'a.one' });
    expect(second.context).not.toBe(first.spec.context);

    const right = answer(first.run, w, 'guess').run;
    expect(skillVerdicts(right, SKILLS, w.states).get('a' as SkillId)).toBe('known');
    const wrong = answer(first.run, w, 'sure', false).run;
    expect(skillVerdicts(wrong, SKILLS, w.states).get('a' as SkillId)).toBe('unknown');
  });

  it('a skill with one template confirms a guess on the same template', () => {
    const one = SKILLS.map((s) => (s.id === ('a' as SkillId) ? { ...s, templateIds: ['a.one'], placementTemplate: undefined } : s));
    const w: PlacementWorld = { skills: one, states: states(), templates: TEMPLATES };
    const first = answer(startPlacement(7, NOW), w, 'guess');
    const second = nextProbe(first.run, w)!;
    expect(second).toMatchObject({ skillId: 'a', templateId: 'a.one', n: 2 });
    expect(second.seed).not.toBe(first.spec.seed);
  });

  it('a wrong answer or "not learned yet" skips every skill that needs it, directly or not', () => {
    const w = world();
    let run = answer(startPlacement(42, NOW), w, 'sure').run; // a known
    run = answer(run, w, 'not-learned', true).run; // b unknown ("correct" is ignored)
    const v = skillVerdicts(run, SKILLS, w.states);
    expect(v.get('b' as SkillId)).toBe('unknown');
    expect(run.probes[1].correct).toBe(false);
    expect(v.get('c' as SkillId)).toBe('skipped');
    expect(v.get('e' as SkillId)).toBe('skipped'); // through c
    expect(nextProbe(run, w)?.skillId).toBe('d'); // d only needs a
    run = answer(run, w, 'sure', false).run; // d wrong once: one more problem
    expect(skillVerdicts(run, SKILLS, w.states).get('d' as SkillId)).toBe('open');
    expect(nextProbe(run, w)).toMatchObject({ skillId: 'd', n: 2 });
    run = answer(run, w, 'sure', false).run; // d wrong twice
    expect(skillVerdicts(run, SKILLS, w.states).get('f' as SkillId)).toBe('skipped');
  });

  it('a miss gets one more problem: a sure right answer means it was a slip, anything else is not known', () => {
    const w = world();
    const missed = answer(startPlacement(42, NOW), w, 'sure', false).run;
    expect(skillVerdicts(missed, SKILLS, w.states).get('a' as SkillId)).toBe('open');
    const second = nextProbe(missed, w)!;
    expect(second).toMatchObject({ skillId: 'a', n: 2, templateId: 'a.one' });
    expect(skillVerdicts(answer(missed, w, 'sure').run, SKILLS, w.states).get('a' as SkillId)).toBe('known');
    expect(skillVerdicts(answer(missed, w, 'guess').run, SKILLS, w.states).get('a' as SkillId)).toBe('unknown');
    expect(skillVerdicts(answer(missed, w, 'sure', false).run, SKILLS, w.states).get('a' as SkillId)).toBe('unknown');
  });

  it('stops at the edge: a whole build unknown or skipped ends the run before later builds', () => {
    const w = world();
    const run = answer(startPlacement(42, NOW), w, 'not-learned').run;
    expect(placementStop(run, w)).toBe('frontier');
    expect(nextProbe(run, w)).toBeNull(); // g (build 3) is never probed
    expect(run.probes).toHaveLength(1);
  });

  it('finishes every earlier open skill before stopping at a dead build', () => {
    // b unknown kills c and e (and so all of build 2 once f is decided), but d still gets its probe.
    const w = world();
    let run = answer(startPlacement(42, NOW), w, 'sure').run;
    run = answer(run, w, 'sure', false).run;
    run = answer(run, w, 'sure', false).run; // b missed twice: unknown
    expect(nextProbe(run, w)?.skillId).toBe('d');
    run = answer(run, w, 'sure').run; // d known → f open
    expect(nextProbe(run, w)?.skillId).toBe('f');
    run = answer(run, w, 'not-learned').run; // build 2: e skipped, f unknown
    expect(placementStop(run, w)).toBe('frontier');
  });

  it('probes everything and ends "complete" when everything is known', () => {
    const w = world();
    let run = startPlacement(42, NOW);
    while (nextProbe(run, w)) run = answer(run, w, 'sure').run;
    expect(run.probes.map((p) => p.skillId)).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g']);
    expect(placementStop(run, w)).toBe('complete');
  });

  it('respects the time and problem budget', () => {
    const w = world();
    let run = answer(startPlacement(42, NOW), w, 'sure', true, 60 * 60_000).run;
    expect(run.elapsedMs).toBe(PROBE_MS_CAP); // a tab left open counts as one capped problem
    run = { ...run, elapsedMs: PLACEMENT_BUDGET_MS };
    expect(placementStop(run, w)).toBe('time');
    expect(nextProbe(run, w)).toBeNull();
    const many = { ...startPlacement(42, NOW), probes: Array.from({ length: PLACEMENT_MAX_PROBES }, () => run.probes[0]) };
    expect(placementStop(many, w)).toBe('probes');
  });

  it('never probes a skill that is already confirming or solid from practice', () => {
    const w = world(states({ a: { status: 'solid', lessonDone: true }, b: { status: 'confirming', lessonDone: true, confirmAfter: TODAY } }));
    const run = startPlacement(42, NOW);
    expect(nextProbe(run, w)?.skillId).toBe('c');
    const v = skillVerdicts(run, SKILLS, w.states);
    expect(v.get('a' as SkillId)).toBe('already');
    expect(v.get('b' as SkillId)).toBe('already');
  });

  it('is deterministic from the seed and resumes from saved JSON', () => {
    const w = world();
    let run = startPlacement(9001, NOW);
    run = answer(run, w, 'guess').run;
    run = answer(run, w, 'sure').run;
    const saved = JSON.parse(JSON.stringify(run)) as unknown;
    const resumed = sanitizePlacementRun(saved)!;
    expect(resumed).toEqual(run);
    expect(nextProbe(resumed, w)).toEqual(nextProbe(run, w));
    // Same seed, same problems; another seed, other problems.
    expect(nextProbe(startPlacement(9001, NOW), w)).toEqual(nextProbe(startPlacement(9001, NOW), w));
    expect(nextProbe(startPlacement(9002, NOW), w)?.seed).not.toBe(nextProbe(startPlacement(9001, NOW), w)?.seed);
  });

  it('rejects damaged saved runs and cleans damaged probes', () => {
    expect(sanitizePlacementRun(null)).toBeNull();
    expect(sanitizePlacementRun({ version: 2, seed: 1, startedAt: NOW, probes: [] })).toBeNull();
    expect(sanitizePlacementRun({ version: 1, seed: 1, startedAt: NOW })).toBeNull();
    const run = sanitizePlacementRun({
      version: 1, seed: 1, startedAt: NOW, elapsedMs: -5,
      probes: [{ skillId: 'a', templateId: 'a.one', seed: 11, context: 'car', answer: 'maybe', correct: true, ms: 1 },
        { skillId: 'a', templateId: 'a.one', seed: 11, context: 'car', answer: 'not-learned', correct: true, ms: 'x' }],
    })!;
    expect(run.elapsedMs).toBe(0);
    expect(run.probes).toEqual([{ skillId: 'a', templateId: 'a.one', seed: 11, context: 'car', answer: 'not-learned', correct: false, ms: 0 }]);
  });

  it('reports progress from 0 to 1 that only moves forward (coverage or time, never a score)', () => {
    const w = world();
    let run = startPlacement(42, NOW);
    let last = placementProgress(run, w);
    expect(last).toBe(0);
    let i = 0;
    while (nextProbe(run, w)) {
      run = answer(run, w, i++ % 3 === 2 ? 'guess' : 'sure', true, 20_000).run;
      const p = placementProgress(run, w);
      expect(p).toBeGreaterThanOrEqual(last);
      last = p;
    }
    expect(last).toBe(1);
    expect(placementProgress(startPlacement(1, NOW), w, 60_000)).toBeCloseTo(60_000 / PLACEMENT_BUDGET_MS);
  });
});

describe('placement: outcome', () => {
  const ran = (answers: [string, PlacementProbe['answer'], boolean][]): PlacementRun =>
    answers.reduce(
      (run, [id, a, correct]) => recordProbe(run, { skillId: id as SkillId, templateId: `${id}.one`, seed: 11, context: 'robot', answer: a, correct, ms: 1000 }),
      startPlacement(1, NOW),
    );

  it('known skills become confirming with the lesson done, back tomorrow; refreshUnlocks opens the next ones', () => {
    const st = states();
    const out = placementOutcome(ran([['a', 'sure', true], ['b', 'guess', true], ['b', 'sure', true], ['c', 'not-learned', false]]), SKILLS, st, TODAY, NOW);
    expect(out.placed).toEqual(['a', 'b']);
    const by = new Map(out.changed.map((s) => [s.skillId, s]));
    expect(by.get('a' as SkillId)).toMatchObject({ status: 'confirming', lessonDone: true, placedOn: TODAY, confirmAfter: '2026-12-17', nextReview: '2026-12-17', fade: 0 });
    expect(by.get('b' as SkillId)?.status).toBe('confirming');
    expect(by.get('c' as SkillId)?.status).toBe('ready'); // unlocked by b, not placed: c starts with its lesson
    expect(by.get('d' as SkillId)?.status).toBe('ready');
    expect(by.get('a' as SkillId)?.attempts).toBe(0); // placement never counts as practice
    expect(out.next).toBe('c');
    expect(out.changed.map((s) => s.skillId)).toEqual(['a', 'b', 'c', 'd', 'g']); // course order (g has no prereqs)
  });

  it('never downgrades: settled skills are untouched, unknown skills are unchanged', () => {
    const st = states({
      a: { status: 'solid', lessonDone: true, solidOn: '2026-12-01', reviewStage: 2, nextReview: '2026-12-20' },
      b: { status: 'learning', lessonDone: true, soloStreak: 2, streakContexts: ['car'], attempts: 7 },
      c: { status: 'ready' },
    });
    // Even a run that claims a is known (made before a turned solid elsewhere) leaves a alone.
    const out = placementOutcome(ran([['a', 'sure', true], ['b', 'sure', true], ['c', 'sure', false]]), SKILLS, st, TODAY, NOW);
    expect(out.placed).toEqual(['b']);
    const by = new Map(out.changed.map((s) => [s.skillId, s]));
    expect(by.has('a' as SkillId)).toBe(false);
    expect(by.has('c' as SkillId)).toBe(false);
    expect(by.get('b' as SkillId)).toMatchObject({ status: 'confirming', soloStreak: 2, attempts: 7, lessonDone: true });
    expect(out.next).toBe('c');
  });

  it('an empty run changes nothing but stale unlocks', () => {
    const out = placementOutcome(startPlacement(1, NOW), SKILLS, states(), TODAY, NOW);
    expect(out.placed).toEqual([]);
    expect(out.changed.map((s) => s.skillId)).toEqual(['g']); // g has no prereqs: refreshUnlocks opens it
    expect(out.next).toBe('a');
  });
});

describe('placement: the real course', () => {
  const realWorld = (): PlacementWorld => ({
    skills: content.skills,
    states: content.skills.map((s, i) => defaultSkillState(s.id, i === 0 ? 'ready' : 'locked', NOW)),
    templates: content.templates,
  });

  it('can probe and place every skill, generating each problem, within the budget', () => {
    const w = realWorld();
    let run = startPlacement(123, NOW);
    const seen: SkillId[] = [];
    for (let spec = nextProbe(run, w); spec; spec = nextProbe(run, w)) {
      const problem = content.template(spec.templateId).generate(spec.seed, spec.context);
      expect(problem.skillId).toBe(spec.skillId);
      seen.push(spec.skillId);
      run = recordProbe(run, { ...spec, answer: 'sure', correct: true, ms: 40_000 });
    }
    expect(run.probes.length).toBeLessThanOrEqual(PLACEMENT_MAX_PROBES);
    const out = placementOutcome(run, w.skills, w.states, TODAY, NOW);
    expect(out.placed).toEqual(seen.slice(0, out.placed.length));
    expect(out.placed.length).toBeGreaterThanOrEqual(Math.min(content.skills.length, PLACEMENT_MAX_PROBES));
  });

  it('one "not learned yet" on the first skill ends the run', () => {
    const w = realWorld();
    const spec = nextProbe(startPlacement(5, NOW), w)!;
    expect(spec.skillId).toBe(content.skills[0].id);
    const run = recordProbe(startPlacement(5, NOW), { ...spec, answer: 'not-learned', correct: false, ms: 5000 });
    expect(nextProbe(run, w)).toBeNull();
  });
});
