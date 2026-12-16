import { describe, expect, it } from 'vitest';
import type { AttemptRecord, LocalDate, MasteryEvent, SkillDef, SkillState, SkillStatus } from '../types';
import {
  defaultSkillState, FADE_START, isSolo, markLessonDone, markLessonStarted, recordAttempt, recordFade, recordHintOpened, recordMistake,
  recordMistakeReview, refreshUnlocks, stepBackTarget,
} from './mastery';
import {
  BACK, deepFreeze, FOT, iso, mkAttempt, mkMistake, mkState, MULT, RATIO, SIMP, skillById, SKILLS, SPEED, TODAY,
} from './engine-fixtures';

const WED = '2026-12-09';
const THU = TODAY; // 2026-12-10
const FRI = '2026-12-11';
const SAT = '2026-12-12';
const NOW = iso(THU, 12);

type Step = { a: Partial<AttemptRecord>; on?: LocalDate };

/** Applies attempts in order (default day: Thursday); returns the final state and each step's events. */
function play(start: SkillState, steps: Step[], skill?: SkillDef): { state: SkillState; events: MasteryEvent[][] } {
  let state = start;
  const events: MasteryEvent[][] = [];
  for (const { a, on } of steps) {
    const r = recordAttempt(state, mkAttempt({ skillId: start.skillId, ...a }), on ?? THU, skill);
    state = r.state;
    events.push(r.events);
  }
  return { state, events };
}

const solo = (context: AttemptRecord['context'] = 'robot', mode: AttemptRecord['mode'] = 'practice'): Step['a'] =>
  ({ context, mode, correct: true, hintRung: 0, guided: false });
const wrong = (patch: Partial<AttemptRecord> = {}): Step['a'] => ({ correct: false, tag: 'arithmetic', ...patch });

describe('isSolo', () => {
  it('is true only for an unguided, hint-free, non-lesson first answer', () => {
    expect(isSolo(mkAttempt())).toBe(true);
    expect(isSolo(mkAttempt({ guided: true }))).toBe(false);
    expect(isSolo(mkAttempt({ hintRung: 1 }))).toBe(false);
    expect(isSolo(mkAttempt({ mode: 'lesson' }))).toBe(false);
    expect(isSolo(mkAttempt({ retry: true }))).toBe(false);
  });
});

describe('recordAttempt · bookkeeping', () => {
  it('counts every attempt, stamps lastPracticed and updatedAt, and leaves its input untouched', () => {
    const before = deepFreeze(mkState(SIMP, { attempts: 4, lastPracticed: '2026-12-01' }));
    const a = deepFreeze(mkAttempt({ at: iso(THU, 10, 30) }));
    const { state } = recordAttempt(before, a, THU);
    expect(state.attempts).toBe(5);
    expect(state.lastPracticed).toBe(THU);
    expect(state.updatedAt).toBe(a.at);
    expect(before.attempts).toBe(4);
  });

  it.each<SkillStatus>(['locked', 'ready'])('moves a %s skill to learning on any attempt, even a lesson walk-through', (status) => {
    const { state, events } = play(mkState(SIMP, { status }), [{ a: { mode: 'lesson', guided: true, correct: false } }]);
    expect(state.status).toBe('learning');
    expect(events[0]).toEqual([]);
  });

  it.each<[string, Partial<AttemptRecord>, [number, number, number]]>([
    // [label, attempt, [soloCorrect, hintedCorrect, sawSolution]]
    ['solo correct', {}, [1, 0, 0]],
    ['correct after hint 2', { hintRung: 2 }, [0, 1, 0]],
    ['correct with guided steps', { guided: true }, [0, 1, 0]],
    ['correct in a lesson', { mode: 'lesson' }, [0, 1, 0]],
    ['correct on a retry', { retry: true }, [0, 1, 0]],
    ['correct after seeing the solution', { hintRung: 4 }, [0, 0, 1]],
    ['wrong after seeing the solution', { hintRung: 4, correct: false }, [0, 0, 1]],
    ['wrong', { correct: false }, [0, 0, 0]],
    ['almost', { correct: false, almost: true }, [0, 0, 0]],
  ])('tallies the counters: %s', (_label, a, [soloCorrect, hintedCorrect, sawSolution]) => {
    const { state } = play(mkState(SIMP, { soloCorrect: 2, hintedCorrect: 3, sawSolution: 1 }), [{ a }]);
    expect([state.soloCorrect - 2, state.hintedCorrect - 3, state.sawSolution - 1]).toEqual([soloCorrect, hintedCorrect, sawSolution]);
  });
});

