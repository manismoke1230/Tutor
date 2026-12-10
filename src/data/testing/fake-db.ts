/* Test double for the artifact `db` capability (the subset Torque uses), with
 * a shared backend so several clients ("devices") can sync through it.
 *
 * Faithful where the store depends on it: path grammar (TypeError), full
 * replace `set`, `update` rejecting a missing document, frozen snapshots that
 * keep their identity while unchanged, fromCache-first deliveries, latency
 * compensated own writes (hasPendingWrites), terminal listener errors, and
 * body limits (256 KiB, 32 levels). Timing uses setTimeout, so vitest fake
 * timers drive it deterministically. Not for production use. */
import type {
  CollectionReference, DbApi, DbError, DocumentChange, DocumentReference, DocumentSnapshot, Query, QuerySnapshot,
  SnapshotMetadata, Unsubscribe, UserApi, WhereOp,
} from '../../platform/api';

type Data = Record<string, unknown>;

const SEGMENT = /^[A-Za-z0-9_\-.~:@+]{1,200}$/;

export function checkPath(path: string, kind: 'doc' | 'collection'): string[] {
  if (typeof path !== 'string' || path === '') throw new TypeError('path must be a non-empty string');
  const segs = path.split('/');
  for (const s of segs) {
    if (!SEGMENT.test(s) || s === '.' || s === '..') throw new TypeError(`invalid path segment "${s}"`);
  }
  if (segs.length > 16) throw new TypeError('too many segments');
  if (kind === 'doc' && segs.length % 2 !== 0) throw new TypeError(`a document path needs an even number of segments (got ${segs.length})`);
  if (kind === 'collection' && segs.length % 2 !== 1) throw new TypeError(`a collection path needs an odd number of segments (got ${segs.length})`);
  return segs;
}

function deepFreeze<T>(v: T): T {
  if (v !== null && typeof v === 'object') {
    Object.freeze(v);
    for (const x of Object.values(v as object)) deepFreeze(x);
  }
  return v;
}

function depth(v: unknown): number {
  if (v === null || typeof v !== 'object') return 0;
  let d = 0;
  for (const x of Object.values(v as object)) d = Math.max(d, depth(x));
  return d + 1;
}

const copy = (d: unknown): Data => JSON.parse(JSON.stringify(d)) as Data;

function mergeDeep(target: Data, patch: Data): Data {
  const out: Data = { ...target };
  for (const [k, v] of Object.entries(patch)) {
    const t = out[k];
    if (v && typeof v === 'object' && !Array.isArray(v) && t && typeof t === 'object' && !Array.isArray(t)) out[k] = mergeDeep(t as Data, v as Data);
    else out[k] = v;
  }
  return out;
}

interface Filter {
  field: string;
  op: WhereOp;
  value: unknown;
}

interface QuerySpec {
  collection: string;
  filters: Filter[];
  order?: { field: string; dir: 'asc' | 'desc' };
  limit?: number;
}

function compare(a: unknown, b: unknown): number | null {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if (typeof a === 'string' && typeof b === 'string') return a < b ? -1 : a > b ? 1 : 0;
  return null;
}

function matches(data: Data, f: Filter): boolean {
  const v = data[f.field];
  switch (f.op) {
    case '==':
      return v === f.value;
    case '!=':
      return v !== undefined && v !== f.value;
    case '<':
    case '<=':
    case '>':
    case '>=': {
      const c = compare(v, f.value);
      if (c === null) return false;
      return f.op === '<' ? c < 0 : f.op === '<=' ? c <= 0 : f.op === '>' ? c > 0 : c >= 0;
    }
    case 'in':
      return Array.isArray(f.value) && f.value.includes(v);
    case 'not-in':
      return Array.isArray(f.value) && v !== undefined && !f.value.includes(v);
    case 'array-contains':
      return Array.isArray(v) && v.includes(f.value);
  }
}

const parentOf = (path: string): string => path.slice(0, path.lastIndexOf('/'));
const idOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1);

export interface WriteRecord {
  op: 'set' | 'update' | 'delete';
  path: string;
  data?: Data;
  client: string;
  at: number;
}

interface StoredDoc {
  data: Data;
  version: number;
}

/* ── backend (the server) ────────────────────────────────────────────────── */

