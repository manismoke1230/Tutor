/* Mastery rules (docs/SPEC.md §5): solo streaks, confirming → solid, spaced
 * reviews, step-back offers, unlocks and mistake patterns.
 * Everything here is pure: same input, same output, and inputs are never mutated. */
import type {
  AttemptRecord, LocalDate, MasteryEvent, MistakeState, SkillDef, SkillId, SkillState, SkillStatus, Timestamp,
} from '../types';
import { MASTERY_CONTEXTS, MASTERY_STREAK, REVIEW_INTERVALS } from '../types';
import { addDays } from './dates';

/** Wrong first answers in a row that trigger the step-back offer. */
export const STEP_BACK_MISSES = 2;
/** Correct review answers in a row, over at least MISTAKE_BEAT_DAYS different days, that beat a mistake pattern. */
export const MISTAKE_BEAT_STREAK = 3;
export const MISTAKE_BEAT_DAYS = 2;

const LAST_STAGE = REVIEW_INTERVALS.length - 1;

type Outcome = { state: SkillState; events: MasteryEvent[] };

/** A fresh state for a skill. */
export function defaultSkillState(id: SkillId, status: SkillStatus, now: Timestamp): SkillState {
  return {
    skillId: id, status, lessonDone: false, soloStreak: 0, streakContexts: [], missStreak: 0,
    attempts: 0, soloCorrect: 0, hintedCorrect: 0, sawSolution: 0, reviewStage: 0, updatedAt: now,
  };
}

/** Solo = not guided, no hints, not a lesson walk-through, not a retry of the same problem, and
 *  not marked "guessed" on the confidence tap: a lucky guess is not something you can do alone. */
export function isSolo(a: AttemptRecord): boolean {
  return !a.guided && a.hintRung === 0 && a.mode !== 'lesson' && !a.retry && a.confidence !== 'guess';
}

/** A right first answer with no hint that still isn't solo: marked "guessed". It neither builds the
 *  streak nor breaks it (that would punish honesty), and a review it answers stays due. */
function isNeutralCorrect(a: AttemptRecord): boolean {
  return a.correct && !a.guided && a.hintRung === 0 && !a.retry && !isSolo(a);
}

/** Lesson walk-throughs, guided answers and retries are for learning: they never move mastery. */
function isLearningOnly(a: AttemptRecord): boolean {
  return a.mode === 'lesson' || a.guided || a.retry === true;
}

/** The date a review at `stage` falls due (stage clamped to the ladder). */
function reviewDate(today: LocalDate, stage: number): LocalDate {
  return addDays(today, REVIEW_INTERVALS[Math.min(Math.max(stage, 0), LAST_STAGE)]);
}

/** A copy without confirmAfter, so the key disappears instead of holding undefined. */
function withoutConfirmAfter(s: SkillState): SkillState {
  const out = { ...s };
  delete out.confirmAfter;
  return out;
}

/** Bookkeeping every answer gets, whatever kind it is. */
function countAttempt(s: SkillState, a: AttemptRecord, today: LocalDate): SkillState {
  const sawSolution = a.hintRung === 4;
  const solo = !sawSolution && a.correct && isSolo(a);
  const hinted = !sawSolution && a.correct && !solo;
  return {
    ...s,
    streakContexts: [...s.streakContexts],
    status: s.status === 'locked' || s.status === 'ready' ? 'learning' : s.status,
    attempts: s.attempts + 1,
    lastPracticed: today,
    sawSolution: s.sawSolution + (sawSolution ? 1 : 0),
    soloCorrect: s.soloCorrect + (solo ? 1 : 0),
    hintedCorrect: s.hintedCorrect + (hinted ? 1 : 0),
    updatedAt: a.at,
  };
}

/** A hint or a miss ends the solo streak; a confirming skill goes back to learning. Solid stays solid. */
function breakStreak(s: SkillState): SkillState {
  const reset: SkillState = { ...s, soloStreak: 0, streakContexts: [] };
  return s.status === 'confirming' ? { ...withoutConfirmAfter(reset), status: 'learning' } : reset;
}

/** A solid skill that slips during a review stays solid but starts the ladder again tomorrow. */
function failReviewIfDue(s: SkillState, a: AttemptRecord, today: LocalDate): Outcome {
  if (s.status !== 'solid' || a.mode !== 'review') return { state: s, events: [] };
  return { state: { ...s, reviewStage: 0, nextReview: addDays(today, 1) }, events: [{ kind: 'review-failed' }] };
}

