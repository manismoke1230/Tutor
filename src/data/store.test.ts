import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AttemptRecord, MistakeState, SkillState } from '../types';
import { DAY_ATTEMPT_CAP } from '../types';
import { defaultSkillState } from '../engine/mastery';
import { MemoryStorage } from './local';
import { openStore, type StoreHandle } from './store';

const T0 = new Date(2026, 11, 10, 15, 0, 0); // Thu Dec 10 2026, 15:00 local
const handles: StoreHandle[] = [];

function open(storage = new MemoryStorage(), namespace = 'main'): StoreHandle {
  const h = openStore({ namespace }, { storage, remote: null, attachEvents: false });
  handles.push(h);
  return h;
}

const attempt = (at: Date, over: Partial<AttemptRecord> = {}): AttemptRecord => ({
  at: at.toISOString(), skillId: 'w1.simplify', templateId: 'w1.simp.fraction', seed: 11, context: 'robot', mode: 'practice',
  guided: false, raw: '3/4', correct: true, hintRung: 0, confidence: 'sure', ms: 5000, ...over,
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
});
afterEach(() => {
  for (const h of handles.splice(0)) h.dispose();
  vi.useRealTimers();
});

describe('defaults', () => {
  it('starts with default meta, no stored records, local sync', async () => {
    const { store } = open();
    await store.ready;
    const meta = store.getMeta();
    expect(meta).toMatchObject({
      version: 1, firstVisit: '2026-12-10', visitsToday: 0,
      settings: { voice: true, voiceName: 'glassy', motion: 'system' }, knownSkills: ['slope-two-points'],
    });
    expect(store.syncState()).toBe('local');
    expect(store.allSkills()).toEqual([]);
    expect(store.getMistakes()).toEqual([]);
    expect(store.recentDays(7)).toEqual([]);
  });

  it('gives default skill states (first skill ready) without persisting them', () => {
    const { store } = open();
    expect(store.getSkill('w1.fraction-of-turn').status).toBe('ready');
    expect(store.getSkill('w1.ratio').status).toBe('locked');
    expect(store.getSkill('w1.ratio')).toMatchObject({ soloStreak: 0, attempts: 0, lessonDone: false, streakContexts: [] });
    expect(store.allSkills()).toEqual([]);
  });

  it('returns copies: mutating a result never changes the store', () => {
    const { store } = open();
    store.putSkill(defaultSkillState('w1.simplify', 'learning', T0.toISOString()));
    store.getSkill('w1.simplify').streakContexts.push('car');
    store.getMeta().settings.voice = false;
    expect(store.getSkill('w1.simplify').streakContexts).toEqual([]);
    expect(store.getMeta().settings.voice).toBe(true);
  });
});

describe('meta', () => {
  it('merges patches; settings are replaced as a whole object', () => {
    const { store } = open();
    const before = store.getMeta().updatedAt;
    vi.advanceTimersByTime(1000);
    store.setMeta({ visitsToday: 2, lastVisit: '2026-12-10' });
    store.setMeta({ settings: { voice: false, voiceName: 'airy', motion: 'reduced' } });
    const m = store.getMeta();
    expect(m.visitsToday).toBe(2);
    expect(m.lastVisit).toBe('2026-12-10');
    expect(m.settings).toEqual({ voice: false, voiceName: 'airy', motion: 'reduced' });
    expect(Date.parse(m.updatedAt)).toBeGreaterThan(Date.parse(before));
  });

  it('clears an optional field patched to undefined, and ignores invalid values', () => {
    const { store } = open();
    store.setMeta({ inProgress: { skillId: 'w1.ratio', stage: 'lesson', startedAt: T0.toISOString() } });
    expect(store.getMeta().inProgress?.skillId).toBe('w1.ratio');
    store.setMeta({ inProgress: undefined });
    expect(store.getMeta().inProgress).toBeUndefined();
    store.setMeta({ visitsToday: Number.NaN, settings: { voice: 'yes', voiceName: 'robot', motion: 'full' } as never });
    expect(store.getMeta().visitsToday).toBe(0);
    expect(store.getMeta().settings).toEqual({ voice: true, voiceName: 'glassy', motion: 'full' });
  });
});

