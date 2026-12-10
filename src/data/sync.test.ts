import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AttemptRecord, DayLog, Meta, MistakeState, SkillState, Store } from '../types';
import { defaultSkillState, recordAttempt, recordHintOpened, recordMistake, recordMistakeReview } from '../engine/mastery';
import { MemoryStorage, storageKey } from './local';
import { openStore, type RemoteProvider, type StoreHandle } from './store';
import { LOAD_TIMEOUT_MS } from './sync';
import { FakeBackend, type FakeDbClient, fakeUser } from './testing/fake-db';

const UID = 'u_robi';
const COL = `data/users/${UID}`;
const T0 = new Date(2026, 11, 10, 15, 0, 0); // Thu Dec 10 2026, 15:00 local
const iso = (offsetMs: number): string => new Date(T0.getTime() + offsetMs).toISOString();
const H = 3_600_000;

const handles: StoreHandle[] = [];

interface Device {
  client: FakeDbClient;
  storage: MemoryStorage;
  handle: StoreHandle;
  store: Store;
  changes: () => number;
}

interface DeviceOptions {
  name?: string;
  storage?: MemoryStorage;
  latencyMs?: number;
  uid?: string | null;
  noDb?: boolean;
  hold?: boolean;
  /** The device's own clock (default: the faked system time). */
  now?: () => Date;
  /** Jitter source (default Math.random). */
  random?: () => number;
  setup?: (client: FakeDbClient) => void;
}

function device(backend: FakeBackend, opts: DeviceOptions = {}): Device {
  const client = backend.client(opts.name, { latencyMs: opts.latencyMs ?? 20 });
  if (opts.hold) client.hold();
  opts.setup?.(client);
  const storage = opts.storage ?? new MemoryStorage();
  const remote: RemoteProvider = {
    user: async () => fakeUser(opts.uid === undefined ? UID : opts.uid),
    db: async () => (opts.noDb ? null : client),
  };
  const handle = openStore({}, { storage, remote, attachEvents: false, ...(opts.now ? { now: opts.now } : {}), ...(opts.random ? { random: opts.random } : {}) });
  handles.push(handle);
  let n = 0;
  handle.store.onChange(() => {
    n++;
  });
  return { client, storage, handle, store: handle.store, changes: () => n };
}

/** A local-only store on `storage`, to prepare a device's cache. */
function prepareCache(storage: MemoryStorage, fill: (s: Store) => void): void {
  const h = openStore({}, { storage, remote: null, attachEvents: false });
  fill(h.store);
  h.dispose();
}

const settle = async (ms = 5_000): Promise<void> => {
  await vi.advanceTimersByTimeAsync(ms);
};

const skill = (id: SkillState['skillId'], over: Partial<SkillState> = {}): SkillState => ({
  ...defaultSkillState(id, 'learning', iso(0)),
  ...over,
});
const mistake = (over: Partial<MistakeState> = {}): MistakeState => ({
  tag: 'flipped-ratio', count: 1, firstSeen: '2026-12-09', lastSeen: '2026-12-10', lastSkillId: 'w1.gear-speed', lastTemplateId: 'w1.speed.slow-down',
  beatStreak: 0, beatDays: [], reviewStage: 0, nextReview: '2026-12-11', status: 'active', updatedAt: iso(0), ...over,
});
const attempt = (at: string, over: Partial<AttemptRecord> = {}): AttemptRecord => ({
  at, skillId: 'w1.simplify', templateId: 'w1.simp.fraction', seed: 12, context: 'robot', mode: 'practice',
  guided: false, raw: '3/4', correct: true, hintRung: 0, confidence: null, ms: 4000, ...over,
});
const skillDoc = (s: SkillState) => ({ kind: 'skill', v: 1, updatedAt: s.updatedAt, data: s });
const mistakeDoc = (m: MistakeState) => ({ kind: 'mistake', v: 1, updatedAt: m.updatedAt, data: m });
const dayDoc = (d: DayLog) => ({ kind: 'day', v: 1, updatedAt: d.updatedAt, date: d.date, data: d });
const metaDoc = (m: Meta, fields: Record<string, string>, resetAt?: string) => ({ kind: 'meta', v: 1, updatedAt: m.updatedAt, fields, data: m, ...(resetAt ? { resetAt } : {}) });
const view = (s: Store) => ({ meta: s.getMeta(), skills: s.allSkills(), mistakes: s.getMistakes(), days: s.recentDays(60) });

let warn: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  for (const h of handles.splice(0)) h.dispose();
  warn.mockRestore();
  vi.useRealTimers();
});