describe('recordAttempt · learning-only answers (lesson, guided, retry)', () => {
  const variants: [string, Partial<AttemptRecord>][] = [
    ['lesson, correct', { mode: 'lesson', correct: true }],
    ['lesson, wrong', { mode: 'lesson', correct: false, tag: 'flipped-ratio' }],
    ['guided, correct', { guided: true, correct: true }],
    ['guided, wrong', { guided: true, correct: false }],
    ['retry, correct, review mode', { retry: true, correct: true, mode: 'review' }],
    ['retry, wrong, review mode', { retry: true, correct: false, mode: 'review' }],
  ];
  const starts: SkillState[] = [
    mkState(SIMP, { status: 'learning', soloStreak: 2, streakContexts: ['robot', 'car'], missStreak: 1 }),
    mkState(SIMP, { status: 'confirming', confirmAfter: WED, soloStreak: 3, streakContexts: ['robot', 'car'], missStreak: 0 }),
    mkState(SIMP, { status: 'solid', solidOn: '2026-12-01', reviewStage: 2, nextReview: THU, soloStreak: 1, streakContexts: ['lego'], missStreak: 1 }),
  ];

  for (const start of starts) {
    it.each(variants)(`change nothing but the counters on a ${start.status} skill: %s`, (_label, a) => {
      const { state, events } = play(start, [{ a }]);
      expect(events[0]).toEqual([]);
      const keep = (s: SkillState) => ({
        status: s.status, soloStreak: s.soloStreak, streakContexts: s.streakContexts, missStreak: s.missStreak,
        confirmAfter: s.confirmAfter, solidOn: s.solidOn, reviewStage: s.reviewStage, nextReview: s.nextReview,
      });
      expect(keep(state)).toEqual(keep(start));
    });
  }
});

describe('recordAttempt · reaching confirming', () => {
  it('stays learning after three solo answers in one context; a fourth in a second context starts confirming', () => {
    const { state, events } = play(mkState(SIMP), [
      { a: solo('robot') }, { a: solo('robot') }, { a: solo('robot') }, { a: solo('car') },
    ]);
    expect(events).toEqual([
      [{ kind: 'streak', n: 1 }],
      [{ kind: 'streak', n: 2 }],
      [{ kind: 'streak', n: 3 }],
      [{ kind: 'streak', n: 4 }, { kind: 'confirming' }],
    ]);
    expect(state).toMatchObject({ status: 'confirming', confirmAfter: FRI, soloStreak: 4, streakContexts: ['robot', 'car'] });
  });

  it('starts confirming on the third solo answer when the streak already spans two contexts', () => {
    const two = play(mkState(SIMP), [{ a: solo('robot') }, { a: solo('car') }]);
    expect(two.state.status).toBe('learning');
    const three = play(two.state, [{ a: solo('robot') }]);
    expect(three.state).toMatchObject({ status: 'confirming', confirmAfter: FRI, soloStreak: 3, streakContexts: ['robot', 'car'] });
    expect(three.events[0]).toEqual([{ kind: 'streak', n: 3 }, { kind: 'confirming' }]);
  });

  it('starts the streak from a ready skill on its very first solo answer', () => {
    const { state, events } = play(mkState(SIMP, { status: 'ready' }), [{ a: solo('bike') }]);
    expect(state).toMatchObject({ status: 'learning', soloStreak: 1, streakContexts: ['bike'] });
    expect(events[0]).toEqual([{ kind: 'streak', n: 1 }]);
  });

  it.each<[string, Partial<AttemptRecord>]>([
    ['a hint', { hintRung: 1 }],
    ['the full solution', { hintRung: 4 }],
    ['a wrong answer', { correct: false }],
    ['an almost answer', { correct: false, almost: true }],
  ])('resets the streak and its contexts after %s', (_label, a) => {
    const { state, events } = play(mkState(SIMP), [{ a: solo('robot') }, { a: solo('car') }, { a }]);
    expect(state).toMatchObject({ status: 'learning', soloStreak: 0, streakContexts: [] });
    expect(events[2]).toEqual([]);
    // The next streak starts from scratch: confirming needs three more.
    const again = play(state, [{ a: solo('robot') }, { a: solo('car') }, { a: solo('robot') }]);
    expect(again.events.map((e) => e.some((x) => x.kind === 'confirming'))).toEqual([false, false, true]);
  });

  it('clears the miss count on a solo answer', () => {
    const { state } = play(mkState(SIMP, { missStreak: 1 }), [{ a: solo() }]);
    expect(state.missStreak).toBe(0);
  });
});

