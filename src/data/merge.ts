/* Pure merge rules and canonical-JSON helpers for Torque's progress data.
 *
 *   meta            per field: the newer field time wins (ties: remote). Each
 *                   field set through setMeta carries its own time, so two
 *                   devices editing different fields (or a stale device
 *                   registering a visit) never undo each other's changes.
 *   skill, mistake  three-way, against the base (the newest version this
 *                   device knows was on the server; see Model.mergeRemote):
 *                   nothing newer than the base → local stands; local
 *                   unchanged since the base → remote is adopted; changed on
 *                   both sides (or no base) → progress-preserving merge
 *                   (mergeSkillStates / mergeMistakeStates), restamped.
 *   day             union: attempts deduped by at + templateId + seed + raw,
 *                   sessions by startedAt (the later endedAt wins), re-capped,
 *                   updatedAt = max.
 *
 * Every function here is deterministic, so two devices merging the same
 * inputs in any order produce byte-identical results (no write ping-pong). */
import type { AttemptRecord, DayLog, LocalDate, Meta, MistakeState, SessionRecord, SkillState, Timestamp } from '../types';
import { DAY_ATTEMPT_CAP } from '../types';

/** Sessions kept per day (a runaway caller must not grow a document without bound). */
export const DAY_SESSION_CAP = 100;
/** Serialized size budget for one day document (the platform caps documents at 256 KiB). */
export const DOC_BYTES_MAX = 240_000;

/* ── canonical JSON ──────────────────────────────────────────────────────── */

function sortKeys(v: unknown): unknown {
  if (Array.isArray(v)) return v.map((x) => (x === undefined || typeof x === 'function' ? null : sortKeys(x)));
  if (v !== null && typeof v === 'object') {
    const src = v as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(src).sort()) {
      const x = src[k];
      if (x === undefined || typeof x === 'function') continue;
      out[k] = sortKeys(x);
    }
    return out;
  }
  return v;
}

/** JSON with object keys sorted at every level: equal content ⇒ equal string. */
export function stableStringify(value: unknown): string {
  return JSON.stringify(sortKeys(value)) ?? 'null';
}

/** Deep copy of JSON-safe data (frozen inputs give unfrozen copies). */
export function clone<T>(value: T): T {
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value)) as T;
}

/** UTF-8 byte length of a string. */
export function utf8Bytes(s: string): number {
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
      n += 4;
      i++;
    } else n += 3;
  }
  return n;
}

/* ── timestamps ──────────────────────────────────────────────────────────── */

/** Milliseconds of an ISO timestamp; -Infinity for missing or invalid (the oldest possible). */
export function tsMs(t: unknown): number {
  if (typeof t !== 'string') return -Infinity;
  const n = Date.parse(t);
  return Number.isNaN(n) ? -Infinity : n;
}

/** a is strictly later than b (missing/invalid counts as oldest). */
export function isLater(a: unknown, b: unknown): boolean {
  return tsMs(a) > tsMs(b);
}

export function maxTs(a: Timestamp, b: Timestamp): Timestamp {
  return isLater(b, a) ? b : a;
}

/**
 * The timestamp for a local change: the caller's own when it is newer than
 * `prev`, else max(now, prev + 1 ms). A local edit therefore always supersedes
 * the version it was built from, even when another device's clock runs ahead.
 */
export function stampAfter(candidate: unknown, prev: unknown, nowMs: number): Timestamp {
  const prevMs = tsMs(prev);
  if (typeof candidate === 'string' && tsMs(candidate) > prevMs && tsMs(candidate) !== -Infinity) return candidate;
  const base = Number.isFinite(prevMs) ? Math.max(nowMs, prevMs + 1) : nowMs;
  return new Date(base).toISOString();
}

/* ── whole-record LWW ─────────────────────────────────────────────────────── */

/** True when the remote version should replace the local one: remote newer, or a tie.
 *  (Skills and mistakes from the db merge three-way instead; see Model.mergeRemote.) */
