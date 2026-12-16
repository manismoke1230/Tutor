/* Torque progress model: the in-memory state behind the Store, its local and
 * remote encodings, and the sanitizers that keep malformed data (corrupt
 * caches, documents from other app versions) from ever reaching the app.
 * Pure apart from the injected clock: no storage, no network. */
import type {
  AttemptRecord, DayLog, LocalDate, Meta, MistakeState, SessionRecord, Settings, SkillId, SkillState, Timestamp, VoiceName,
} from '../types';
import { WEEK1_SKILLS } from '../types';
import { addDays, toLocalDate } from '../engine/dates';
import { defaultSkillState } from '../engine/mastery';
import { sanitizePlacementRun } from '../engine/placement';
import {
  changedMetaFields, clone, dayAfter, type FieldTimes, flattenMeta, isLater, maxTs, mergeDays, mergeMeta, mergeMistakeStates,
  mergeSkillStates, normalizeDay, sameDayContent, sameRecord, stableStringify, stampAfter, tsMs, unflattenMeta, utf8Bytes,
} from './merge';

/** Days of logs kept in the local cache. */
export const LOCAL_DAYS = 60;
/** Longest answer text kept per attempt (identical on every device, so dedupe keys agree). */
export const RAW_MAX = 200;
export const EPOCH: Timestamp = '1970-01-01T00:00:00.000Z';

export const DEFAULT_SETTINGS: Settings = { voice: true, voiceName: 'glassy', motion: 'system' };
const VOICES: readonly string[] = ['glassy', 'rounded', 'airy', 'buttery'];
const MOTIONS: readonly string[] = ['system', 'reduced', 'full'];
const STATUSES: readonly string[] = ['locked', 'ready', 'learning', 'confirming', 'solid'];
const MODES: readonly string[] = ['lesson', 'practice', 'warmup', 'check', 'twin', 'review', 'placement', 'faded', 'shop', 'aleks', 'mixed'];
const SESSION_KINDS: readonly string[] = ['normal', 'short', 'bonus'];
const KEY_RE = /^[A-Za-z0-9_\-.~:@+]{1,120}$/;
const SEGMENT_RE = /^[A-Za-z0-9_\-.~:@+]+$/;

export function defaultMeta(today: LocalDate, now: Timestamp): Meta {
  return {
    version: 1,
    firstVisit: today,
    visitsToday: 0,
    settings: { ...DEFAULT_SETTINGS },
    knownSkills: ['slope-two-points'],
    updatedAt: now,
  };
}

export function defaultSkill(id: SkillId, now: Timestamp): SkillState {
  return defaultSkillState(id, id === 'w1.fraction-of-turn' ? 'ready' : 'locked', now);
}

/* ── shape checks ────────────────────────────────────────────────────────── */

type Obj = Record<string, unknown>;

export const isObject = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);

export function isTimestamp(x: unknown): x is Timestamp {
  return typeof x === 'string' && x.length <= 40 && !Number.isNaN(Date.parse(x));
}

export function isLocalDate(x: unknown): x is LocalDate {
  if (typeof x !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x)) return false;
  const m = Number(x.slice(5, 7));
  const d = Number(x.slice(8, 10));
  return m >= 1 && m <= 12 && d >= 1 && d <= 31;
}

/** An id usable inside a document id (skill ids, mistake tags). */
export function isKey(x: unknown): x is string {
  return typeof x === 'string' && KEY_RE.test(x) && x !== '.' && x !== '..';
}

/** One db path segment: letters, digits and _ - . ~ : @ + only, never "." or "..", ≤ 200 bytes. */
export function isSegment(x: unknown): x is string {
  return typeof x === 'string' && SEGMENT_RE.test(x) && x !== '.' && x !== '..' && utf8Bytes(x) <= 200;
}

const count = (x: unknown): number => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.floor(x) : 0);
const finite = (x: unknown, fallback: number): number => (typeof x === 'number' && Number.isFinite(x) ? x : fallback);
const strings = (x: unknown, max = 120): string[] =>
  Array.isArray(x) ? x.filter((s): s is string => typeof s === 'string' && s.length <= max) : [];

/** Cut a string to `max` UTF-16 units without splitting a surrogate pair. */
export function clip(s: string, max: number): string {
  if (s.length <= max) return s;
  let cut = max;
  const c = s.charCodeAt(cut - 1);
  if (c >= 0xd800 && c <= 0xdbff) cut -= 1;
  return s.slice(0, cut);
}

function optDate(out: Obj, src: Obj, key: string): void {
  if (isLocalDate(src[key])) out[key] = src[key];
  else delete out[key];
}

/* ── sanitizers: unknown → valid record (or null). Unknown extra fields are
 *    kept, so data written by a newer app version survives a round trip. ── */