export class FakeBackend {
  readonly docs = new Map<string, StoredDoc>();
  /** Every committed write, in order. */
  readonly writes: WriteRecord[] = [];
  /** Highest number of writes in flight at once, per client and document path ("client path"). */
  readonly maxConcurrent = new Map<string, number>();
  private readonly active = new Map<string, number>();
  private readonly clients: FakeDbClient[] = [];
  private version = 0;

  client(name = `client${this.clients.length + 1}`, opts: FakeClientOptions = {}): FakeDbClient {
    const c = new FakeDbClient(this, name, opts);
    this.clients.push(c);
    return c;
  }

  /** Put a document directly (test setup); listeners see it like any change. */
  seed(path: string, data: Data): void {
    checkPath(path, 'doc');
    this.commit(path, copy(data), null);
  }

  /** Remove a document directly (test setup). */
  remove(path: string): void {
    this.commit(path, null, null);
  }

  read(path: string): Data | undefined {
    return this.docs.get(path)?.data;
  }

  /** Document ids in a collection. */
  ids(collection: string): string[] {
    return [...this.docs.keys()].filter((p) => parentOf(p) === collection).map(idOf).sort();
  }

  /** "client path" pairs where one client ever had two writes to one document in flight at once. */
  overlappingWrites(): string[] {
    return [...this.maxConcurrent].filter(([, n]) => n > 1).map(([k]) => k);
  }

  /** Writes committed to one path (optionally only sets). */
  writesTo(path: string, op?: WriteRecord['op']): WriteRecord[] {
    return this.writes.filter((w) => w.path === path && (op === undefined || w.op === op));
  }

  beginWrite(client: string, path: string): void {
    const key = `${client} ${path}`;
    const n = (this.active.get(key) ?? 0) + 1;
    this.active.set(key, n);
    this.maxConcurrent.set(key, Math.max(this.maxConcurrent.get(key) ?? 0, n));
  }

  endWrite(client: string, path: string): void {
    const key = `${client} ${path}`;
    this.active.set(key, Math.max(0, (this.active.get(key) ?? 1) - 1));
  }

  commit(path: string, data: Data | null, from: FakeDbClient | null, op: WriteRecord['op'] = data ? 'set' : 'delete'): void {
    if (data) this.docs.set(path, { data: deepFreeze(copy(data)), version: ++this.version });
    else this.docs.delete(path);
    if (from) this.writes.push({ op, path, data: data ?? undefined, client: from.name, at: Date.now() });
    for (const c of this.clients) c.serverChanged(path);
  }

  query(spec: QuerySpec): Array<[string, StoredDoc]> {
    let rows = [...this.docs.entries()].filter(([p, d]) => parentOf(p) === spec.collection && spec.filters.every((f) => matches(d.data, f)));
    if (spec.order) {
      const { field, dir } = spec.order;
      rows.sort((a, b) => {
        const av = a[1].data[field];
        const bv = b[1].data[field];
        if (av === undefined && bv === undefined) return a[0] < b[0] ? -1 : 1;
        if (av === undefined) return 1;
        if (bv === undefined) return -1;
        const c = compare(av, bv) ?? 0;
        return dir === 'desc' ? -c : c;
      });
    } else rows.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    if (spec.limit !== undefined) rows = rows.slice(0, spec.limit);
    return rows;
  }
}

/* ── client (one device's view) ──────────────────────────────────────────── */

export interface FakeClientOptions {
  /** Delay of every verb, and of the first definitive delivery (ms). Default 20. */
  latencyMs?: number;
  /** Deliver a fromCache:true snapshot (from `cache`) before the definitive one. Default true. */
  cacheFirst?: boolean;
  /** Own writes appear at once with hasPendingWrites:true before confirmation. Default true. */
  echoPending?: boolean;
  /** Extra delay between a write committing (listeners see it) and its promise resolving. Default 0. */
  confirmDelayMs?: number;
}

interface Failure {
  ops: ReadonlySet<string>;
  code: string;
  path?: string;
  times: number;
}

interface FakeListener {
  spec: QuerySpec;
  next: (s: QuerySnapshot) => void;
  error?: (e: DbError) => void;
  alive: boolean;
  /** A definitive (fromCache:false) snapshot has been delivered. */
  synced: boolean;
  delivered: DocumentSnapshot[] | null;
  scheduled: boolean;
}