describe('connecting', () => {
  it('goes syncing → synced and writes nothing when there is nothing real to write', async () => {
    const backend = new FakeBackend();
    const d = device(backend);
    expect(d.store.syncState()).toBe('syncing');
    await settle();
    expect(d.store.syncState()).toBe('synced');
    expect(d.client.calls.filter((c) => c.op !== 'get')).toEqual([]);
    expect(backend.writes).toEqual([]);
    expect(d.changes()).toBeGreaterThan(0); // the state change was announced
    expect(d.client.activeListeners()).toBe(2);
  });

  it('stays local without a db, or without a user id', async () => {
    const backend = new FakeBackend();
    const a = device(backend, { noDb: true });
    const b = device(backend, { uid: null });
    await settle();
    expect(a.store.syncState()).toBe('local');
    expect(b.store.syncState()).toBe('local');
    a.store.setMeta({ visitsToday: 1 });
    b.store.setMeta({ visitsToday: 1 });
    await settle();
    expect(backend.writes).toEqual([]);
  });

  it('never writes before the first definitive snapshot', async () => {
    const backend = new FakeBackend();
    const remoteSolid = skill('w1.simplify', { status: 'solid', soloCorrect: 9, updatedAt: iso(-1 * H) });
    backend.seed(`${COL}/skill-w1.simplify`, skillDoc(remoteSolid));
    const d = device(backend, {
      hold: true,
      // The cached copy the platform shows first is stale and incomplete.
      setup: (c) => c.cache.set(`${COL}/skill-w1.simplify`, skillDoc(skill('w1.simplify', { status: 'learning', updatedAt: iso(-5 * H) }))),
    });
    d.store.setMeta({ visitsToday: 1, lastVisit: '2026-12-10' });
    d.store.putSkill(skill('w1.ratio', { soloStreak: 1 }));
    d.store.logAttempt(attempt(iso(-60_000)));
    d.store.startSession('normal');
    await settle(30_000);
    expect(d.client.calls.filter((c) => c.op === 'set' || c.op === 'update' || c.op === 'delete')).toEqual([]);
    expect(backend.writes).toEqual([]);
    expect(d.store.syncState()).toBe('offline'); // the 10 s timer fired

    d.client.release();
    await settle();
    expect(d.store.syncState()).toBe('synced');
    expect(d.store.getSkill('w1.simplify')).toEqual(remoteSolid); // adopted, not overwritten
    expect(backend.writesTo(`${COL}/skill-w1.simplify`)).toEqual([]);
    expect(backend.ids(COL)).toEqual(['day-2026-12-10', 'meta', 'skill-w1.ratio', 'skill-w1.simplify']);
    expect(backend.read(`${COL}/skill-w1.ratio`)?.data).toEqual(d.store.getSkill('w1.ratio'));
  });

  it('time-limits loading: offline after 10 s, synced once the store answers, without resubscribing', async () => {
    const backend = new FakeBackend();
    const d = device(backend, { hold: true });
    await settle(LOAD_TIMEOUT_MS - 1_000);
    expect(d.store.syncState()).toBe('syncing');
    await settle(1_500);
    expect(d.store.syncState()).toBe('offline');
    const before = d.changes();
    await settle(60_000);
    expect(d.client.subscriptions).toBe(2); // live listeners are never replaced
    d.client.release();
    await settle();
    expect(d.store.syncState()).toBe('synced');
    expect(d.changes()).toBeGreaterThan(before);
    expect(d.client.subscriptions).toBe(2);
  });
});