export function sanitizeSettings(x: unknown, fallback: Settings = DEFAULT_SETTINGS): Settings {
  const o = isObject(x) ? x : {};
  return {
    ...o,
    voice: typeof o.voice === 'boolean' ? o.voice : fallback.voice,
    voiceName: VOICES.includes(o.voiceName as string) ? (o.voiceName as VoiceName) : fallback.voiceName,
    motion: MOTIONS.includes(o.motion as string) ? (o.motion as Settings['motion']) : fallback.motion,
    browserVoice: typeof o.browserVoice === 'string' && o.browserVoice.length > 0 && o.browserVoice.length <= 200 ? o.browserVoice : undefined,
  };
}

export function sanitizeMeta(x: unknown, today: LocalDate): Meta | null {
  if (!isObject(x)) return null;
  const out: Obj = { ...x };
  out.version = 1;
  out.firstVisit = isLocalDate(x.firstVisit) ? x.firstVisit : today;
  for (const k of ['lastVisit', 'prevVisit', 'lastGreetingDate', 'lastBriefingDate']) optDate(out, x, k);
  out.visitsToday = count(x.visitsToday);
  if (typeof x.lastGreetingId !== 'string') delete out.lastGreetingId;
  const ip = x.inProgress;
  if (isObject(ip) && isKey(ip.skillId) && (ip.stage === 'lesson' || ip.stage === 'practice') && isTimestamp(ip.startedAt)) {
    out.inProgress = { skillId: ip.skillId, stage: ip.stage, startedAt: ip.startedAt };
  } else delete out.inProgress;
  const ls = x.lastSolid;
  if (isObject(ls) && isKey(ls.skillId) && isLocalDate(ls.on)) out.lastSolid = { skillId: ls.skillId, on: ls.on };
  else delete out.lastSolid;
  const pl = x.placement;
  if (isObject(pl) && (pl.status === 'done' || pl.status === 'skipped') && isLocalDate(pl.on)) out.placement = { status: pl.status, on: pl.on };
  else delete out.placement;
  const run = x.placementRun === undefined ? null : sanitizePlacementRun(x.placementRun);
  if (run) out.placementRun = run;
  else delete out.placementRun;
  out.settings = sanitizeSettings(x.settings);
  out.knownSkills = Array.isArray(x.knownSkills) ? strings(x.knownSkills) : ['slope-two-points'];
  out.updatedAt = isTimestamp(x.updatedAt) ? x.updatedAt : EPOCH;
  return out as unknown as Meta;
}

export function sanitizeSkill(x: unknown): SkillState | null {
  if (!isObject(x) || !isKey(x.skillId) || !STATUSES.includes(x.status as string)) return null;
  const out: Obj = { ...x };
  out.lessonDone = x.lessonDone === true;
  for (const k of ['soloStreak', 'missStreak', 'attempts', 'soloCorrect', 'hintedCorrect', 'sawSolution', 'reviewStage']) {
    out[k] = count(x[k]);
  }
  out.streakContexts = strings(x.streakContexts, 40);
  for (const k of ['confirmAfter', 'solidOn', 'lastPracticed', 'nextReview']) optDate(out, x, k);
  out.updatedAt = isTimestamp(x.updatedAt) ? x.updatedAt : EPOCH;
  return out as unknown as SkillState;
}

export function sanitizeMistake(x: unknown, today: LocalDate): MistakeState | null {
  if (!isObject(x) || !isKey(x.tag)) return null;
  const out: Obj = { ...x };
  out.count = count(x.count);
  out.beatStreak = count(x.beatStreak);
  out.reviewStage = count(x.reviewStage);
  out.firstSeen = isLocalDate(x.firstSeen) ? x.firstSeen : today;
  out.lastSeen = isLocalDate(x.lastSeen) ? x.lastSeen : today;
  out.nextReview = isLocalDate(x.nextReview) ? x.nextReview : today;
  out.lastSkillId = typeof x.lastSkillId === 'string' ? x.lastSkillId : '';
  out.lastTemplateId = typeof x.lastTemplateId === 'string' ? x.lastTemplateId : '';
  out.beatDays = Array.isArray(x.beatDays) ? x.beatDays.filter(isLocalDate) : [];
  out.status = x.status === 'beaten' ? 'beaten' : 'active';
  out.updatedAt = isTimestamp(x.updatedAt) ? x.updatedAt : EPOCH;
  return out as unknown as MistakeState;
}

export function sanitizeAttempt(x: unknown): AttemptRecord | null {
  if (!isObject(x) || !isTimestamp(x.at) || typeof x.skillId !== 'string' || typeof x.templateId !== 'string') return null;
  const out: Obj = { ...x };
  out.seed = finite(x.seed, 0);
  out.context = typeof x.context === 'string' ? x.context : 'robot';
  out.mode = MODES.includes(x.mode as string) ? x.mode : 'practice';
  out.guided = x.guided === true;
  if (typeof x.retry !== 'boolean') delete out.retry;
  out.raw = typeof x.raw === 'string' ? clip(x.raw, RAW_MAX) : '';
  out.correct = x.correct === true;
  if (typeof x.almost !== 'boolean') delete out.almost;
  if (typeof x.tag !== 'string') delete out.tag;
  out.hintRung = x.hintRung === 1 || x.hintRung === 2 || x.hintRung === 3 || x.hintRung === 4 ? x.hintRung : 0;
  out.confidence = x.confidence === 'sure' || x.confidence === 'guess' ? x.confidence : null;
  out.ms = Math.max(0, finite(x.ms, 0));
  return out as unknown as AttemptRecord;
}