describe('recordAttempt · confirming to solid', () => {
  const confirming = mkState(SIMP, {
    status: 'confirming', confirmAfter: FRI, soloStreak: 3, streakContexts: ['robot', 'car'],
  });

  it('stays confirming on the same day, and turns solid on a later day', () => {
    const sameDay = play(confirming, [{ a: solo('lego') }]);
    expect(sameDay.state).toMatchObject({ status: 'confirming', confirmAfter: FRI, soloStreak: 4 });
    expect(sameDay.events[0]).toEqual([{ kind: 'streak', n: 4 }]);

    const nextDay = play(sameDay.state, [{ a: solo('robot', 'warmup'), on: FRI }]);
    expect(nextDay.events[0]).toEqual([{ kind: 'streak', n: 5 }, { kind: 'solid' }]);
    expect(nextDay.state).toMatchObject({ status: 'solid', solidOn: FRI, reviewStage: 0, nextReview: SAT });
    expect(nextDay.state.confirmAfter).toBeUndefined();
    expect('confirmAfter' in nextDay.state).toBe(false);
  });

  it.each<AttemptRecord['mode']>(['practice', 'warmup', 'check', 'twin', 'review'])('confirms in any mode (%s)', (mode) => {
    const { state } = play(confirming, [{ a: solo('robot', mode), on: SAT }]);
    expect(state).toMatchObject({ status: 'solid', solidOn: SAT, nextReview: '2026-12-13' });
  });

  it.each<[string, Partial<AttemptRecord>]>([
    ['a hinted answer', { hintRung: 2, correct: true }],
    ['a wrong answer', { correct: false }],
  ])('goes back to learning after %s, and clears confirmAfter', (_label, a) => {
    const { state, events } = play(confirming, [{ a, on: FRI }]);
    expect(state).toMatchObject({ status: 'learning', soloStreak: 0, streakContexts: [] });
    expect(state.confirmAfter).toBeUndefined();
    expect(events[0]).toEqual([]);
  });
});

describe('recordAttempt · spaced review', () => {
  const solid = mkState(SIMP, { status: 'solid', solidOn: THU, reviewStage: 0, nextReview: FRI, soloStreak: 5, streakContexts: ['robot', 'car'] });

  it('climbs 1 → 3 → 7 → 14 → 30 days on passed reviews, then stays at 30', () => {
    // Hand-computed: Fri Dec 11 +3 = Dec 14; +7 = Dec 21; +14 = Jan 4; +30 = Feb 3; +30 = Mar 5 (2027 is not a leap year).
    const days = [FRI, '2026-12-14', '2026-12-21', '2027-01-04', '2027-02-03'];
    const { state, events } = play(solid, days.map((on) => ({ a: solo('robot', 'review'), on })));
    expect(events.map((e) => e.find((x) => x.kind === 'review-passed'))).toEqual([
      { kind: 'review-passed', nextReview: '2026-12-14' },
      { kind: 'review-passed', nextReview: '2026-12-21' },
      { kind: 'review-passed', nextReview: '2027-01-04' },
      { kind: 'review-passed', nextReview: '2027-02-03' },
      { kind: 'review-passed', nextReview: '2027-03-05' },
    ]);
    expect(state).toMatchObject({ status: 'solid', reviewStage: 4, nextReview: '2027-03-05' });
  });

  it('reports the streak before the passed review', () => {
    const { events } = play(solid, [{ a: solo('car', 'review'), on: FRI }]);
    expect(events[0]).toEqual([{ kind: 'streak', n: 6 }, { kind: 'review-passed', nextReview: '2026-12-14' }]);
  });

  it.each<[string, Partial<AttemptRecord>, number]>([
    ['a hinted answer', { mode: 'review', hintRung: 1, correct: true }, 0],
    ['a wrong answer', { mode: 'review', correct: false }, 1],
  ])('fails the review on %s: still solid, back to stage 0, due tomorrow', (_label, a, misses) => {
    const climbed = { ...solid, reviewStage: 3, nextReview: '2026-12-20' };
    const { state, events } = play(climbed, [{ a, on: '2026-12-20' }]);
    expect(events[0]).toEqual([{ kind: 'review-failed' }]);
    expect(state).toMatchObject({ status: 'solid', reviewStage: 0, nextReview: '2026-12-21', soloStreak: 0, missStreak: misses });
  });

  it('leaves the schedule alone outside review mode', () => {
    const passed = play(solid, [{ a: solo('robot', 'practice'), on: FRI }]);
    expect(passed.events[0]).toEqual([{ kind: 'streak', n: 6 }]);
    expect(passed.state).toMatchObject({ status: 'solid', reviewStage: 0, nextReview: FRI });

    const missed = play({ ...solid, reviewStage: 2, nextReview: '2026-12-18' }, [{ a: wrong({ mode: 'check' }), on: FRI }]);
    expect(missed.events[0]).toEqual([]);
    expect(missed.state).toMatchObject({ status: 'solid', reviewStage: 2, nextReview: '2026-12-18', missStreak: 1 });
  });
});