describe('merging', () => {
  it('newer updatedAt wins (ties: remote); newer local records are pushed', async () => {
    const backend = new FakeBackend();
    const storage = new MemoryStorage();
    prepareCache(storage, (s) => {
      s.putSkill(skill('w1.simplify', { status: 'learning', updatedAt: iso(-2 * H) }));
      s.putSkill(skill('w1.ratio', { soloStreak: 2, updatedAt: iso(-1 * H) }));
      s.putMistake(mistake({ count: 3, updatedAt: iso(-3 * H) }));
    });
    backend.seed(`${COL}/skill-w1.simplify`, skillDoc(skill('w1.simplify', { status: 'solid', updatedAt: iso(-1 * H) })));
    backend.seed(`${COL}/skill-w1.ratio`, skillDoc(skill('w1.ratio', { soloStreak: 0, updatedAt: iso(-2 * H) })));
    backend.seed(`${COL}/mistake-flipped-ratio`, mistakeDoc(mistake({ count: 5, updatedAt: iso(-3 * H) })));
    const d = device(backend, { storage });
    await settle();
    expect(d.store.getSkill('w1.simplify').status).toBe('solid');
    expect(d.store.getMistakes()[0].count).toBe(5); // tie → remote
    expect((backend.read(`${COL}/skill-w1.ratio`)?.data as unknown as SkillState).soloStreak).toBe(2);
    expect(backend.writesTo(`${COL}/skill-w1.simplify`)).toEqual([]);
    expect(backend.writesTo(`${COL}/mistake-flipped-ratio`)).toEqual([]);
    expect(d.changes()).toBeGreaterThan(0);
    // The merged result is in the local cache too.
    d.handle.flush();
    expect(JSON.parse(storage.getItem(storageKey('main')) as string).skills['w1.simplify'].status).toBe('solid');
  });

  it('merges day logs as a union on both sides', async () => {
    const backend = new FakeBackend();
    const storage = new MemoryStorage();
    const a1 = attempt(iso(-30 * 60_000));
    const a2 = attempt(iso(-20 * 60_000), { raw: '6/8', correct: false, almost: true, tag: 'not-simplified' });
    const a3 = attempt(iso(-10 * 60_000), { seed: 77 });
    prepareCache(storage, (s) => {
      s.logAttempt(a1);
      s.logAttempt(a2);
    });
    backend.seed(`${COL}/day-2026-12-10`, dayDoc({
      date: '2026-12-10', attempts: [a2, a3], sessions: [{ startedAt: iso(-40 * 60_000), endedAt: iso(-5 * 60_000), kind: 'normal', minutes: 35 }], updatedAt: iso(-5 * 60_000),
    }));
    const d = device(backend, { storage });
    await settle();
    const local = d.store.getDay('2026-12-10');
    expect(local.attempts.map((a) => a.at)).toEqual([a1.at, a2.at, a3.at]);
    expect(local.sessions).toHaveLength(1);
    const remote = backend.read(`${COL}/day-2026-12-10`)?.data as unknown as DayLog;
    expect(remote.attempts.map((a) => a.at)).toEqual([a1.at, a2.at, a3.at]);
    expect(remote.sessions).toEqual(local.sessions);
  });

  it('a stale device keeps the other device\'s newer meta fields (per-field merge)', async () => {
    const backend = new FakeBackend();
    const phoneCache = new MemoryStorage();
    prepareCache(phoneCache, (s) => s.setMeta({ visitsToday: 1, lastVisit: '2026-12-08' })); // two days old
    vi.setSystemTime(new Date(T0.getTime() - 2 * H));
    const laptop = device(backend, { name: 'laptop' });
    await settle();
    laptop.store.setMeta({ settings: { voice: false, voiceName: 'airy', motion: 'reduced' }, lastBriefingDate: '2026-12-10' });
    await settle();
    laptop.handle.dispose();

    vi.setSystemTime(T0);
    // The phone registers its visit before the database answers.
    const phone = device(backend, { name: 'phone', storage: phoneCache, hold: true });
    phone.store.setMeta({ visitsToday: 1, lastVisit: '2026-12-10', prevVisit: '2026-12-08' });
    phone.client.release();
    await settle();
    const m = phone.store.getMeta();
    expect(m.settings).toEqual({ voice: false, voiceName: 'airy', motion: 'reduced' });
    expect(m.lastBriefingDate).toBe('2026-12-10');
    expect(m.lastVisit).toBe('2026-12-10');
    expect(m.prevVisit).toBe('2026-12-08');
    const remote = backend.read(`${COL}/meta`) as { data: Meta };
    expect(remote.data.settings.voiceName).toBe('airy');
    expect(remote.data.prevVisit).toBe('2026-12-08');
  });

  it('two devices converge on one database, through an offline spell', async () => {
    const backend = new FakeBackend();
    const laptop = device(backend, { name: 'laptop' });
    const phone = device(backend, { name: 'phone' });
    await settle();

    laptop.store.setMeta({ settings: { voice: true, voiceName: 'rounded', motion: 'system' } });
    laptop.store.putSkill(skill('w1.fraction-of-turn', { status: 'solid', updatedAt: iso(1_000) }));
    laptop.store.logAttempt(attempt(iso(1_000)));
    phone.store.setMeta({ visitsToday: 2 });
    phone.store.putSkill(skill('w1.simplify', { status: 'learning', updatedAt: iso(2_000) }));
    phone.store.logAttempt(attempt(iso(2_000), { seed: 40 }));
    await settle();
    expect(view(laptop.store)).toEqual(view(phone.store));

    // The phone loses its connection; both keep working.
    phone.client.goOffline();
    vi.setSystemTime(new Date(T0.getTime() + 60_000));
    phone.store.logAttempt(attempt(iso(61_000), { seed: 41 }));
    phone.store.putSkill(skill('w1.simplify', { status: 'confirming', soloStreak: 3, updatedAt: iso(62_000) }));
    phone.store.putMistake(mistake({ updatedAt: iso(63_000) }));
    laptop.store.logAttempt(attempt(iso(64_000), { seed: 42 }));
    laptop.store.setMeta({ lastBriefingDate: '2026-12-10' });
    laptop.store.putSkill(skill('w1.ratio', { status: 'ready', updatedAt: iso(65_000) }));
    await settle(30_000);
    expect(phone.store.syncState()).toBe('offline');
    expect(laptop.store.syncState()).toBe('synced');

    phone.client.goOnline();
    await settle(90_000);
    expect(phone.store.syncState()).toBe('synced');
    expect(laptop.store.syncState()).toBe('synced');
    const v = view(laptop.store);
    expect(view(phone.store)).toEqual(v);
    expect(v.days[0].attempts.map((a) => a.seed)).toEqual([12, 40, 41, 42]);
    expect(v.skills.map((s) => [s.skillId, s.status])).toEqual([
      ['w1.fraction-of-turn', 'solid'], ['w1.simplify', 'confirming'], ['w1.ratio', 'ready'],
    ]);
    expect(v.meta.settings.voiceName).toBe('rounded');
    expect(v.meta.visitsToday).toBe(2);
    expect(v.meta.lastBriefingDate).toBe('2026-12-10');
    expect((backend.read(`${COL}/day-2026-12-10`)?.data as unknown as DayLog).attempts).toHaveLength(4);
    expect(backend.overlappingWrites()).toEqual([]);
  });

  it('leaves documents it cannot read (another schema version) untouched', async () => {
    const backend = new FakeBackend();
    const future = { kind: 'skill', v: 2, updatedAt: iso(-H), data: { skillId: 'w1.simplify', shape: 'new' } };
    backend.seed(`${COL}/skill-w1.simplify`, future);
    const d = device(backend);
    await settle();
    d.store.putSkill(skill('w1.simplify', { status: 'solid' }));
    await settle();
    expect(backend.read(`${COL}/skill-w1.simplify`)).toEqual(future);
    expect(d.store.getSkill('w1.simplify').status).toBe('solid');
  });

  it('never writes day logs outside the listener window blind', async () => {
    const backend = new FakeBackend();
    const storage = new MemoryStorage();
    const old = new Date(T0.getTime() - 50 * 24 * H);
    prepareCache(storage, (s) => {
      s.logAttempt(attempt(old.toISOString(), { seed: 3 }));
      s.logAttempt(attempt(iso(-1000)));
    });
    const d = device(backend, { storage });
    await settle();
    expect(d.store.recentDays(60)).toHaveLength(2);
    expect(backend.ids(COL)).toEqual(['day-2026-12-10']);
  });

  it('settles: echoes of its own writes cause no further writes', async () => {
    const backend = new FakeBackend();
    const d = device(backend);
    await settle();
    d.store.setMeta({ visitsToday: 1 });
    d.store.putSkill(skill('w1.simplify'));
    d.store.logAttempt(attempt(iso(0)));
    await settle();
    const count = backend.writes.length;
    expect(count).toBe(3);
    await settle(120_000);
    expect(backend.writes.length).toBe(count);
    expect(d.store.syncState()).toBe('synced');
  });

  it('replaces a cache bound to another account (backup kept)', async () => {
    const backend = new FakeBackend();
    const storage = new MemoryStorage();
    prepareCache(storage, (s) => s.putSkill(skill('w1.simplify', { status: 'solid' })));
    const raw = JSON.parse(storage.getItem(storageKey('main')) as string) as Record<string, unknown>;
    storage.setItem(storageKey('main'), JSON.stringify({ ...raw, owner: 'u_someone_else' }));
    const d = device(backend, { storage });
    await settle();
    expect(d.store.getSkill('w1.simplify').status).toBe('locked');
    expect(backend.ids(COL)).toEqual([]);
    expect(storage.getItem(`${storageKey('main')}:previous-account`)).toContain('w1.simplify');
  });
});

