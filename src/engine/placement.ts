/* The placement check (upgrade item 1): a short adaptive diagnostic that
 * places the learner per skill, so skills already known start as review
 * instead of lessons. Pure and deterministic from the run's seed: the run is
 * plain JSON (Meta.placementRun), and everything else is derived from it.
 *
 * Rules
 * - Skills are probed in course (registry) order, one problem at a time, from
 *   `placementTemplate ?? templateIds[0]`.
 * - Known: one correct answer marked "sure"; or a correct answer marked
 *   "guessed" followed by a second correct answer; or a miss (a slip) followed
 *   by a correct answer marked "sure". The second problem comes from another
 *   template and setting when the skill has one.
 * - Not known: "I haven't learned this yet", two misses, or a miss followed by
 *   a guess (and a right guess followed by a miss). Every later
 *   skill that needs it (directly or through other skills) is skipped without
 *   a probe.
 * - Skills already confirming or solid from real practice are never probed
 *   and never changed ("already"): they count as known for their dependents.
 * - The run ends when nothing is left to probe, when a whole build is
 *   unknown or skipped (the edge of what the learner knows), or when the
 *   budget runs out (≈22 minutes of problem time, or 30 problems).
 */
import type {
  ContextId, LocalDate, PlacementProbe, PlacementRun, ProblemTemplate, SkillDef, SkillId, SkillState, Timestamp,
} from '../types';
import { addDays } from './dates';
import { defaultSkillState, refreshUnlocks } from './mastery';
import { createRng } from './rng';

/** Problem time the check aims for (the learner is told "about 20 minutes"). */
export const PLACEMENT_BUDGET_MS = 22 * 60_000;
/** Most problems one run shows. */
export const PLACEMENT_MAX_PROBES = 30;
/** One problem never counts for more than this toward the budget (a tab left open, a break). */
export const PROBE_MS_CAP = 3 * 60_000;
/** Probes kept in a saved run (anything past this is damage, not a real run). */
const SAVED_PROBES_MAX = 80;

/**
 * already  confirming or solid from real practice: not probed, never changed
 * known    placed: starts as review
 * unknown  a wrong answer or "I haven't learned this yet"
 * skipped  needs a skill that is unknown or skipped (or has nothing to probe with)
 * open     not decided yet
 */
export type PlacementVerdict = 'already' | 'known' | 'unknown' | 'skipped' | 'open';

/** Why a run is over: problem count, time, the edge of a build, or every skill decided. */
export type PlacementStop = 'probes' | 'time' | 'frontier' | 'complete';

/** The next problem to show. The view generates it with `template(templateId).generate(seed, context)`. */
export interface ProbeSpec {
  skillId: SkillId;
  templateId: string;
  seed: number;
  context: ContextId;
  /** 1 for a skill's first problem, 2 for the second one after a guess or a miss. */
  n: 1 | 2;
}

export interface PlacementWorld {
  /** Every skill in course order (content.skills). */
  skills: readonly SkillDef[];
  /** The learner's current state for each skill (store.getSkill for every skill). */
  states: readonly SkillState[];
  /** Every practice template (content.templates). */
  templates: readonly ProblemTemplate[];
}

export interface PlacementOutcome {
  /** States to put, in course order: placed skills plus anything refreshUnlocks opened. */
  changed: SkillState[];
  /** Skills placed by this run, in course order. */
  placed: SkillId[];
  /** Where learning continues: the first skill that is not confirming/solid afterwards (null: none). */
  next: SkillId | null;
}

/** A fresh run. `seed` from newSeed() (or anything ≥ 0). */
export function startPlacement(seed: number, now: Timestamp): PlacementRun {
  return { version: 1, seed: Math.abs(Math.trunc(seed)) || 1, startedAt: now, elapsedMs: 0, probes: [] };
}

/** The run with one more answered problem. Pure; the input is not mutated. */
export function recordProbe(run: PlacementRun, probe: PlacementProbe): PlacementRun {
  const ms = Math.max(0, Math.round(probe.ms));
  return {
    ...run,
    elapsedMs: run.elapsedMs + Math.min(ms, PROBE_MS_CAP),
    probes: [...run.probes, { ...probe, ms, correct: probe.answer === 'not-learned' ? false : probe.correct }],
  };
}

const settled = (st: SkillState | undefined): boolean => st?.status === 'confirming' || st?.status === 'solid';

function probeVerdict(probes: readonly PlacementProbe[]): PlacementVerdict {
  if (probes.length === 0) return 'open';
  if (probes.some((p) => p.answer === 'not-learned')) return 'unknown';
  const [a, b] = probes;
  // One problem decides only a sure, right answer. A guess or a miss gets one more problem.
  if (!b) return a.correct && a.answer === 'sure' ? 'known' : 'open';
  // After a miss, a sure right answer means it was a slip; anything else is not known yet.
  if (!a.correct) return b.correct && b.answer === 'sure' ? 'known' : 'unknown';
  // After a right guess, any right answer confirms it.
  return b.correct ? 'known' : 'unknown';
}