describe('recordAttempt · the confidence tap ("sure" / "guessed")', () => {
  const guess = (context: AttemptRecord['context'] = 'robot', mode: AttemptRecord['mode'] = 'practice'): Step['a'] =>
    ({ ...solo(context, mode), confidence: 'guess' });

  it('a guessed answer is never solo; sure and unasked answers are', () => {
    expect(isSolo(mkAttempt({ confidence: 'guess' }))).toBe(false);
    expect(isSolo(mkAttempt({ confidence: 'sure' }))).toBe(true);
    expect(isSolo(mkAttempt({ confidence: null }))).toBe(true);
  });

  it('a right guess neither builds nor breaks the solo streak, and counts as a helped answer', () => {
    const start = mkState(SIMP, { status: 'learning', lessonDone: true, soloStreak: 2, streakContexts: ['robot', 'car'], missStreak: 1 });
    const { state, events } = play(start, [{ a: guess('lego') }]);
    expect(events[0]).toEqual([]);
    expect(state).toMatchObject({ status: 'learning', soloStreak: 2, streakContexts: ['robot', 'car'], missStreak: 0, soloCorrect: 0, hintedCorrect: 1 });
    // The streak carries on from where it was: one more sure answer reaches confirming.
    const next = play(state, [{ a: { ...solo('bike'), confidence: 'sure' } }]);
    expect(next.state.status).toBe('confirming');
  });

  it('three right guesses in a row never reach confirming', () => {
    const start = mkState(SIMP, { status: 'learning', lessonDone: true });
    const { state } = play(start, [{ a: guess('robot') }, { a: guess('car') }, { a: guess('lego') }]);
    expect(state).toMatchObject({ status: 'learning', soloStreak: 0, soloCorrect: 0, hintedCorrect: 3 });
  });

  it('a confirming skill stays confirming after a right guess on a later day (not solid yet)', () => {
    const confirming = mkState(SIMP, { status: 'confirming', confirmAfter: FRI, soloStreak: 3, streakContexts: ['robot', 'car'] });
    const { state, events } = play(confirming, [{ a: guess('robot', 'warmup'), on: SAT }]);
    expect(events[0]).toEqual([]);
    expect(state).toMatchObject({ status: 'confirming', confirmAfter: FRI, soloStreak: 3 });
  });

  it('a right guess on a review neither passes nor fails it: the review stays due', () => {
    const solid = mkState(SIMP, { status: 'solid', solidOn: THU, reviewStage: 2, nextReview: FRI, soloStreak: 5, streakContexts: ['robot', 'car'] });
    const { state, events } = play(solid, [{ a: guess('robot', 'review'), on: FRI }]);
    expect(events[0]).toEqual([]);
    expect(state).toMatchObject({ status: 'solid', reviewStage: 2, nextReview: FRI, soloStreak: 5 });
  });

  it('a wrong answer marked sure (or guessed) is still a miss', () => {
    const start = mkState(SIMP, { status: 'learning', lessonDone: true, soloStreak: 2, streakContexts: ['robot', 'car'] });
    for (const confidence of ['sure', 'guess'] as const) {
      const { state } = play(start, [{ a: wrong({ confidence }) }]);
      expect(state).toMatchObject({ soloStreak: 0, streakContexts: [], missStreak: 1 });
    }
  });
});

