import { describe, expect, it } from 'vitest';
import type { AttemptRecord, DayLog, LocalDate } from '../types';
import { computeReadouts, sessionSummary, summaryTotal } from './stats';
import { iso, mkAttempt, mkDay, mkMeta, mkSession, mkState, FOT, MULT, RATIO, SIMP, SPEED, TODAY } from './engine-fixtures';

const readouts = (recent: DayLog[], today: LocalDate = TODAY) =>
  computeReadouts({ today, states: [], meta: mkMeta(), recent, reviewsDue: 0 });

describe('computeReadouts · solo rate', () => {
  it('is null before there are any first answers', () => {
    expect(readouts([]).soloRate).toBeNull();
    const learningOnly = mkDay(TODAY, [mkAttempt({ mode: 'lesson' }), mkAttempt({ retry: true }), mkAttempt({ mode: 'lesson', correct: false })]);
    expect(readouts([learningOnly]).soloRate).toBeNull();
  });

  it('divides solo-correct first answers by all first answers from the last seven days', () => {
    const recent = [
      mkDay('2026-12-11', [mkAttempt()]), // tomorrow (clock skew): outside the window
      mkDay(TODAY, [
        mkAttempt(), // solo correct
        mkAttempt({ hintRung: 2 }), // hinted correct
        mkAttempt({ correct: false }), // wrong
        mkAttempt({ mode: 'lesson' }), // not a first answer
        mkAttempt({ retry: true }), // not a first answer
      ]),
      mkDay('2026-12-04', [mkAttempt(), mkAttempt({ guided: true })]), // six days ago: inside
      mkDay('2026-12-03', [mkAttempt(), mkAttempt(), mkAttempt()]), // seven days ago: outside
    ];
    // 2 solo-correct out of 5 first answers.
    expect(readouts(recent).soloRate).toBeCloseTo(0.4, 10);
  });
});

describe('computeReadouts · the confidence tap', () => {
  it('a right answer marked "guessed" counts as a first answer but not as solo', () => {
    const day = mkDay(TODAY, [mkAttempt({ confidence: 'sure' }), mkAttempt({ confidence: 'guess' })]);
    expect(readouts([day]).soloRate).toBeCloseTo(0.5, 10);
    const summary = sessionSummary(day, iso(TODAY, 0));
    expect(summary).toMatchObject({ solo: 1, hinted: 1, wrong: 0 });
  });
});

describe('placement-check answers are never practice', () => {
  it('leave the solo rate and the session summary alone', () => {
    const placement = [mkAttempt({ mode: 'placement', correct: false, tag: 'flipped-ratio' }), mkAttempt({ mode: 'placement', confidence: 'sure' })];
    expect(readouts([mkDay(TODAY, placement)]).soloRate).toBeNull();
    expect(readouts([mkDay(TODAY, [...placement, mkAttempt({ correct: false })])]).soloRate).toBe(0);
    const s = sessionSummary(mkDay(TODAY, placement), iso(TODAY, 0, 0));
    expect(summaryTotal(s)).toBe(0);
    expect(s.tags).toEqual([]);
  });
});

describe('computeReadouts · sessions this week (ISO week, Monday first)', () => {
  const recent = [
    mkDay('2026-12-14', [], [mkSession('2026-12-14')]), // next Monday
    mkDay('2026-12-13', [], [mkSession('2026-12-13')]), // Sunday
    mkDay(TODAY, [mkAttempt()], []), // Thursday: attempts but no session
    mkDay('2026-12-09', [], [mkSession('2026-12-09', 9), mkSession('2026-12-09', 18)]), // Wednesday, twice
    mkDay('2026-12-07', [], [mkSession('2026-12-07')]), // Monday
    mkDay('2026-12-06', [], [mkSession('2026-12-06')]), // previous Sunday
  ];

  it.each<[LocalDate, number]>([
    ['2026-12-07', 1], // Monday: only that day counts
    [TODAY, 2], // Thursday: Mon + Wed (two sessions on Wed count once)
    ['2026-12-13', 3], // Sunday still belongs to the week that started Monday
    ['2026-12-14', 1], // a new week starts on Monday
  ])('on %s counts %i day(s)', (today, n) => {
    expect(readouts(recent, today).sessionsThisWeek).toBe(n);
  });

  it('counts a day once even if it appears twice', () => {
    const dup = [mkDay(TODAY, [], [mkSession(TODAY)]), mkDay(TODAY, [], [mkSession(TODAY, 20)])];
    expect(readouts(dup).sessionsThisWeek).toBe(1);
  });
});