export function sanitizeSession(x: unknown): SessionRecord | null {
  if (!isObject(x) || !isTimestamp(x.startedAt)) return null;
  const out: Obj = { ...x };
  out.kind = SESSION_KINDS.includes(x.kind as string) ? x.kind : 'normal';
  out.minutes = Math.max(0, finite(x.minutes, 0));
  if (!isTimestamp(x.endedAt)) delete out.endedAt;
  return out as unknown as SessionRecord;
}

const notNull = <T>(v: T | null): v is T => v !== null;

export function sanitizeDay(x: unknown, expectedDate?: LocalDate): DayLog | null {
  if (!isObject(x) || !isLocalDate(x.date)) return null;
  if (expectedDate !== undefined && x.date !== expectedDate) return null;
  return normalizeDay({
    date: x.date,
    sessions: Array.isArray(x.sessions) ? x.sessions.map(sanitizeSession).filter(notNull) : [],
    attempts: Array.isArray(x.attempts) ? x.attempts.map(sanitizeAttempt).filter(notNull) : [],
    updatedAt: isTimestamp(x.updatedAt) ? x.updatedAt : EPOCH,
  });
}

/** Sync bases: skill/mistake document id → updatedAt of the newest version known to be on the server. */
export function sanitizeBases(x: unknown): Record<string, Timestamp> {
  const out: Record<string, Timestamp> = {};
  if (!isObject(x)) return out;
  for (const [k, v] of Object.entries(x)) {
    const kind = parseDocId(k)?.kind;
    if ((kind === 'skill' || kind === 'mistake') && isTimestamp(v)) out[k] = v;
  }
  return out;
}

export function sanitizeFieldTimes(x: unknown): FieldTimes {
  const out: FieldTimes = {};
  if (!isObject(x)) return out;
  let n = 0;
  for (const [k, v] of Object.entries(x)) {
    if (n >= 200) break;
    if (k.length <= 100 && isTimestamp(v)) {
      out[k] = v;
      n++;
    }
  }
  return out;
}

/* ── documents ───────────────────────────────────────────────────────────── */

export type DocKind = 'meta' | 'skill' | 'mistake' | 'day';
export type Family = 'main' | 'day';

export const META_DOC = 'meta';
export const skillDocId = (id: string): string => `skill-${id}`;
export const mistakeDocId = (tag: string): string => `mistake-${tag}`;
export const dayDocId = (date: LocalDate): string => `day-${date}`;

export function parseDocId(id: string): { kind: DocKind; key: string } | null {
  if (id === META_DOC) return { kind: 'meta', key: META_DOC };
  if (id.startsWith('skill-')) {
    const key = id.slice(6);
    return isKey(key) ? { kind: 'skill', key } : null;
  }
  if (id.startsWith('mistake-')) {
    const key = id.slice(8);
    return isKey(key) ? { kind: 'mistake', key } : null;
  }
  if (id.startsWith('day-')) {
    const key = id.slice(4);
    return isLocalDate(key) ? { kind: 'day', key } : null;
  }
  return null;
}

/** Which listener covers a document: meta/skill/mistake → 'main', days → 'day'. */
export const familyOf = (docId: string): Family => (docId.startsWith('day-') ? 'day' : 'main');

/** A remote document body: { kind, v: 1, updatedAt, date? (days), data }. Meta also
 *  carries per-field change times and, after a reset, the reset marker. */
export type RemoteBody =
  | { kind: 'meta'; v: 1; updatedAt: Timestamp; data: Meta; fields: FieldTimes; resetAt?: Timestamp }
  | { kind: 'skill'; v: 1; updatedAt: Timestamp; data: SkillState }
  | { kind: 'mistake'; v: 1; updatedAt: Timestamp; data: MistakeState }
  | { kind: 'day'; v: 1; updatedAt: Timestamp; date: LocalDate; data: DayLog };

/** The plain JSON object to hand to `set()` (canonical key order, no undefined). */
export function toPlain(body: RemoteBody): Record<string, unknown> {
  return JSON.parse(stableStringify(body)) as Record<string, unknown>;
}

/**
 * Decode a remote document. null when it is not ours to read: unknown id, a
 * different schema version (left untouched), or a body that fails the checks.
 */
