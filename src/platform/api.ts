/* Local type declarations for the Claude artifact runtime capabilities Torque
 * uses (runtime contract 0.2.109). Only the members we call are typed; every
 * namespace is frozen and platform-owned, so we only ever call into it. */

/* ── db ──────────────────────────────────────────────────────────────────── */

export type DbErrorCode =
  | 'invalid_argument'
  | 'resource_exhausted'
  | 'quota_exceeded'
  | 'unavailable'
  | 'revoked'
  | 'not_granted'
  | 'capability_disabled'
  | 'capability_removed'
  | 'transform_error';

/** Rejection shape of every db call and of the onSnapshot error callback. */
export interface DbError {
  code: string;
  message?: string;
}

export interface SnapshotMetadata {
  /** True for a view the store has not confirmed (cache, connectivity gap, …). */
  fromCache: boolean;
  /** True while the view includes this page's own unconfirmed write. */
  hasPendingWrites: boolean;
}

/** One document as reads deliver it. Frozen; an unchanged document is the same object across deliveries. */
export interface DocumentSnapshot {
  id: string;
  exists: boolean;
  data(): Record<string, unknown> | undefined;
  metadata: SnapshotMetadata;
}

export interface DocumentChange {
  type: 'added' | 'modified' | 'removed';
  doc: DocumentSnapshot;
  oldIndex: number;
  newIndex: number;
}

export interface QuerySnapshot {
  docs: DocumentSnapshot[];
  size: number;
  empty: boolean;
  docChanges(): DocumentChange[];
  metadata: SnapshotMetadata;
}

export type Unsubscribe = () => void;

export type WhereOp = '==' | '!=' | '<' | '<=' | '>' | '>=' | 'in' | 'not-in' | 'array-contains';

export interface DocumentReference {
  readonly id: string;
  readonly path: string;
  get(): Promise<DocumentSnapshot>;
  /** Full replace (creates). One write at a time per document. */
  set(data: Record<string, unknown>): Promise<void>;
  /** Merge-write; rejects invalid_argument when the document is missing. */
  update(data: Record<string, unknown>): Promise<void>;
  /** Idempotent. */
  delete(): Promise<void>;
  onSnapshot(next: (snap: DocumentSnapshot) => void, error?: (e: DbError) => void): Unsubscribe;
}

export interface Query {
  where(field: string, op: WhereOp, value: unknown): Query;
  orderBy(field: string, dir?: 'asc' | 'desc'): Query;
  limit(n: number): Query;
  get(): Promise<QuerySnapshot>;
  onSnapshot(next: (snap: QuerySnapshot) => void, error?: (e: DbError) => void): Unsubscribe;
}

export interface CollectionReference extends Query {
  readonly path: string;
  doc(id: string): DocumentReference;
}

export interface DbApi {
  /** Even segment count. Throws TypeError for a malformed path. */
  doc(path: string): DocumentReference;
  /** Odd segment count. Throws TypeError for a malformed path. */
  collection(path: string): CollectionReference;
}

/* ── user ────────────────────────────────────────────────────────────────── */

export interface UserApi {
  /** Opaque viewer id (needs `user: {}` declared), or null: no private storage. Never rejects. */
  id(): Promise<string | null>;
}

/* ── tts ─────────────────────────────────────────────────────────────────── */

export type TtsVoice = 'glassy' | 'rounded' | 'airy' | 'buttery';
export type TtsState = 'idle' | 'starting' | 'speaking' | 'paused';

export interface TtsSpeakOptions {
  voice?: TtsVoice;
  rate?: number;
  language?: string;
}

export interface TtsError {
  code: string;
  message?: string;
  reason?: string;
  retryAfterMs?: number;
}

export interface TtsApi {
  /** Resolves once spoken; rejects with a TtsError. Text ≤ 2,000 characters. */
  speak(text: string, options?: TtsSpeakOptions): Promise<{ playedMs: number }>;
  /** May reject: always catch. */
  stop(): Promise<void>;
  onState(handler: (e: { state: TtsState; reason?: string }) => void): Unsubscribe;
}

/* ── desktop ─────────────────────────────────────────────────────────────── */

export interface DesktopInstallApi {
  state(): Promise<'available' | 'installed' | 'unavailable'>;
  /** Must come straight from a click or key press (rejects EPERM otherwise). */
  request(): Promise<'installed' | 'cancelled' | 'unavailable' | 'failed'>;
  open?(): Promise<'opened' | 'cancelled' | 'unavailable' | 'failed'>;
}

export interface DesktopDockApi {
  /** Square PNG data: URL, 16–1024 px, under 256 KB. */
  setIcon?(pngDataUrl: string): Promise<unknown>;
}

export interface DesktopApi {
  install?: DesktopInstallApi;
  /** Only inside the installed app's own window. */
  app?: { dock?: DesktopDockApi };
}

/* ── runtime ─────────────────────────────────────────────────────────────── */

export interface ClaudeRuntime {
  use(name: string): Promise<unknown>;
}
