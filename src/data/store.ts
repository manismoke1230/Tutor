/* The Store: Torque's progress, local-first.
 *
 *   • Local cache (localStorage, one key per namespace) loaded synchronously at
 *     creation: getters work at once, `ready` resolves straight away, the app
 *     works offline. Saves are debounced and flushed when the page is hidden.
 *   • Inside a Claude artifact the db is the cross-device source of truth
 *     (see sync.ts): it connects in the background and merges both ways.
 *   • Nothing here throws out of a public method or blocks the UI. */
import type { DbApi, UserApi } from '../platform/api';
import { capability, errorText, inArtifact } from '../platform/claude';
import type { AttemptRecord, ImportResult, Meta, MistakeState, SessionRecord, SkillState, Store } from '../types';
import { browserStorage, LocalCache, type StorageLike, storageKey } from './local';
import { stampAfter } from './merge';
import { Model } from './model';
import { type RemoteProvider, SyncEngine } from './sync';

export type { RemoteProvider } from './sync';

/** How long resetAll() waits for the remote clean-up before resolving (it carries on afterwards). */
export const RESET_WAIT_MS = 5_000;

export interface StoreOptions {
  /** localStorage namespace (default 'main'). */
  namespace?: string;
  /** Sync with the artifact db when available (default true). */
  remote?: boolean;
}

export interface StoreDeps {
  storage: StorageLike | null;
  /** null: this device only. */
  remote: RemoteProvider | null;
  now?: () => Date;
  random?: () => number;
  /** Listen to pagehide / visibilitychange / storage / online (default: when a window exists). */
  attachEvents?: boolean;
}

export interface StoreHandle {
  store: Store;
  /** Write pending local changes to storage now. */
  flush(): void;
  /** Stop syncing and detach page listeners. */
  dispose(): void;
}

/** The artifact runtime's user + db capabilities (no timeout: a late answer still connects). */
export function artifactRemote(): RemoteProvider {
  return {
    user: () => capability<UserApi>('user'),
    db: () => capability<DbApi>('db'),
  };
}

export function createStore(opts: { namespace?: string; remote?: boolean } = {}): Store {
  const remote = opts.remote !== false && inArtifact() ? artifactRemote() : null;
  return openStore(opts, { storage: browserStorage(), remote }).store;
}

