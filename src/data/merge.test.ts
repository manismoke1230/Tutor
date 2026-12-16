import { describe, expect, it } from 'vitest';
import type { AttemptRecord, DayLog, Meta, MistakeState, PlacementRun, SessionRecord, SkillState } from '../types';
import { DAY_ATTEMPT_CAP } from '../types';
import { defaultSkillState } from '../engine/mastery';
import {
  DOC_BYTES_MAX, attemptKey, changedMetaFields, dayAfter, isLater, mergeDays, mergeMeta, mergeMistakeStates, mergeSkillStates, normalizeDay,
  remoteWins, sameDayContent, stableStringify, stampAfter, utf8Bytes,
} from './merge';
import { Model, type RemoteBody } from './model';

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

const ts = (h: number): string => new Date(Date.UTC(2026, 11, 10, h)).toISOString();
const sk = (over: Partial<SkillState> = {}): SkillState => ({ ...defaultSkillState('w1.simplify', 'learning', ts(1)), ...over });
const mk = (over: Partial<MistakeState> = {}): MistakeState => ({
  tag: 'flipped-ratio', count: 1, firstSeen: '2026-12-05', lastSeen: '2026-12-09', lastSkillId: 'w1.gear-speed', lastTemplateId: 'w1.speed.slow-down',
  beatStreak: 0, beatDays: [], reviewStage: 0, nextReview: '2026-12-11', status: 'active', updatedAt: ts(1), ...over,
});

describe('skills and mistakes: progress-preserving merge', () => {
  it('keeps the skill further along, with the larger counters, either lessonDone and the latest lastPracticed', () => {
    const laptop = sk({ status: 'confirming', soloStreak: 3, streakContexts: ['robot', 'car', 'bike'], confirmAfter: '2026-12-11', attempts: 5, soloCorrect: 3, lastPracticed: '2026-12-09', updatedAt: ts(2) });
    const phone = sk({ lessonDone: true, attempts: 6, soloCorrect: 2, hintedCorrect: 2, sawSolution: 1, lastPracticed: '2026-12-10', updatedAt: ts(3) });
    const m = mergeSkillStates(laptop, phone);
    expect(m).toEqual({
      ...laptop, lessonDone: true, attempts: 6, soloCorrect: 3, hintedCorrect: 2, sawSolution: 1, lastPracticed: '2026-12-10', updatedAt: ts(3),
    });
    expect(mergeSkillStates(phone, laptop)).toEqual(m); // commutative
    // Status first, then reviewStage, then soloCorrect.
    expect(mergeSkillStates(sk({ status: 'solid', reviewStage: 1 }), sk({ status: 'solid', reviewStage: 2, nextReview: '2026-12-17' })).nextReview).toBe('2026-12-17');
    expect(mergeSkillStates(sk({ soloCorrect: 4, soloStreak: 0 }), sk({ soloCorrect: 3, soloStreak: 2 })).soloStreak).toBe(0);
    expect(mergeSkillStates(sk({ status: 'ready' }), sk({ status: 'locked' })).status).toBe('ready');
    expect('lastPracticed' in mergeSkillStates(sk(), sk({ attempts: 1 }))).toBe(false);
  });

  it('keeps the mistake further along, with the larger count, the widest seen range and every beat day', () => {
    const beaten = mk({ status: 'beaten', beatStreak: 3, beatDays: ['2026-12-08', '2026-12-09'], count: 2, updatedAt: ts(2) });
    const again = mk({ count: 3, firstSeen: '2026-12-03', lastSeen: '2026-12-10', beatDays: ['2026-12-07'], beatStreak: 1, updatedAt: ts(3) });
    const m = mergeMistakeStates(beaten, again);
    expect(m).toEqual({ ...beaten, count: 3, firstSeen: '2026-12-03', lastSeen: '2026-12-10', beatDays: ['2026-12-07', '2026-12-08', '2026-12-09'], updatedAt: ts(3) });
    expect(mergeMistakeStates(again, beaten)).toEqual(m);
    expect(mergeMistakeStates(mk({ beatStreak: 2 }), mk({ beatStreak: 1, count: 4 }))).toMatchObject({ beatStreak: 2, count: 4 });
  });
});

