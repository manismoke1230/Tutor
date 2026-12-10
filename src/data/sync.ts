/* Sync engine: mirrors the model to the artifact db, the cross-device source
 * of truth, under the viewer's private collection.
 *
 *   data/users/<uid>/meta                      { kind:'meta',    v:1, updatedAt, fields, resetAt?, data }
 *   data/users/<uid>/skill-<skillId>           { kind:'skill',   v:1, updatedAt, data }
 *   data/users/<uid>/mistake-<tag>             { kind:'mistake', v:1, updatedAt, data }
 *   data/users/<uid>/day-<YYYY-MM-DD>          { kind:'day',     v:1, updatedAt, date, data }
 *
 * Two listeners: kind in [meta, skill, mistake], and kind == day with
 * date ≥ today − 45. Platform rules honoured here:
 *   • nothing is written for a listener's documents before that listener has
 *     delivered a definitive (fromCache: false) snapshot;
 *   • one write at a time per document; bursts coalesce (a write is built from
 *     the latest state when it starts); identical content is never rewritten;
 *   • writes happen only for real differences (never to refresh unchanged
 *     data), and day documents outside the listener window are never written
 *     blind;
 *   • skill/mistake documents merge three-way (Model.mergeRemote): the model's
 *     base for a document is raised when the server confirms our write, or when
 *     its echo arrives (whichever comes first), so an echo never undoes a newer
 *     local change;
 *   • loading is time-limited (10 s → 'offline'); a live listener is never
 *     replaced; a dead one (error callback) is resubscribed with backoff;
 *   • error codes: invalid_argument/transform_error → don't retry;
 *     resource_exhausted → back off; quota_exceeded → don't retry, 'offline';
 *     unavailable/unknown → retry once soon, then back off (≤ 60 s);
 *     revoked/not_granted/capability_* → stop, 'local'. */
import type { CollectionReference, DbApi, DocumentSnapshot, Query, QuerySnapshot, Unsubscribe, UserApi } from '../platform/api';
import { errorText } from '../platform/claude';
import { addDays, toLocalDate } from '../engine/dates';
import type { LocalDate } from '../types';
import { dayAfter, isLater, stableStringify, tsMs } from './merge';
import { decodeBody, type Family, familyOf, isSegment, META_DOC, type Model, needsPush, type RemoteBody, toPlain } from './model';

export type SyncState = 'local' | 'syncing' | 'synced' | 'offline';

/** Where the remote capabilities come from (the artifact runtime, or fakes in tests). */
export interface RemoteProvider {
  user(): Promise<UserApi | null>;
  db(): Promise<DbApi | null>;
}

export interface SyncDeps {
  model: Model;
  remote: RemoteProvider;
  namespace: string;
  now(): Date;
  random(): number;
  /** Local data changed because remote data was merged in: persist and notify. */
  onMerged(): void;
  /** Only sync bookkeeping kept in the local cache (merge bases) changed: persist, no need to notify. */
  onPersist(): void;
  /** The sync state may have changed. */
  onStateChange(): void;
  /** Bind local data to this viewer. True when local data was replaced (another account's cache). */
  adoptOwner(uid: string): boolean;
}

export const LOAD_TIMEOUT_MS = 10_000;
export const FLUSH_DELAY_MS = 300;
/** Writes pending longer than this show as 'syncing' (shorter blips stay 'synced', no flicker). */
export const SYNCING_GRACE_MS = 2_000;
/** Writes pending longer than this show as 'offline'. */
export const STALLED_MS = 15_000;
export const DAY_WINDOW_DAYS = 45;
const MAX_INFLIGHT = 3;
const BACKOFF_MIN_MS = 2_000;
const BACKOFF_MAX_MS = 60_000;

type Phase = 'idle' | 'connecting' | 'running' | 'stopped';
type WriteResult = 'ok' | 'retry' | 'quota' | 'failed' | 'stopped';

interface Listener {
  family: Family;
  /** Bumped on every (re)subscribe; callbacks from older generations are ignored. */
  gen: number;
  alive: boolean;
  definitive: boolean;
  unsub: Unsubscribe | null;
  /** Last delivered snapshot per document id (identity tells unchanged documents apart). */
  snaps: Map<string, DocumentSnapshot>;
  failures: number;
  retryTimer: ReturnType<typeof setTimeout> | null;
  /** Day listener: the first date it covers. */
  windowStart: LocalDate | null;
}

