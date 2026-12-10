// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AttemptRecord } from '../types';
import { defaultSkillState } from '../engine/mastery';
import { browserStorage, LocalCache, MemoryStorage, SAVE_DELAY_MS, storageKey } from './local';
import { createStore, openStore, type StoreHandle } from './store';

const T0 = new Date(2026, 11, 10, 15, 0, 0);
const handles: StoreHandle[] = [];

const attempt = (at: Date, over: Partial<AttemptRecord> = {}): AttemptRecord => ({
  at: at.toISOString(), skillId: 'w1.ratio', templateId: 'w1.ratio.gear-ratio', seed: 0, context: 'robot', mode: 'lesson',
  guided: true, raw: '5:2', correct: true, hintRung: 0, confidence: null, ms: 9000, ...over,
});

function openLocal(namespace: string): StoreHandle {
  const h = openStore({ namespace }, { storage: browserStorage(), remote: null });
  handles.push(h);
  return h;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  localStorage.clear();
});
afterEach(() => {
  for (const h of handles.splice(0)) h.dispose();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('local cache', () => {
  it('round-trips everything through localStorage', () => {
    const a = openLocal('rt');
    a.store.setMeta({ visitsToday: 4, lastVisit: '2026-12-10', settings: { voice: false, voiceName: 'buttery', motion: 'full' } });
    a.store.putSkill({ ...defaultSkillState('w1.simplify', 'confirming', T0.toISOString()), soloStreak: 3, streakContexts: ['car', 'robot'] });
    a.store.logAttempt(attempt(T0));
    a.store.startSession('normal');
    vi.advanceTimersByTime(SAVE_DELAY_MS + 1);
    expect(localStorage.getItem(storageKey('rt'))).toContain('w1.simplify');

    const b = openLocal('rt');
    expect(b.store.getMeta()).toEqual(a.store.getMeta());
    expect(b.store.getSkill('w1.simplify')).toEqual(a.store.getSkill('w1.simplify'));
    expect(b.store.getDay('2026-12-10')).toEqual(a.store.getDay('2026-12-10'));
    // Namespaces are separate.
    expect(openLocal('other').store.allSkills()).toEqual([]);
  });

  it('createStore works outside an artifact (local only, instant ready)', async () => {
    const store = createStore({ namespace: 'plain' });
    await store.ready;
    expect(store.syncState()).toBe('local');
    store.setMeta({ visitsToday: 1 });
    window.dispatchEvent(new Event('pagehide'));
    expect(JSON.parse(localStorage.getItem(storageKey('plain')) as string).meta.visitsToday).toBe(1);
  });

  it('debounces saves into one write', () => {
    const { store } = openLocal('debounce');
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    for (let i = 0; i < 25; i++) store.logAttempt(attempt(new Date(T0.getTime() + i), { seed: i }));
    expect(setItem).not.toHaveBeenCalled();
    vi.advanceTimersByTime(SAVE_DELAY_MS + 1);
    expect(setItem).toHaveBeenCalledTimes(1);
  });

  it('flushes at once on pagehide and when the page is hidden', () => {
    const { store } = openLocal('hide');
    store.setMeta({ visitsToday: 7 });
    window.dispatchEvent(new Event('pagehide'));
    expect(JSON.parse(localStorage.getItem(storageKey('hide')) as string).meta.visitsToday).toBe(7);

    store.setMeta({ visitsToday: 8 });
    const vis = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(JSON.parse(localStorage.getItem(storageKey('hide')) as string).meta.visitsToday).toBe(8);
    vis.mockRestore();
  });

  it('recovers from unreadable data: defaults, and a backup copy is kept', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    localStorage.setItem(storageKey('bad'), '{"meta": {"visitsToday": 3,');
    const { store } = openLocal('bad');
    expect(store.getMeta().visitsToday).toBe(0);
    expect(localStorage.getItem(`${storageKey('bad')}:corrupt`)).toBe('{"meta": {"visitsToday": 3,');
    store.setMeta({ visitsToday: 1 });
    vi.advanceTimersByTime(SAVE_DELAY_MS + 1);
    expect(JSON.parse(localStorage.getItem(storageKey('bad')) as string).meta.visitsToday).toBe(1);
  });

  it('keeps the good records of a partly damaged cache', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const good = defaultSkillState('w1.simplify', 'solid', T0.toISOString());
    localStorage.setItem(storageKey('partial'), JSON.stringify({
      v: 1,
      meta: { visitsToday: 'many', settings: { voiceName: 'airy' } },
      skills: { 'w1.simplify': good, 'w1.ratio': { skillId: 'w1.ratio', status: 'exploded' }, junk: 42 },
      mistakes: 'not an object',
      days: { '2026-12-10': { date: '2026-12-10', attempts: [attempt(T0), { nope: true }], sessions: 'x' } },
    }));
    const { store } = openLocal('partial');
    expect(store.getSkill('w1.simplify')).toEqual(good);
    expect(store.getSkill('w1.ratio').status).toBe('locked');
    expect(store.getMeta().settings).toEqual({ voice: true, voiceName: 'airy', motion: 'system' });
    expect(store.getMeta().visitsToday).toBe(0);
    expect(store.getDay('2026-12-10').attempts).toHaveLength(1);
    expect(store.getDay('2026-12-10').sessions).toEqual([]);
    expect(localStorage.getItem(`${storageKey('partial')}:corrupt`)).toContain('exploded'); // original kept
  });

  it('keeps working in memory when localStorage throws', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    const { store } = openLocal('throws');
    expect(() => {
      store.setMeta({ visitsToday: 2 });
      store.logAttempt(attempt(T0));
      vi.advanceTimersByTime(SAVE_DELAY_MS + 1);
      window.dispatchEvent(new Event('pagehide'));
    }).not.toThrow();
    expect(store.getMeta().visitsToday).toBe(2);
    expect(store.getDay('2026-12-10').attempts).toHaveLength(1);
  });

  it('copes with a window.localStorage getter that throws', () => {
    const spy = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    expect(browserStorage()).toBeNull();
    const store = createStore({ namespace: 'nostorage' });
    store.setMeta({ visitsToday: 5 });
    expect(store.getMeta().visitsToday).toBe(5);
    spy.mockRestore();
  });

  it('keeps only the last 60 days of logs', () => {
    const old = new Date(2026, 8, 1, 12, 0, 0); // more than 60 days ago
    const recent = new Date(2026, 10, 1, 12, 0, 0);
    localStorage.setItem(storageKey('prune'), JSON.stringify({
      v: 1,
      days: {
        '2026-09-01': { date: '2026-09-01', attempts: [attempt(old)], sessions: [], updatedAt: old.toISOString() },
        '2026-11-01': { date: '2026-11-01', attempts: [attempt(recent)], sessions: [], updatedAt: recent.toISOString() },
      },
    }));
    const { store } = openLocal('prune');
    expect(store.recentDays(100).map((d) => d.date)).toEqual(['2026-11-01']);
  });

  it('loads a cache written before sync bases existed (nothing dropped, no backup kept)', () => {
    const skill = { ...defaultSkillState('w1.simplify', 'confirming', T0.toISOString()), soloStreak: 3, streakContexts: ['car', 'robot'] };
    localStorage.setItem(storageKey('old'), JSON.stringify({
      v: 1, meta: { version: 1, firstVisit: '2026-12-01', visitsToday: 1, settings: { voice: true, voiceName: 'glassy', motion: 'system' }, knownSkills: [], updatedAt: T0.toISOString() },
      metaTimes: {}, skills: { 'w1.simplify': skill }, mistakes: {}, days: {}, owner: 'u_robi',
    }));
    const { store } = openLocal('old');
    expect(store.getSkill('w1.simplify')).toEqual(skill);
    expect(store.getMeta().visitsToday).toBe(1);
    expect(localStorage.getItem(`${storageKey('old')}:corrupt`)).toBeNull();
  });

  it('merges a save made by another tab (storage event)', async () => {
    const a = openLocal('tabs');
    const b = openLocal('tabs');
    const seen = vi.fn();
    a.store.onChange(seen);
    b.store.putSkill(defaultSkillState('w1.ratio', 'learning', new Date(T0.getTime() + 5000).toISOString()));
    b.store.logAttempt(attempt(T0));
    b.flush();
    window.dispatchEvent(new StorageEvent('storage', { key: storageKey('tabs'), newValue: localStorage.getItem(storageKey('tabs')), storageArea: localStorage }));
    await Promise.resolve();
    expect(a.store.getSkill('w1.ratio').status).toBe('learning');
    expect(a.store.getDay('2026-12-10').attempts).toHaveLength(1);
    expect(seen).toHaveBeenCalled();
  });

  it('LocalCache falls back to the last two weeks when a full save is refused', () => {
    const storage = new MemoryStorage();
    let calls = 0;
    const realSet = storage.setItem.bind(storage);
    storage.setItem = (k: string, v: string) => {
      calls++;
      if (calls === 1) throw new DOMException('full', 'QuotaExceededError');
      realSet(k, v);
    };
    const cache = new LocalCache(storage, 'k');
    const days: Record<string, never> = {};
    for (let i = 1; i <= 30; i++) (days as Record<string, unknown>)[`2026-11-${String(i).padStart(2, '0')}`] = {};
    expect(cache.saveNow({ v: 1, meta: {} as never, metaTimes: {}, skills: {}, mistakes: {}, days })).toBe(true);
    expect(Object.keys(JSON.parse(storage.getItem('k') as string).days)).toHaveLength(14);
  });
});