export function decodeBody(docId: string, raw: Record<string, unknown>, today: LocalDate): RemoteBody | null {
  const id = parseDocId(docId);
  if (!id || raw.v !== 1 || raw.kind !== id.kind) return null;
  const data = clone(raw.data);
  switch (id.kind) {
    case 'meta': {
      const meta = sanitizeMeta(data, today);
      if (!meta) return null;
      const body: RemoteBody = { kind: 'meta', v: 1, updatedAt: meta.updatedAt, data: meta, fields: sanitizeFieldTimes(raw.fields) };
      if (isTimestamp(raw.resetAt)) body.resetAt = raw.resetAt;
      return body;
    }
    case 'skill': {
      const s = sanitizeSkill(data);
      return s && s.skillId === id.key ? { kind: 'skill', v: 1, updatedAt: s.updatedAt, data: s } : null;
    }
    case 'mistake': {
      const m = sanitizeMistake(data, today);
      return m && m.tag === id.key ? { kind: 'mistake', v: 1, updatedAt: m.updatedAt, data: m } : null;
    }
    case 'day': {
      const d = sanitizeDay(data, id.key);
      return d ? { kind: 'day', v: 1, updatedAt: d.updatedAt, date: d.date, data: d } : null;
    }
  }
}

/**
 * Should the local version of a document be written over the remote one? (Run
 * after merging.) Versions are pushed even when only their times are newer:
 * every device must build its next edit on the newest version it could know,
 * or a device whose clock runs ahead could later undo another device's edit.
 */
export function needsPush(local: RemoteBody, remote: RemoteBody): boolean {
  switch (local.kind) {
    case 'meta': {
      const r = remote.kind === 'meta' ? remote : null;
      if (!r) return true;
      if (local.resetAt !== undefined && isLater(local.resetAt, r.resetAt)) return true;
      if (changedMetaFields(local.data, r.data).length > 0) return true;
      return Object.keys(local.fields).some((k) => isLater(local.fields[k], r.fields[k]));
    }
    case 'day':
      return remote.kind !== 'day' || !sameDayContent(local.data, remote.data);
    default:
      return isLater(local.updatedAt, remote.updatedAt);
  }
}

/* ── persisted form ──────────────────────────────────────────────────────── */

export interface PersistedState {
  v: 1;
  meta: Meta;
  /** Per-field change times of meta; absent fields were never set on any device. */
  metaTimes: FieldTimes;
  skills: Record<string, SkillState>;
  mistakes: Record<string, MistakeState>;
  days: Record<string, DayLog>;
  /** Time of the latest progress reset known to this device. */
  resetAt?: Timestamp;
  /** Viewer id whose remote data this cache mirrors. */
  owner?: string;
  /** Sync bases per skill/mistake document id (see Model.bases). Absent in older caches. */
  bases?: Record<string, Timestamp>;
}

/* ── the model ───────────────────────────────────────────────────────────── */

export class Model {
  meta: Meta;
  metaTimes: FieldTimes = {};
  readonly skills = new Map<string, SkillState>();
  readonly mistakes = new Map<string, MistakeState>();
  readonly days = new Map<LocalDate, DayLog>();
  /**
   * Three-way merge bases, per skill/mistake document id: the updatedAt of the
   * newest version this device knows is (or was) on the server. Raised when a
   * remote version is merged, and when the server confirms a write of ours.
   * Never lowered, except by a reset or an account switch (which clear it).
   */
  readonly bases = new Map<string, Timestamp>();
  resetAt: Timestamp | undefined;
  owner: string | undefined;
  /** A base changed since the last takeBasesTouched() (persist, no need to notify). */
  private basesTouched = false;

  constructor(private readonly clock: () => Date) {
    this.meta = defaultMeta(this.today(), this.nowIso());
  }

  today(): LocalDate {
    return toLocalDate(this.clock());
  }

  nowIso(): Timestamp {
    return this.clock().toISOString();
  }

  private nowMs(): number {
    return this.clock().getTime();
  }

  /** Lower bound for a new change time: after `prev` and after the latest reset (so a
   *  change is never mistaken for pre-reset data, even on a device whose clock is behind). */
  private floor(prev: Timestamp | undefined): Timestamp | undefined {
    if (this.resetAt === undefined) return prev;
    return prev === undefined ? this.resetAt : maxTs(prev, this.resetAt);
  }

  /** True for a time before the latest reset. */
  private beforeReset(t: unknown): boolean {
    return this.resetAt !== undefined && tsMs(t) < tsMs(this.resetAt);
  }

  /* ── load / save ── */

  /** Replace the state with a parsed persisted value. Returns the number of records dropped as invalid. */
  load(raw: unknown): number {
    this.clearAll();
    if (!isObject(raw)) return 0;
    let dropped = 0;
    const today = this.today();
    const meta = sanitizeMeta(raw.meta, today);
    if (meta) this.meta = meta;
    else if (raw.meta !== undefined) dropped++;
    this.metaTimes = sanitizeFieldTimes(raw.metaTimes);
    const each = (x: unknown, f: (v: unknown) => void) => {
      if (isObject(x)) for (const v of Object.values(x)) f(v);
    };
    each(raw.skills, (v) => {
      const s = sanitizeSkill(v);
      if (s) this.skills.set(s.skillId, s);
      else dropped++;
    });
    each(raw.mistakes, (v) => {
      const m = sanitizeMistake(v, today);
      if (m) this.mistakes.set(m.tag, m);
      else dropped++;
    });
    each(raw.days, (v) => {
      const d = sanitizeDay(v);
      if (d) this.days.set(d.date, d);
      else dropped++;
    });
    if (isTimestamp(raw.resetAt)) this.resetAt = raw.resetAt;
    if (isSegment(raw.owner)) this.owner = raw.owner;
    // Bookkeeping, not progress: unreadable entries are dropped silently (older caches have none).
    for (const [k, t] of Object.entries(sanitizeBases(raw.bases))) this.bases.set(k, t);
    this.pruneDays();
    return dropped;
  }

