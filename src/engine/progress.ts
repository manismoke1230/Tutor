/* The progress page's numbers (upgrade item 5). Pure.
 *
 * - ALEKS readiness: the share of the course's ALEKS topics made yours, each skill weighted by how
 *   central it is to ALEKS (SkillDef.aleks, or the outline's weight for builds not written yet).
 *   An estimate, never a predicted score.
 * - Solo trend: per week (Monday first), first answers that were solo and right.
 * - Practice calendar: problems answered per day. */
import type { DayLog, LocalDate, ReviewItem, SkillDef, SkillId, SkillState, SkillStatus } from '../types';
import { DEFAULT_ALEKS_DATE } from '../types';
import { COURSE_PLAN } from '../content/course';
import { addDays, daysBetween, weekStart } from './dates';
import { isSolo } from './mastery';
import { createRng } from './rng';
import { isFirstAnswer } from './stats';

/** How much each state counts toward readiness. Placed and confirming skills still need a review. */
const STATUS_CREDIT: Record<SkillStatus, number> = { locked: 0, ready: 0, learning: 0.3, confirming: 0.7, solid: 1 };

export interface Readiness {
  /** 0–1. */
  score: number;
  /** Skills on ALEKS (weight > 0) that are confirming or solid, and how many there are in the course. */
  made: number;
  total: number;
  /** Per build: 0–1, and whether its lessons exist yet. */
  byWeek: { week: number; score: number; built: boolean }[];
}

export function aleksWeight(s: Pick<SkillDef, 'id' | 'aleks'>): number {
  return s.aleks ?? COURSE_PLAN.find((c) => c.id === s.id)?.aleks ?? 0;
}

export function aleksReadiness(skills: readonly SkillDef[], states: readonly SkillState[]): Readiness {
  const stateOf = new Map(states.map((s) => [s.skillId, s]));
  const built = new Set(skills.map((s) => s.id));
  const rows = [
    ...skills.map((s) => ({ id: s.id, week: s.week, w: aleksWeight(s), credit: STATUS_CREDIT[stateOf.get(s.id)?.status ?? 'locked'], built: true })),
    ...COURSE_PLAN.filter((c) => !built.has(c.id)).map((c) => ({ id: c.id, week: c.week, w: c.aleks as number, credit: 0, built: false })),
  ].filter((r) => r.w > 0);
  const sum = (xs: typeof rows, f: (r: (typeof rows)[number]) => number) => xs.reduce((n, r) => n + f(r), 0);
  const weeks = [...new Set(rows.map((r) => r.week))].sort((a, b) => a - b);
  const total = sum(rows, (r) => r.w);
  return {
    score: total ? sum(rows, (r) => r.w * r.credit) / total : 0,
    made: rows.filter((r) => r.credit >= STATUS_CREDIT.confirming).length,
    total: rows.length,
    byWeek: weeks.map((week) => {
      const wr = rows.filter((r) => r.week === week);
      const t = sum(wr, (r) => r.w);
      return { week, score: t ? sum(wr, (r) => r.w * r.credit) / t : 0, built: wr.some((r) => r.built) };
    }),
  };
}

/** Days from today to the ALEKS date (0 on the day, negative after it). */
export function daysToAleks(today: LocalDate, aleksDate: LocalDate = DEFAULT_ALEKS_DATE): number {
  return daysBetween(today, aleksDate);
}

export interface TrendWeek {
  /** Monday of the week. */
  week: LocalDate;
  /** First answers (practice, reviews, checks, shop and ALEKS sets). */
  answered: number;
  solo: number;
  /** solo / answered, or null for a week with no answers. */
  rate: number | null;
}

/** The last `weeks` weeks, oldest first, ending with this week. */
export function soloTrend(days: readonly DayLog[], today: LocalDate, weeks = 8): TrendWeek[] {
  const thisWeek = weekStart(today);
  const out: TrendWeek[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const week = addDays(thisWeek, -7 * i);
    const end = addDays(week, 6);
    const finals = days.filter((d) => d.date >= week && d.date <= end).flatMap((d) => d.attempts).filter(isFirstAnswer);
    const solo = finals.filter((a) => a.correct && isSolo(a)).length;
    out.push({ week, answered: finals.length, solo, rate: finals.length ? solo / finals.length : null });
  }
  return out;
}

export interface CalendarDay {
  date: LocalDate;
  /** Problems answered that day (first answers). */
  answered: number;
  /** A session was started that day. */
  practiced: boolean;
  future: boolean;
}

/** Whole weeks (Monday first), oldest first, ending with this week. */
export function practiceCalendar(days: readonly DayLog[], today: LocalDate, weeks = 12): CalendarDay[] {
  const byDate = new Map(days.map((d) => [d.date, d]));
  const start = addDays(weekStart(today), -7 * (weeks - 1));
  const out: CalendarDay[] = [];
  for (let i = 0; i < weeks * 7; i++) {
    const date = addDays(start, i);
    const d = byDate.get(date);
    const answered = d ? d.attempts.filter(isFirstAnswer).length : 0;
    out.push({ date, answered, practiced: !!d && (d.sessions.length > 0 || answered > 0), future: date > today });
  }
  return out;
}

/* ── ALEKS practice sets (upgrade item 7) ─────────────────────────────── */

/** About two minutes a problem is a calm ALEKS pace (the real test has no clock per problem). */
export const ALEKS_MINUTES_PER_PROBLEM = 2;

/** Skills an ALEKS set may draw from: on ALEKS, and with the lesson done (never unseen material). */
export function aleksPool(skills: readonly SkillDef[], states: readonly SkillState[]): SkillDef[] {
  const stateOf = new Map(states.map((s) => [s.skillId, s]));
  return skills.filter((s) => {
    const st = stateOf.get(s.id);
    return aleksWeight(s) > 0 && !!st && (st.lessonDone || st.status === 'confirming' || st.status === 'solid');
  });
}

/** A mixed set: skills drawn in proportion to their ALEKS weight, never the same skill twice in a
 *  row when there is a choice, each skill's turns walking through its templates. Deterministic. */
export function aleksSet(input: { skills: readonly SkillDef[]; states: readonly SkillState[]; templates: readonly { id: string }[]; size: number; seed: number }): ReviewItem[] {
  const have = new Set(input.templates.map((t) => t.id));
  const pool = aleksPool(input.skills, input.states)
    .map((s) => ({ s, ids: s.templateIds.filter((id) => have.has(id)), w: aleksWeight(s) }))
    .filter((x) => x.ids.length);
  if (!pool.length) return [];
  const rng = createRng(input.seed);
  const turns = new Map<SkillId, number>();
  const out: ReviewItem[] = [];
  let last: SkillId | null = null;
  for (let n = 0; n < input.size; n++) {
    const options = pool.length > 1 ? pool.filter((x) => x.s.id !== last) : pool;
    const total = options.reduce((t, x) => t + x.w, 0);
    let r = rng.next() * total;
    const pick = options.find((x) => (r -= x.w) < 0) ?? options[options.length - 1];
    const k = turns.get(pick.s.id) ?? rng.int(0, pick.ids.length - 1);
    turns.set(pick.s.id, k + 1);
    out.push({ skillId: pick.s.id, templateId: pick.ids[k % pick.ids.length], reason: 'skill-review' });
    last = pick.s.id;
  }
  return out;
}