describe('three-way merge of skills and mistakes', () => {
  const ID = 'w1.simplify';
  const SKILL_PATH = `${COL}/skill-${ID}`;
  const TODAY = '2026-12-10';
  const remoteSkill = (b: FakeBackend) => b.read(SKILL_PATH)?.data as unknown as SkillState;
  /** Two solo-correct answers in two contexts: one more (in a third) reaches confirming. */
  const twoSolo = (over: Partial<SkillState> = {}) =>
    skill(ID, { lessonDone: true, attempts: 4, soloCorrect: 2, soloStreak: 2, streakContexts: ['robot', 'car'], lastPracticed: TODAY, ...over });

  it.each([['its sync bases'], ['an old cache without bases']])(
    'a phone with a stale cache (%s) answering before its first live snapshot keeps the laptop\'s confirming',
    async (which) => {
      const backend = new FakeBackend();
      const phoneStorage = new MemoryStorage();
      vi.setSystemTime(new Date(T0.getTime() - 2 * H));
      const laptop = device(backend, { name: 'laptop' });
      const phone = device(backend, { name: 'phone', storage: phoneStorage });
      await settle();
      laptop.store.putSkill(twoSolo({ updatedAt: iso(-2 * H) }));
      await settle();
      expect(phone.store.getSkill(ID).attempts).toBe(4);
      phone.handle.dispose(); // the phone is put away with this cache
      const cached = JSON.parse(phoneStorage.getItem(storageKey('main')) as string) as Record<string, unknown>;
      expect(cached.bases).toEqual({ [`skill-${ID}`]: iso(-2 * H) });
      if (which !== 'its sync bases') {
        delete cached.bases; // as written by the previous app version
        phoneStorage.setItem(storageKey('main'), JSON.stringify(cached));
      }

      // The laptop reaches confirming (a third solo answer, new context) and syncs.
      vi.setSystemTime(new Date(T0.getTime() - H));
      laptop.store.putSkill(recordAttempt(laptop.store.getSkill(ID), attempt(iso(-H), { context: 'bike' }), TODAY).state);
      await settle();
      expect(remoteSkill(backend).status).toBe('confirming');

      // The phone opens with its stale cache; the database takes a minute to answer,
      // and Robiel answers a question (with a hint) in the meantime.
      vi.setSystemTime(T0);
      const phone2 = device(backend, { name: 'phone2', storage: phoneStorage, hold: true });
      expect(phone2.store.getSkill(ID).status).toBe('learning');
      phone2.store.putSkill(recordAttempt(phone2.store.getSkill(ID), attempt(iso(0), { hintRung: 2 }), TODAY).state);
      expect(phone2.store.getSkill(ID).updatedAt).toBe(iso(0)); // newer than the laptop's confirming
      await settle(60_000);
      expect(phone2.client.setCalls()).toBe(0); // nothing is written before the first live snapshot
      phone2.client.release();
      await settle();

      const merged = phone2.store.getSkill(ID);
      expect(merged).toMatchObject({
        status: 'confirming', confirmAfter: '2026-12-11', soloStreak: 3, lessonDone: true, lastPracticed: TODAY,
        attempts: 5, soloCorrect: 3, hintedCorrect: 1, // the larger count of each, from either device
      });
      expect(Date.parse(merged.updatedAt)).toBeGreaterThan(Date.parse(iso(0))); // stamped after both, so it is pushed
      expect(remoteSkill(backend)).toEqual(merged);
      expect(laptop.store.getSkill(ID)).toEqual(merged);
      expect(backend.overlappingWrites()).toEqual([]);
      const writes = backend.writes.length;
      await settle(5 * 60_000);
      expect(backend.writes.length).toBe(writes); // settled: no write ping-pong
    },
  );

  it('merges mistake patterns the same way: beaten stays beaten, counts and days combine', async () => {
    const backend = new FakeBackend();
    const phoneStorage = new MemoryStorage();
    const PATH = `${COL}/mistake-flipped-ratio`;
    const laptop = device(backend, { name: 'laptop' });
    const phone = device(backend, { name: 'phone', storage: phoneStorage });
    await settle();
    let m = mistake({ count: 2, firstSeen: '2026-12-01', lastSeen: '2026-12-07', updatedAt: iso(-3 * H) });
    m = recordMistakeReview(m, true, '2026-12-08', iso(-3 * H)).state;
    laptop.store.putMistake(m);
    await settle();
    expect(phone.store.getMistakes()[0].beatStreak).toBe(1);
    phone.handle.dispose();

    // The laptop beats the pattern over two more days of reviews.
    m = recordMistakeReview(m, true, '2026-12-09', iso(-2 * H)).state;
    m = recordMistakeReview(m, true, TODAY, iso(-H)).state;
    expect(m.status).toBe('beaten');
    laptop.store.putMistake(m);
    await settle();

    // The stale phone makes the mistake again before its first live snapshot.
    const phone2 = device(backend, { name: 'phone2', storage: phoneStorage, hold: true });
    const again = recordMistake(phone2.store.getMistakes()[0], attempt(iso(0), { correct: false, tag: 'flipped-ratio' }), TODAY, iso(0));
    phone2.store.putMistake(again as MistakeState);
    phone2.client.release();
    await settle();

    const merged = phone2.store.getMistakes()[0];
    expect(merged).toMatchObject({ status: 'beaten', beatStreak: 3, count: 3, firstSeen: '2026-12-01', lastSeen: TODAY, beatDays: ['2026-12-08', '2026-12-09', TODAY] });
    expect(backend.read(PATH)?.data).toEqual(merged);
    expect(laptop.store.getMistakes()).toEqual([merged]);
  });

  it('the echo of its own write never reverts a newer local change (confirming → learning after a hint sticks)', async () => {
    const backend = new FakeBackend();
    // Echoes arrive before the write's promise resolves: the order that would tempt a merge.
    const d = device(backend, { setup: (c) => (c.confirmDelayMs = 200) });
    const other = device(backend, { name: 'phone' });
    await settle();
    d.store.putSkill(twoSolo());
    await settle();
    d.store.putSkill(recordAttempt(d.store.getSkill(ID), attempt(iso(10_000), { context: 'bike' }), TODAY).state);
    expect(d.store.getSkill(ID).status).toBe('confirming');
    await vi.advanceTimersByTimeAsync(310); // the confirming write is in flight
    expect(d.client.setCalls(SKILL_PATH)).toBe(2);
    d.store.putSkill(recordHintOpened(d.store.getSkill(ID), new Date().toISOString())); // a hint: back to learning
    expect(d.store.getSkill(ID).status).toBe('learning');
    await vi.advanceTimersByTimeAsync(20); // the confirming version is committed and its echo delivered
    expect(remoteSkill(backend).status).toBe('confirming');
    expect(d.store.getSkill(ID).status).toBe('learning');
    await settle();
    expect(d.store.getSkill(ID)).toMatchObject({ status: 'learning', soloStreak: 0 });
    expect(remoteSkill(backend)).toEqual(d.store.getSkill(ID));
    expect(other.store.getSkill(ID)).toEqual(d.store.getSkill(ID));
    expect(backend.overlappingWrites()).toEqual([]);
  });

  it('keeps its bases across reloads: a step back made after the last confirmed write is pushed, not merged away', async () => {
    const backend = new FakeBackend();
    const storage = new MemoryStorage();
    const d = device(backend, { storage });
    await settle();
    d.store.putSkill(recordAttempt(twoSolo(), attempt(iso(1_000), { context: 'bike' }), TODAY).state);
    await settle();
    expect(remoteSkill(backend).status).toBe('confirming');
    d.client.goOffline();
    d.store.putSkill(recordHintOpened(d.store.getSkill(ID), new Date().toISOString()));
    await settle(3_000);
    d.handle.dispose(); // closed before the step back reached the server
    expect(remoteSkill(backend).status).toBe('confirming');

    const again = device(backend, { name: 'again', storage });
    await settle();
    expect(again.store.getSkill(ID).status).toBe('learning');
    expect(remoteSkill(backend)).toEqual(again.store.getSkill(ID));
  });

  it('adopts a plain remote update when nothing changed here, even a step back', async () => {
    const backend = new FakeBackend();
    const laptop = device(backend, { name: 'laptop' });
    const phone = device(backend, { name: 'phone' });
    await settle();
    laptop.store.putSkill(recordAttempt(twoSolo(), attempt(iso(1_000), { context: 'bike' }), TODAY).state);
    await settle();
    expect(phone.store.getSkill(ID).status).toBe('confirming');
    const phoneSets = phone.client.setCalls(SKILL_PATH);
    laptop.store.putSkill(recordAttempt(laptop.store.getSkill(ID), attempt(iso(60_000), { correct: false, raw: '9/4' }), TODAY).state);
    await settle();
    expect(laptop.store.getSkill(ID).status).toBe('learning');
    expect(phone.store.getSkill(ID)).toEqual(laptop.store.getSkill(ID));
    expect(remoteSkill(backend)).toEqual(laptop.store.getSkill(ID));
    expect(phone.client.setCalls(SKILL_PATH)).toBe(phoneSets); // adopted as is, nothing pushed back
  });
});

