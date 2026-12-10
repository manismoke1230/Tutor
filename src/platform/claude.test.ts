// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { capability, errorText, inArtifact, peekCapability, resetCapabilitiesForTests, useCapability } from './claude';
import { type FakeClaude, installFakeClaude } from './testing/fake-claude';

let fake: FakeClaude | null = null;

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  fake?.uninstall();
  fake = null;
  delete (window as unknown as { claude?: unknown }).claude;
  resetCapabilitiesForTests();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('outside an artifact', () => {
  it('reports no runtime and resolves every capability to null at once', async () => {
    expect(inArtifact()).toBe(false);
    await expect(capability('db')).resolves.toBeNull();
    await expect(useCapability('db')).resolves.toBeNull();
    expect(peekCapability('db')).toBeNull();
  });

  it('does not remember the null: a runtime installed later is used', async () => {
    await expect(capability('db')).resolves.toBeNull();
    const db = { kind: 'db' };
    fake = installFakeClaude({ db });
    expect(inArtifact()).toBe(true);
    await expect(capability('db')).resolves.toBe(db);
  });

  it('ignores a window.claude without use()', () => {
    (window as unknown as { claude?: unknown }).claude = {};
    expect(inArtifact()).toBe(false);
  });
});

describe('inside an artifact', () => {
  it('calls use() once per name and shares the answer', async () => {
    const db = { kind: 'db' };
    fake = installFakeClaude({ db });
    const [a, b, c] = await Promise.all([capability('db'), capability('db'), useCapability('db')]);
    expect(a).toBe(db);
    expect(b).toBe(db);
    expect(c).toBe(db);
    await expect(capability('tts')).resolves.toBeNull(); // not served
    expect(fake.calls).toEqual(['db', 'tts']);
  });

  it('turns a rejecting or throwing use() into null, with a warning', async () => {
    fake = installFakeClaude({ db: {} }, { rejects: ['db'] });
    await expect(capability('db')).resolves.toBeNull();
    fake.uninstall();
    fake = null;
    (window as unknown as { claude?: unknown }).claude = {
      use: () => {
        throw new Error('boom');
      },
    };
    resetCapabilitiesForTests();
    await expect(useCapability('user')).resolves.toBeNull();
    expect(console.warn).toHaveBeenCalledTimes(2);
  });

  it('useCapability times out to null, yet a later call still gets a late answer', async () => {
    vi.useFakeTimers();
    const db = { kind: 'db' };
    fake = installFakeClaude({ db }, { delays: { db: 5_000 } });
    const early = useCapability('db', 1_000);
    const patient = useCapability('db', 10_000);
    expect(peekCapability('db')).toBeUndefined(); // pending
    await vi.advanceTimersByTimeAsync(1_000);
    await expect(early).resolves.toBeNull();
    await vi.advanceTimersByTimeAsync(4_000);
    await expect(patient).resolves.toBe(db);
    expect(peekCapability('db')).toBe(db);
    await expect(useCapability('db', 1)).resolves.toBe(db); // settled: answered at once
    expect(fake.calls).toEqual(['db']);
  });

  it('useCapability(name, 0) answers null now; Infinity waits as long as it takes', async () => {
    vi.useFakeTimers();
    const tts = { kind: 'tts' };
    fake = installFakeClaude({ tts }, { delays: { tts: 120_000 } });
    await expect(useCapability('tts', 0)).resolves.toBeNull();
    const forever = useCapability('tts', Infinity);
    await vi.advanceTimersByTimeAsync(120_000);
    await expect(forever).resolves.toBe(tts);
  });

  it('peekCapability is undefined before anyone asked', () => {
    fake = installFakeClaude({});
    expect(peekCapability('desktop')).toBeUndefined();
  });
});

describe('errorText', () => {
  it('describes platform errors without their payload', () => {
    expect(errorText({ code: 'unavailable', message: 'offline' })).toBe('unavailable: offline');
    expect(errorText({ code: 'revoked' })).toBe('revoked');
    expect(errorText(new Error('plain'))).toBe('plain');
    expect(errorText('text')).toBe('text');
    expect(errorText(null)).toBe('null');
  });
});