export function remoteWins(localUpdatedAt: unknown, remoteUpdatedAt: unknown): boolean {
  return !isLater(localUpdatedAt, remoteUpdatedAt);
}

/** Same content apart from updatedAt. */
export function sameRecord(a: object, b: object): boolean {
  return stableStringify({ ...a, updatedAt: null }) === stableStringify({ ...b, updatedAt: null });
}

/* ── skills, mistakes: progress-preserving merge of two concurrent versions ─ */

const STATUS_RANK: Readonly<Record<string, number>> = { locked: 0, ready: 1, learning: 2, confirming: 3, solid: 4 };

/** The version that is further along by `keys` (in order); ties: the newer, then the
 *  greater canonical JSON. Total and symmetric, so merges are commutative. */
function furtherAlong<T extends { updatedAt: Timestamp }>(a: T, b: T, keys: ReadonlyArray<(r: T) => number>): T {
  for (const key of keys) {
    const d = key(a) - key(b);
    if (d !== 0) return d > 0 ? a : b;
  }
  if (tsMs(a.updatedAt) !== tsMs(b.updatedAt)) return tsMs(a.updatedAt) > tsMs(b.updatedAt) ? a : b;
  return stableStringify(a) >= stableStringify(b) ? a : b;
}

const laterDate = (a: LocalDate | undefined, b: LocalDate | undefined): LocalDate | undefined =>
  a === undefined ? b : b === undefined ? a : a >= b ? a : b;
const earlierDate = (a: LocalDate, b: LocalDate): LocalDate => (a <= b ? a : b);

/**
 * Two versions of one skill changed independently: keep the one further along
 * (status locked < ready < learning < confirming < solid, then reviewStage, then
 * soloCorrect) with the larger of each monotone counter, lessonDone from either
 * and the latest lastPracticed. updatedAt = the later of the two (callers restamp).
 */
export function mergeSkillStates(a: SkillState, b: SkillState): SkillState {
  const ahead = furtherAlong(a, b, [(s) => STATUS_RANK[s.status] ?? 0, (s) => s.reviewStage, (s) => s.soloCorrect]);
  const out: SkillState = {
    ...clone(ahead),
    lessonDone: a.lessonDone || b.lessonDone,
    attempts: Math.max(a.attempts, b.attempts),
    soloCorrect: Math.max(a.soloCorrect, b.soloCorrect),
    hintedCorrect: Math.max(a.hintedCorrect, b.hintedCorrect),
    sawSolution: Math.max(a.sawSolution, b.sawSolution),
    updatedAt: maxTs(a.updatedAt, b.updatedAt),
  };
  const lastPracticed = laterDate(a.lastPracticed, b.lastPracticed);
  if (lastPracticed === undefined) delete out.lastPracticed;
  else out.lastPracticed = lastPracticed;
  return out;
}

/**
 * Two versions of one mistake pattern changed independently: keep the one
 * further along (beaten over active, then beatStreak) with the larger count,
 * the earliest firstSeen, the latest lastSeen and the union of beatDays.
 * updatedAt = the later of the two (callers restamp).
 */
export function mergeMistakeStates(a: MistakeState, b: MistakeState): MistakeState {
  const ahead = furtherAlong(a, b, [(m) => (m.status === 'beaten' ? 1 : 0), (m) => m.beatStreak]);
  return {
    ...clone(ahead),
    count: Math.max(a.count, b.count),
    firstSeen: earlierDate(a.firstSeen, b.firstSeen),
    lastSeen: laterDate(a.lastSeen, b.lastSeen) ?? ahead.lastSeen,
    beatDays: [...new Set([...a.beatDays, ...b.beatDays])].sort(),
    updatedAt: maxTs(a.updatedAt, b.updatedAt),
  };
}

/* ── meta: per-field LWW ─────────────────────────────────────────────────── */