export class FakeDbClient implements DbApi {
  latencyMs: number;
  cacheFirst: boolean;
  echoPending: boolean;
  confirmDelayMs: number;
  /** What cached (fromCache) snapshots show; empty by default. */
  cache = new Map<string, Data>();
  /** Every verb call made by this client, in order. */
  readonly calls: Array<{ op: 'get' | 'set' | 'update' | 'delete'; path: string; data?: Data }> = [];
  private held = false;
  private offlineFlag = false;
  private revokedFlag = false;
  private readonly failures: Failure[] = [];
  private readonly setupErrors: string[] = [];
  private readonly listeners = new Set<FakeListener>();
  private readonly pending = new Map<string, Data | null>();
  private readonly snapCache = new Map<string, DocumentSnapshot>();
  subscriptions = 0;

  constructor(
    readonly backend: FakeBackend,
    readonly name: string,
    opts: FakeClientOptions = {},
  ) {
    this.latencyMs = opts.latencyMs ?? 20;
    this.cacheFirst = opts.cacheFirst ?? true;
    this.echoPending = opts.echoPending ?? true;
    this.confirmDelayMs = opts.confirmDelayMs ?? 0;
  }

  /* ── test controls ── */

  /** The store becomes unreachable: listeners get only cached snapshots until release(). */
  hold(): void {
    this.held = true;
  }

  /** The store answers: held listeners receive their definitive snapshot. */
  release(): void {
    this.held = false;
    for (const L of this.listeners) if (L.alive) this.schedule(L, this.latencyMs);
  }

  /** No connectivity: listeners hear nothing and every verb rejects 'unavailable'. */
  goOffline(): void {
    this.offlineFlag = true;
    this.hold();
  }

  /** Connectivity is back: listeners catch up, verbs work again. */
  goOnline(): void {
    this.offlineFlag = false;
    this.release();
  }

  /** The next matching verb call(s) reject with `code`. */
  failNext(ops: Array<'get' | 'set' | 'update' | 'delete'>, code: string, opts: { times?: number; path?: string } = {}): void {
    this.failures.push({ ops: new Set(ops), code, path: opts.path, times: opts.times ?? 1 });
  }

  /** Forget failures queued by failNext() that have not been used yet. */
  clearFailures(): void {
    this.failures.length = 0;
  }

  /** The next onSnapshot call dies at setup with `code`. */
  failNextSubscription(code: string): void {
    this.setupErrors.push(code);
  }

  /** Terminal for this page load: every listener gets one 'revoked', every call rejects. */
  revoke(): void {
    this.revokedFlag = true;
    this.killListeners('revoked');
  }

  /** Every active listener receives a terminal error. */
  killListeners(code: string): void {
    for (const L of [...this.listeners]) {
      if (!L.alive) continue;
      L.alive = false;
      this.listeners.delete(L);
      L.error?.({ code, message: `fake ${code}` });
    }
  }

  activeListeners(): number {
    return [...this.listeners].filter((l) => l.alive).length;
  }

  setCalls(path?: string): number {
    return this.calls.filter((c) => c.op === 'set' && (path === undefined || c.path === path)).length;
  }

  /* ── DbApi ── */

  doc(path: string): DocumentReference {
    checkPath(path, 'doc');
    return this.docRef(path);
  }

  collection(path: string): CollectionReference {
    checkPath(path, 'collection');
    return this.collectionRef({ collection: path, filters: [] });
  }

  /* ── internals ── */

  serverChanged(path: string): void {
    for (const L of this.listeners) {
      if (L.alive && L.synced && !this.held && parentOf(path) === L.spec.collection) this.schedule(L, 0);
    }
  }

  private docRef(path: string): DocumentReference {
    const client = this;
    return {
      id: idOf(path),
      path,
      get: () => client.verb('get', path).then(() => client.docSnapshot(path, false)),
      set: (data: Data) => client.verb('set', path, data),
      update: (data: Data) => client.verb('update', path, data),
      delete: () => client.verb('delete', path),
      onSnapshot: () => {
        throw new Error('FakeDb: document listeners are not implemented');
      },
    };
  }