  serialize(): PersistedState {
    this.pruneDays();
    const out: PersistedState = {
      v: 1,
      meta: this.meta,
      metaTimes: this.metaTimes,
      skills: Object.fromEntries(this.skills),
      mistakes: Object.fromEntries(this.mistakes),
      days: Object.fromEntries(this.days),
    };
    if (this.resetAt) out.resetAt = this.resetAt;
    if (this.owner) out.owner = this.owner;
    if (this.bases.size > 0) out.bases = Object.fromEntries(this.bases);
    return out;
  }

  /** Drop day logs older than LOCAL_DAYS. Returns true when something was dropped. */
  pruneDays(): boolean {
    const oldest = addDays(this.today(), -(LOCAL_DAYS - 1));
    let changed = false;
    for (const d of [...this.days.keys()]) {
      if (d < oldest) {
        this.days.delete(d);
        changed = true;
      }
    }
    return changed;
  }

  private clearAll(): void {
    this.meta = defaultMeta(this.today(), this.nowIso());
    this.metaTimes = {};
    this.skills.clear();
    this.mistakes.clear();
    this.days.clear();
    if (this.bases.size > 0) this.basesTouched = true;
    this.bases.clear();
    this.resetAt = undefined;
  }

  /** Wipe all progress on this device and remember when (the remote reset marker). */
  resetLocal(resetAt: Timestamp): void {
    const owner = this.owner;
    this.clearAll();
    this.meta = defaultMeta(this.today(), resetAt);
    this.resetAt = resetAt;
    this.owner = owner;
  }

  /** Bind the cache to a viewer id. 'switched' means a different account: local data was cleared. */
  adoptOwner(uid: string): 'same' | 'adopted' | 'switched' {
    if (this.owner === uid) return 'same';
    if (this.owner === undefined) {
      this.owner = uid;
      return 'adopted';
    }
    this.clearAll();
    this.owner = uid;
    return 'switched';
  }

  /* ── reads (callers get copies; the model's objects never leak) ── */

  getMeta(): Meta {
    return clone(this.meta);
  }

  getSkill(id: SkillId): SkillState {
    const s = this.skills.get(id);
    return s ? clone(s) : defaultSkill(id, this.nowIso());
  }

  allSkills(): SkillState[] {
    // Week 1 in teaching order, then later weeks by week number (the content registry has the real order).
    const order = (id: string) => {
      const i = WEEK1_SKILLS.indexOf(id as SkillId);
      if (i !== -1) return i;
      const w = /^w(\d+)\./.exec(id);
      return w ? Number(w[1]) * 100 : 100_000;
    };
    return [...this.skills.values()]
      .sort((a, b) => order(a.skillId) - order(b.skillId) || (a.skillId < b.skillId ? -1 : a.skillId > b.skillId ? 1 : 0))
      .map((s) => clone(s));
  }

  getMistakes(): MistakeState[] {
    return [...this.mistakes.values()].sort((a, b) => (a.tag < b.tag ? -1 : a.tag > b.tag ? 1 : 0)).map((m) => clone(m));
  }

  getDay(date: LocalDate): DayLog {
    const d = this.days.get(date);
    return d ? clone(d) : { date, sessions: [], attempts: [], updatedAt: this.nowIso() };
  }

  recentDays(n: number): DayLog[] {
    if (!(n > 0)) return [];
    return [...this.days.keys()]
      .sort()
      .reverse()
      .slice(0, Math.floor(n))
      .map((d) => clone(this.days.get(d) as DayLog));
  }

  /* ── writes: each returns the ids of the documents that really changed ── */

  setMeta(patch: Partial<Meta>): string[] {
    if (!isObject(patch)) return [];
    const merged: Obj = { ...this.meta, ...patch };
    for (const [k, v] of Object.entries(patch)) if (v === undefined) delete merged[k];
    merged.settings = isObject(patch.settings) ? sanitizeSettings(patch.settings, this.meta.settings) : this.meta.settings;
    merged.updatedAt = this.meta.updatedAt;
    const next = sanitizeMeta(merged, this.today());
    if (!next) return [];
    const changed = changedMetaFields(this.meta, next);
    if (changed.length === 0) return [];
    const nowMs = this.nowMs();
    let newest = this.meta.updatedAt;
    for (const k of changed) {
      this.metaTimes[k] = stampAfter(undefined, this.floor(this.metaTimes[k]), nowMs);
      newest = maxTs(newest, this.metaTimes[k]);
    }
    next.updatedAt = stampAfter(newest, this.floor(this.meta.updatedAt), nowMs);
    this.meta = next;
    return [META_DOC];
  }