function onSoloCorrect(s: SkillState, a: AttemptRecord, today: LocalDate): Outcome {
  const streakContexts = s.streakContexts.includes(a.context) ? s.streakContexts : [...s.streakContexts, a.context];
  const next: SkillState = { ...s, soloStreak: s.soloStreak + 1, streakContexts, missStreak: 0 };
  const events: MasteryEvent[] = [{ kind: 'streak', n: next.soloStreak }];

  if (s.status === 'learning' && next.soloStreak >= MASTERY_STREAK && streakContexts.length >= MASTERY_CONTEXTS) {
    events.push({ kind: 'confirming' });
    return { state: { ...next, status: 'confirming', confirmAfter: addDays(today, 1) }, events };
  }
  // A missing confirmAfter would otherwise leave the skill stuck in confirming forever.
  if (s.status === 'confirming' && (!s.confirmAfter || today >= s.confirmAfter)) {
    events.push({ kind: 'solid' });
    const solid: SkillState = { ...withoutConfirmAfter(next), status: 'solid', solidOn: today, reviewStage: 0, nextReview: reviewDate(today, 0) };
    return { state: solid, events };
  }
  if (s.status === 'solid' && a.mode === 'review') {
    const reviewStage = Math.min(s.reviewStage + 1, LAST_STAGE);
    const nextReview = reviewDate(today, reviewStage);
    events.push({ kind: 'review-passed', nextReview });
    return { state: { ...next, reviewStage, nextReview }, events };
  }
  return { state: next, events };
}

function onNeutralCorrect(s: SkillState): Outcome {
  return { state: { ...s, missStreak: 0 }, events: [] };
}

function onHintedCorrect(s: SkillState, a: AttemptRecord, today: LocalDate): Outcome {
  return failReviewIfDue(breakStreak({ ...s, missStreak: 0 }), a, today);
}

function onMiss(s: SkillState, a: AttemptRecord, today: LocalDate, skill?: SkillDef): Outcome {
  const failed = failReviewIfDue(breakStreak({ ...s, missStreak: s.missStreak + 1 }), a, today);
  if (failed.state.missStreak < STEP_BACK_MISSES) return failed;
  // `to` equal to the skill itself means "re-read this lesson" (a root skill has no prereq to step back to).
  const to = (skill && stepBackTarget(skill)) ?? a.skillId;
  return { state: { ...failed.state, missStreak: 0 }, events: [...failed.events, { kind: 'step-back', to }] };
}

/** Apply one answer to a skill's state (mastery, streaks, reviews, step-back). Pure.
 *  `skill` (optional) lets the engine name the step-back target (its first prereq). */
export function recordAttempt(
  state: SkillState, a: AttemptRecord, today: LocalDate, skill?: SkillDef,
): { state: SkillState; events: MasteryEvent[] } {
  const counted = countAttempt(state, a, today);
  if (isLearningOnly(a)) return { state: counted, events: [] };
  if (a.correct && isSolo(a)) return onSoloCorrect(counted, a, today);
  if (isNeutralCorrect(a)) return onNeutralCorrect(counted);
  if (a.correct) return onHintedCorrect(counted, a, today);
  return onMiss(counted, a, today, skill);
}

/** A hint opened before the first answer to a problem that counts (not a lesson, not guided):
 *  "any hint resets the streak", even when the problem is then left unanswered (the full
 *  solution, then a twin). Returns `state` itself when there is nothing to reset. */
export function recordHintOpened(state: SkillState, now: Timestamp): SkillState {
  if (state.soloStreak === 0 && state.streakContexts.length === 0 && state.status !== 'confirming') return state;
  return { ...breakStreak(state), updatedAt: now };
}

export function markLessonStarted(state: SkillState, now: Timestamp): SkillState {
  return { ...state, status: state.status === 'ready' ? 'learning' : state.status, updatedAt: now };
}

/** Faded worked examples: after the lesson, practice problems start with this many of their steps
 *  already worked out. Each clean finish shows one fewer, until the whole problem is the student's. */
export const FADE_START = 2;