interface RemoteEntry {
  /** Canonical JSON of the confirmed remote body; null = known not to exist. */
  json: string | null;
  /** Decoded body; null when unreadable. */
  body: RemoteBody | null;
  /** Written by a newer schema version (v > 1): never overwritten by this one. */
  foreign: boolean;
  /** Event sequence number of the delivery. */
  seq: number;
}

interface Written {
  json: string | null;
  seq: number;
}

const TERMINAL = new Set(['revoked', 'not_granted', 'capability_disabled', 'capability_removed']);
const KNOWN = new Set([...TERMINAL, 'invalid_argument', 'resource_exhausted', 'quota_exceeded', 'unavailable', 'transform_error']);

/** The db error code of a rejection (unknown codes count as 'unavailable'). */
export function errorCode(err: unknown): string {
  if (err instanceof TypeError) return 'invalid_argument';
  const code = err !== null && typeof err === 'object' ? (err as { code?: unknown }).code : undefined;
  return typeof code === 'string' && KNOWN.has(code) ? code : 'unavailable';
}

/** The viewer's private collection ('main') or a namespaced sub-collection; null if unusable. */
export function collectionPath(uid: string, namespace: string): string | null {
  if (!isSegment(uid)) return null;
  if (namespace === 'main') return `data/users/${uid}`;
  return isSegment(namespace) ? `data/users/${uid}/ns/${namespace}` : null;
}

function newListener(family: Family): Listener {
  return { family, gen: 0, alive: false, definitive: false, unsub: null, snaps: new Map(), failures: 0, retryTimer: null, windowStart: null };
}

export class SyncEngine {
  private phase: Phase = 'idle';
  private col: CollectionReference | null = null;
  private readonly listeners: Record<Family, Listener> = { main: newListener('main'), day: newListener('day') };
  /** Confirmed remote view, per document id. */
  private readonly remote = new Map<string, RemoteEntry>();
  /** What this page last wrote, per document id (null = deleted). */
  private readonly written = new Map<string, Written>();
  /** Sets in flight, per document id: their canonical JSON, and whether another version was
   *  delivered meanwhile (then the order on the server is unknown: the echo decides). */
  private readonly sending = new Map<string, { json: string; raced: boolean }>();
  private readonly dirty = new Set<string>();
  private readonly deletes = new Set<string>();
  private readonly inflight = new Set<string>();
  /** Deletions in flight (they run one at a time). */
  private readonly deletingNow = new Set<string>();
  /** Documents whose last write was refused ('quota' | 'refused' | 'error'): not retried until they
   *  change, the remote copy makes them moot, or (quota) the store accepts another write. */
  private readonly failed = new Map<string, string>();
  /** Why we are offline: 'timeout' | 'listener' | 'unavailable'. */
  private readonly offline = new Set<string>();
  /** True once the reset marker (remote meta) has been read definitively: merging may start. */
  private resetKnown = false;
  /** A reset is being pushed: the meta document (reset marker) goes first, deletions after. */
  private metaFirst = false;
  private seq = 0;
  private backoffMs = 0;
  private retryAt = 0;
  private pendingSince: number | null = null;
  private loadTimer: ReturnType<typeof setTimeout> | null = null;
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingTimers: ReturnType<typeof setTimeout>[] = [];
  private idleWaiters: Array<() => void> = [];
  private lastState: SyncState = 'local';

  constructor(private readonly deps: SyncDeps) {}

  /* ── public ── */

  state(): SyncState {
    if (this.phase === 'idle' || this.phase === 'stopped') return 'local';
    if (this.offline.size > 0 || this.failed.size > 0) return 'offline';
    if (this.phase === 'connecting' || !this.bothDefinitive()) return 'syncing';
    if (this.pendingSince !== null) {
      const age = this.nowMs() - this.pendingSince;
      if (age >= STALLED_MS) return 'offline';
      if (age >= SYNCING_GRACE_MS) return 'syncing';
    }
    return 'synced';
  }

  start(): void {
    if (this.phase !== 'idle') return;
    this.phase = 'connecting';
    this.lastState = this.state();
    this.armLoadTimer();
    this.connect().catch((err: unknown) => {
      console.warn('[torque] sync: could not connect', errorText(err));
      this.stop();
    });
  }