  private collectionRef(spec: QuerySpec): CollectionReference {
    const client = this;
    const query = (s: QuerySpec): Query => ({
      where(field: string, op: WhereOp, value: unknown): Query {
        if (s.filters.length >= 10) throw new TypeError('too many filters');
        if ((op === 'in' || op === 'not-in') && (!Array.isArray(value) || value.length > 30)) throw new TypeError('in needs an array of ≤ 30');
        return query({ ...s, filters: [...s.filters, { field, op, value }] });
      },
      orderBy(field: string, dir: 'asc' | 'desc' = 'asc'): Query {
        if (s.order) throw new TypeError('one orderBy only');
        return query({ ...s, order: { field, dir } });
      },
      limit(n: number): Query {
        if (!(n >= 1 && n <= 1000)) throw new TypeError('limit must be 1–1000');
        return query({ ...s, limit: n });
      },
      get: () =>
        client.verb('get', s.collection).then(() => {
          const docs = client.backend.query(s).map(([p]) => client.docSnapshot(p, false));
          return client.querySnapshot(docs, [], false, false);
        }),
      onSnapshot: (next, error) => client.subscribe(s, next, error),
    });
    const q = query(spec);
    return { ...q, path: spec.collection, doc: (id: string) => client.doc(`${spec.collection}/${id}`) };
  }

  private subscribe(spec: QuerySpec, next: (s: QuerySnapshot) => void, error?: (e: DbError) => void): Unsubscribe {
    this.subscriptions++;
    const L: FakeListener = { spec, next, error, alive: true, synced: false, delivered: null, scheduled: false };
    this.listeners.add(L);
    const setupError = this.revokedFlag ? 'revoked' : this.setupErrors.shift();
    if (setupError) {
      setTimeout(() => {
        if (!L.alive) return;
        L.alive = false;
        this.listeners.delete(L);
        L.error?.({ code: setupError, message: `fake ${setupError}` });
      }, 0);
    } else {
      if (this.cacheFirst) setTimeout(() => this.deliver(L, true), 0);
      if (!this.held) this.schedule(L, this.latencyMs);
    }
    return () => {
      L.alive = false;
      this.listeners.delete(L);
    };
  }

  private schedule(L: FakeListener, delay: number): void {
    if (L.scheduled) return;
    L.scheduled = true;
    setTimeout(() => {
      L.scheduled = false;
      if (L.alive && !this.held) this.deliver(L, false);
    }, delay);
  }

  private deliver(L: FakeListener, fromCache: boolean): void {
    if (!L.alive) return;
    const wasSynced = L.synced;
    if (!fromCache) L.synced = true;
    const rows = new Map<string, { data: Data; pending: boolean; version: string }>();
    if (fromCache) {
      for (const [p, d] of this.cache) {
        if (parentOf(p) === L.spec.collection && L.spec.filters.every((f) => matches(d, f))) rows.set(p, { data: d, pending: false, version: `c:${JSON.stringify(d)}` });
      }
    } else {
      for (const [p, d] of this.backend.query(L.spec)) rows.set(p, { data: d.data, pending: false, version: String(d.version) });
    }
    for (const [p, d] of this.pending) {
      if (parentOf(p) !== L.spec.collection) continue;
      if (d === null) rows.delete(p);
      else if (L.spec.filters.every((f) => matches(d, f))) rows.set(p, { data: d, pending: true, version: `p:${JSON.stringify(d)}` });
    }
    const docs = [...rows.keys()].sort().map((p) => {
      const r = rows.get(p) as { data: Data; pending: boolean; version: string };
      return this.snapshotFor(p, r.data, r.version, r.pending, fromCache);
    });
    const prev = L.delivered;
    if (!fromCache && wasSynced && prev && prev.length === docs.length && prev.every((d, i) => d === docs[i])) {
      return; // nothing changed for this listener
    }
    const before = new Map((prev ?? []).map((d, i) => [d.id, { d, i }]));
    const changes: DocumentChange[] = [];
    docs.forEach((d, i) => {
      const old = before.get(d.id);
      if (!old) changes.push({ type: 'added', doc: d, oldIndex: -1, newIndex: i });
      else if (old.d !== d) changes.push({ type: 'modified', doc: d, oldIndex: old.i, newIndex: i });
      before.delete(d.id);
    });
    for (const { d, i } of before.values()) changes.push({ type: 'removed', doc: d, oldIndex: i, newIndex: -1 });
    L.delivered = docs;
    const hasPending = docs.some((d) => d.metadata.hasPendingWrites);
    L.next(this.querySnapshot(docs, changes, fromCache, hasPending));
  }