export function markLessonDone(state: SkillState, now: Timestamp): SkillState {
  // A skill that already has practice behind it (or a placement) skips the faded start.
  const fresh = !state.lessonDone && state.attempts === 0 && state.status !== 'confirming' && state.status !== 'solid';
  return {
    ...state,
    lessonDone: true,
    status: state.status === 'ready' ? 'learning' : state.status,
    ...(fresh && state.fade === undefined ? { fade: FADE_START } : {}),
    updatedAt: now,
  };
}

/** After a faded problem: a clean finish (every step the student did right first time, no hints)
 *  hides one more step next time; anything else keeps the same start. */
export function recordFade(state: SkillState, cleared: boolean, now: Timestamp): SkillState {
  if (!state.fade || !cleared) return state;
  return { ...state, fade: state.fade - 1, updatedAt: now };
}

/** A prereq in one of these states opens the skills that depend on it. */
function opensDependents(status: SkillStatus): boolean {
  return status === 'confirming' || status === 'solid';
}

/** Unlock skills whose prereqs are all confirming/solid. Returns only the states that changed. */
export function refreshUnlocks(states: SkillState[], skills: SkillDef[], now: Timestamp): { changed: SkillState[]; events: MasteryEvent[] } {
  const byId = new Map<SkillId, SkillState>(states.map((s) => [s.skillId, s]));
  const statusOf = (id: SkillId): SkillStatus => byId.get(id)?.status ?? 'locked';
  const changed: SkillState[] = [];
  const events: MasteryEvent[] = [];
  for (const skill of skills) {
    const current = byId.get(skill.id) ?? defaultSkillState(skill.id, 'locked', now);
    if (current.status !== 'locked' || !skill.prereqs.every((p) => opensDependents(statusOf(p)))) continue;
    const unlocked: SkillState = { ...current, status: 'ready', updatedAt: now };
    byId.set(skill.id, unlocked);
    changed.push(unlocked);
    events.push({ kind: 'unlocked', skillId: skill.id });
  }
  return { changed, events };
}

/** Update (or create) the mistake pattern for a wrong/almost answer. null if the attempt has no trackable tag. */
export function recordMistake(prev: MistakeState | undefined, a: AttemptRecord, today: LocalDate, now: Timestamp): MistakeState | null {
  if ((a.correct && !a.almost) || a.retry || !a.tag || a.tag === 'unknown') return null;
  // A record for a different tag is a caller slip: start this pattern fresh rather than merge two.
  const same = prev?.tag === a.tag ? prev : undefined;
  return {
    tag: a.tag,
    count: (same?.count ?? 0) + 1,
    firstSeen: same?.firstSeen ?? today,
    lastSeen: today,
    lastSkillId: a.skillId,
    lastTemplateId: a.templateId,
    beatStreak: 0,
    beatDays: [],
    reviewStage: 0,
    nextReview: addDays(today, 1),
    status: 'active',
    updatedAt: now,
  };
}

/** Result of a warm-up item aimed at a mistake pattern.
 *  `beaten` is true only on the answer that beats the pattern (not again for one already beaten). */
export function recordMistakeReview(m: MistakeState, correct: boolean, today: LocalDate, now: Timestamp): { state: MistakeState; beaten: boolean } {
  if (!correct) {
    return {
      state: { ...m, beatStreak: 0, beatDays: [], reviewStage: 0, nextReview: addDays(today, 1), status: 'active', updatedAt: now },
      beaten: false,
    };
  }
  const beatStreak = m.beatStreak + 1;
  const beatDays = m.beatDays.includes(today) ? [...m.beatDays] : [...m.beatDays, today];
  if (beatStreak >= MISTAKE_BEAT_STREAK && beatDays.length >= MISTAKE_BEAT_DAYS) {
    return { state: { ...m, beatStreak, beatDays, status: 'beaten', updatedAt: now }, beaten: m.status !== 'beaten' };
  }
  const reviewStage = Math.min(m.reviewStage + 1, LAST_STAGE);
  return { state: { ...m, beatStreak, beatDays, reviewStage, nextReview: reviewDate(today, reviewStage), updatedAt: now }, beaten: false };
}

/** The prerequisite to refresh after two misses in a row (first prereq), or null. */
export function stepBackTarget(skill: SkillDef): SkillId | null {
  return skill.prereqs[0] ?? null;
}