describe('computeReadouts · skills and reviews', () => {
  it('counts solid skills plus skills known from outside the graph, and passes reviews through', () => {
    const r = computeReadouts({
      today: TODAY,
      states: [mkState(FOT, { status: 'solid' }), mkState(SIMP, { status: 'solid' }), mkState(RATIO, { status: 'confirming' }), mkState(MULT, { status: 'learning' })],
      meta: mkMeta({ knownSkills: ['slope-two-points'] }),
      recent: [],
      reviewsDue: 4,
    });
    expect(r.skillsSolid).toBe(3);
    expect(r.reviewsDue).toBe(4);
  });
});

describe('sessionSummary', () => {
  const at = (hh: number, mm: number, ss = 0) => iso(TODAY, hh, mm, ss);
  const since = at(10, 0);
  const attempts: AttemptRecord[] = [
    mkAttempt({ at: at(9, 50) }), // before the session
    mkAttempt({ at: at(9, 55), correct: false, tag: 'ratio-order' }), // before the session
    mkAttempt({ at: at(10, 1) }), // solo
    mkAttempt({ at: at(10, 3), correct: false, tag: 'flipped-ratio' }), // wrong
    mkAttempt({ at: at(10, 4), retry: true }), // retry: not counted
    mkAttempt({ at: at(10, 6), hintRung: 2 }), // hinted
    mkAttempt({ at: at(10, 8), guided: true }), // hinted (guided)
    mkAttempt({ at: at(10, 10), mode: 'lesson', correct: false, tag: 'not-simplified' }), // lesson: tag only
    mkAttempt({ at: at(10, 12), hintRung: 4 }), // saw the solution
    mkAttempt({ at: at(10, 14), hintRung: 4, correct: false, tag: 'arithmetic' }), // saw the solution (counted once)
    mkAttempt({ at: at(10, 15), correct: false, almost: true, tag: 'flipped-ratio' }), // wrong (almost)
    mkAttempt({ at: at(10, 20), correct: false, tag: 'unknown' }), // wrong, tag ignored
    mkAttempt({ at: at(10, 24, 40), skillId: SPEED }), // solo
  ];

  it('sorts first answers since the start into solo, hinted, saw-solution and wrong', () => {
    const s = sessionSummary(mkDay(TODAY, attempts), since);
    expect(s).toEqual({
      solo: 2, hinted: 2, sawSolution: 2, wrong: 3,
      tags: ['flipped-ratio', 'not-simplified', 'arithmetic'],
      minutes: 25, // 24 min 40 s, rounded
    });
    expect(summaryTotal(s)).toBe(9);
  });

  it('includes an attempt made exactly at the start, whatever the timestamp format', () => {
    const day = mkDay(TODAY, [mkAttempt({ at: '2026-12-10T15:00:00Z' })]);
    expect(sessionSummary(day, '2026-12-10T15:00:00.000Z').solo).toBe(1);
  });

  it('reports at least one minute once anything was answered', () => {
    const s = sessionSummary(mkDay(TODAY, [mkAttempt({ at: at(10, 0, 10) })]), since);
    expect(s.minutes).toBe(1);
  });

  it('is empty when nothing was answered since the start', () => {
    const s = sessionSummary(mkDay(TODAY, attempts.slice(0, 2)), since);
    expect(s).toEqual({ solo: 0, hinted: 0, sawSolution: 0, wrong: 0, tags: [], minutes: 0 });
    expect(summaryTotal(s)).toBe(0);
  });
});