  /** Local changes to these documents: push them once it is safe. */
  markDirty(ids: readonly string[]): void {
    if (this.phase !== 'connecting' && this.phase !== 'running') return;
    for (const id of ids) {
      if (familyOf(id) === 'day' && this.listeners.day.windowStart !== null && !this.inWindow(id)) continue;
      this.failed.delete(id);
      this.dirty.add(id);
    }
    this.scheduleFlush();
    this.trackPending();
    this.emit();
  }

  /** Push pending writes now (the page is being hidden). */
  flushNow(): void {
    if (this.phase !== 'running') return;
    if (this.flushTimer !== null) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    this.flush();
  }

  /** Connectivity probably came back: retry without waiting out the backoff. */
  nudge(): void {
    if (this.phase !== 'running') return;
    this.retryAt = 0;
    this.backoffMs = 0;
    if (this.retryTimer !== null) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (this.dirty.size > 0 || this.deletes.size > 0) this.scheduleFlush(0);
  }

  /**
   * The model was just reset locally: write the reset marker (meta), then
   * delete every other remote document we know of, one at a time. Resolves
   * when done or after `waitMs` (the queue carries on in the background, and
   * the persisted marker finishes the job on a later visit if need be).
   */
  async reset(waitMs: number): Promise<void> {
    if (this.phase !== 'connecting' && this.phase !== 'running') return;
    this.dirty.clear();
    this.failed.clear();
    for (const [id, e] of this.remote) if (id !== META_DOC && e.json !== null) this.deletes.add(id);
    for (const [id, w] of this.written) if (id !== META_DOC && w.json !== null) this.deletes.add(id);
    await this.collectOldDays();
    if (this.phase !== 'connecting' && this.phase !== 'running') return;
    this.dirty.add(META_DOC);
    this.metaFirst = true;
    this.scheduleFlush(0);
    this.trackPending();
    this.emit();
    await this.whenIdle(waitMs);
  }

  /** Stop syncing for good (tests, or terminal errors). */
  dispose(): void {
    this.stop();
  }

  /* ── connecting ── */

  private async connect(): Promise<void> {
    const userP = Promise.resolve()
      .then(() => this.deps.remote.user())
      .catch(() => null);
    const dbP = Promise.resolve()
      .then(() => this.deps.remote.db())
      .catch(() => null);
    const user = await userP;
    if (this.phase !== 'connecting') return;
    if (!user || typeof user.id !== 'function') return this.stop();
    let uid: unknown = null;
    try {
      uid = await user.id();
    } catch {
      uid = null;
    }
    if (this.phase !== 'connecting') return;
    if (typeof uid !== 'string' || uid === '') return this.stop();
    const db = await dbP;
    if (this.phase !== 'connecting') return;
    if (!db || typeof db.collection !== 'function') return this.stop();
    const path = collectionPath(uid, this.deps.namespace);
    if (!path) {
      console.warn('[torque] sync: unusable storage path; progress stays on this device');
      return this.stop();
    }
    try {
      this.col = db.collection(path);
    } catch (err) {
      console.warn('[torque] sync: the store refused the collection path', errorText(err));
      return this.stop();
    }
    let switched = false;
    try {
      switched = this.deps.adoptOwner(uid);
    } catch (err) {
      console.warn('[torque] sync: could not bind local data to this viewer', errorText(err));
    }
    if (switched) {
      this.dirty.clear();
      this.deletes.clear();
      this.failed.clear();
    }
    this.phase = 'running';
    this.subscribe('main');
    this.subscribe('day');
    this.trackPending();
    this.emit();
  }

  private stop(reason?: string): void {
    if (this.phase === 'stopped') return;
    const wasActive = this.phase !== 'idle';
    this.phase = 'stopped';
    if (reason) console.warn(`[torque] sync stopped (${reason}); progress stays on this device`);
    for (const L of Object.values(this.listeners)) {
      L.alive = false;
      L.gen++;
      if (L.unsub) {
        try {
          L.unsub();
        } catch {
          /* ignore */
        }
      }
      L.unsub = null;
      if (L.retryTimer !== null) clearTimeout(L.retryTimer);
      L.retryTimer = null;
    }
    for (const t of [this.loadTimer, this.flushTimer, this.retryTimer, ...this.pendingTimers]) if (t !== null) clearTimeout(t);
    this.loadTimer = this.flushTimer = this.retryTimer = null;
    this.pendingTimers = [];
    this.pendingSince = null;
    this.offline.clear();
    this.failed.clear();
    this.releaseIdleWaiters();
    if (wasActive) this.emit();
  }