describe('writing', () => {
  it('keeps one write per document in flight under a burst of 20 changes; remote ends equal to local', async () => {
    const backend = new FakeBackend();
    const d = device(backend, { latencyMs: 50 });
    await settle();
    for (let i = 1; i <= 20; i++) {
      d.store.putSkill(skill('w1.simplify', { soloStreak: i % 4, attempts: i }));
      d.store.logAttempt(attempt(iso(i * 10), { seed: 1000 + i }));
      await vi.advanceTimersByTimeAsync(37);
    }
    await settle(10_000);
    expect(backend.overlappingWrites()).toEqual([]);
    const skillPath = `${COL}/skill-w1.simplify`;
    expect(backend.read(skillPath)?.data).toEqual(d.store.getSkill('w1.simplify'));
    const sets = backend.writesTo(skillPath, 'set').length;
    expect(sets).toBeGreaterThan(1);
    expect(sets).toBeLessThan(20);
    expect((backend.read(`${COL}/day-2026-12-10`)?.data as unknown as DayLog).attempts).toHaveLength(20);
    expect(d.store.syncState()).toBe('synced');
  });

  it('coalesces a synchronous burst into a single write', async () => {
    const backend = new FakeBackend();
    const d = device(backend);
    await settle();
    for (let i = 1; i <= 20; i++) d.store.putSkill(skill('w1.simplify', { attempts: i }));
    await settle();
    expect(backend.writesTo(`${COL}/skill-w1.simplify`, 'set')).toHaveLength(1);
  });

  it('retries a write once after a short pause on unavailable', async () => {
    const backend = new FakeBackend();
    const d = device(backend);
    await settle();
    d.client.failNext(['set'], 'unavailable');
    d.store.putSkill(skill('w1.simplify'));
    await settle();
    expect(d.client.setCalls(`${COL}/skill-w1.simplify`)).toBe(2);
    expect(backend.read(`${COL}/skill-w1.simplify`)).toBeDefined();
    expect(d.store.syncState()).toBe('synced');
  });

  it('goes offline on repeated unavailable, backs off (≤ 60 s) and recovers', async () => {
    const backend = new FakeBackend();
    const d = device(backend);
    await settle();
    d.client.failNext(['set'], 'unavailable', { times: 6 });
    d.store.putSkill(skill('w1.simplify'));
    await settle(3_000);
    expect(d.store.syncState()).toBe('offline');
    await settle(4 * 60_000);
    expect(d.store.syncState()).toBe('synced');
    expect(backend.read(`${COL}/skill-w1.simplify`)).toBeDefined();
    const times = d.client.calls.filter((c) => c.op === 'set').length;
    expect(times).toBe(7);
  });

  it('quota_exceeded: offline, no retry; a later change tries again', async () => {
    const backend = new FakeBackend();
    const d = device(backend);
    await settle();
    d.client.failNext(['set'], 'quota_exceeded');
    d.store.putSkill(skill('w1.simplify'));
    await settle(120_000);
    expect(d.store.syncState()).toBe('offline');
    expect(d.client.setCalls()).toBe(1);
    d.store.putSkill(skill('w1.simplify', { soloStreak: 1 }));
    await settle();
    expect(d.client.setCalls()).toBe(2);
    expect(d.store.syncState()).toBe('synced');
  });

  it('invalid_argument: the write is dropped, not retried', async () => {
    const backend = new FakeBackend();
    const d = device(backend);
    await settle();
    d.client.failNext(['set'], 'invalid_argument');
    d.store.putSkill(skill('w1.simplify'));
    await settle(120_000);
    expect(d.client.setCalls()).toBe(1);
    expect(d.store.syncState()).toBe('offline');
  });

  it('resource_exhausted: backs off, then writes', async () => {
    const backend = new FakeBackend();
    const d = device(backend);
    await settle();
    d.client.failNext(['set'], 'resource_exhausted');
    d.store.putSkill(skill('w1.simplify'));
    await settle(1_000);
    expect(d.client.setCalls()).toBe(1);
    await settle(30_000);
    expect(d.client.setCalls()).toBe(2);
    expect(backend.read(`${COL}/skill-w1.simplify`)).toBeDefined();
  });

  it('keeps a full day under the document size limit', async () => {
    const backend = new FakeBackend();
    const d = device(backend);
    await settle();
    for (let i = 0; i < 320; i++) d.store.logAttempt(attempt(iso(-i * 1000), { seed: i, raw: '\u0001'.repeat(500) }));
    await settle();
    expect(d.store.syncState()).toBe('synced');
    const remote = backend.read(`${COL}/day-2026-12-10`)?.data as unknown as DayLog;
    expect(remote.attempts.length).toBe(d.store.getDay('2026-12-10').attempts.length);
  });

  it('slow writes: no flicker for short waits, syncing after 2 s, offline after 15 s, synced once confirmed', async () => {
    const backend = new FakeBackend();
    const d = device(backend);
    await settle();
    d.client.latencyMs = 30_000;
    d.store.putSkill(skill('w1.simplify'));
    await settle(1_500);
    expect(d.store.syncState()).toBe('synced');
    await settle(1_000);
    expect(d.store.syncState()).toBe('syncing');
    await settle(13_000);
    expect(d.store.syncState()).toBe('offline');
    await settle(16_000);
    expect(d.store.syncState()).toBe('synced');
    expect(backend.read(`${COL}/skill-w1.simplify`)).toBeDefined();
  });
});

