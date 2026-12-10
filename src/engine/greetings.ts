/* Time-of-day greetings and visit bookkeeping. Pure: the clock comes in as `now`.
 * Lines are picked by priority; within a pool, by a hash of the day, so the same
 * moment always gets the same greeting and nothing here is random. */
import type { Greeting, LocalDate, Meta } from '../types';
import { addDays, dayOfWeek, daysBetween, toLocalDate } from './dates';
import { hashString, shortDay } from './engine-text';

export interface GreetingContext {
  now: Date;
  name: string;
  meta: Meta;
  sessionsThisWeek: number;
  skillsSolidThisWeek: number;
  /** Title of a lesson/practice left halfway, if any. */
  inProgressTitle?: string;
  /** Title of a skill that turned solid since the previous visit, if any. */
  newSolidTitle?: string;
  /** Optional special days, e.g. the placement test date. `{name}` in the text becomes the learner's name. */
  specialDates?: { date: LocalDate; text: string }[];
}

export type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'late';

export function timeOfDay(now: Date): TimeOfDay {
  const h = now.getHours();
  if (h >= 5 && h < 12) return 'morning';
  if (h >= 12 && h < 17) return 'afternoon';
  if (h >= 17 && h < 23) return 'evening';
  return 'late';
}

const WELCOME_BACK_AFTER_DAYS = 3;
const FULL_WEEK_SESSIONS = 5;
/** Weekday lines show on about one day in three. */
const WEEKDAY_LINE_EVERY = 3;

/** Weekday lines by day of week (0 = Sunday). */
const WEEKDAY_LINES: Partial<Record<number, { id: string; text: (name: string) => string }>> = {
  1: { id: 'monday', text: (n) => `Happy Monday, ${n}.` },
  5: { id: 'friday', text: (n) => `Happy Friday, ${n}.` },
  6: { id: 'saturday', text: (n) => `Weekend mode, ${n}.` },
  0: { id: 'sunday', text: (n) => `Sunday reset, ${n}.` },
};

function line(id: string, text: string, sub?: string): Greeting {
  return sub ? { id, text, sub } : { id, text };
}

function specialLine(ctx: GreetingContext, today: LocalDate): Greeting | null {
  const custom = ctx.specialDates?.find((s) => s.date === today);
  if (custom) return line(`special-${today}`, custom.text.replace(/\{name\}/g, ctx.name));
  if (today.slice(5) === '01-01') return line('new-year', `Happy New Year, ${ctx.name}.`);
  return null;
}

/** Levels 2–6: one line each, in priority order (null when the reason doesn't apply). */
function milestoneLines(ctx: GreetingContext, today: LocalDate): (Greeting | null)[] {
  const { name, meta } = ctx;
  const away = meta.prevVisit ? daysBetween(meta.prevVisit, today) : 0;
  return [
    meta.visitsToday <= 1 && meta.prevVisit && away >= WELCOME_BACK_AFTER_DAYS
      ? line('welcome-back', `Welcome back, ${name}.`, `Last here ${shortDay(meta.prevVisit)}.`) : null,
    ctx.newSolidTitle ? line('new-solid', `New skill unlocked, ${name}.`, `${ctx.newSolidTitle} is solid.`) : null,
    ctx.inProgressTitle ? line('in-progress', `Let's finish what we started, ${name}.`, ctx.inProgressTitle) : null,
    meta.visitsToday >= 2 ? line('back-again', `Back again, ${name}?`) : null,
    ctx.sessionsThisWeek >= FULL_WEEK_SESSIONS ? line('five-for-five', `Five for five this week, ${name}.`) : null,
  ];
}

/** Level 8: a weekday line on Mon/Fri/Sat/Sun, about one day in three. */
function weekdayLine(today: LocalDate, name: string): Greeting | null {
  const entry = WEEKDAY_LINES[dayOfWeek(today)];
  return entry && hashString(today) % WEEKDAY_LINE_EVERY === 0 ? line(entry.id, entry.text(name)) : null;
}

/** Levels 7 and 9: the lines that fit this moment. Some only fit part of their window. */
function poolFor(now: Date, today: LocalDate, name: string): Greeting[] {
  const minutes = now.getHours() * 60 + now.getMinutes();
  const weekday = dayOfWeek(today) >= 1 && dayOfWeek(today) <= 5;
  switch (timeOfDay(now)) {
    case 'morning':
      return [
        line('morning-1', `Good morning, ${name}.`), line('morning-2', `Morning, ${name}.`),
        ...(minutes < 7 * 60 ? [line('morning-3', `Early start, ${name}.`)] : []),
      ];
    case 'afternoon':
      return [
        line('afternoon-1', `Good afternoon, ${name}.`), line('afternoon-2', `Hey, ${name}.`),
        ...(weekday && minutes >= 14 * 60 + 30 ? [line('afternoon-3', `Back from school, ${name}?`)] : []),
      ];
    case 'evening':
      return [
        line('evening-1', `Good evening, ${name}.`), line('evening-2', `Evening, ${name}.`),
        ...(minutes >= 21 * 60 ? [line('evening-3', `Winding down, ${name}?`)] : []),
      ];
    case 'late':
      return [line('late-1', `Still up, ${name}?`), line('late-2', `Late one, ${name}.`)];
  }
}

/** Everyday lines may carry a small progress note. */
function withSolidNote(g: Greeting, solidThisWeek: number): Greeting {
  if (!(solidThisWeek > 0)) return g;
  return { ...g, sub: `${solidThisWeek} ${solidThisWeek === 1 ? 'skill' : 'skills'} solid this week` };
}

/** Pick today's greeting (see docs/SPEC.md and the engine brief for the full list and priority). */
export function pickGreeting(ctx: GreetingContext): Greeting {
  const today = toLocalDate(ctx.now);
  const special = specialLine(ctx, today);
  if (special) return special; // special days may repeat

  const yesterday = addDays(today, -1);
  const shownYesterday = (g: Greeting) => ctx.meta.lastGreetingId === g.id && ctx.meta.lastGreetingDate === yesterday;

  // Single-line reasons fall through to the next reason rather than repeat yesterday's line.
  for (const g of milestoneLines(ctx, today)) if (g && !shownYesterday(g)) return g;

  // Late night (level 7) outranks the weekday lines (level 8): at night the pool is the late pool.
  const pool = poolFor(ctx.now, today, ctx.name);
  const late = timeOfDay(ctx.now) === 'late';
  const weekday = late ? null : weekdayLine(today, ctx.name);
  if (weekday && !shownYesterday(weekday)) return withSolidNote(weekday, ctx.skillsSolidThisWeek);

  // Within a pool, a repeat moves on to the next line (pools always have at least two).
  const i = hashString(`${today}:${ctx.meta.visitsToday}`) % pool.length;
  const pick = shownYesterday(pool[i]) ? pool[(i + 1) % pool.length] : pool[i];
  return withSolidNote(pick, ctx.skillsSolidThisWeek);
}

/** Bookkeeping for a new visit (call once at boot). Returns the Meta patch to save. */
export function registerVisit(meta: Meta, now: Date): Partial<Meta> {
  const today = toLocalDate(now);
  if (meta.lastVisit === today) return { visitsToday: Math.max(0, meta.visitsToday || 0) + 1 };
  return { prevVisit: meta.lastVisit, lastVisit: today, visitsToday: 1 };
}