describe('skills and mistakes', () => {
  it('stamps updatedAt when missing and bumps a stale one', () => {
    const { store } = open();
    const s = defaultSkillState('w1.simplify', 'learning', '') as SkillState;
    delete (s as Partial<SkillState>).updatedAt;
    store.putSkill(s);
    const first = store.getSkill('w1.simplify').updatedAt;
    expect(first).toBe(T0.toISOString());
    // A later change carrying the same (stale) updatedAt still moves forward.
    store.putSkill({ ...store.getSkill('w1.simplify'), soloStreak: 1 });
    expect(Date.parse(store.getSkill('w1.simplify').updatedAt)).toBeGreaterThan(Date.parse(first));
    // A newer explicit updatedAt is kept as given.
    const later = new Date(T0.getTime() + 60_000).toISOString();
    store.putSkill({ ...store.getSkill('w1.simplify'), soloStreak: 2, updatedAt: later });
    expect(store.getSkill('w1.simplify').updatedAt).toBe(later);
    expect(store.allSkills().map((x) => x.skillId)).toEqual(['w1.simplify']);
  });

  it('ignores invalid states without throwing', () => {
    const { store } = open();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    store.putSkill({ skillId: '', status: 'bogus' } as unknown as SkillState);
    store.putMistake(null as unknown as MistakeState);
    expect(store.allSkills()).toEqual([]);
    expect(store.getMistakes()).toEqual([]);
    warn.mockRestore();
  });

  it('stores mistakes by tag', () => {
    const { store } = open();
    const m: MistakeState = {
      tag: 'flipped-ratio', count: 1, firstSeen: '2026-12-10', lastSeen: '2026-12-10', lastSkillId: 'w1.gear-speed',
      lastTemplateId: 'w1.speed.slow-down', beatStreak: 0, beatDays: [], reviewStage: 0, nextReview: '2026-12-11', status: 'active', updatedAt: T0.toISOString(),
    };
    store.putMistake(m);
    store.putMistake({ ...m, count: 2 });
    expect(store.getMistakes()).toHaveLength(1);
    expect(store.getMistakes()[0].count).toBe(2);
  });
});

describe('day logs', () => {
  it('files an attempt under the local date of its timestamp', () => {
    const { store } = open();
    const lateLastNight = new Date(2026, 11, 9, 23, 59, 0);
    store.logAttempt(attempt(lateLastNight));
    store.logAttempt(attempt(T0));
    expect(store.getDay('2026-12-09').attempts).toHaveLength(1);
    expect(store.getDay('2026-12-10').attempts).toHaveLength(1);
    expect(store.recentDays(5).map((d) => d.date)).toEqual(['2026-12-10', '2026-12-09']);
    expect(store.recentDays(1).map((d) => d.date)).toEqual(['2026-12-10']);
    expect(store.getDay('2026-12-01')).toMatchObject({ date: '2026-12-01', attempts: [], sessions: [] });
  });

  it(`caps a day at ${DAY_ATTEMPT_CAP} attempts, dropping the oldest`, () => {
    const { store } = open();
    const start = new Date(2026, 11, 10, 8, 0, 0).getTime();
    for (let i = 0; i < DAY_ATTEMPT_CAP + 5; i++) store.logAttempt(attempt(new Date(start + i * 1000), { seed: 100 + i }));
    const d = store.getDay('2026-12-10');
    expect(d.attempts).toHaveLength(DAY_ATTEMPT_CAP);
    expect(d.attempts[0].seed).toBe(105);
    expect(d.attempts.at(-1)?.seed).toBe(100 + DAY_ATTEMPT_CAP + 4);
  });

  it('ignores an exact duplicate and clips very long answers', () => {
    const { store } = open();
    store.logAttempt(attempt(T0));
    store.logAttempt(attempt(T0));
    store.logAttempt(attempt(new Date(T0.getTime() + 1), { raw: 'x'.repeat(5000) }));
    const d = store.getDay('2026-12-10');
    expect(d.attempts).toHaveLength(2);
    expect(d.attempts[1].raw.length).toBe(200);
  });

  it('opens and closes sessions with rounded minutes (min 1)', () => {
    const { store } = open();
    store.endSession(); // nothing open: no-op
    expect(store.recentDays(1)).toEqual([]);
    store.startSession('normal');
    vi.advanceTimersByTime(20 * 1000);
    store.endSession();
    let s = store.getDay('2026-12-10').sessions;
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ kind: 'normal', minutes: 1, startedAt: T0.toISOString() });
    store.startSession('short');
    vi.advanceTimersByTime(14 * 60_000 + 40_000);
    store.endSession();
    store.endSession(); // already closed: no-op
    s = store.getDay('2026-12-10').sessions;
    expect(s.map((x) => x.minutes)).toEqual([1, 15]);
  });

  it('ends a session that started before midnight', () => {
    vi.setSystemTime(new Date(2026, 11, 9, 23, 50, 0));
    const { store } = open();
    store.startSession('normal');
    vi.setSystemTime(new Date(2026, 11, 10, 0, 20, 0));
    store.endSession();
    const s = store.getDay('2026-12-09').sessions[0];
    expect(s.minutes).toBe(30);
    expect(s.endedAt).toBe(new Date(2026, 11, 10, 0, 20, 0).toISOString());
  });

  it('closes an abandoned session at its last activity when a new one starts', () => {
    const { store } = open();
    store.startSession('normal');
    vi.advanceTimersByTime(4 * 60_000);
    store.logAttempt(attempt(new Date()));
    vi.advanceTimersByTime(3 * 60 * 60_000); // left open for hours
    store.startSession('short');
    const s = store.getDay('2026-12-10').sessions;
    expect(s).toHaveLength(2);
    expect(s[0].minutes).toBe(4);
    expect(s[1].endedAt).toBeUndefined();
  });
});