describe('recordAttempt · step back', () => {
  it('offers the first prereq after two wrong first answers in a row, then starts counting again', () => {
    const { state, events } = play(mkState(SIMP), [{ a: wrong() }, { a: wrong({ almost: true, tag: 'not-simplified' }) }], skillById(SIMP));
    expect(events).toEqual([[], [{ kind: 'step-back', to: FOT }]]);
    expect(state.missStreak).toBe(0);
    const third = play(state, [{ a: wrong() }], skillById(SIMP));
    expect(third.events[0]).toEqual([]);
    expect(third.state.missStreak).toBe(1);
  });

  it('points at the first of several prereqs', () => {
    const { events } = play(mkState(SPEED), [{ a: wrong() }, { a: wrong() }], skillById(SPEED));
    expect(events[1]).toEqual([{ kind: 'step-back', to: RATIO }]);
  });

  it('points at the skill itself when it has no prereqs (re-read the lesson)', () => {
    const { events } = play(mkState(FOT), [{ a: wrong() }, { a: wrong() }], skillById(FOT));
    expect(events[1]).toEqual([{ kind: 'step-back', to: FOT }]);
  });

  it('points at the attempted skill when no skill definition is given', () => {
    const { events } = play(mkState(MULT), [{ a: wrong() }, { a: wrong() }]);
    expect(events[1]).toEqual([{ kind: 'step-back', to: MULT }]);
  });

  it('ignores retries, lesson answers and guided answers in between', () => {
    const { state, events } = play(mkState(SIMP), [
      { a: wrong() },
      { a: wrong({ retry: true }) },
      { a: wrong({ mode: 'lesson' }) },
      { a: wrong({ guided: true }) },
    ], skillById(SIMP));
    expect(state.missStreak).toBe(1);
    expect(events.flat()).toEqual([]);
    const next = play(state, [{ a: wrong() }], skillById(SIMP));
    expect(next.events[0]).toEqual([{ kind: 'step-back', to: FOT }]);
  });

  it('starts over after any correct first answer, even a hinted one', () => {
    const { state, events } = play(mkState(SIMP), [{ a: wrong() }, { a: { correct: true, hintRung: 3 } }, { a: wrong() }], skillById(SIMP));
    expect(state.missStreak).toBe(1);
    expect(events.flat()).toEqual([]);
  });

  it('reports a failed review before the step back when both happen at once', () => {
    const solid = mkState(SIMP, { status: 'solid', solidOn: WED, reviewStage: 1, nextReview: THU, missStreak: 1 });
    const { state, events } = play(solid, [{ a: wrong({ mode: 'review' }) }], skillById(SIMP));
    expect(events[0]).toEqual([{ kind: 'review-failed' }, { kind: 'step-back', to: FOT }]);
    expect(state).toMatchObject({ status: 'solid', missStreak: 0 });
  });
});

describe('recordAttempt · never re-locks, never demotes solid', () => {
  const variants: Partial<AttemptRecord>[] = [
    solo(), solo('car', 'review'), wrong(), wrong({ mode: 'review' }), { hintRung: 2 }, { hintRung: 4, correct: false },
    { mode: 'lesson', correct: false }, { guided: true }, { retry: true, correct: false },
  ];
  const statuses: SkillStatus[] = ['locked', 'ready', 'learning', 'confirming', 'solid'];

  it('never returns locked, and a solid skill stays solid whatever happens', () => {
    for (const status of statuses) {
      for (const a of variants) {
        for (const missStreak of [0, 1]) {
          const start = mkState(SIMP, { status, missStreak, confirmAfter: status === 'confirming' ? FRI : undefined });
          const { state } = play(start, [{ a }], skillById(SIMP));
          expect(state.status).not.toBe('locked');
          if (status === 'solid') expect(state.status).toBe('solid');
        }
      }
    }
  });
});