  /* ── listeners ── */

  private subscribe(family: Family): void {
    const col = this.col;
    const L = this.listeners[family];
    if (!col || this.phase !== 'running') return;
    const gen = ++L.gen;
    L.alive = true;
    L.definitive = false;
    L.snaps = new Map();
    L.unsub = null;
    this.armLoadTimer();
    let unsub: Unsubscribe | null = null;
    try {
      let q: Query;
      if (family === 'main') {
        q = col.where('kind', 'in', ['meta', 'skill', 'mistake']);
      } else {
        L.windowStart = addDays(toLocalDate(this.deps.now()), -DAY_WINDOW_DAYS);
        q = col.where('kind', '==', 'day').where('date', '>=', L.windowStart);
      }
      unsub = q.onSnapshot(
        (snap) => this.onSnapshot(L, gen, snap),
        (err) => this.onListenerError(L, gen, err),
      );
    } catch (err) {
      this.onListenerError(L, gen, err);
      return;
    }
    if (L.gen === gen && L.alive) L.unsub = unsub;
    else if (unsub) {
      try {
        unsub();
      } catch {
        /* ignore */
      }
    }
    if (this.listeners.main.alive && this.listeners.day.alive) this.offline.delete('listener');
  }

  private onListenerError(L: Listener, gen: number, err: unknown): void {
    if (L.gen !== gen || !L.alive || this.phase !== 'running') return;
    L.alive = false;
    L.definitive = false;
    L.unsub = null;
    const code = errorCode(err);
    if (TERMINAL.has(code)) return this.stop(code);
    // An error ends the loading state; the listener is dead, so a fresh
    // onSnapshot (after a pause) is the only way back.
    this.clearLoadTimer();
    this.offline.add('listener');
    if (code === 'invalid_argument' || code === 'transform_error') {
      console.warn(`[torque] sync: the store refused a subscription (${code}); not retrying`);
      this.emit();
      return;
    }
    L.failures++;
    const base = code === 'resource_exhausted' ? 10_000 : BACKOFF_MIN_MS;
    const delay = this.jitter(Math.min(BACKOFF_MAX_MS, base * 2 ** Math.min(L.failures - 1, 6)));
    if (L.failures === 1 || L.failures % 5 === 0) {
      console.warn(`[torque] sync: subscription lost (${code}); retrying in ${Math.round(delay / 1000)} s`);
    }
    L.retryTimer = setTimeout(() => {
      L.retryTimer = null;
      this.subscribe(L.family);
    }, delay);
    this.trackPending();
    this.emit();
  }