describe('errors and lifecycle', () => {
  it('revoked → local, and nothing more is written', async () => {
    const backend = new FakeBackend();
    const d = device(backend);
    await settle();
    d.client.revoke();
    await settle();
    expect(d.store.syncState()).toBe('local');
    d.store.putSkill(skill('w1.simplify'));
    await settle();
    expect(backend.writes).toEqual([]);
    expect(d.store.getSkill('w1.simplify').status).toBe('learning'); // local keeps working
  });

  it('not_granted on a write → local', async () => {
    const backend = new FakeBackend();
    const d = device(backend);
    await settle();
    d.client.failNext(['set'], 'not_granted');
    d.store.putSkill(skill('w1.simplify'));
    await settle();
    expect(d.store.syncState()).toBe('local');
    expect(d.client.activeListeners()).toBe(0);
  });

  it('a listener that dies at setup is replaced by a fresh one after a pause', async () => {
    const backend = new FakeBackend();
    const d = device(backend, { setup: (c) => c.failNextSubscription('unavailable') });
    await settle(500);
    expect(d.store.syncState()).toBe('offline');
    await settle(10_000);
    expect(d.client.subscriptions).toBe(3);
    expect(d.store.syncState()).toBe('synced');
  });

  it('a listener killed later (resource_exhausted) is resubscribed and catches up', async () => {
    const backend = new FakeBackend();
    const d = device(backend);
    await settle();
    d.client.killListeners('resource_exhausted');
    await settle(100);
    expect(d.store.syncState()).toBe('offline');
    backend.seed(`${COL}/skill-w1.ratio`, skillDoc(skill('w1.ratio', { status: 'solid', updatedAt: iso(H) })));
    await settle(60_000);
    expect(d.store.syncState()).toBe('synced');
    expect(d.store.getSkill('w1.ratio').status).toBe('solid');
  });
});