describe('recordHintOpened', () => {
  it('ends the solo streak before any answer, so a twin after the full solution starts from zero', () => {
    const start = mkState(SPEED, { status: 'learning', soloStreak: 2, streakContexts: ['robot', 'car'] });
    expect(recordHintOpened(start, NOW)).toMatchObject({ status: 'learning', soloStreak: 0, streakContexts: [], updatedAt: NOW });
    const after = play(recordHintOpened(start, NOW), [{ a: { ...solo('bike', 'twin') } }]).state;
    expect(after).toMatchObject({ status: 'learning', soloStreak: 1 });
  });

  it('sends a confirming skill back to learning, keeps solid solid, and is a no-op with nothing to reset', () => {
    const confirming = mkState(SPEED, { status: 'confirming', soloStreak: 3, streakContexts: ['robot', 'car'], confirmAfter: FRI });
    const r = recordHintOpened(confirming, NOW);
    expect(r).toMatchObject({ status: 'learning', soloStreak: 0 });
    expect('confirmAfter' in r).toBe(false);
    expect(recordHintOpened(mkState(SPEED, { status: 'solid', soloStreak: 4, streakContexts: ['car'] }), NOW)).toMatchObject({ status: 'solid', soloStreak: 0 });
    const fresh = deepFreeze(mkState(SPEED, { status: 'learning' }));
    expect(recordHintOpened(fresh, NOW)).toBe(fresh);
  });
});

describe('markLessonStarted / markLessonDone', () => {
  it('moves a ready skill to learning and leaves other statuses alone', () => {
    expect(markLessonStarted(mkState(SIMP, { status: 'ready' }), NOW)).toMatchObject({ status: 'learning', lessonDone: false, updatedAt: NOW });
    expect(markLessonStarted(mkState(SIMP, { status: 'solid' }), NOW).status).toBe('solid');
  });

  it('marks the lesson done', () => {
    expect(markLessonDone(mkState(SIMP, { status: 'ready' }), NOW)).toMatchObject({ status: 'learning', lessonDone: true, updatedAt: NOW });
    expect(markLessonDone(mkState(SIMP, { status: 'confirming' }), NOW)).toMatchObject({ status: 'confirming', lessonDone: true });
  });
});

describe('refreshUnlocks', () => {
  const ids = (states: SkillState[]) => states.map((s) => s.skillId);

  it('treats missing states as locked, so only the skill without prereqs unlocks', () => {
    const { changed, events } = refreshUnlocks([], SKILLS, NOW);
    expect(ids(changed)).toEqual([FOT]);
    expect(changed[0]).toMatchObject({ status: 'ready', updatedAt: NOW, attempts: 0, lessonDone: false });
    expect(events).toEqual([{ kind: 'unlocked', skillId: FOT }]);
  });

  it.each<SkillStatus>(['confirming', 'solid'])('unlocks the next skill once its prereq is %s', (status) => {
    const { changed, events } = refreshUnlocks([mkState(FOT, { status })], SKILLS, NOW);
    expect(ids(changed)).toEqual([SIMP]);
    expect(events).toEqual([{ kind: 'unlocked', skillId: SIMP }]);
  });

  it.each<SkillStatus>(['ready', 'learning'])('keeps the next skill locked while its prereq is only %s', (status) => {
    expect(refreshUnlocks([mkState(FOT, { status })], SKILLS, NOW).changed).toEqual([]);
  });

  it('unlocks every skill a newly confirming prereq opens, in teaching order', () => {
    const states = [
      mkState(FOT, { status: 'solid' }), mkState(SIMP, { status: 'confirming' }),
      mkState(RATIO, { status: 'locked' }), mkState(MULT, { status: 'locked' }), mkState(SPEED, { status: 'locked' }), mkState(BACK, { status: 'locked' }),
    ];
    const { changed, events } = refreshUnlocks(states, SKILLS, NOW);
    expect(ids(changed)).toEqual([RATIO, MULT]);
    expect(events).toEqual([{ kind: 'unlocked', skillId: RATIO }, { kind: 'unlocked', skillId: MULT }]);
  });

  it('waits for every prereq: gear speed needs both ratios and multiplying', () => {
    const base = [mkState(FOT, { status: 'solid' }), mkState(SIMP, { status: 'solid' }), mkState(SPEED, { status: 'locked' })];
    const oneDone = refreshUnlocks([...base, mkState(RATIO, { status: 'solid' }), mkState(MULT, { status: 'learning' })], SKILLS, NOW);
    expect(ids(oneDone.changed)).toEqual([]);
    const bothDone = refreshUnlocks([...base, mkState(RATIO, { status: 'solid' }), mkState(MULT, { status: 'confirming' })], SKILLS, NOW);
    expect(ids(bothDone.changed)).toEqual([SPEED]);
  });

  it('does not chain through a skill it has just unlocked', () => {
    // FOT unlocks to 'ready', which is not enough for SIMP.
    expect(ids(refreshUnlocks([mkState(FOT, { status: 'locked' })], SKILLS, NOW).changed)).toEqual([FOT]);
  });

  it('never re-locks or touches skills that are already open, and leaves its input untouched', () => {
    const states = deepFreeze([
      // Inconsistent on purpose: SIMP is open although FOT is only learning. It must stay open.
      mkState(FOT, { status: 'learning' }), mkState(SIMP, { status: 'learning' }), mkState(RATIO, { status: 'ready' }),
      mkState(MULT, { status: 'solid' }), mkState(SPEED, { status: 'learning' }),
    ]);
    const { changed, events } = refreshUnlocks(states, SKILLS, NOW);
    expect(changed).toEqual([]);
    expect(events).toEqual([]);
  });
});

