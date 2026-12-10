import { describe, expect, it } from 'vitest';
import type { AttemptRecord, DayLog, Meta, SessionRecord } from '../types';
import { DAY_ATTEMPT_CAP } from '../types';
import {
  DOC_BYTES_MAX, attemptKey, changedMetaFields, dayAfter, isLater, mergeDays, mergeMeta, normalizeDay, remoteWins, sameDayContent,
  stableStringify, stampAfter, utf8Bytes,
} from './merge';

const attempt = (at: string, over: Partial<AttemptRecord> = {}): AttemptRecord => ({
  at, skillId: 'w1.simplify', templateId: 'w1.simp.fraction', seed: 12, context: 'robot', mode: 'practice',
  guided: false, raw: '3/4', correct: true, hintRung: 0, confidence: null, ms: 4000, ...over,
});
const session = (startedAt: string, over: Partial<SessionRecord> = {}): SessionRecord => ({ startedAt, kind: 'normal', minutes: 0, ...over });
const day = (attempts: AttemptRecord[], sessions: SessionRecord[] = [], updatedAt = '2026-12-10T12:00:00.000Z'): DayLog => ({
  date: '2026-12-10', attempts, sessions, updatedAt,
});
const meta = (over: Partial<Meta> = {}): Meta => ({
  version: 1, firstVisit: '2026-12-01', visitsToday: 0, settings: { voice: true, voiceName: 'glassy', motion: 'system' },
  knownSkills: ['slope-two-points'], updatedAt: '2026-12-01T00:00:00.000Z', ...over,
});

describe('canonical JSON', () => {
  it('ignores key order and drops undefined', () => {
    expect(stableStringify({ b: 1, a: { d: 2, c: [3, { z: 1, y: undefined }] } })).toBe(stableStringify({ a: { c: [3, { z: 1 }], d: 2 }, b: 1 }));
  });
  it('counts UTF-8 bytes', () => {
    expect(utf8Bytes('abc')).toBe(3);
    expect(utf8Bytes('é')).toBe(2);
    expect(utf8Bytes('⚙')).toBe(3);
    expect(utf8Bytes('😀')).toBe(4);
  });
});

describe('timestamps', () => {
  it('compares with missing/invalid as oldest', () => {
    expect(isLater('2026-12-10T10:00:00.000Z', undefined)).toBe(true);
    expect(isLater('garbage', '2026-12-10T10:00:00.000Z')).toBe(false);
  });
  it('stampAfter keeps a newer candidate, else bumps past prev', () => {
    const prev = '2026-12-10T10:00:00.000Z';
    const now = Date.parse('2026-12-10T09:00:00.000Z'); // this device's clock is behind
    expect(stampAfter('2026-12-10T11:00:00.000Z', prev, now)).toBe('2026-12-10T11:00:00.000Z');
    expect(stampAfter(prev, prev, now)).toBe('2026-12-10T10:00:00.001Z');
    expect(stampAfter(undefined, undefined, now)).toBe('2026-12-10T09:00:00.000Z');
  });
});

describe('whole-record LWW', () => {
  it('newer wins, ties go to remote', () => {
    expect(remoteWins('2026-12-10T10:00:00.000Z', '2026-12-10T11:00:00.000Z')).toBe(true);
    expect(remoteWins('2026-12-10T12:00:00.000Z', '2026-12-10T11:00:00.000Z')).toBe(false);
    expect(remoteWins('2026-12-10T11:00:00.000Z', '2026-12-10T11:00:00.000Z')).toBe(true);
  });
});

describe('meta: per-field merge', () => {
  it('keeps each side\'s newer fields', () => {
    const local = { meta: meta({ visitsToday: 2, lastVisit: '2026-12-10' }), times: { visitsToday: '2026-12-10T09:00:00.000Z', lastVisit: '2026-12-10T09:00:00.000Z' } };
    const remote = {
      meta: meta({ visitsToday: 1, lastVisit: '2026-12-09', settings: { voice: false, voiceName: 'airy', motion: 'system' } }),
      times: { visitsToday: '2026-12-09T20:00:00.000Z', lastVisit: '2026-12-09T20:00:00.000Z', 'settings.voiceName': '2026-12-09T21:00:00.000Z', 'settings.voice': '2026-12-09T21:00:00.000Z' },
    };
    const m = mergeMeta(local, remote);
    expect(m.localWon).toBe(true);
    expect(m.meta.visitsToday).toBe(2);
    expect(m.meta.lastVisit).toBe('2026-12-10');
    expect(m.meta.settings).toEqual({ voice: false, voiceName: 'airy', motion: 'system' });
    expect(m.times['settings.voiceName']).toBe('2026-12-09T21:00:00.000Z');
  });
  it('untimed (starter) fields lose to remote; equal times go to remote', () => {
    const m = mergeMeta({ meta: meta({ firstVisit: '2026-12-10' }), times: {} }, { meta: meta({ firstVisit: '2026-11-01' }), times: {} });
    expect(m.localWon).toBe(false);
    expect(m.meta.firstVisit).toBe('2026-11-01');
  });
  it('a field cleared later wins over an older value', () => {
    const local = { meta: meta(), times: { inProgress: '2026-12-10T10:00:00.000Z' } };
    const remote = { meta: meta({ inProgress: { skillId: 'w1.ratio', stage: 'lesson', startedAt: '2026-12-10T09:00:00.000Z' } }), times: { inProgress: '2026-12-10T09:00:00.000Z' } };
    expect(mergeMeta(local, remote).meta.inProgress).toBeUndefined();
  });
  it('is symmetric up to ties', () => {
    const a = { meta: meta({ visitsToday: 3 }), times: { visitsToday: '2026-12-10T10:00:00.000Z' } };
    const b = { meta: meta({ lastVisit: '2026-12-10' }), times: { lastVisit: '2026-12-10T11:00:00.000Z' } };
    const ab = mergeMeta(a, b);
    const ba = mergeMeta(b, a);
    expect(changedMetaFields(ab.meta as unknown as Meta, ba.meta as unknown as Meta)).toEqual([]);
  });
});

