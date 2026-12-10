/* Small text helpers for the engine's copy (plan reasons, greetings, briefings,
 * assistant lines). Pure and locale-free: dates are read from the LocalDate
 * itself, never through UTC or the runtime's locale. */
import type { LocalDate, PlanItem } from '../types';
import { dayOfWeek, daysBetween } from './dates';

const ONES = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen',
];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** 0–99 in words ("forty-five"), for text that is read aloud; anything else as digits. */
export function numberWord(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 99) return String(n);
  if (n < 20) return ONES[n];
  const tens = TENS[Math.floor(n / 10)];
  return n % 10 ? `${tens}-${ONES[n % 10]}` : tens;
}

/** Words below ten, digits from ten (AP style): easy to scan in a short line. */
export function apNumber(n: number): string {
  return Number.isInteger(n) && n >= 0 && n < 10 ? ONES[n] : String(n);
}

/** "one review", "three reviews". `many` covers irregular plurals and verb agreement. */
export function countOf(n: number, one: string, many = `${one}s`): string {
  return `${numberWord(n)} ${n === 1 ? one : many}`;
}

export function upperFirst(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

/** A title for the middle of a sentence: "Gear ratios" → "gear ratios". Acronyms ("LEGO", "RPM") stay. */
export function lowerFirst(s: string): string {
  if (!s) return s;
  const second = s[1] ?? '';
  const startsWithAcronym = second !== second.toLowerCase();
  return startsWithAcronym ? s : s[0].toLowerCase() + s.slice(1);
}

/** "a", "a and b", "a, b and c". */
export function joinList(items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** Minutes for speech: nearest five, and at least five once there is anything to do. */
export function roundToFive(minutes: number): number {
  if (!(minutes > 0)) return 0;
  return Math.max(5, Math.round(minutes / 5) * 5);
}

/** The sentence that opens a plan's reason when it starts with reviews. Shared with the briefing,
 *  which already names the reviews and so leaves this sentence out. */
export function warmupLead(n: number): string {
  return `${upperFirst(countOf(n, 'review'))} first, so it sticks.`;
}

/** A short plan in words: "three reviews, five minutes of practice and one problem on your own".
 *  Shared by the plan's reason and the briefing, so both say it the same way. */
export function shortPlanSummary(items: PlanItem[]): string {
  const parts: string[] = [];
  const reviews = items.find((i) => i.kind === 'warmup')?.reviews?.length ?? 0;
  if (reviews) parts.push(countOf(reviews, 'review'));
  const practice = items.find((i) => i.kind === 'practice');
  if (practice) parts.push(`${countOf(practice.minutes, 'minute')} of practice`);
  if (items.some((i) => i.kind === 'check')) parts.push('one problem on your own');
  return parts.length ? joinList(parts) : 'nothing due right now';
}

/** The first candidate no longer than `max`. Absent candidates (a missing title, say) are skipped. */
export function firstThatFits(max: number, ...candidates: (string | undefined)[]): string | undefined {
  return candidates.find((c): c is string => !!c && c.length <= max);
}

/** Plain text that reads well aloud: no markdown marks, no symbols a voice would spell out. */
export function speakable(text: string): string {
  return text
    .replace(/\s*[·•—–]\s*/g, ', ')
    .replace(/&/g, ' and ')
    .replace(/[*_`#$]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .trim();
}

/** "Dec 3". */
export function monthDay(date: LocalDate): string {
  const [, m, d] = date.split('-').map(Number);
  const month = MONTHS[m - 1];
  return month && d ? `${month} ${d}` : date;
}

/** "Thursday". */
export function weekdayName(date: LocalDate): string {
  return WEEKDAYS[dayOfWeek(date)] ?? '';
}

/** "Thu, Dec 3". */
export function shortDay(date: LocalDate): string {
  const day = weekdayName(date).slice(0, 3);
  return day ? `${day}, ${monthDay(date)}` : monthDay(date);
}

/** How a past day reads in a sentence: "today", "yesterday", "Monday" (within a week), else "on Dec 1". */
export function relativeDay(date: LocalDate, today: LocalDate): string {
  const ago = daysBetween(date, today);
  if (!(ago > 0)) return 'today';
  if (ago === 1) return 'yesterday';
  if (ago < 7) return weekdayName(date);
  return `on ${monthDay(date)}`;
}

/** Deterministic unsigned 32-bit hash (FNV-1a with a final mix), for picking lines without randomness. */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  // Final avalanche so neighbouring dates land in unrelated buckets.
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}
