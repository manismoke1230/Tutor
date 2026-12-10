/* Claude artifact runtime glue.
 *
 * `window.claude` carries only `use(name)`, which resolves a frozen capability
 * namespace or null (not served, not granted, or failed to load), sometimes
 * only after 60+ seconds. We call `use` once per name and share the promise. */
import type { ClaudeRuntime } from './api';

function runtime(): ClaudeRuntime | null {
  if (typeof window === 'undefined') return null;
  const c = (window as unknown as { claude?: { use?: unknown } }).claude;
  return c && typeof c.use === 'function' ? (c as ClaudeRuntime) : null;
}

/** True when running inside a Claude artifact viewer (window.claude exists). */
export function inArtifact(): boolean {
  return runtime() !== null;
}

interface Entry {
  promise: Promise<unknown>;
  settled: boolean;
  value: unknown;
}

const cache = new Map<string, Entry>();

function entryFor(name: string): Entry | null {
  const existing = cache.get(name);
  if (existing) return existing;
  const rt = runtime();
  if (!rt) return null; // not cached: nothing to wait for outside an artifact
  const entry: Entry = { promise: Promise.resolve(null), settled: false, value: null };
  entry.promise = (async () => {
    try {
      const v = await rt.use(name);
      return v ?? null;
    } catch (err) {
      console.warn(`[torque] capability "${name}" failed to load`, errorText(err));
      return null;
    }
  })().then((v) => {
    entry.settled = true;
    entry.value = v;
    return v;
  });
  cache.set(name, entry);
  return entry;
}

/**
 * A capability namespace, or null. NO timeout: use it for background upgrades,
 * so a capability that answers late still lights its feature up. Memoized per
 * name. Never rejects.
 */
export function capability<T = unknown>(name: string): Promise<T | null> {
  const entry = entryFor(name);
  if (!entry) return Promise.resolve(null);
  return entry.promise as Promise<T | null>;
}

/** Resolve an artifact capability namespace, or null (not in an artifact, not granted, or timed out). Never rejects.
 *  The underlying `use()` is memoized per name; each call races it against its own timer, so a later call
 *  still gets a capability that answered after an earlier call timed out. */
export async function useCapability<T = unknown>(name: string, timeoutMs = 15000): Promise<T | null> {
  const entry = entryFor(name);
  if (!entry) return null;
  if (entry.settled) return entry.value as T | null;
  if (!(timeoutMs > 0)) return null;
  if (!Number.isFinite(timeoutMs)) return entry.promise as Promise<T | null>;
  return new Promise<T | null>((resolve) => {
    const timer = setTimeout(() => resolve(null), timeoutMs);
    void entry.promise.then((v) => {
      clearTimeout(timer);
      resolve(v as T | null);
    });
  });
}

/**
 * Synchronous peek: the resolved namespace, null when it resolved null (or there
 * is no runtime), undefined while still pending or never requested. Lets code
 * that must run straight from a click (install requests) call the platform
 * before any await.
 */
export function peekCapability<T = unknown>(name: string): T | null | undefined {
  const entry = cache.get(name);
  if (!entry) return runtime() ? undefined : null;
  return entry.settled ? (entry.value as T | null) : undefined;
}

/** Tests only: forget memoized capabilities (e.g. after installing a fake runtime). */
export function resetCapabilitiesForTests(): void {
  cache.clear();
}

/** A short, PII-free description of an error for console output. */
export function errorText(err: unknown): string {
  if (err && typeof err === 'object') {
    const code = (err as { code?: unknown }).code;
    const message = (err as { message?: unknown }).message;
    if (typeof code === 'string') return typeof message === 'string' ? `${code}: ${message}` : code;
    if (typeof message === 'string') return message;
  }
  return String(err);
}