  private onSnapshot(L: Listener, gen: number, snap: QuerySnapshot): void {
    if (L.gen !== gen || !L.alive || this.phase !== 'running') return;
    let docs: readonly DocumentSnapshot[] = [];
    let fromCache = true;
    let snapPending = false;
    try {
      docs = Array.isArray(snap.docs) ? snap.docs : [];
      fromCache = snap.metadata?.fromCache !== false;
      snapPending = snap.metadata?.hasPendingWrites === true;
    } catch {
      return;
    }
    const seq = ++this.seq;
    const today = toLocalDate(this.deps.now());
    const changed = new Set<string>();
    const present = new Set<string>();
    for (const doc of docs) {
      let id: unknown;
      let data: Record<string, unknown> | undefined;
      try {
        id = doc.id;
        if (typeof id !== 'string' || familyOf(id) !== L.family) continue;
        present.add(id);
        if (L.snaps.get(id) === doc) continue; // same object: unchanged since the last delivery
        L.snaps.set(id, doc);
        const pending = typeof doc.metadata?.hasPendingWrites === 'boolean' ? doc.metadata.hasPendingWrites : snapPending;
        // This page's own unconfirmed write: wait for the confirmed copy.
        if (pending) continue;
        data = doc.exists === false ? undefined : doc.data();
      } catch {
        continue;
      }
      if (!data || typeof data !== 'object') continue;
      const json = stableStringify(data);
      const prev = this.remote.get(id);
      if (prev && prev.json === json) {
        prev.seq = seq;
        continue;
      }
      const foreign = typeof data.v === 'number' && data.v > 1;
      this.remote.set(id, { json, body: foreign ? null : decodeBody(id, data, today), foreign, seq });
      const out = this.sending.get(id);
      if (out && out.json !== json) out.raced = true;
      changed.add(id);
    }
    if (!fromCache) {
      // Only a definitive snapshot proves absence (cached ones can be partial).
      for (const id of [...L.snaps.keys()]) if (!present.has(id)) L.snaps.delete(id);
      for (const [id, e] of this.remote) {
        if (e.json === null || familyOf(id) !== L.family || present.has(id)) continue;
        if (L.family === 'day' && !this.inWindow(id)) continue;
        this.remote.set(id, { json: null, body: null, foreign: false, seq });
        changed.add(id);
      }
    }
    let first: Family | null = null;
    if (!fromCache && !L.definitive) {
      L.definitive = true;
      L.failures = 0;
      first = L.family;
    }
    if (this.listeners.main.alive && this.listeners.day.alive) this.offline.delete('listener');
    if (this.bothDefinitive()) {
      this.clearLoadTimer();
      this.offline.delete('timeout');
    }
    this.reconcile(changed, first);
    this.trackPending();
    this.emit();
  }

  /* ── merging and deciding what to push ── */

  private reconcile(changed: Set<string>, first: Family | null): void {
    const model = this.deps.model;
    let fullMain = first === 'main';
    let fullDay = first === 'day';
    if (!this.resetKnown) {
      // Nothing merges until the meta document (and its reset marker) has been read definitively.
      if (!this.listeners.main.definitive) return;
      this.resetKnown = true;
      fullMain = true;
      fullDay = true;
    }
    let merged = false;
    const metaBody = this.remote.get(META_DOC)?.body;
    const remoteReset = metaBody?.kind === 'meta' ? metaBody.resetAt : undefined;
    if (remoteReset !== undefined && isLater(remoteReset, model.resetAt)) {
      if (model.applyReset(remoteReset)) merged = true;
      fullMain = true;
      fullDay = true;
    }
    const resetAt = model.resetAt;

    const ids = new Set(changed);
    if (fullMain || fullDay) {
      for (const id of this.remote.keys()) {
        const f = familyOf(id);
        if ((f === 'main' && fullMain) || (f === 'day' && fullDay)) ids.add(id);
      }
    }
    for (const id of ids) {
      const e = this.remote.get(id);
      if (!e || !e.body) continue;
      let body = e.body;
      if (resetAt !== undefined) {
        if (tsMs(body.updatedAt) < tsMs(resetAt)) {
          // Left over from before a reset: never merged, removed once safe.
          this.queueDelete(id);
          continue;
        }
        if (body.kind === 'day') body = { ...body, data: dayAfter(body.data, resetAt) };
      }
      try {
        // The echo of our own write (it may arrive before the write's promise resolves).
        if ((body.kind === 'skill' || body.kind === 'mistake') && this.isOwnWrite(id, e.json)) model.confirmBase(id, body.updatedAt);
        if (model.mergeRemote(body)) merged = true;
      } catch (err) {
        console.warn('[torque] sync: could not merge a remote record', errorText(err));
      }
    }

    const pushIds = new Set(ids);
    if (fullMain) for (const id of model.docIds('main')) pushIds.add(id);
    if (fullDay) for (const id of model.docIds('day')) pushIds.add(id);
    for (const id of pushIds) this.evaluatePush(id);
    if (this.deletes.size > 0 && this.dirty.has(META_DOC)) this.metaFirst = true;

    const basesTouched = model.takeBasesTouched();
    if (merged) {
      try {
        this.deps.onMerged();
      } catch (err) {
        console.warn('[torque] sync: change handler failed', errorText(err));
      }
    } else if (basesTouched) this.persist();
    if (this.dirty.size > 0 || this.deletes.size > 0) this.scheduleFlush();
  }

  /** The JSON of a set this page has in flight or completed last, for this document. */
  private isOwnWrite(id: string, json: string | null): boolean {
    return json !== null && (this.sending.get(id)?.json === json || this.written.get(id)?.json === json);
  }