  putSkill(input: SkillState): string[] {
    const clean = sanitizeSkill(input);
    if (!clean) {
      console.warn('[torque] store: ignored an invalid skill state');
      return [];
    }
    const prev = this.skills.get(clean.skillId);
    if (prev && sameRecord(prev, clean)) return [];
    clean.updatedAt = stampAfter(isObject(input) ? input.updatedAt : undefined, this.floor(prev?.updatedAt), this.nowMs());
    this.skills.set(clean.skillId, clean);
    return [skillDocId(clean.skillId)];
  }

  putMistake(input: MistakeState): string[] {
    const clean = sanitizeMistake(input, this.today());
    if (!clean) {
      console.warn('[torque] store: ignored an invalid mistake state');
      return [];
    }
    const prev = this.mistakes.get(clean.tag);
    if (prev && sameRecord(prev, clean)) return [];
    clean.updatedAt = stampAfter(isObject(input) ? input.updatedAt : undefined, this.floor(prev?.updatedAt), this.nowMs());
    this.mistakes.set(clean.tag, clean);
    return [mistakeDocId(clean.tag)];
  }

  logAttempt(input: AttemptRecord): string[] {
    const a = sanitizeAttempt(input);
    if (!a) {
      console.warn('[torque] store: ignored an invalid attempt');
      return [];
    }
    // An attempt from before the latest reset belongs to the progress that was wiped.
    if (this.beforeReset(a.at)) return [];
    const date = toLocalDate(new Date(a.at));
    const prev = this.days.get(date);
    const base: DayLog = prev ?? { date, sessions: [], attempts: [], updatedAt: EPOCH };
    const next = normalizeDay({ ...base, attempts: [...base.attempts, a] });
    if (prev && sameDayContent(prev, next)) return [];
    return this.commitDay(next);
  }

  startSession(kind: SessionRecord['kind']): string[] {
    const ids = this.closeOpenSessions(true);
    const now = this.clock();
    const date = toLocalDate(now);
    const base = this.days.get(date) ?? { date, sessions: [], attempts: [], updatedAt: EPOCH };
    let startMs = this.resetAt === undefined ? now.getTime() : Math.max(now.getTime(), tsMs(this.resetAt) + 1);
    const taken = new Set(base.sessions.map((s) => s.startedAt));
    while (taken.has(new Date(startMs).toISOString())) startMs += 1;
    const session: SessionRecord = {
      startedAt: new Date(startMs).toISOString(),
      kind: SESSION_KINDS.includes(kind) ? kind : 'normal',
      minutes: 0,
    };
    const next = normalizeDay({ ...base, sessions: [...base.sessions, session] });
    for (const id of this.commitDay(next)) if (!ids.includes(id)) ids.push(id);
    return ids;
  }

  endSession(): string[] {
    return this.closeOpenSessions(false);
  }

  /**
   * endSession: close the most recent open session at "now". startSession:
   * close every session still open (an abandoned one) at its last recorded
   * activity, so a forgotten session never counts hours of idle time.
   */
  private closeOpenSessions(abandoned: boolean): string[] {
    const ids: string[] = [];
    const nowMs = this.nowMs();
    const dates = [...this.days.keys()].sort().reverse();
    for (const date of dates) {
      const day = this.days.get(date) as DayLog;
      const open = day.sessions.filter((s) => s.endedAt === undefined);
      if (open.length === 0) continue;
      const targets = abandoned ? open : [open.reduce((a, b) => (tsMs(b.startedAt) > tsMs(a.startedAt) ? b : a))];
      const sessions = day.sessions.map((s) => {
        if (!targets.includes(s)) return s;
        const start = tsMs(s.startedAt);
        let end = nowMs;
        if (abandoned) {
          end = start;
          for (const a of day.attempts) {
            const t = tsMs(a.at);
            if (t >= start && t <= nowMs && t > end) end = t;
          }
        }
        end = Math.max(end, start);
        const elapsed = end - start;
        const minutes = elapsed > 0 ? Math.max(1, Math.round(elapsed / 60_000)) : 0;
        return { ...s, endedAt: new Date(end).toISOString(), minutes };
      });
      ids.push(...this.commitDay(normalizeDay({ ...day, sessions })));
      if (!abandoned) break;
    }
    return ids;
  }

  private commitDay(next: DayLog): string[] {
    const prev = this.days.get(next.date);
    next.updatedAt = stampAfter(undefined, this.floor(prev?.updatedAt), this.nowMs());
    this.days.set(next.date, next);
    return [dayDocId(next.date)];
  }

  /* ── sync support ── */

  docIds(family: Family): string[] {
    if (family === 'day') return [...this.days.keys()].map(dayDocId);
    return [META_DOC, ...[...this.skills.keys()].map(skillDocId), ...[...this.mistakes.keys()].map(mistakeDocId)];
  }

