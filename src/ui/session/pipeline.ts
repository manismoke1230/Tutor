/* The attempt pipeline: every submitted answer (first or retry) becomes one
 * AttemptRecord and flows through the engine in this order:
 *   logAttempt → recordAttempt → putSkill
 *   → (warm-up mistake item, first answer) recordMistakeReview → putMistake
 *   → recordMistake → putMistake
 *   → unlock pass (refreshUnlocks over all skills → putSkill changed).
 * Unparseable input never reaches this file. */
import type {
  AttemptMode, AttemptRecord, HintRung, MasteryEvent, MistakeTag, ProblemInstance, ReviewItem, SkillId, SkillState,
} from '../../types';
import { isSolo, recordAttempt, recordHintOpened, recordMistake, recordMistakeReview, refreshUnlocks } from '../../engine/mastery';
import type { SessionEnv } from './env';

export interface AttemptInput {
  problem: Pick<ProblemInstance, 'skillId' | 'templateId' | 'seed' | 'context'>;
  mode: AttemptMode;
  guided: boolean;
  /** An earlier answer to this same problem was wrong or almost. */
  retry: boolean;
  raw: string;
  correct: boolean;
  almost?: boolean;
  tag?: MistakeTag;
  /** Highest hint rung opened before this answer. */
  hintRung: HintRung;
  /** The confidence tap before the verdict: 'sure' / 'guess', or null when it wasn't asked. */
  confidence?: 'sure' | 'guess' | null;
  /** Problem shown → submit. */
  ms: number;
  /** The warm-up item this problem answers, if any. */
  review?: ReviewItem;
  /** The first answer to this problem (a mistake review counts only the first). */
  first: boolean;
}

export interface AttemptOutcome {
  attempt: AttemptRecord;
  /** The skill's state after this answer. */
  state: SkillState;
  /** Mastery events from recordAttempt, then 'unlocked' events from the unlock pass. */
  events: MasteryEvent[];
  /** Skills unlocked by this answer, in teaching order. */
  unlocked: SkillId[];
  /** The mistake pattern this answer beat (warm-up mistake items). */
  beaten?: MistakeTag;
}

export function buildAttempt(env: SessionEnv, input: AttemptInput): AttemptRecord {
  const a: AttemptRecord = {
    at: env.nowISO(),
    skillId: input.problem.skillId,
    templateId: input.problem.templateId,
    seed: input.problem.seed,
    context: input.problem.context,
    mode: input.mode,
    guided: input.guided,
    retry: input.retry,
    raw: input.raw,
    correct: input.correct,
    hintRung: input.hintRung,
    confidence: input.confidence ?? null,
    ms: Math.max(0, Math.round(input.ms)),
  };
  if (input.almost) a.almost = true;
  if (input.tag) a.tag = input.tag;
  return a;
}

/** Log one answer and apply it to skills and mistakes. Never throws on engine errors. */
export function commitAttempt(env: SessionEnv, input: AttemptInput): AttemptOutcome {
  const { store } = env.ctx;
  const a = buildAttempt(env, input);
  const today = env.today();
  const now = a.at;

  store.logAttempt(a);

  let state = store.getSkill(a.skillId);
  const events: MasteryEvent[] = [];
  try {
    const r = recordAttempt(state, a, today, env.skill(a.skillId));
    state = r.state;
    events.push(...r.events);
  } catch (err) {
    console.warn('[session] recordAttempt failed', err);
  }
  store.putSkill(state);

  let beaten: MistakeTag | undefined;
  const review = input.review;
  // A right answer marked "guessed" proves nothing either way: the pattern stays as it was.
  const guessed = a.correct && a.confidence === 'guess';
  if (review && review.reason === 'mistake' && review.tag && input.first && !guessed) {
    const m = store.getMistakes().find((x) => x.tag === review.tag);
    if (m) {
      try {
        // Like a skill review, only a solo answer passes: a hint (or the full solution, then
        // copying it) must not count toward beating the pattern.
        const r = recordMistakeReview(m, a.correct && isSolo(a), today, now);
        store.putMistake(r.state);
        if (r.beaten) beaten = m.tag;
      } catch (err) {
        console.warn('[session] recordMistakeReview failed', err);
      }
    }
  }

  try {
    const prev = a.tag ? store.getMistakes().find((x) => x.tag === a.tag) : undefined;
    const m = recordMistake(prev, a, today, now);
    if (m) store.putMistake(m);
  } catch (err) {
    console.warn('[session] recordMistake failed', err);
  }

  const unlock = unlockPass(env);
  events.push(...unlock.events);
  return { attempt: a, state, events, unlocked: unlock.unlocked, beaten };
}

/** The first hint on a problem, before any answer: the solo streak ends now (answered or not). */
export function commitHintOpened(env: SessionEnv, skillId: SkillId): void {
  const { store } = env.ctx;
  try {
    const prev = store.getSkill(skillId);
    const next = recordHintOpened(prev, env.nowISO());
    if (next !== prev) store.putSkill(next);
  } catch (err) {
    console.warn('[session] recordHintOpened failed', err);
  }
}

/** refreshUnlocks over every skill; stores the changed states. */
export function unlockPass(env: SessionEnv): { events: MasteryEvent[]; unlocked: SkillId[] } {
  const skills = env.content.skills;
  if (!skills.length) return { events: [], unlocked: [] };
  const { store } = env.ctx;
  try {
    const { changed, events } = refreshUnlocks(
      skills.map((s) => store.getSkill(s.id)),
      skills,
      env.nowISO(),
    );
    for (const s of changed) store.putSkill(s);
    const unlocked = events.flatMap((e) => (e.kind === 'unlocked' ? [e.skillId] : []));
    return { events, unlocked };
  } catch (err) {
    console.warn('[session] refreshUnlocks failed', err);
    return { events: [], unlocked: [] };
  }
}
