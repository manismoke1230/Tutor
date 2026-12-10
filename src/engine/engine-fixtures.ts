/* Test fixtures for the engine tests. Never imported by the app.
 *
 * SKILLS mirror docs/SPEC.md §4: the same six ids, titles and prereqs.
 * TEMPLATES are fakes: real ids, skill, contexts and targets, with a dummy
 * generate(). Contexts and targets are chosen here (not taken from the real
 * generators) so every expectation in the tests can be worked out by hand. */
import type {
  AttemptRecord, ContextId, DayLog, LocalDate, Meta, MistakeState, MistakeTag, ProblemInstance, ProblemTemplate,
  SessionRecord, SkillDef, SkillId, SkillState, Timestamp,
} from '../types';

export const FOT: SkillId = 'w1.fraction-of-turn';
export const SIMP: SkillId = 'w1.simplify';
export const RATIO: SkillId = 'w1.ratio';
export const MULT: SkillId = 'w1.multiply-fraction';
export const SPEED: SkillId = 'w1.gear-speed';
export const BACK: SkillId = 'w1.work-backward';

/** Thursday. Every test date is relative to this one. */
export const TODAY: LocalDate = '2026-12-10';

function skillDef(id: SkillId, plate: number, title: string, prereqs: SkillId[], templateIds: string[]): SkillDef {
  return {
    id, week: 1, plate: `Pl. 0${plate}`, title, summary: `Fixture summary for ${title}.`, prereqs,
    lessonId: `lesson.${id}`, templateIds, engineerUse: 'Fixture engineer use.', estMinutes: 30,
  };
}

/** Teaching order, as in SPEC §4. */
export const SKILLS: SkillDef[] = [
  skillDef(FOT, 1, 'Fractions as parts of a turn', [], ['w1.fot.teeth', 'w1.fot.degrees']),
  skillDef(SIMP, 2, 'Simplifying fractions', [FOT], ['w1.simp.fraction', 'w1.simp.teeth']),
  skillDef(RATIO, 3, 'Gear ratios as ratios', [SIMP], ['w1.ratio.gear-ratio', 'w1.ratio.turns']),
  skillDef(MULT, 4, 'Multiplying by a fraction', [SIMP], ['w1.mult.rpm', 'w1.mult.teeth']),
  skillDef(SPEED, 5, 'Gear ratios: how fast the wheel spins', [RATIO, MULT], ['w1.speed.slow-down', 'w1.speed.speed-up']),
  skillDef(BACK, 6, 'Working backward from a target speed', [SPEED], ['w1.back.teeth-for-ratio', 'w1.back.input-speed']),
];

export function skillById(id: SkillId): SkillDef {
  const s = SKILLS.find((x) => x.id === id);
  if (!s) throw new Error(`fixture skill ${id} missing`);
  return s;
}

export function fakeTemplate(id: string, skillId: SkillId, contexts: ContextId[], targets: MistakeTag[]): ProblemTemplate {
  return {
    id, skillId, contexts, targets,
    generate(seed: number, context?: ContextId): ProblemInstance {
      const ctx = context ?? contexts[0] ?? 'robot';
      return {
        id: `${id}:${seed}:${ctx}`, templateId: id, skillId, seed, context: ctx,
        prompt: 'Fixture problem.', answer: { kind: 'number', value: 1 }, steps: [],
        hints: { bigIdea: { text: 'Big idea.' }, firstStep: 'First step.', similar: { prompt: 'Similar.', steps: [], answer: '1' } },
        solution: [], diagnose: () => ({ correct: false, feedback: '' }),
      };
    },
  };
}

/** Grouped by skill in teaching order, like the real registry.
 *  Who targets 'flipped-ratio': ratio.turns, speed.slow-down, speed.speed-up, back.teeth-for-ratio, back.input-speed.
 *  Who targets 'not-simplified': simp.fraction, simp.teeth, ratio.gear-ratio. */