  /** The local version of a document, or null when there is nothing (real) to write. */
  encode(docId: string): RemoteBody | null {
    const id = parseDocId(docId);
    if (!id) return null;
    switch (id.kind) {
      case 'meta': {
        // Pure starter data (never set anywhere) is never written.
        if (Object.keys(this.metaTimes).length === 0 && this.resetAt === undefined) return null;
        const body: RemoteBody = { kind: 'meta', v: 1, updatedAt: this.meta.updatedAt, data: this.meta, fields: this.metaTimes };
        if (this.resetAt) body.resetAt = this.resetAt;
        return body;
      }
      case 'skill': {
        const s = this.skills.get(id.key);
        return s ? { kind: 'skill', v: 1, updatedAt: s.updatedAt, data: s } : null;
      }
      case 'mistake': {
        const m = this.mistakes.get(id.key);
        return m ? { kind: 'mistake', v: 1, updatedAt: m.updatedAt, data: m } : null;
      }
      case 'day': {
        const d = this.days.get(id.key);
        return d ? { kind: 'day', v: 1, updatedAt: d.updatedAt, date: d.date, data: d } : null;
      }
    }
  }

  /** Merge one remote document into the local state. Returns true when local data changed. */
  mergeRemote(body: RemoteBody): boolean {
    switch (body.kind) {
      case 'meta':
        return this.mergeMetaFrom(body.data, body.fields);
      case 'skill':
        return this.mergeRecord(skillDocId(body.data.skillId), this.skills, body.data.skillId, body.data, mergeSkillStates);
      case 'mistake':
        return this.mergeRecord(mistakeDocId(body.data.tag), this.mistakes, body.data.tag, body.data, mergeMistakeStates);
      case 'day': {
        if (body.date < addDays(this.today(), -(LOCAL_DAYS - 1))) return false;
        const incoming = this.resetAt === undefined ? body.data : dayAfter(body.data, this.resetAt);
        const local = this.days.get(body.date);
        if (!local && incoming.attempts.length === 0 && incoming.sessions.length === 0) return false;
        const merged = local ? mergeDays(local, incoming) : normalizeDay(clone(incoming));
        // The remote copy already holds everything we have: adopt it as is, so every
        // device ends with the same version (updatedAt included) and nothing is pushed.
        if (sameDayContent(merged, incoming)) merged.updatedAt = incoming.updatedAt;
        if (local && sameDayContent(local, merged) && local.updatedAt === merged.updatedAt) return false;
        this.days.set(body.date, merged);
        return true;
      }
    }
  }

  /**
   * Three-way merge of one remote skill/mistake version against the local one,
   * using the base (the newest version this device knows was on the server):
   *   • nothing newer than the base (an echo of our own write, a re-delivery, a
   *     stale cached copy): the local version stands;
   *   • local unchanged since the base (or the same content): the remote version
   *     is adopted as is;
   *   • changed on both sides since the base, or no base and they differ: the
   *     progress-preserving merge, stamped after both so it is pushed.
   * Afterwards the local version either equals the remote one or is newer than
   * it (and so is pushed): devices always converge.
   */
  private mergeRecord<T extends SkillState | MistakeState>(
    docId: string, records: Map<string, T>, key: string, remote: T, combine: (a: T, b: T) => T,
  ): boolean {
    if (this.beforeReset(remote.updatedAt)) return false;
    const local = records.get(key);
    const base = this.bases.get(docId);
    this.raiseBase(docId, remote.updatedAt);
    const adopt = (): boolean => {
      if (local && stableStringify(local) === stableStringify(remote)) return false;
      records.set(key, clone(remote));
      return true;
    };
    if (!local) return adopt();
    if (base !== undefined && !isLater(remote.updatedAt, base)) {
      if (sameRecord(local, remote)) {
        // The version we know is on the server, with our content: take its exact stamp.
        return remote.updatedAt === base ? adopt() : false;
      }
      if (isLater(local.updatedAt, remote.updatedAt)) return false;
      // Local stands, so it must supersede the remote copy to be pushed.
      records.set(key, { ...local, updatedAt: this.stampPast(local.updatedAt, remote.updatedAt) });
      return true;
    }
    if (sameRecord(local, remote) || local.updatedAt === base) return adopt();
    const merged = combine(local, remote);
    if (sameRecord(merged, remote)) return adopt();
    if (sameRecord(merged, local) && isLater(local.updatedAt, remote.updatedAt)) return false;
    merged.updatedAt = this.stampPast(local.updatedAt, remote.updatedAt);
    records.set(key, merged);
    return true;
  }

  /** A change time after both versions (and after the latest reset). */
  private stampPast(a: Timestamp, b: Timestamp): Timestamp {
    return stampAfter(undefined, this.floor(maxTs(a, b)), this.nowMs());
  }

  private raiseBase(docId: string, t: Timestamp): void {
    if (!isLater(t, this.bases.get(docId))) return;
    this.bases.set(docId, t);
    this.basesTouched = true;
  }

  /** The server confirmed this version of a skill/mistake document (our own write, or its echo). */
  confirmBase(docId: string, updatedAt: Timestamp): void {
    const kind = parseDocId(docId)?.kind;
    if ((kind === 'skill' || kind === 'mistake') && isTimestamp(updatedAt)) this.raiseBase(docId, updatedAt);
  }