/** Field name → time of the last local change of that field ("settings.voice" for settings). */
export type FieldTimes = Record<string, Timestamp>;

const META_STRUCTURAL = new Set(['version', 'updatedAt', 'settings']);

/** Meta as flat fields: top-level keys plus "settings.<key>". */
export function flattenMeta(meta: Meta): Map<string, unknown> {
  const out = new Map<string, unknown>();
  for (const [k, v] of Object.entries(meta)) {
    if (!META_STRUCTURAL.has(k) && v !== undefined) out.set(k, v);
  }
  const settings = (meta.settings ?? {}) as unknown as Record<string, unknown>;
  for (const [k, v] of Object.entries(settings)) {
    if (v !== undefined) out.set(`settings.${k}`, v);
  }
  return out;
}

/** Rebuild a meta-shaped record from flat fields (callers sanitize it). */
export function unflattenMeta(fields: Map<string, unknown>, updatedAt: Timestamp): Record<string, unknown> {
  const out: Record<string, unknown> = { version: 1 };
  const settings: Record<string, unknown> = {};
  for (const [k, v] of fields) {
    if (k.startsWith('settings.')) settings[k.slice('settings.'.length)] = v;
    else out[k] = v;
  }
  out.settings = settings;
  out.updatedAt = updatedAt;
  return out;
}

const fieldJson = (v: unknown): string => (v === undefined ? '\u0000absent' : stableStringify(v));

/** Flat field names whose values differ between two metas. */
export function changedMetaFields(a: Meta, b: Meta): string[] {
  const fa = flattenMeta(a);
  const fb = flattenMeta(b);
  const keys = new Set([...fa.keys(), ...fb.keys()]);
  return [...keys].filter((k) => fieldJson(fa.get(k)) !== fieldJson(fb.get(k)));
}

export interface MetaSide {
  meta: Meta;
  times: FieldTimes;
}

/**
 * Per-field merge. A field with a time beats one without; the newer time wins;
 * ties (including "neither has a time") go to the remote side. When no local
 * value wins, the remote meta is returned as is (so nothing needs pushing).
 */
export function mergeMeta(local: MetaSide, remote: MetaSide): { meta: Record<string, unknown>; times: FieldTimes; localWon: boolean } {
  const lf = flattenMeta(local.meta);
  const rf = flattenMeta(remote.meta);
  const keys = new Set([...lf.keys(), ...rf.keys(), ...Object.keys(local.times), ...Object.keys(remote.times)]);
  const out = new Map<string, unknown>();
  const times: FieldTimes = {};
  let localWon = false;
  let newest = remote.meta.updatedAt;
  for (const k of [...keys].sort()) {
    const useLocal = tsMs(local.times[k]) > tsMs(remote.times[k]);
    const v = useLocal ? lf.get(k) : rf.get(k);
    if (useLocal && fieldJson(lf.get(k)) !== fieldJson(rf.get(k))) localWon = true;
    if (v !== undefined) out.set(k, v);
    const t = useLocal ? local.times[k] : remote.times[k];
    if (t !== undefined) {
      times[k] = t;
      newest = maxTs(newest, t);
    }
  }
  if (!localWon) return { meta: { ...remote.meta }, times, localWon };
  return { meta: unflattenMeta(out, newest), times, localWon };
}

/* ── days: union ─────────────────────────────────────────────────────────── */

/** Identity of an attempt across devices. */
export function attemptKey(a: AttemptRecord): string {
  return JSON.stringify([a.at, a.templateId, a.seed, a.raw]);
}

function compareAttempts(a: AttemptRecord, b: AttemptRecord): number {
  const ta = tsMs(a.at);
  const tb = tsMs(b.at);
  if (ta !== tb) return ta < tb ? -1 : 1;
  const ka = attemptKey(a);
  const kb = attemptKey(b);
  return ka < kb ? -1 : ka > kb ? 1 : 0;
}