describe('reset and change events', () => {
  it('resetAll wipes progress and notifies', async () => {
    const { store } = open();
    store.putSkill(defaultSkillState('w1.simplify', 'solid', T0.toISOString()));
    store.logAttempt(attempt(T0));
    store.setMeta({ visitsToday: 3 });
    const cb = vi.fn();
    store.onChange(cb);
    await store.resetAll();
    await Promise.resolve();
    expect(cb).toHaveBeenCalled();
    expect(store.allSkills()).toEqual([]);
    expect(store.recentDays(5)).toEqual([]);
    expect(store.getMeta().visitsToday).toBe(0);
  });

  it('does not fire onChange for its own local writes; unsubscribe works', async () => {
    const { store } = open();
    const cb = vi.fn();
    const off = store.onChange(cb);
    store.setMeta({ visitsToday: 1 });
    await Promise.resolve();
    expect(cb).not.toHaveBeenCalled();
    off();
    await store.resetAll();
    expect(cb).not.toHaveBeenCalled();
  });
});

describe('moving progress by file', () => {
  it('merges a laptop file into a phone without losing either side', async () => {
    const laptop = open().store;
    const phone = open().store;
    laptop.putSkill({ ...defaultSkillState('w1.fraction-of-turn', 'confirming', T0.toISOString()), soloCorrect: 3, attempts: 4 });
    laptop.logAttempt(attempt(T0, { skillId: 'w1.fraction-of-turn' }));
    vi.setSystemTime(new Date(T0.getTime() + 60_000));
    phone.putSkill({ ...defaultSkillState('w1.fraction-of-turn', 'learning', new Date(T0.getTime() + 60_000).toISOString()), soloCorrect: 1, attempts: 2 });
    phone.logAttempt(attempt(new Date(T0.getTime() + 60_000), { skillId: 'w1.fraction-of-turn', raw: '1/4' }));

    const res = phone.importProgress(laptop.exportProgress());
    expect(res).toEqual({ ok: true, changed: true });
    const s = phone.getSkill('w1.fraction-of-turn');
    expect(s.status).toBe('confirming');
    expect(s.soloCorrect).toBe(3);
    expect(phone.getDay('2026-12-10').attempts).toHaveLength(2);

    // Loading the same file again changes nothing.
    expect(phone.importProgress(laptop.exportProgress()).changed).toBe(false);
  });

  it('says so plainly when a file is not Torque progress', () => {
    const { store } = open();
    expect(store.importProgress('not json')).toMatchObject({ ok: false, changed: false });
    expect(store.importProgress('{"hello":1}')).toMatchObject({ ok: false, message: 'That file has no Torque progress in it.' });
  });
});