  private persist(): void {
    try {
      this.deps.onPersist();
    } catch (err) {
      console.warn('[torque] sync: could not persist sync bookkeeping', errorText(err));
    }
  }

  /** Mark a document dirty when the local version must be written over the remote one. */
  private evaluatePush(id: string): void {
    if (!this.listeners[familyOf(id)].definitive) return;
    const wanted = this.wantsPush(id);
    if (this.failed.has(id)) {
      // A refused write is not retried on its own, and is moot once the remote copy needs nothing from us.
      if (!wanted) this.failed.delete(id);
      return;
    }
    if (wanted) this.dirty.add(id);
  }

  private wantsPush(id: string): boolean {
    const local = this.deps.model.encode(id);
    if (!local) return false;
    if (local.kind === 'day' && !this.inWindow(id)) return false;
    const e = this.remote.get(id);
    if (!e || e.json === null) return true; // missing remotely
    if (e.foreign) return false; // a newer app version wrote it: leave it alone
    return !e.body || needsPush(local, e.body); // unreadable copies are repaired
  }

  private queueDelete(id: string): void {
    if (id === META_DOC) return; // the meta document is replaced, never deleted
    if (this.deps.model.encode(id)) return; // a newer local version will replace it
    this.deletes.add(id);
  }

  /** Reset: also find day documents older than the listener window (never delivered to us). */
  private async collectOldDays(): Promise<void> {
    const col = this.col;
    const start = this.listeners.day.windowStart;
    if (!col || start === null || this.phase !== 'running') return;
    try {
      const snap = await col.where('kind', '==', 'day').where('date', '<', start).get();
      const seq = ++this.seq;
      for (const doc of snap.docs) {
        if (typeof doc.id !== 'string' || familyOf(doc.id) !== 'day') continue;
        const data = doc.data();
        // Known to exist now (outside the listener window, so never merged).
        this.remote.set(doc.id, { json: data ? stableStringify(data) : '{}', body: null, foreign: false, seq });
        this.deletes.add(doc.id);
      }
    } catch (err) {
      console.warn('[torque] sync: could not list old day logs for the reset', errorText(err));
    }
  }

  /* ── writing ── */