/** Every skill's verdict, derived from the run's probes and the learner's states. */
export function skillVerdicts(run: PlacementRun, skills: readonly SkillDef[], states: readonly SkillState[]): Map<SkillId, PlacementVerdict> {
  const stateOf = new Map(states.map((s) => [s.skillId, s]));
  const skillOf = new Map(skills.map((s) => [s.id, s]));
  const probesOf = new Map<SkillId, PlacementProbe[]>();
  for (const p of run.probes) probesOf.set(p.skillId, [...(probesOf.get(p.skillId) ?? []), p]);

  const out = new Map<SkillId, PlacementVerdict>();
  const visiting = new Set<SkillId>();
  const verdict = (id: SkillId): PlacementVerdict => {
    const memo = out.get(id);
    if (memo) return memo;
    const skill = skillOf.get(id);
    // A prereq outside the course never blocks anything; a cycle (a content slip) never loops.
    if (!skill) return 'already';
    if (visiting.has(id)) return 'skipped';
    visiting.add(id);
    let v: PlacementVerdict;
    if (settled(stateOf.get(id))) v = 'already';
    else if (skill.prereqs.some((p) => ['unknown', 'skipped'].includes(verdict(p)))) v = 'skipped';
    else if (skill.templateIds.length === 0) v = 'skipped';
    else v = probeVerdict(probesOf.get(id) ?? []);
    visiting.delete(id);
    out.set(id, v);
    return v;
  };
  for (const s of skills) verdict(s.id);
  return out;
}

/** Builds where every skill is unknown or skipped: past the edge of what the learner knows. */
function deadWeeks(skills: readonly SkillDef[], verdicts: Map<SkillId, PlacementVerdict>): number[] {
  const byWeek = new Map<number, PlacementVerdict[]>();
  for (const s of skills) byWeek.set(s.week, [...(byWeek.get(s.week) ?? []), verdicts.get(s.id) ?? 'open']);
  return [...byWeek].filter(([, vs]) => vs.every((v) => v === 'unknown' || v === 'skipped')).map(([w]) => w);
}

/** The first open skill whose prereqs are all known (or already settled), in course order. */
function nextOpenSkill(skills: readonly SkillDef[], verdicts: Map<SkillId, PlacementVerdict>, usable: (s: SkillDef) => boolean): SkillDef | null {
  const ok = (id: SkillId) => {
    const v = verdicts.get(id);
    return v === undefined || v === 'known' || v === 'already';
  };
  return skills.find((s) => verdicts.get(s.id) === 'open' && s.prereqs.every(ok) && usable(s)) ?? null;
}

/** Why the run is over, or null while there is more to probe. */
export function placementStop(run: PlacementRun, world: PlacementWorld): PlacementStop | null {
  if (run.probes.length >= PLACEMENT_MAX_PROBES) return 'probes';
  if (run.elapsedMs >= PLACEMENT_BUDGET_MS) return 'time';
  const verdicts = skillVerdicts(run, world.skills, world.states);
  const templates = new Set(world.templates.map((t) => t.id));
  const next = nextOpenSkill(world.skills, verdicts, (s) => s.templateIds.some((id) => templates.has(id)));
  const dead = deadWeeks(world.skills, verdicts);
  // Stop at the first build that is all unknown or skipped, once everything before it is decided.
  if (!next) return dead.length ? 'frontier' : 'complete';
  return dead.some((w) => w < next.week) ? 'frontier' : null;
}

/** Mix the run seed with the probe number (a different, stable stream per probe). */
function probeRng(run: PlacementRun, n: number) {
  return createRng((run.seed ^ Math.imul(n + 1, 0x9e3779b1)) >>> 0);
}

/** The next problem to show, or null when the run is over. Same run, same answer. */
export function nextProbe(run: PlacementRun, world: PlacementWorld): ProbeSpec | null {
  if (placementStop(run, world)) return null;
  const templateOf = new Map(world.templates.map((t) => [t.id, t]));
  const usable = (s: SkillDef) => s.templateIds.some((id) => templateOf.has(id));
  const verdicts = skillVerdicts(run, world.skills, world.states);
  const skill = nextOpenSkill(world.skills, verdicts, usable);
  if (!skill) return null;

  const earlier = run.probes.filter((p) => p.skillId === skill.id);
  const ids = skill.templateIds.filter((id) => templateOf.has(id));
  const preferred = skill.placementTemplate && templateOf.has(skill.placementTemplate) ? skill.placementTemplate : ids[0];
  const first = earlier[0];
  const templateId = first ? ids.find((id) => id !== first.templateId) ?? first.templateId : preferred;
  const template = templateOf.get(templateId) as ProblemTemplate;

  const rng = probeRng(run, run.probes.length);
  const seed = rng.int(10, 999_999_999);
  const fresh = template.contexts.filter((c) => !earlier.some((p) => p.context === c));
  const pool = fresh.length ? fresh : template.contexts;
  const context = pool.length ? rng.pick(pool) : (first?.context ?? 'robot');
  return { skillId: skill.id, templateId, seed, context, n: first ? 2 : 1 };
}

