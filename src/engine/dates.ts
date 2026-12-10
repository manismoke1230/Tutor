import type { LocalDate } from '../types';

/* Local-calendar date helpers. Every "day" in Torque is the viewer's own
 * calendar day, never UTC. Never use Date.toISOString() for a LocalDate. */

const pad = (n: number) => String(n).padStart(2, '0');

/** The viewer's local calendar date for `d`, as "YYYY-MM-DD". */
export function toLocalDate(d: Date): LocalDate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Local midnight of a LocalDate. */
export function parseLocalDate(s: LocalDate): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

/** Whole calendar days from a to b (b − a). DST-safe. */
export function daysBetween(a: LocalDate, b: LocalDate): number {
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000);
}

/** The LocalDate n days after `date` (n may be negative). */
export function addDays(date: LocalDate, n: number): LocalDate {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

/** Monday of the ISO week containing `date`. */
export function weekStart(date: LocalDate): LocalDate {
  const [y, m, d] = date.split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 Sun … 6 Sat
  const back = dow === 0 ? 6 : dow - 1;
  return addDays(date, -back);
}

/** 0 = Sunday … 6 = Saturday for a LocalDate. */
export function dayOfWeek(date: LocalDate): number {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** True if a ≤ b (both LocalDate). String compare works for YYYY-MM-DD. */
export function onOrBefore(a: LocalDate, b: LocalDate): boolean {
  return a <= b;
}

/** "Thu, Dec 10" for the header. */
export function shortDateLabel(d: Date): string {
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}