  /** True once after any base changed (the cache needs saving). */
  takeBasesTouched(): boolean {
    const touched = this.basesTouched;
    this.basesTouched = false;
    return touched;
  }

  private mergeMetaFrom(remoteMeta: Meta, remoteTimes: FieldTimes): boolean {
    let meta = remoteMeta;
    let times = remoteTimes;
    if (this.resetAt !== undefined) {
      // Fields changed before the latest reset (written by a device that had not
      // heard of it) do not count: the local value stands for them.
      const stale = Object.keys(remoteTimes).filter((k) => this.beforeReset(remoteTimes[k]));
      if (stale.length > 0) {
        const fields = flattenMeta(remoteMeta);
        const mine = flattenMeta(this.meta);
        times = { ...remoteTimes };
        for (const k of stale) {
          delete times[k];
          const v = mine.get(k);
          if (v === undefined) fields.delete(k);
          else fields.set(k, v);
        }
        meta = (sanitizeMeta(unflattenMeta(fields, remoteMeta.updatedAt), this.today()) ?? remoteMeta);
      }
    }
    const m = mergeMeta({ meta: this.meta, times: this.metaTimes }, { meta, times });
    const next = sanitizeMeta(m.meta, this.today());
    if (!next) return false;
    const changed =
      changedMetaFields(this.meta, next).length > 0 ||
      this.meta.updatedAt !== next.updatedAt ||
      stableStringify(this.metaTimes) !== stableStringify(m.times);
    this.meta = clone(next);
    this.metaTimes = m.times;
    return changed;
  }

  /**
   * Apply a progress reset made at `resetAt` (here or on another device):
   * everything last changed before it goes. Returns true when the reset is new.
   */
  applyReset(resetAt: Timestamp): boolean {
    if (!isLater(resetAt, this.resetAt)) return false;
    this.resetAt = resetAt;
    const cut = tsMs(resetAt);
    // Meta: back to defaults, except fields changed at or after the reset.
    const kept = Object.entries(this.metaTimes).filter(([, t]) => tsMs(t) >= cut);
    const current = flattenMeta(this.meta);
    const fields = flattenMeta(defaultMeta(this.today(), resetAt));
    for (const [k] of kept) {
      const v = current.get(k);
      if (v === undefined) fields.delete(k);
      else fields.set(k, v);
    }
    let newest = resetAt;
    for (const [, t] of kept) newest = maxTs(newest, t);
    this.meta = sanitizeMeta(unflattenMeta(fields, newest), this.today()) ?? defaultMeta(this.today(), resetAt);
    this.metaTimes = Object.fromEntries(kept);
    for (const [k, s] of [...this.skills]) if (tsMs(s.updatedAt) < cut) this.skills.delete(k);
    for (const [k, m] of [...this.mistakes]) if (tsMs(m.updatedAt) < cut) this.mistakes.delete(k);
    for (const [k, t] of [...this.bases]) {
      if (tsMs(t) < cut) {
        this.bases.delete(k);
        this.basesTouched = true;
      }
    }
    for (const [d, day] of [...this.days]) {
      const rest = dayAfter(day, resetAt);
      if (rest.attempts.length === 0 && rest.sessions.length === 0) this.days.delete(d);
      else this.days.set(d, { ...rest, updatedAt: maxTs(rest.updatedAt, resetAt) });
    }
    return true;
  }

  /** Merge another copy of this device's cache (written by another tab). Returns true when local data changed. */
  mergeLocalCopy(other: Model): boolean {
    let changed = false;
    if (other.resetAt && this.applyReset(other.resetAt)) changed = true;
    const cut = tsMs(this.resetAt);
    if (this.mergeMetaFrom(other.meta, other.metaTimes)) changed = true;
    for (const s of other.skills.values()) {
      if (tsMs(s.updatedAt) < cut) continue;
      const local = this.skills.get(s.skillId);
      if (!local || isLater(s.updatedAt, local.updatedAt)) {
        this.skills.set(s.skillId, clone(s));
        changed = true;
      }
    }
    for (const m of other.mistakes.values()) {
      if (tsMs(m.updatedAt) < cut) continue;
      const local = this.mistakes.get(m.tag);
      if (!local || isLater(m.updatedAt, local.updatedAt)) {
        this.mistakes.set(m.tag, clone(m));
        changed = true;
      }
    }
    for (const day of other.days.values()) {
      const incoming = this.resetAt ? dayAfter(day, this.resetAt) : day;
      if (incoming.attempts.length === 0 && incoming.sessions.length === 0) continue;
      const local = this.days.get(day.date);
      const merged = local ? mergeDays(local, incoming) : normalizeDay(clone(incoming));
      if (!local || !sameDayContent(local, merged)) {
        this.days.set(day.date, merged);
        changed = true;
      }
    }
    if (!this.owner && other.owner) {
      this.owner = other.owner;
      changed = true;
    }
    // The other tab may know newer server versions (bases only rise).
    for (const [k, t] of other.bases) if (tsMs(t) >= cut) this.raiseBase(k, t);
    return changed;
  }
}