describe('days: union', () => {
  it('dedupes attempts by at + template + seed + raw and sorts them', () => {
    const a1 = attempt('2026-12-10T10:00:00.000Z');
    const a2 = attempt('2026-12-10T10:01:00.000Z', { raw: '6/8' });
    const a3 = attempt('2026-12-10T10:02:00.000Z');
    const merged = mergeDays(day([a3, a1]), day([a1, a2], [], '2026-12-10T13:00:00.000Z'));
    expect(merged.attempts.map((a) => a.at)).toEqual([a1.at, a2.at, a3.at]);
    expect(merged.updatedAt).toBe('2026-12-10T13:00:00.000Z');
  });
  it('treats a different raw answer as a different attempt', () => {
    expect(attemptKey(attempt('2026-12-10T10:00:00.000Z', { raw: '1' }))).not.toBe(attemptKey(attempt('2026-12-10T10:00:00.000Z', { raw: '2' })));
  });
  it('merges sessions by startedAt keeping the later endedAt', () => {
    const open = session('2026-12-10T10:00:00.000Z');
    const closed = session('2026-12-10T10:00:00.000Z', { endedAt: '2026-12-10T10:30:00.000Z', minutes: 30 });
    const later = session('2026-12-10T10:00:00.000Z', { endedAt: '2026-12-10T10:40:00.000Z', minutes: 40 });
    expect(mergeDays(day([], [open]), day([], [closed])).sessions).toEqual([closed]);
    expect(mergeDays(day([], [later]), day([], [closed])).sessions).toEqual([later]);
  });
  it('re-caps at DAY_ATTEMPT_CAP dropping the oldest', () => {
    const base = Date.parse('2026-12-10T08:00:00.000Z');
    const mk = (i: number) => attempt(new Date(base + i * 1000).toISOString(), { seed: i });
    const a = day(Array.from({ length: 200 }, (_, i) => mk(i)));
    const b = day(Array.from({ length: 200 }, (_, i) => mk(i + 150)));
    const merged = mergeDays(a, b);
    expect(merged.attempts).toHaveLength(DAY_ATTEMPT_CAP);
    expect(merged.attempts[0].seed).toBe(50);
    expect(merged.attempts.at(-1)?.seed).toBe(349);
  });
  it('is commutative (byte-identical either way)', () => {
    const x = day([attempt('2026-12-10T10:00:00.000Z'), attempt('2026-12-10T10:00:00.000Z', { seed: 99 })], [session('2026-12-10T09:00:00.000Z')]);
    const y = day([attempt('2026-12-10T11:00:00.000Z')], [session('2026-12-10T09:00:00.000Z', { endedAt: '2026-12-10T09:20:00.000Z', minutes: 20 })]);
    expect(stableStringify(mergeDays(x, y))).toBe(stableStringify(mergeDays(y, x)));
  });
  it('keeps a day document under the size budget', () => {
    const base = Date.parse('2026-12-10T08:00:00.000Z');
    const big = '\u0001'.repeat(200); // escapes to 6 bytes per char in JSON
    const d = normalizeDay(day(Array.from({ length: 300 }, (_, i) => attempt(new Date(base + i * 1000).toISOString(), { raw: big, seed: i }))));
    expect(utf8Bytes(JSON.stringify(d))).toBeLessThanOrEqual(DOC_BYTES_MAX);
    expect(d.attempts.length).toBeGreaterThan(0);
    expect(d.attempts.at(-1)?.seed).toBe(299); // the newest survive
  });
  it('compares content without updatedAt and filters for a reset', () => {
    const a = day([attempt('2026-12-10T10:00:00.000Z')]);
    expect(sameDayContent(a, { ...a, updatedAt: '2030-01-01T00:00:00.000Z' })).toBe(true);
    const r = dayAfter(day([attempt('2026-12-10T10:00:00.000Z'), attempt('2026-12-10T12:00:00.000Z')], [session('2026-12-10T09:00:00.000Z')]), '2026-12-10T11:00:00.000Z');
    expect(r.attempts).toHaveLength(1);
    expect(r.sessions).toHaveLength(0);
  });
});