  private snapshotFor(path: string, data: Data, version: string, pending: boolean, fromCache: boolean): DocumentSnapshot {
    const key = `${path}|${version}|${pending}|${fromCache}`;
    let snap = this.snapCache.get(key);
    if (!snap) {
      const frozen = deepFreeze(copy(data));
      const metadata: SnapshotMetadata = Object.freeze({ fromCache, hasPendingWrites: pending });
      snap = Object.freeze({ id: idOf(path), exists: true, data: () => frozen, metadata });
      this.snapCache.set(key, snap);
    }
    return snap;
  }

  private docSnapshot(path: string, fromCache: boolean): DocumentSnapshot {
    const d = this.backend.docs.get(path);
    if (!d) return Object.freeze({ id: idOf(path), exists: false, data: () => undefined, metadata: Object.freeze({ fromCache, hasPendingWrites: false }) });
    return this.snapshotFor(path, d.data, String(d.version), false, fromCache);
  }

  private querySnapshot(docs: DocumentSnapshot[], changes: DocumentChange[], fromCache: boolean, hasPendingWrites: boolean): QuerySnapshot {
    const frozenDocs = Object.freeze([...docs]) as DocumentSnapshot[];
    return Object.freeze({
      docs: frozenDocs,
      size: docs.length,
      empty: docs.length === 0,
      docChanges: () => changes,
      metadata: Object.freeze({ fromCache, hasPendingWrites }),
    });
  }

  private takeFailure(op: string, path: string): string | null {
    const i = this.failures.findIndex((f) => f.ops.has(op) && (f.path === undefined || f.path === path));
    if (i === -1) return null;
    const f = this.failures[i];
    f.times--;
    if (f.times <= 0) this.failures.splice(i, 1);
    return f.code;
  }

  private verb(op: 'get' | 'set' | 'update' | 'delete', path: string, data?: Data): Promise<void> {
    this.calls.push({ op, path, data: data === undefined ? undefined : copy(data) });
    const reject = (code: string, message = `fake ${code}`): Promise<void> =>
      new Promise((_, rej) => setTimeout(() => rej({ code, message } satisfies DbError), this.latencyMs));
    if (this.revokedFlag) return reject('revoked');
    if (this.offlineFlag) return reject('unavailable');
    if (op === 'set' || op === 'update') {
      if (data === null || typeof data !== 'object' || Array.isArray(data)) return reject('invalid_argument', 'body must be an object');
      const text = JSON.stringify(data);
      if (new TextEncoder().encode(text).length > 256 * 1024) return reject('invalid_argument', 'document over 256 KiB');
      if (depth(data) > 32) return reject('invalid_argument', 'document deeper than 32 levels');
    }
    const failure = this.takeFailure(op, path);
    const writing = op !== 'get';
    if (writing) {
      this.backend.beginWrite(this.name, path);
      if (this.echoPending && !failure) {
        this.pending.set(path, op === 'delete' ? null : op === 'set' ? copy(data) : mergeDeep(this.backend.read(path) ?? {}, copy(data)));
        for (const L of this.listeners) if (L.alive && L.synced && parentOf(path) === L.spec.collection) setTimeout(() => this.deliver(L, false), 0);
      }
    }
    return new Promise<void>((resolve, rej) => {
      setTimeout(() => {
        if (writing) this.backend.endWrite(this.name, path);
        this.pending.delete(path);
        if (failure) {
          rej({ code: failure, message: `fake ${failure}` } satisfies DbError);
          return;
        }
        if (op === 'update' && !this.backend.docs.has(path)) {
          rej({ code: 'invalid_argument', message: 'update needs an existing document' } satisfies DbError);
          return;
        }
        if (op === 'set') this.backend.commit(path, copy(data), this, 'set');
        else if (op === 'update') this.backend.commit(path, mergeDeep(this.backend.read(path) ?? {}, copy(data)), this, 'update');
        else if (op === 'delete') this.backend.commit(path, null, this, 'delete');
        if (writing && this.confirmDelayMs > 0) setTimeout(resolve, this.confirmDelayMs);
        else resolve();
      }, this.latencyMs);
    });
  }
}

/** A user capability double. */
export function fakeUser(id: string | null = 'u_robi'): UserApi {
  return { id: async () => id };
}