export const TEMPLATES: ProblemTemplate[] = [
  fakeTemplate('w1.fot.teeth', FOT, ['robot', 'lego', 'bike'], ['flipped-fraction', 'one-part-only']),
  fakeTemplate('w1.fot.degrees', FOT, ['car', 'robot'], ['flipped-fraction', 'arithmetic']),
  fakeTemplate('w1.simp.fraction', SIMP, ['robot', 'printer'], ['not-simplified', 'partly-simplified']),
  fakeTemplate('w1.simp.teeth', SIMP, ['lego', 'bike'], ['not-simplified', 'partly-simplified', 'arithmetic']),
  fakeTemplate('w1.ratio.gear-ratio', RATIO, ['robot', 'car'], ['ratio-order', 'not-simplified']),
  fakeTemplate('w1.ratio.turns', RATIO, ['bike', 'drill'], ['ratio-order', 'flipped-ratio']),
  fakeTemplate('w1.mult.rpm', MULT, ['robot', 'engine'], ['multiplied-denominator', 'numerator-only']),
  fakeTemplate('w1.mult.teeth', MULT, ['lego', 'printer'], ['multiplied-denominator', 'numerator-only', 'arithmetic']),
  fakeTemplate('w1.speed.slow-down', SPEED, ['robot', 'car'], ['flipped-ratio', 'used-one-count', 'arithmetic']),
  fakeTemplate('w1.speed.speed-up', SPEED, ['drill', 'bike'], ['flipped-ratio', 'used-one-count']),
  fakeTemplate('w1.back.teeth-for-ratio', BACK, ['arm', 'robot'], ['flipped-ratio', 'arithmetic']),
  fakeTemplate('w1.back.input-speed', BACK, ['engine', 'car'], ['flipped-ratio', 'added-instead']),
];

/** A wall-clock time on a LocalDate, in the viewer's own time zone. */
export function localTime(date: LocalDate, hh = 9, mm = 0, ss = 0): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d, hh, mm, ss);
}

/** ISO timestamp for a local wall-clock time. */
export function iso(date: LocalDate, hh = 9, mm = 0, ss = 0): Timestamp {
  return localTime(date, hh, mm, ss).toISOString();
}

export function mkState(id: SkillId, patch: Partial<SkillState> = {}): SkillState {
  return {
    skillId: id, status: 'learning', lessonDone: false, soloStreak: 0, streakContexts: [], missStreak: 0,
    attempts: 0, soloCorrect: 0, hintedCorrect: 0, sawSolution: 0, reviewStage: 0, updatedAt: iso(TODAY, 8),
    ...patch,
  };
}

/** Defaults: a solo, correct, first answer in practice mode on Simplifying fractions. */
export function mkAttempt(patch: Partial<AttemptRecord> = {}): AttemptRecord {
  return {
    at: iso(TODAY, 10), skillId: SIMP, templateId: 'w1.simp.fraction', seed: 12, context: 'robot',
    mode: 'practice', guided: false, raw: '3/4', correct: true, hintRung: 0, confidence: null, ms: 20_000,
    ...patch,
  };
}

export function mkMistake(tag: MistakeTag, patch: Partial<MistakeState> = {}): MistakeState {
  return {
    tag, count: 1, firstSeen: '2026-12-01', lastSeen: '2026-12-01', lastSkillId: SIMP, lastTemplateId: 'w1.simp.fraction',
    beatStreak: 0, beatDays: [], reviewStage: 0, nextReview: '2026-12-02', status: 'active', updatedAt: iso('2026-12-01', 10),
    ...patch,
  };
}

export function mkMeta(patch: Partial<Meta> = {}): Meta {
  return {
    version: 1, firstVisit: '2026-11-01', lastVisit: TODAY, prevVisit: '2026-12-09', visitsToday: 1,
    settings: { voice: true, voiceName: 'glassy', motion: 'system' }, knownSkills: [], updatedAt: iso(TODAY, 8),
    ...patch,
  };
}

export function mkSession(date: LocalDate, hh = 9): SessionRecord {
  return { startedAt: iso(date, hh), endedAt: iso(date, hh, 40), kind: 'normal', minutes: 40 };
}

export function mkDay(date: LocalDate, attempts: AttemptRecord[] = [], sessions: SessionRecord[] = []): DayLog {
  return { date, sessions, attempts, updatedAt: iso(date, 23) };
}

/** Freezes a value deeply so any mutation by the code under test throws (ES modules are strict). */
export function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value as Record<string, unknown>)) deepFreeze(v);
  }
  return value;
}
