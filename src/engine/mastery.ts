/* STUB — owned by the Engine workstream. Signatures are the contract; replace the bodies. */
import type {
  AttemptRecord, LocalDate, MasteryEvent, MistakeState, SkillDef, SkillId, SkillState, SkillStatus, Timestamp,
} from '../types';

/** A fresh state for a skill. */
export function defaultSkillState(id: SkillId, status: SkillStatus, now: Timestamp): SkillState {
  return {
    skillId: id, status, lessonDone: false, soloStreak: 0, streakContexts: [], missStreak: 0,
    attempts: 0, soloCorrect: 0, hintedCorrect: 0, sawSolution: 0, reviewStage: 0, updatedAt: now,
  };
}

/** Solo = not guided, no hints, not a lesson walk-through, and not a retry of the same problem. */
export function isSolo(a: AttemptRecord): boolean {
  return !a.guided && a.hintRung === 0 && a.mode !== 'lesson' && !a.retry;
}

/** Apply one answer to a skill's state (mastery, streaks, reviews, step-back). Pure.
 *  `skill` (optional) lets the engine name the step-back target (its first prereq). */
export function recordAttempt(
  state: SkillState, a: AttemptRecord, today: LocalDate, skill?: SkillDef,
): { state: SkillState; events: MasteryEvent[] } {
  void a; void today; void skill;
  return { state, events: [] };
}

export function markLessonStarted(state: SkillState, now: Timestamp): SkillState {
  return { ...state, status: state.status === 'ready' ? 'learning' : state.status, updatedAt: now };
}

export function markLessonDone(state: SkillState, now: Timestamp): SkillState {
  return { ...state, lessonDone: true, status: state.status === 'ready' ? 'learning' : state.status, updatedAt: now };
}

/** Unlock skills whose prereqs are all confirming/solid. Returns only the states that changed. */
export function refreshUnlocks(states: SkillState[], skills: SkillDef[], now: Timestamp): { changed: SkillState[]; events: MasteryEvent[] } {
  void states; void skills; void now;
  return { changed: [], events: [] };
}

/** Update (or create) the mistake pattern for a wrong/almost answer. null if the attempt has no trackable tag. */
export function recordMistake(prev: MistakeState | undefined, a: AttemptRecord, today: LocalDate, now: Timestamp): MistakeState | null {
  void prev; void a; void today; void now;
  return null;
}

/** Result of a warm-up item aimed at a mistake pattern. */
export function recordMistakeReview(m: MistakeState, correct: boolean, today: LocalDate, now: Timestamp): { state: MistakeState; beaten: boolean } {
  void correct; void today; void now;
  return { state: m, beaten: false };
}

/** The prerequisite to refresh after two misses in a row (first prereq), or null. */
export function stepBackTarget(skill: SkillDef): SkillId | null {
  return skill.prereqs[0] ?? null;
}