/** createStore with injectable storage, remote and clock. */
export function openStore(opts: StoreOptions, deps: StoreDeps): StoreHandle {
  const namespace = opts.namespace ?? 'main';
  const now = deps.now ?? (() => new Date());
  const random = deps.random ?? Math.random;
  const local = new LocalCache(deps.storage, storageKey(namespace));
  const model = new Model(now);

  const loaded = local.load();
  if (loaded.status === 'ok') {
    let dropped = 0;
    try {
      dropped = model.load(loaded.value);
    } catch (err) {
      console.warn('[torque] local progress could not be read; starting fresh', errorText(err));
      model.load(null);
      dropped = 1;
    }
    if (dropped > 0) {
      // The next save drops what could not be read: keep the original for recovery.
      local.backup(local.corruptKey, loaded.value);
      console.warn(`[torque] skipped ${dropped} unreadable progress record(s); a copy was kept`);
    }
  }

  const listeners = new Set<() => void>();
  let notifyQueued = false;
  const notify = (): void => {
    if (notifyQueued) return;
    notifyQueued = true;
    queueMicrotask(() => {
      notifyQueued = false;
      for (const cb of [...listeners]) {
        try {
          cb();
        } catch (err) {
          console.warn('[torque] store listener failed', errorText(err));
        }
      }
    });
  };

  const save = (): void => local.schedule(() => model.serialize());

  let sync: SyncEngine | null = null;
  if (deps.remote) {
    sync = new SyncEngine({
      model,
      remote: deps.remote,
      namespace,
      now,
      random,
      onMerged: () => {
        save();
        notify();
      },
      onPersist: save,
      onStateChange: notify,
      adoptOwner: (uid) => {
        const previous = model.owner !== undefined && model.owner !== uid ? model.serialize() : null;
        const result = model.adoptOwner(uid);
        if (result === 'switched' && previous) local.backup(local.previousAccountKey, previous);
        if (result !== 'same') save();
        if (result === 'switched') notify();
        return result === 'switched';
      },
    });
  }

  const changed = (ids: string[]): void => {
    if (ids.length === 0) return;
    save();
    sync?.markDirty(ids);
  };

  const guard = (what: string, fn: () => void): void => {
    try {
      fn();
    } catch (err) {
      console.warn(`[torque] store: ${what} failed`, errorText(err));
    }
  };

  const store: Store = {
    ready: Promise.resolve(),
    syncState: () => (sync ? sync.state() : 'local'),
    onChange: (cb) => {
      if (typeof cb !== 'function') return () => {};
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },

    getMeta: () => model.getMeta(),
    setMeta: (patch: Partial<Meta>) => guard('setMeta', () => changed(model.setMeta(patch))),

    getSkill: (id) => model.getSkill(id),
    allSkills: () => model.allSkills(),
    putSkill: (s: SkillState) => guard('putSkill', () => changed(model.putSkill(s))),

    getMistakes: () => model.getMistakes(),
    putMistake: (m: MistakeState) => guard('putMistake', () => changed(model.putMistake(m))),

    getDay: (date) => model.getDay(date),
    recentDays: (n) => model.recentDays(n),
    logAttempt: (a: AttemptRecord) => guard('logAttempt', () => changed(model.logAttempt(a))),
    startSession: (kind: SessionRecord['kind']) => guard('startSession', () => changed(model.startSession(kind))),
    endSession: () => guard('endSession', () => changed(model.endSession())),

    resetAll: async () => {
      try {
        const resetAt = stampAfter(undefined, model.resetAt, now().getTime());
        local.clear();
        model.resetLocal(resetAt);
        // Persist at once: the reset marker must survive even if the page closes now.
        local.saveNow(model.serialize());
        notify();
        if (sync) await sync.reset(RESET_WAIT_MS);
      } catch (err) {
        console.warn('[torque] store: reset failed', errorText(err));
      }
      notify();
    },

    exportProgress: () =>
      JSON.stringify({ app: 'torque', kind: 'progress', exportedAt: now().toISOString(), data: model.serialize() }),

    importProgress: (text: string): ImportResult => {
      const unreadable: ImportResult = {
        ok: false,
        changed: false,
        message: "That file couldn't be read. Pick a progress file downloaded from Torque.",
      };
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        return unreadable;
      }
      const wrapped = typeof parsed === 'object' && parsed !== null && (parsed as { app?: unknown }).app === 'torque';
      const raw = wrapped ? (parsed as { data?: unknown }).data : parsed;
      try {
        const other = new Model(now);
        other.load(raw);
        const ids = [...other.docIds('main'), ...other.docIds('day')];
        const touched: string[] = [];
        let found = 0;
        for (const id of ids) {
          const body = other.encode(id);
          if (!body) continue;
          found++;
          // The same rules as a copy from another device: progress on either side is kept.
          if (model.mergeRemote(body)) touched.push(id);
        }
        if (found === 0) return { ok: false, changed: false, message: 'That file has no Torque progress in it.' };
        if (touched.length) {
          save();
          sync?.markDirty(touched);
          notify();
        }
        return { ok: true, changed: touched.length > 0 };
      } catch (err) {
        console.warn('[torque] store: import failed', errorText(err));
        return unreadable;
      }
    },
  };

  /* ── page lifecycle ── */
  const hasDom = typeof window !== 'undefined' && typeof document !== 'undefined';
  const attach = (deps.attachEvents ?? true) && hasDom;
  const onHide = (): void => {
    local.flush();
    sync?.flushNow();
  };
  const onVisibility = (): void => {
    if (document.visibilityState === 'hidden') onHide();
    else sync?.nudge();
  };
  const onOnline = (): void => sync?.nudge();
  const onStorage = (e: StorageEvent): void => {
    // Another tab of this artifact saved: merge its copy (it pushes its own changes).
    if (e.key !== local.key || e.newValue === null) return;
    if (e.storageArea && e.storageArea !== (deps.storage as unknown)) return;
    try {
      const other = new Model(now);
      other.load(JSON.parse(e.newValue) as unknown);
      if (model.mergeLocalCopy(other)) {
        save();
        notify();
      } else if (model.takeBasesTouched()) save();
    } catch {
      /* unreadable copy: ignore */
    }
  };
  if (attach) {
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('storage', onStorage);
    window.addEventListener('online', onOnline);
  }

  sync?.start();

  return {
    store,
    flush: () => local.flush(),
    dispose: () => {
      local.flush();
      local.dispose();
      sync?.dispose();
      if (attach) {
        window.removeEventListener('pagehide', onHide);
        document.removeEventListener('visibilitychange', onVisibility);
        window.removeEventListener('storage', onStorage);
        window.removeEventListener('online', onOnline);
      }
      listeners.clear();
    },
  };
}