describe('resetAll', () => {
  it('deletes remote progress, leaves a reset marker, and a stale device does not bring it back', async () => {
    const backend = new FakeBackend();
    const laptop = device(backend, { name: 'laptop' });
    const phoneStorage = new MemoryStorage();
    const phone = device(backend, { name: 'phone', storage: phoneStorage });
    await settle();
    laptop.store.setMeta({ visitsToday: 3, settings: { voice: false, voiceName: 'airy', motion: 'system' } });
    laptop.store.putSkill(skill('w1.simplify', { status: 'solid' }));
    laptop.store.putMistake(mistake());
    laptop.store.logAttempt(attempt(iso(0)));
    await settle();
    expect(phone.store.getSkill('w1.simplify').status).toBe('solid');
    // The phone is closed with a full cache.
    phone.handle.dispose();

    vi.setSystemTime(new Date(T0.getTime() + H));
    const done = laptop.store.resetAll();
    await settle();
    await done;
    expect(backend.ids(COL)).toEqual(['meta']);
    const marker = backend.read(`${COL}/meta`) as { resetAt?: string; data: Meta };
    expect(marker.resetAt).toBe(iso(H));
    expect(marker.data.visitsToday).toBe(0);
    expect(laptop.store.allSkills()).toEqual([]);
    expect(backend.overlappingWrites()).toEqual([]);

    // The phone opens later with its stale cache.
    vi.setSystemTime(new Date(T0.getTime() + 2 * H));
    const phone2 = device(backend, { name: 'phone2', storage: phoneStorage });
    expect(phone2.store.getSkill('w1.simplify').status).toBe('solid'); // stale, until the store answers
    await settle();
    expect(phone2.store.getSkill('w1.simplify').status).toBe('locked');
    expect(phone2.store.getMistakes()).toEqual([]);
    expect(phone2.store.recentDays(10)).toEqual([]);
    expect(phone2.store.getMeta().settings.voiceName).toBe('glassy');
    expect(backend.ids(COL)).toEqual(['meta']);
    // New progress after the reset syncs normally.
    phone2.store.putSkill(skill('w1.fraction-of-turn', { status: 'learning' }));
    await settle();
    expect(laptop.store.getSkill('w1.fraction-of-turn').status).toBe('learning');
  });

  it('a reset made offline completes when the device reconnects', async () => {
    const backend = new FakeBackend();
    const d = device(backend);
    await settle();
    d.store.putSkill(skill('w1.simplify', { status: 'solid' }));
    d.store.logAttempt(attempt(iso(0)));
    await settle();
    d.client.goOffline();
    vi.setSystemTime(new Date(T0.getTime() + H));
    const done = d.store.resetAll();
    await settle(10_000);
    await done;
    expect(backend.ids(COL).length).toBeGreaterThan(1);
    d.client.goOnline();
    await settle(120_000);
    expect(backend.ids(COL)).toEqual(['meta']);
    expect((backend.read(`${COL}/meta`) as { resetAt?: string }).resetAt).toBe(iso(H));
  });

  it('a device whose clock runs 2 h behind keeps its new progress after a reset, and writes settle', async () => {
    const backend = new FakeBackend();
    const laptop = device(backend, { name: 'laptop' });
    const slow = () => new Date(Date.now() - 2 * H);
    const phone = device(backend, { name: 'phone', now: slow });
    await settle();
    laptop.store.putSkill(skill('w1.simplify', { status: 'solid' }));
    await settle();
    expect(phone.store.getSkill('w1.simplify').status).toBe('solid');

    vi.setSystemTime(new Date(T0.getTime() + H));
    const done = laptop.store.resetAll();
    await settle();
    await done;
    expect(phone.store.allSkills()).toEqual([]); // the open phone saw the reset

    // New progress on the phone, timed by its slow clock (before the reset marker).
    phone.store.putSkill(skill('w1.ratio', { status: 'learning', updatedAt: slow().toISOString() }));
    phone.store.setMeta({ visitsToday: 1 });
    phone.store.startSession('normal');
    await settle();
    expect(laptop.store.getSkill('w1.ratio').status).toBe('learning');
    expect(laptop.store.getMeta().visitsToday).toBe(1);
    expect(laptop.store.recentDays(1)[0]?.sessions).toHaveLength(1);
    expect(backend.ids(COL).sort()).toEqual(['day-2026-12-10', 'meta', 'skill-w1.ratio']);

    const writes = backend.writes.length;
    await settle(5 * 60_000);
    expect(backend.writes.length).toBe(writes); // no ping-pong between the two clocks
    expect(phone.store.allSkills()).toEqual(laptop.store.allSkills());
    expect(phone.store.recentDays(5)).toEqual(laptop.store.recentDays(5));
  });

  it('removes day logs older than the listener window too', async () => {
    const backend = new FakeBackend();
    const old = '2026-09-20';
    backend.seed(`${COL}/day-${old}`, dayDoc({ date: old, attempts: [attempt('2026-09-20T12:00:00.000Z')], sessions: [], updatedAt: '2026-09-20T12:00:00.000Z' }));
    backend.seed(`${COL}/meta`, metaDoc({ version: 1, firstVisit: '2026-09-01', visitsToday: 1, settings: { voice: true, voiceName: 'glassy', motion: 'system' }, knownSkills: [], updatedAt: iso(-H) }, { visitsToday: iso(-H) }));
    const d = device(backend);
    await settle();
    const done = d.store.resetAll();
    await settle();
    await done;
    expect(backend.ids(COL)).toEqual(['meta']);
  });
});

