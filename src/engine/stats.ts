/* Instrument readouts for home, and the end-of-session summary. Pure. */
import type { AttemptRecord, DayLog, LocalDate, Meta, MistakeTag, Readouts, SkillState, Timestamp } from '../types';
import { addDays, weekStart } from './dates';
import { isSolo } from './mastery';

/** A final answer: not a lesson walk-through, not a retry of the same problem, and not a
 *  placement-check problem (those place skills; they are never practice). */
export function isFirstAnswer(a: AttemptRecord): boolean {
  return a.mode !== 'lesson' && a.mode !== 'placement' && !a.retry;
}

function within(date: LocalDate, from: LocalDate, to: LocalDate): boolean {
  return date >= from && date <= to;
}

/** Timestamps are compared as instants, never as strings ("…00Z" and "…00.000Z" are the same moment). */
function instant(t: Timestamp): number {
  return Date.parse(t);
}

export function computeReadouts(input: { today: LocalDate; states: SkillState[]; meta: Meta; recent: DayLog[]; reviewsDue: number }): Readouts {
  const { today, states, meta, recent, reviewsDue } = input;
  const lastSeven = addDays(today, -6);
  const finals = recent.filter((d) => within(d.date, lastSeven, today)).flatMap((d) => d.attempts).filter(isFirstAnswer);
  const soloCorrect = finals.filter((a) => a.correct && isSolo(a)).length;
  const monday = weekStart(today);
  const sessionDays = new Set(recent.filter((d) => d.sessions.length > 0 && within(d.date, monday, today)).map((d) => d.date));
  const solid = new Set(states.filter((s) => s.status === 'solid').map((s) => s.skillId));
  return {
    soloRate: finals.length ? soloCorrect / finals.length : null,
    sessionsThisWeek: sessionDays.size,
    skillsSolid: solid.size + new Set(meta.knownSkills).size,
    reviewsDue,
  };
}

export interface SessionSummary {
  solo: number;
  hinted: number;
  sawSolution: number;
  wrong: number;
  tags: MistakeTag[];
  minutes: number;
}

type Outcome = 'solo' | 'hinted' | 'sawSolution' | 'wrong';

/** One bucket per first answer, so the four counts always add up to the number of problems.
 *  Seeing the full solution wins over right/wrong, as in the mastery counters. */
function outcomeOf(a: AttemptRecord): Outcome {
  if (a.hintRung === 4) return 'sawSolution';
  if (!a.correct) return 'wrong';
  return isSolo(a) ? 'solo' : 'hinted';
}

/** Summarise attempts in `day` made at or after `since`. */
export function sessionSummary(day: DayLog, since: Timestamp): SessionSummary {
  const start = instant(since);
  // Oldest first, so "first seen" holds even if a synced log arrives out of order.
  const atts = day.attempts.filter((a) => instant(a.at) >= start).sort((x, y) => instant(x.at) - instant(y.at));
  const counts: Record<Outcome, number> = { solo: 0, hinted: 0, sawSolution: 0, wrong: 0 };
  for (const a of atts) if (isFirstAnswer(a)) counts[outcomeOf(a)] += 1;

  const tags: MistakeTag[] = [];
  for (const a of atts) if (a.mode !== 'placement' && a.tag && a.tag !== 'unknown' && !tags.includes(a.tag)) tags.push(a.tag);

  const latest = atts.reduce((max, a) => Math.max(max, instant(a.at)), start);
  const minutes = atts.length ? Math.max(1, Math.round((latest - start) / 60_000)) : 0;
  return { ...counts, tags, minutes };
}

/** Problems answered in the session (each first answer lands in exactly one bucket). */
export function summaryTotal(s: SessionSummary): number {
  return s.solo + s.hinted + s.sawSolution + s.wrong;
}
