/* STUB — owned by the Engine workstream. Signatures are the contract; replace the bodies. */
import type { Greeting, LocalDate, Meta } from '../types';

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
  /** Optional special days, e.g. the placement test date. */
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

/** Pick today's greeting (see docs/SPEC.md and the engine brief for the full list and priority). */
export function pickGreeting(ctx: GreetingContext): Greeting {
  const tod = timeOfDay(ctx.now);
  const text =
    tod === 'morning' ? `Good morning, ${ctx.name}.` :
    tod === 'afternoon' ? `Good afternoon, ${ctx.name}.` :
    tod === 'evening' ? `Good evening, ${ctx.name}.` : `Still up, ${ctx.name}?`;
  return { id: `${tod}-default`, text };
}

/** Bookkeeping for a new visit (call once at boot). Returns the Meta patch to save. */
export function registerVisit(meta: Meta, now: Date): Partial<Meta> {
  void meta; void now;
  return {};
}
