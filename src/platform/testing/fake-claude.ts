/* Test double for the artifact runtime: installs `window.claude.use(name)`
 * resolving the given namespaces (anything else resolves null). Not for
 * production use. */
import { resetCapabilitiesForTests } from '../claude';

export interface FakeClaudeOptions {
  /** Delay before use(name) resolves, per name, in ms (Infinity: never). Default 0. */
  delays?: Record<string, number>;
  /** Names whose use() rejects instead of resolving. */
  rejects?: string[];
}

export interface FakeClaude {
  /** Every use() call, in order. */
  calls: string[];
  uninstall(): void;
}

export function installFakeClaude(namespaces: Record<string, unknown>, opts: FakeClaudeOptions = {}): FakeClaude {
  const calls: string[] = [];
  const use = (name: string): Promise<unknown> => {
    calls.push(name);
    const delay = opts.delays?.[name] ?? 0;
    if (delay === Infinity) return new Promise<unknown>(() => undefined);
    return new Promise<unknown>((resolve, reject) => {
      setTimeout(() => {
        if (opts.rejects?.includes(name)) reject(new Error(`fake use(${name}) failed`));
        else resolve(Object.prototype.hasOwnProperty.call(namespaces, name) ? namespaces[name] ?? null : null);
      }, delay);
    });
  };
  const w = window as unknown as { claude?: unknown };
  w.claude = Object.freeze({ use });
  resetCapabilitiesForTests();
  return {
    calls,
    uninstall: () => {
      delete w.claude;
      resetCapabilitiesForTests();
    },
  };
}