describe('randomized convergence', () => {
  const rng = (seed: number) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const SKILLS: SkillState['skillId'][] = ['w1.fraction-of-turn', 'w1.simplify', 'w1.ratio', 'w1.gear-speed'];
  const TAGS: MistakeState['tag'][] = ['flipped-ratio', 'not-simplified', 'arithmetic'];
  const STATUSES: SkillState['status'][] = ['ready', 'learning', 'confirming', 'solid'];
  const VOICES = ['glassy', 'rounded', 'airy', 'buttery'] as const;

  it.each([
    [1, 0],
    [2, -90_000],
    [3, 45_000],
    [4, 0],
    [5, -2 * H],
  ])('seed %i (second clock off by %i ms): random edits, outages and a reset converge without write loops', async (seed, skewMs) => {
    const random = rng(seed);
    const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(random() * xs.length)] as T;
    const backend = new FakeBackend();
    const a = device(backend, { name: 'laptop', latencyMs: 15 + Math.floor(random() * 40), random: rng(seed * 31 + 1) });
    const b = device(backend, { name: 'phone', latencyMs: 15 + Math.floor(random() * 80), random: rng(seed * 31 + 2), now: () => new Date(Date.now() + skewMs) });
    const devices = [a, b];
    const clockOf = (d: Device) => (d === b ? Date.now() + skewMs : Date.now());
    await settle(2_000);
    let resets = 0;
    for (let step = 0; step < 120; step++) {
      const d = pick(devices);
      const r = random();
      if (r < 0.2) {
        d.store.putSkill(skill(pick(SKILLS), { status: pick(STATUSES), soloStreak: Math.floor(random() * 5), attempts: step }));
      } else if (r < 0.3) {
        d.store.putMistake(mistake({ tag: pick(TAGS), count: 1 + Math.floor(random() * 9) }));
      } else if (r < 0.55) {
        const back = random() < 0.8 ? Math.floor(random() * 60_000) : Math.floor(random() * 3 * 86_400_000);
        const at = new Date(clockOf(d) - back).toISOString();
        d.store.logAttempt(attempt(at, { seed: Math.floor(random() * 1e6), correct: random() < 0.5 }));
      } else if (r < 0.65) {
        if (random() < 0.5) d.store.setMeta({ visitsToday: Math.floor(random() * 6) });
        else d.store.setMeta({ settings: { ...d.store.getMeta().settings, voiceName: pick(VOICES), voice: random() < 0.7 } });
      } else if (r < 0.72) {
        if (random() < 0.5) d.store.startSession('normal');
        else d.store.endSession();
      } else if (r < 0.82) {
        if (random() < 0.5) d.client.goOffline();
        else d.client.goOnline();
      }
      if (step === 60) {
        resets++;
        void d.store.resetAll(); // while the other device may be offline or mid-write
      }
      if (step === 90) vi.setSystemTime(Date.now() + 10 * H); // past midnight: new day logs
      await vi.advanceTimersByTimeAsync(Math.floor(random() * 4_000));
    }
    for (const d of devices) d.client.goOnline();
    await settle(5 * 60_000);

    expect(a.store.syncState()).toBe('synced');
    expect(b.store.syncState()).toBe('synced');
    const strip = (s: Store) => ({ ...view(s), meta: { ...s.getMeta(), updatedAt: '' } });
    expect(strip(b.store)).toEqual(strip(a.store));
    for (const s of a.store.allSkills()) expect(backend.read(`${COL}/skill-${s.skillId}`)?.data).toEqual(s);
    expect(backend.overlappingWrites()).toEqual([]);
    expect(a.store.recentDays(60).filter((day) => day.attempts.length > 0).length).toBeGreaterThan(0);

    const writes = backend.writes.length;
    console.log(JSON.stringify({ seed, writes, resets, skills: a.store.allSkills().length, mistakes: a.store.getMistakes().length, days: a.store.recentDays(60).map((d) => [d.date, d.attempts.length, d.sessions.length]), meta: a.store.getMeta().visitsToday, deletes: backend.writes.filter((w) => w.op === 'delete').length }));
    await settle(10 * 60_000);
    expect(backend.writes.length).toBe(writes);
  });
});