describe('Model.mergeRemote: three-way for skills and mistakes', () => {
  const NOW = new Date(Date.UTC(2026, 11, 10, 12));
  const DOC = 'skill-w1.simplify';
  const body = (data: SkillState): RemoteBody => ({ kind: 'skill', v: 1, updatedAt: data.updatedAt, data });
  /** A model holding `local`, whose base is `base` (the version it knows is on the server). */
  const model = (local: SkillState | null, base?: SkillState): Model => {
    const m = new Model(() => NOW);
    if (base) m.mergeRemote(body(base));
    if (local) m.skills.set(local.skillId, local);
    return m;
  };
  const confirming = sk({ status: 'confirming', soloStreak: 3, streakContexts: ['robot', 'car', 'bike'], confirmAfter: '2026-12-11', attempts: 5, soloCorrect: 3, updatedAt: ts(2) });
  const stepBack = sk({ attempts: 6, soloCorrect: 3, hintedCorrect: 1, updatedAt: ts(3) }); // a hint after confirming

  it('nothing newer than the base (an echo, a re-delivery, a stale copy): local stands', () => {
    const m = model(stepBack, confirming);
    expect(m.mergeRemote(body(confirming))).toBe(false);
    expect(m.mergeRemote(body(sk({ status: 'solid', updatedAt: ts(1) })))).toBe(false); // older than the base
    expect(m.getSkill('w1.simplify')).toEqual(stepBack);
    expect(m.bases.get(DOC)).toBe(ts(2));
  });

  it('a confirmed write is the base: its echo never undoes a newer local change', () => {
    const m = model(stepBack);
    m.confirmBase(DOC, confirming.updatedAt);
    expect(m.takeBasesTouched()).toBe(true);
    expect(m.mergeRemote(body(confirming))).toBe(false);
    expect(m.getSkill('w1.simplify')).toEqual(stepBack);
  });

  it('local unchanged since the base: the remote version is adopted as is, even a step back', () => {
    const m = model(null, confirming);
    expect(m.mergeRemote(body(stepBack))).toBe(true);
    expect(m.getSkill('w1.simplify')).toEqual(stepBack);
    expect(m.bases.get(DOC)).toBe(ts(3));
  });

  it('changed on both sides since the base, or no base: merged and stamped after both', () => {
    const base = sk({ attempts: 4, soloCorrect: 2, updatedAt: ts(1) });
    const phone = sk({ attempts: 5, soloCorrect: 2, hintedCorrect: 1, updatedAt: ts(4) });
    for (const m of [model(phone, base), model(phone)]) {
      expect(m.mergeRemote(body(confirming))).toBe(true);
      const merged = m.getSkill('w1.simplify');
      expect(merged).toEqual({ ...confirming, hintedCorrect: 1, updatedAt: merged.updatedAt });
      expect(isLater(merged.updatedAt, ts(4))).toBe(true);
      expect(m.bases.get(DOC)).toBe(ts(2));
      expect(m.encode(DOC)?.updatedAt).toBe(merged.updatedAt);
    }
  });

  it('the same content, or a merge that changes nothing remote: the remote copy is adopted exactly (nothing to push)', () => {
    const same = model({ ...confirming, updatedAt: ts(5) });
    expect(same.mergeRemote(body(confirming))).toBe(true);
    expect(same.getSkill('w1.simplify')).toEqual(confirming);
    const behind = model(sk({ attempts: 2, soloCorrect: 1, updatedAt: ts(1) }));
    expect(behind.mergeRemote(body(confirming))).toBe(true);
    expect(behind.getSkill('w1.simplify')).toEqual(confirming);
  });

  it('applies the same rules to mistakes', () => {
    const m = new Model(() => NOW);
    m.mistakes.set('flipped-ratio', mk({ count: 4, updatedAt: ts(3) }));
    expect(m.mergeRemote({ kind: 'mistake', v: 1, updatedAt: ts(2), data: mk({ status: 'beaten', beatStreak: 3, count: 2, updatedAt: ts(2) }) })).toBe(true);
    expect(m.getMistakes()[0]).toMatchObject({ status: 'beaten', count: 4 });
    expect(isLater(m.getMistakes()[0].updatedAt, ts(3))).toBe(true);
    expect(m.bases.get('mistake-flipped-ratio')).toBe(ts(2));
  });

  it('persists bases with the cache; caches without (or with damaged) bases still load', () => {
    const m = model(stepBack, confirming);
    const saved = JSON.parse(JSON.stringify(m.serialize())) as Record<string, unknown>;
    expect(saved.bases).toEqual({ [DOC]: ts(2) });
    const back = new Model(() => NOW);
    expect(back.load(saved)).toBe(0);
    expect(back.bases.get(DOC)).toBe(ts(2));

    const { bases: _drop, ...old } = saved;
    const legacy = new Model(() => NOW);
    expect(legacy.load(old)).toBe(0);
    expect(legacy.getSkill('w1.simplify')).toEqual(stepBack);
    expect(legacy.bases.size).toBe(0);
    expect('bases' in legacy.serialize()).toBe(false);

    const damaged = new Model(() => NOW);
    expect(damaged.load({ ...old, bases: { [DOC]: 'soon', 'day-2026-12-10': ts(1), meta: ts(1), 'mistake-flipped-ratio': ts(1) } })).toBe(0);
    expect([...damaged.bases]).toEqual([['mistake-flipped-ratio', ts(1)]]);
  });

  it('a reset drops the bases from before it', () => {
    const m = model(null, confirming);
    m.applyReset(ts(6));
    expect(m.bases.size).toBe(0);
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

describe('meta: the placement check', () => {
  const NOW = new Date(Date.UTC(2026, 11, 16, 12));
  const run: PlacementRun = {
    version: 1, seed: 77, startedAt: '2026-12-16T11:50:00.000Z', elapsedMs: 90_000,
    probes: [{ skillId: 'w1.fraction-of-turn', templateId: 'w1.fot.teeth', seed: 4321, context: 'robot', answer: 'guess', correct: true, ms: 41_000 }],
  };
  it('persists the run in progress and the result, and clears the run when it ends', () => {
    const m = new Model(() => NOW);
    expect(m.setMeta({ placementRun: run })).toHaveLength(1);
    const back = new Model(() => NOW);
    back.load(JSON.parse(JSON.stringify(m.serialize())));
    expect(back.getMeta().placementRun).toEqual(run);
    back.setMeta({ placementRun: undefined, placement: { status: 'done', on: '2026-12-16' } });
    const again = new Model(() => NOW);
    again.load(JSON.parse(JSON.stringify(back.serialize())));
    expect(again.getMeta().placementRun).toBeUndefined();
    expect(again.getMeta().placement).toEqual({ status: 'done', on: '2026-12-16' });
  });
  it('drops damaged values', () => {
    const m = new Model(() => NOW);
    m.setMeta({ placement: { status: 'maybe', on: 'soon' }, placementRun: { version: 9 } } as unknown as Partial<Meta>);
    expect(m.getMeta().placement).toBeUndefined();
    expect(m.getMeta().placementRun).toBeUndefined();
  });
  it('merges per field: the newer run wins, and a run cleared later stays cleared', () => {
    const newer: PlacementRun = { ...run, probes: [...run.probes, { ...run.probes[0], answer: 'sure' }] };
    const local = { meta: meta({ placementRun: newer }), times: { placementRun: '2026-12-16T12:00:00.000Z' } };
    const remote = { meta: meta({ placementRun: run }), times: { placementRun: '2026-12-16T11:55:00.000Z' } };
    expect(mergeMeta(local, remote).meta.placementRun).toEqual(newer);
    const ended = { meta: meta({ placement: { status: 'done', on: '2026-12-16' } }), times: { placementRun: '2026-12-16T12:05:00.000Z', placement: '2026-12-16T12:05:00.000Z' } };
    const merged = mergeMeta(ended, local).meta;
    expect(merged.placementRun).toBeUndefined();
    expect(merged.placement).toEqual({ status: 'done', on: '2026-12-16' });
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
