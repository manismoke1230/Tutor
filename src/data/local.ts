/* Local cache: one localStorage key per namespace holding the whole model as
 * JSON (meta, skills, mistakes, the last 60 days of logs, sync bookkeeping).
 * Loaded synchronously so the app boots instantly and works offline. Saves are
 * debounced and flushed when the page is hidden. Storage that throws (privacy
 * modes, sandboxed frames, quota) degrades to memory: never a crash. */
import type { PersistedState } from './model';

export const SAVE_DELAY_MS = 150;

/** The part of the Storage interface we use (tests pass an in-memory one). */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** window.localStorage, or null where touching it throws. */
export function browserStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined') return null;
    const s = window.localStorage;
    return s ?? null;
  } catch {
    return null;
  }
}

/** A Map-backed StorageLike (tests, and a stand-in when there is no localStorage). */
export class MemoryStorage implements StorageLike {
  private readonly items = new Map<string, string>();
  getItem(key: string): string | null {
    return this.items.has(key) ? (this.items.get(key) as string) : null;
  }
  setItem(key: string, value: string): void {
    this.items.set(key, String(value));
  }
  removeItem(key: string): void {
    this.items.delete(key);
  }
  keys(): string[] {
    return [...this.items.keys()];
  }
}

export const storageKey = (namespace: string): string => `torque:v1:${namespace}`;

export type LoadResult =
  | { status: 'ok'; value: unknown }
  | { status: 'empty' | 'corrupt' | 'unavailable' };

export class LocalCache {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private source: (() => PersistedState) | null = null;
  private warned = new Set<string>();

  constructor(
    private readonly storage: StorageLike | null,
    readonly key: string,
  ) {}

  /** Backup slots: unparseable data, and a previous account's data. */
  get corruptKey(): string {
    return `${this.key}:corrupt`;
  }
  get previousAccountKey(): string {
    return `${this.key}:previous-account`;
  }

  load(): LoadResult {
    if (!this.storage) return { status: 'unavailable' };
    let text: string | null;
    try {
      text = this.storage.getItem(this.key);
    } catch (err) {
      this.warnOnce('read', 'local storage is not readable; progress is kept in memory for this visit', err);
      return { status: 'unavailable' };
    }
    if (text === null || text === '') return { status: 'empty' };
    try {
      return { status: 'ok', value: JSON.parse(text) as unknown };
    } catch {
      // Keep the unreadable copy for recovery; never crash on it.
      this.write(this.corruptKey, text);
      console.warn('[torque] local progress data was unreadable; a copy was kept and defaults loaded');
      return { status: 'corrupt' };
    }
  }

  /** Save soon (debounced). `source` produces the state at save time. */
  schedule(source: () => PersistedState): void {
    this.source = source;
    if (this.timer !== null) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.flush();
    }, SAVE_DELAY_MS);
  }

  /** Save now if a save is pending. */
  flush(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    const source = this.source;
    this.source = null;
    if (source) this.saveNow(source());
  }

  /** Write the state immediately. Returns false when storage refused it. */
  saveNow(state: PersistedState): boolean {
    if (!this.storage) return false;
    if (this.write(this.key, JSON.stringify(state))) return true;
    // Probably the quota: try again with only the most recent two weeks of logs.
    const dates = Object.keys(state.days).sort();
    if (dates.length > 14) {
      const days: PersistedState['days'] = {};
      for (const d of dates.slice(-14)) days[d] = state.days[d];
      if (this.write(this.key, JSON.stringify({ ...state, days }))) return true;
    }
    this.warnOnce('write', 'local storage refused the save; progress is kept in memory (and synced when possible)');
    return false;
  }

  /** Copy a JSON value to a side slot (best effort). */
  backup(key: string, value: unknown): void {
    try {
      this.write(key, JSON.stringify(value));
    } catch {
      /* best effort */
    }
  }

  /** Remove the main key and the backup slots. */
  clear(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.source = null;
    for (const k of [this.key, this.corruptKey, this.previousAccountKey]) {
      try {
        this.storage?.removeItem(k);
      } catch {
        /* ignore */
      }
    }
  }

  dispose(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    this.source = null;
  }

  private write(key: string, text: string): boolean {
    if (!this.storage) return false;
    try {
      this.storage.setItem(key, text);
      return true;
    } catch {
      return false;
    }
  }

  private warnOnce(kind: string, message: string, err?: unknown): void {
    if (this.warned.has(kind)) return;
    this.warned.add(kind);
    if (err instanceof Error) console.warn(`[torque] ${message} (${err.name})`);
    else console.warn(`[torque] ${message}`);
  }
}