describe('recordMistake', () => {
  const at = iso(THU, 10);

  it.each<[string, Partial<AttemptRecord>]>([
    ['a correct answer', { correct: true, tag: 'flipped-ratio' }],
    ['a retry', { correct: false, retry: true, tag: 'flipped-ratio' }],
    ['an untagged miss', { correct: false }],
    ['an unknown pattern', { correct: false, tag: 'unknown' }],
  ])('ignores %s', (_label, a) => {
    expect(recordMistake(undefined, mkAttempt(a), THU, NOW)).toBeNull();
    expect(recordMistake(mkMistake('flipped-ratio'), mkAttempt(a), THU, NOW)).toBeNull();
  });

  it('starts a new pattern, due for review tomorrow', () => {
    const m = recordMistake(undefined, mkAttempt({ at, correct: false, tag: 'flipped-ratio', skillId: SPEED, templateId: 'w1.speed.slow-down' }), THU, NOW);
    expect(m).toEqual({
      tag: 'flipped-ratio', count: 1, firstSeen: THU, lastSeen: THU, lastSkillId: SPEED, lastTemplateId: 'w1.speed.slow-down',
      beatStreak: 0, beatDays: [], reviewStage: 0, nextReview: FRI, status: 'active', updatedAt: NOW,
    });
  });

  it('tracks an almost answer (right value, wrong form)', () => {
    const m = recordMistake(undefined, mkAttempt({ correct: false, almost: true, tag: 'not-simplified' }), THU, NOW);
    expect(m).toMatchObject({ tag: 'not-simplified', count: 1, status: 'active' });
  });

  it('counts a repeat and resets its review progress', () => {
    const prev = deepFreeze(mkMistake('flipped-ratio', {
      count: 2, firstSeen: '2026-12-01', lastSeen: '2026-12-05', beatStreak: 2, beatDays: ['2026-12-06', '2026-12-07'],
      reviewStage: 2, nextReview: '2026-12-14',
    }));
    const m = recordMistake(prev, mkAttempt({ correct: false, tag: 'flipped-ratio', skillId: BACK, templateId: 'w1.back.input-speed' }), THU, NOW);
    expect(m).toEqual({
      tag: 'flipped-ratio', count: 3, firstSeen: '2026-12-01', lastSeen: THU, lastSkillId: BACK, lastTemplateId: 'w1.back.input-speed',
      beatStreak: 0, beatDays: [], reviewStage: 0, nextReview: FRI, status: 'active', updatedAt: NOW,
    });
  });

  it('re-activates a beaten pattern when it shows up again', () => {
    const prev = mkMistake('ratio-order', { status: 'beaten', count: 4, beatStreak: 3, beatDays: ['2026-12-02', '2026-12-03'] });
    const m = recordMistake(prev, mkAttempt({ correct: false, tag: 'ratio-order' }), THU, NOW);
    expect(m).toMatchObject({ status: 'active', count: 5, beatStreak: 0, beatDays: [], reviewStage: 0, nextReview: FRI });
  });

  it('starts fresh when handed the record of a different pattern', () => {
    const m = recordMistake(mkMistake('ratio-order', { count: 7 }), mkAttempt({ correct: false, tag: 'flipped-ratio' }), THU, NOW);
    expect(m).toMatchObject({ tag: 'flipped-ratio', count: 1, firstSeen: THU });
  });
});