  private scheduleFlush(delay = FLUSH_DELAY_MS): void {
    if (this.phase !== 'running') return;
    if (this.flushTimer !== null) {
      if (delay > 0) return;
      clearTimeout(this.flushTimer);
    }
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      this.flush();
    }, delay);
  }

  private flush(): void {
    if (this.phase !== 'running' || !this.resetKnown) return;
    if (this.retryAt > this.nowMs()) {
      this.armRetry();
      return;
    }
    if (this.metaFirst) {
      if (this.dirty.has(META_DOC) || this.inflight.has(META_DOC)) {
        if (!this.inflight.has(META_DOC) && this.listeners.main.definitive) void this.runDoc(META_DOC);
        this.trackPending();
        this.emit();
        return; // everything else waits for the reset marker
      }
      this.metaFirst = false;
    }
    let deleting = this.deletingNow.size > 0;
    for (const id of new Set([...this.dirty, ...this.deletes])) {
      if (this.inflight.size >= MAX_INFLIGHT) break;
      if (this.inflight.has(id) || !this.listeners[familyOf(id)].definitive) continue;
      const isDelete = !this.dirty.has(id);
      if (isDelete && deleting) continue; // deletions go one at a time
      if (isDelete) deleting = true;
      void this.runDoc(id);
    }
    this.trackPending();
    this.emit();
  }

  /** Write one document until it has nothing pending; the body is rebuilt from the latest state each round. */
  private async runDoc(id: string): Promise<void> {
    this.inflight.add(id);
    try {
      await this.drainDoc(id);
    } catch (err) {
      console.warn(`[torque] sync: writing ${id} failed unexpectedly`, errorText(err));
      this.failed.set(id, 'error');
    } finally {
      this.inflight.delete(id);
      if (id === META_DOC && !this.dirty.has(META_DOC)) this.metaFirst = false;
      if (this.phase === 'running') {
        const more = [...this.dirty, ...this.deletes].some(
          (d) => !this.inflight.has(d) && this.listeners[familyOf(d)].definitive && !(this.deletingNow.size > 0 && !this.dirty.has(d)),
        );
        if (more && this.retryTimer === null) this.scheduleFlush(0);
        this.trackPending();
        if (this.isIdle()) this.releaseIdleWaiters();
      }
      this.emit();
    }
  }

  private async drainDoc(id: string): Promise<void> {
    while (this.phase === 'running' && this.resetKnown && this.listeners[familyOf(id)].definitive) {
      const op = this.nextOp(id);
      if (!op) break;
      if (!op.body) {
        if (this.deletingNow.size > 0) {
          this.deletes.add(id); // another deletion is running: wait for it
          break;
        }
        this.deletingNow.add(id);
      }
      let result: WriteResult;
      const out = op.body && op.json !== null ? { json: op.json, raced: false } : null;
      if (out) this.sending.set(id, out);
      try {
        result = await this.write(id, op.body);
      } finally {
        this.deletingNow.delete(id);
        if (out && this.sending.get(id) === out) this.sending.delete(id);
      }
      if (result === 'ok') {
        this.written.set(id, { json: op.json, seq: ++this.seq });
        if (op.body && (op.body.kind === 'skill' || op.body.kind === 'mistake') && out) {
          // The server holds our version now, unless another version came in meanwhile
          // (then its order is unknown: the echo of ours, if it comes, confirms it).
          if (!out.raced || this.remote.get(id)?.json === op.json) this.deps.model.confirmBase(id, op.body.updatedAt);
          if (this.deps.model.takeBasesTouched()) this.persist();
        }
        this.onWriteOk();
        continue;
      }
      if (result === 'retry') {
        if (op.body) this.dirty.add(id);
        else this.deletes.add(id);
        this.armRetry();
      } else if (result === 'quota') {
        this.failed.set(id, 'quota');
      } else if (result === 'failed') {
        this.failed.set(id, 'refused');
      }
      break;
    }
  }

  /** The next write for a document: a set (body), a delete (null body), or nothing. */
  private nextOp(id: string): { body: RemoteBody | null; json: string | null } | null {
    if (familyOf(id) === 'day' && !this.inWindow(id)) {
      // Outside the listener window we cannot see the remote copy: never write it blind.
      this.dirty.delete(id);
      if (!this.deletes.has(id)) return null;
    }
    if (this.dirty.has(id) && this.remote.get(id)?.foreign) {
      this.dirty.delete(id); // never overwrite a newer schema version's document
    }
    if (this.dirty.has(id)) {
      this.dirty.delete(id);
      const body = this.deps.model.encode(id);
      if (body) {
        this.deletes.delete(id);
        const json = stableStringify(body);
        return this.shouldSkip(id, json) ? null : { body, json };
      }
    }
    if (this.deletes.has(id)) {
      this.deletes.delete(id);
      return this.knownGone(id) ? null : { body: null, json: null };
    }
    return null;
  }

  /** Skip when the confirmed remote copy already matches, or our identical write's echo has not arrived yet. */
  private shouldSkip(id: string, json: string): boolean {
    const r = this.remote.get(id);
    if (r && r.json === json) return true;
    const w = this.written.get(id);
    return w !== undefined && w.json === json && (r === undefined || r.seq < w.seq);
  }

  private knownGone(id: string): boolean {
    const r = this.remote.get(id);
    const w = this.written.get(id);
    if (w && (r === undefined || w.seq > r.seq)) return w.json === null;
    return r === undefined || r.json === null;
  }

  private async write(id: string, body: RemoteBody | null): Promise<WriteResult> {
    const col = this.col;
    if (!col) return 'stopped';
    for (let attempt = 0; ; attempt++) {
      try {
        const ref = col.doc(id);
        if (body) await ref.set(toPlain(body));
        else await ref.delete();
        return this.phase === 'running' ? 'ok' : 'stopped';
      } catch (err) {
        if (this.phase !== 'running') return 'stopped';
        const code = errorCode(err);
        if (TERMINAL.has(code)) {
          this.stop(code);
          return 'stopped';
        }
        if (code === 'invalid_argument' || code === 'transform_error') {
          console.warn(`[torque] sync: the store refused ${id} (${code}); not retrying`);
          return 'failed';
        }
        if (code === 'quota_exceeded') {
          console.warn(`[torque] sync: the progress store is full (${errorText(err)}); progress stays on this device`);
          return 'quota';
        }
        if (code === 'resource_exhausted') {
          this.bumpBackoff(10_000);
          return 'retry';
        }
        // unavailable (or unknown): retry once after a short random pause, then back off.
        if (attempt === 0) {
          await this.sleep(150 + this.deps.random() * 650);
          if (this.phase !== 'running') return 'stopped';
          continue;
        }
        if (!this.offline.has('unavailable')) console.warn('[torque] sync: the progress store is unreachable; retrying in the background');
        this.offline.add('unavailable');
        this.bumpBackoff(BACKOFF_MIN_MS);
        return 'retry';
      }
    }
  }

  private onWriteOk(): void {
    this.backoffMs = 0;
    this.retryAt = 0;
    this.offline.delete('unavailable');
    // The store took a write: it has room again, so retry what the quota refused.
    for (const [id, why] of this.failed) {
      if (why !== 'quota') continue;
      this.failed.delete(id);
      this.evaluatePush(id);
    }
  }

  private bumpBackoff(min: number): void {
    this.backoffMs = Math.min(BACKOFF_MAX_MS, Math.max(min, this.backoffMs * 2));
    this.retryAt = this.nowMs() + this.jitter(this.backoffMs);
  }

  private armRetry(): void {
    if (this.retryTimer !== null || this.phase !== 'running') return;
    const delay = Math.max(0, this.retryAt - this.nowMs());
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.flush();
    }, delay);
  }

  /* ── state bookkeeping ── */

  private bothDefinitive(): boolean {
    return this.listeners.main.definitive && this.listeners.day.definitive;
  }

  private inWindow(id: string): boolean {
    const start = this.listeners.day.windowStart;
    return start !== null && id.slice(4) >= start;
  }

  private armLoadTimer(): void {
    if (this.loadTimer !== null || this.bothDefinitive()) return;
    this.loadTimer = setTimeout(() => {
      this.loadTimer = null;
      if (this.phase === 'stopped' || this.bothDefinitive()) return;
      if (!this.offline.has('timeout')) console.warn('[torque] sync: the progress store has not answered yet; working from this device');
      this.offline.add('timeout');
      this.emit();
    }, LOAD_TIMEOUT_MS);
  }

  private clearLoadTimer(): void {
    if (this.loadTimer !== null) clearTimeout(this.loadTimer);
    this.loadTimer = null;
  }

  private trackPending(): void {
    const pending = this.phase === 'running' && (this.dirty.size > 0 || this.deletes.size > 0 || this.inflight.size > 0);
    // 'unavailable' means writes are failing: with nothing left to write, nothing is.
    if (!pending) this.offline.delete('unavailable');
    if (pending && this.pendingSince === null) {
      this.pendingSince = this.nowMs();
      this.pendingTimers = [SYNCING_GRACE_MS, STALLED_MS].map((ms) => setTimeout(() => this.emit(), ms + 1));
    } else if (!pending && this.pendingSince !== null) {
      this.pendingSince = null;
      for (const t of this.pendingTimers) clearTimeout(t);
      this.pendingTimers = [];
    }
  }

  private isIdle(): boolean {
    if (this.phase !== 'running' || !this.bothDefinitive()) return true;
    return this.dirty.size === 0 && this.deletes.size === 0 && this.inflight.size === 0;
  }

  private whenIdle(timeoutMs: number): Promise<void> {
    if (this.isIdle()) return Promise.resolve();
    return new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        this.idleWaiters = this.idleWaiters.filter((w) => w !== done);
        resolve();
      };
      const timer = setTimeout(done, timeoutMs);
      this.idleWaiters.push(done);
    });
  }

  private releaseIdleWaiters(): void {
    for (const w of [...this.idleWaiters]) w();
  }

  private emit(): void {
    const s = this.state();
    if (s === this.lastState) return;
    this.lastState = s;
    try {
      this.deps.onStateChange();
    } catch (err) {
      console.warn('[torque] sync: state handler failed', errorText(err));
    }
  }

  private nowMs(): number {
    return this.deps.now().getTime();
  }

  private jitter(ms: number): number {
    return Math.min(BACKOFF_MAX_MS, Math.round(ms * (0.8 + this.deps.random() * 0.4)));
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