function compareSessions(a: SessionRecord, b: SessionRecord): number {
  const ta = tsMs(a.startedAt);
  const tb = tsMs(b.startedAt);
  if (ta !== tb) return ta < tb ? -1 : 1;
  return a.startedAt < b.startedAt ? -1 : a.startedAt > b.startedAt ? 1 : 0;
}

/** Of two records of one session (same startedAt): the later endedAt (a closed session beats an open one). */
function laterSession(a: SessionRecord, b: SessionRecord): SessionRecord {
  const ea = a.endedAt ? tsMs(a.endedAt) : -Infinity;
  const eb = b.endedAt ? tsMs(b.endedAt) : -Infinity;
  if (ea !== eb) return ea > eb ? a : b;
  if (a.minutes !== b.minutes) return a.minutes > b.minutes ? a : b;
  return stableStringify(a) >= stableStringify(b) ? a : b;
}

/** Drop the oldest attempts until the day document fits the size budget. Deterministic. */
function fitDay(day: DayLog): DayLog {
  const json = JSON.stringify(day);
  if (json.length * 3 <= DOC_BYTES_MAX || utf8Bytes(json) <= DOC_BYTES_MAX) return day;
  const attempts = day.attempts.slice();
  while (attempts.length > 0) {
    attempts.splice(0, Math.max(1, Math.ceil(attempts.length * 0.05)));
    const next = { ...day, attempts };
    if (utf8Bytes(JSON.stringify(next)) <= DOC_BYTES_MAX) return next;
  }
  return { ...day, attempts: [] };
}

/**
 * Canonical form of a day log: attempts deduped, sorted by time and capped at
 * DAY_ATTEMPT_CAP (oldest dropped); sessions deduped by startedAt (later
 * endedAt wins) and sorted; the whole document kept under the size budget.
 */
export function normalizeDay(day: DayLog): DayLog {
  const byKey = new Map<string, AttemptRecord>();
  for (const a of day.attempts) {
    const k = attemptKey(a);
    const prev = byKey.get(k);
    if (!prev || stableStringify(a) > stableStringify(prev)) byKey.set(k, a);
  }
  let attempts = [...byKey.values()].sort(compareAttempts);
  if (attempts.length > DAY_ATTEMPT_CAP) attempts = attempts.slice(attempts.length - DAY_ATTEMPT_CAP);

  const byStart = new Map<string, SessionRecord>();
  for (const s of day.sessions) {
    const prev = byStart.get(s.startedAt);
    byStart.set(s.startedAt, prev ? laterSession(prev, s) : s);
  }
  let sessions = [...byStart.values()].sort(compareSessions);
  if (sessions.length > DAY_SESSION_CAP) sessions = sessions.slice(sessions.length - DAY_SESSION_CAP);

  return fitDay({ date: day.date, sessions, attempts, updatedAt: day.updatedAt });
}

/** Union of two logs of the same day. Commutative. */
export function mergeDays(a: DayLog, b: DayLog): DayLog {
  return normalizeDay({
    date: a.date,
    sessions: [...a.sessions, ...b.sessions],
    attempts: [...a.attempts, ...b.attempts],
    updatedAt: maxTs(a.updatedAt, b.updatedAt),
  });
}

/** Same attempts and sessions (updatedAt ignored). */
export function sameDayContent(a: DayLog, b: DayLog): boolean {
  if (a.attempts.length !== b.attempts.length || a.sessions.length !== b.sessions.length) return false;
  return stableStringify([a.attempts, a.sessions]) === stableStringify([b.attempts, b.sessions]);
}

/** The part of a day log that happened at or after `since` (used to apply a reset). */
export function dayAfter(day: DayLog, since: Timestamp): DayLog {
  const t = tsMs(since);
  return {
    ...day,
    attempts: day.attempts.filter((a) => tsMs(a.at) >= t),
    sessions: day.sessions.filter((s) => tsMs(s.startedAt) >= t),
  };
}