describe('recordMistakeReview', () => {
  const fresh = mkMistake('flipped-ratio', { firstSeen: WED, lastSeen: WED, nextReview: THU });

  it('climbs the review ladder on correct answers, counting each day once', () => {
    const r1 = recordMistakeReview(fresh, true, THU, NOW);
    expect(r1).toEqual({ state: { ...fresh, beatStreak: 1, beatDays: [THU], reviewStage: 1, nextReview: '2026-12-13', updatedAt: NOW }, beaten: false });
    const r2 = recordMistakeReview(r1.state, true, THU, NOW);
    expect(r2.state).toMatchObject({ beatStreak: 2, beatDays: [THU], reviewStage: 2, nextReview: '2026-12-17', status: 'active' });
    expect(r2.beaten).toBe(false);
  });

  it('is not beaten by three correct answers on a single day', () => {
    let m = fresh;
    for (let i = 0; i < 3; i++) m = recordMistakeReview(m, true, THU, NOW).state;
    expect(m).toMatchObject({ beatStreak: 3, beatDays: [THU], status: 'active', reviewStage: 3, nextReview: '2026-12-24' });
  });

  it('is beaten by three correct answers in a row spread over at least two days', () => {
    const a = recordMistakeReview(fresh, true, THU, NOW);
    const b = recordMistakeReview(a.state, true, THU, NOW);
    const c = recordMistakeReview(b.state, true, FRI, NOW);
    expect(c.beaten).toBe(true);
    expect(c.state).toMatchObject({ status: 'beaten', beatStreak: 3, beatDays: [THU, FRI] });
  });

  it('resets on a wrong answer: streak and days cleared, due tomorrow', () => {
    const a = recordMistakeReview(fresh, true, THU, NOW).state;
    const b = recordMistakeReview(a, true, FRI, NOW).state;
    const r = recordMistakeReview(b, false, SAT, NOW);
    expect(r).toEqual({ state: { ...b, beatStreak: 0, beatDays: [], reviewStage: 0, nextReview: '2026-12-13', status: 'active', updatedAt: NOW }, beaten: false });
    // Two more correct after the reset are not enough, even across days.
    const c = recordMistakeReview(r.state, true, '2026-12-13', NOW);
    const d = recordMistakeReview(c.state, true, '2026-12-14', NOW);
    expect(d.beaten).toBe(false);
  });

  it('leaves its input untouched', () => {
    const m = deepFreeze(mkMistake('arithmetic'));
    expect(() => recordMistakeReview(m, true, THU, NOW)).not.toThrow();
    expect(() => recordMistakeReview(m, false, THU, NOW)).not.toThrow();
  });
});

describe('defaultSkillState / stepBackTarget', () => {
  it('builds a blank state with the given status', () => {
    expect(defaultSkillState(RATIO, 'locked', NOW)).toEqual({
      skillId: RATIO, status: 'locked', lessonDone: false, soloStreak: 0, streakContexts: [], missStreak: 0,
      attempts: 0, soloCorrect: 0, hintedCorrect: 0, sawSolution: 0, reviewStage: 0, updatedAt: NOW,
    });
  });

  it('names the first prereq, or null for a root skill', () => {
    expect(stepBackTarget(skillById(SPEED))).toBe(RATIO);
    expect(stepBackTarget(skillById(FOT))).toBeNull();
  });
});

describe('faded worked examples', () => {
  it('a fresh lesson starts the skill with worked steps; practiced or placed skills skip it', () => {
    expect(markLessonDone(mkState(SIMP, { status: 'ready' }), NOW).fade).toBe(FADE_START);
    expect(markLessonDone(mkState(SIMP, { status: 'learning', attempts: 4 }), NOW).fade).toBeUndefined();
    expect(markLessonDone(mkState(SIMP, { status: 'confirming' }), NOW).fade).toBeUndefined();
    expect(markLessonDone(mkState(SIMP, { status: 'learning', lessonDone: true, fade: 1 }), NOW).fade).toBe(1);
  });

  it('a clean finish shows one fewer step next time, down to the whole problem', () => {
    const s2 = mkState(SIMP, { status: 'learning', lessonDone: true, fade: 2 });
    const s1 = recordFade(s2, true, NOW);
    expect(s1.fade).toBe(1);
    expect(recordFade(s1, true, NOW).fade).toBe(0);
    expect(recordFade(s2, false, NOW)).toBe(s2);
    const s0 = mkState(SIMP, { status: 'learning', lessonDone: true, fade: 0 });
    expect(recordFade(s0, true, NOW)).toBe(s0);
  });
});