/** How far along the run is, 0–1: time used or skills covered, whichever is further. Never a score. */
export function placementProgress(run: PlacementRun, world: Pick<PlacementWorld, 'skills' | 'states'>, liveMs = 0): number {
  const verdicts = skillVerdicts(run, world.skills, world.states);
  const all = [...verdicts.values()].filter((v) => v !== 'already');
  const covered = all.length ? all.filter((v) => v !== 'open').length / all.length : 1;
  const time = (run.elapsedMs + Math.min(Math.max(liveMs, 0), PROBE_MS_CAP)) / PLACEMENT_BUDGET_MS;
  const probes = run.probes.length / PLACEMENT_MAX_PROBES;
  return Math.min(1, Math.max(covered, time, probes));
}

/**
 * What the run changes: each known skill becomes 'confirming' with its lesson done, placedOn today
 * and confirmAfter tomorrow, so the normal rule (one solo-correct answer on a later day) turns it
 * solid through ordinary reviews. Then refreshUnlocks opens what comes next. A skill that is
 * already confirming or solid is never touched, and an unknown skill is never changed at all.
 */
export function placementOutcome(
  run: PlacementRun, skills: readonly SkillDef[], states: readonly SkillState[], today: LocalDate, now: Timestamp,
): PlacementOutcome {
  const verdicts = skillVerdicts(run, skills, states);
  const stateOf = new Map(states.map((s) => [s.skillId, s]));
  const current = (id: SkillId) => stateOf.get(id) ?? defaultSkillState(id, 'locked', now);
  const tomorrow = addDays(today, 1);
  const changed = new Map<SkillId, SkillState>();
  const placed: SkillId[] = [];

  for (const s of skills) {
    if (verdicts.get(s.id) !== 'known') continue;
    const cur = current(s.id);
    if (settled(cur)) continue;
    changed.set(s.id, {
      ...cur,
      streakContexts: [...cur.streakContexts],
      status: 'confirming',
      lessonDone: true,
      placedOn: today,
      confirmAfter: tomorrow,
      nextReview: tomorrow,
      missStreak: 0,
      fade: cur.fade ?? 0,
      updatedAt: now,
    });
    placed.push(s.id);
  }

  const after = skills.map((s) => changed.get(s.id) ?? current(s.id));
  for (const u of refreshUnlocks(after, [...skills], now).changed) changed.set(u.skillId, u);

  const finalOf = (id: SkillId) => changed.get(id) ?? current(id);
  const next = skills.find((s) => {
    const st = finalOf(s.id).status;
    return st === 'ready' || st === 'learning';
  });
  return {
    changed: skills.filter((s) => changed.has(s.id)).map((s) => changed.get(s.id) as SkillState),
    placed,
    next: next?.id ?? null,
  };
}

/* ── Saved runs ─────────────────────────────────────────────────────────── */

const ANSWERS: readonly string[] = ['sure', 'guess', 'not-learned'];
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const isStr = (x: unknown): x is string => typeof x === 'string' && x.length > 0 && x.length <= 120;

function sanitizeProbe(x: unknown): PlacementProbe | null {
  if (!isObj(x) || !isStr(x.skillId) || !isStr(x.templateId) || !isNum(x.seed) || !isStr(x.context)) return null;
  if (!ANSWERS.includes(x.answer as string)) return null;
  const answer = x.answer as PlacementProbe['answer'];
  return {
    skillId: x.skillId as SkillId,
    templateId: x.templateId,
    seed: x.seed,
    context: x.context as ContextId,
    answer,
    correct: answer !== 'not-learned' && x.correct === true,
    ms: isNum(x.ms) && x.ms > 0 ? Math.round(x.ms) : 0,
  };
}

/** A clean copy of a saved run (from Meta or another device), or null if it isn't one. */
export function sanitizePlacementRun(x: unknown): PlacementRun | null {
  if (!isObj(x) || x.version !== 1 || !isNum(x.seed) || typeof x.startedAt !== 'string' || !Array.isArray(x.probes)) return null;
  const probes: PlacementProbe[] = [];
  for (const p of x.probes.slice(0, SAVED_PROBES_MAX)) {
    const clean = sanitizeProbe(p);
    if (clean) probes.push(clean);
  }
  return {
    version: 1,
    seed: x.seed,
    startedAt: x.startedAt,
    elapsedMs: isNum(x.elapsedMs) && x.elapsedMs > 0 ? Math.round(x.elapsedMs) : 0,
    probes,
  };
}
