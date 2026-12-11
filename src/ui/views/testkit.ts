/* In-memory Store and Voice for the shell's tests and dev preview (never
 * imported by the app itself). The store follows the Store contract with a
 * fixed clock; the voice pretends to speak so the caption and the speaking
 * bars can be seen and tested. */
import type {
  AttemptRecord,
  ContextId,
  DayLog,
  LocalDate,
  Meta,
  MistakeState,
  MistakeTag,
  SessionRecord,
  SkillId,
  SkillState,
  Store,
  Voice,
  VoiceName,
} from '../../types';
import { addDays, toLocalDate } from '../../engine/dates';
import { defaultSkillState } from '../../engine/mastery';

export type SyncName = ReturnType<Store['syncState']>;

export interface Seed {
  meta?: Partial<Meta>;
  skills?: Partial<Record<SkillId, Partial<SkillState>>>;
  mistakes?: MistakeState[];
  days?: DayLog[];
  sync?: SyncName;
}

export interface MemoryStore extends Store {
  setSync(state: SyncName): void;
  /** Fire onChange (as if a remote merge happened). */
  emit(): void;
  resets: number;
}

export function createMemoryStore(seed: Seed = {}, clock: () => Date = () => new Date()): MemoryStore {
  const iso = () => clock().toISOString();
  const today = () => toLocalDate(clock());
  const baseMeta = (): Meta => ({
    version: 1,
    firstVisit: today(),
    visitsToday: 0,
    settings: { voice: true, voiceName: 'glassy', motion: 'system' },
    knownSkills: ['slope-two-points'],
    updatedAt: iso(),
  });
  let meta: Meta = { ...baseMeta(), ...(seed.meta ?? {}) };
  const skills = new Map<SkillId, SkillState>();
  for (const [id, patch] of Object.entries(seed.skills ?? {}) as [SkillId, Partial<SkillState>][]) {
    skills.set(id, { ...defaultSkillState(id, 'locked', iso()), ...patch, skillId: id });
  }
  const mistakes = new Map<MistakeTag, MistakeState>((seed.mistakes ?? []).map((m) => [m.tag, m]));
  const days = new Map<LocalDate, DayLog>((seed.days ?? []).map((d) => [d.date, d]));
  const listeners = new Set<() => void>();
  let sync: SyncName = seed.sync ?? 'local';
  const day = (d: LocalDate): DayLog => days.get(d) ?? { date: d, sessions: [], attempts: [], updatedAt: iso() };
  const emit = () => listeners.forEach((cb) => cb());

  const store: MemoryStore = {
    ready: Promise.resolve(),
    resets: 0,
    syncState: () => sync,
    setSync(state) {
      sync = state;
      emit();
    },
    emit,
    onChange(cb) {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    getMeta: () => meta,
    setMeta(patch) {
      meta = { ...meta, ...patch, updatedAt: iso() };
    },
    getSkill: (id) => skills.get(id) ?? defaultSkillState(id, id === 'w1.fraction-of-turn' ? 'ready' : 'locked', iso()),
    allSkills: () => [...skills.values()],
    putSkill(s) {
      skills.set(s.skillId, s);
    },
    getMistakes: () => [...mistakes.values()],
    putMistake(m) {
      mistakes.set(m.tag, m);
    },
    getDay: (d) => day(d),
    recentDays: (n) => [...days.values()].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, n),
    logAttempt(a: AttemptRecord) {
      const d = day(toLocalDate(new Date(a.at)));
      days.set(d.date, { ...d, attempts: [...d.attempts, a], updatedAt: iso() });
    },
    startSession(kind: SessionRecord['kind']) {
      const d = day(today());
      days.set(d.date, { ...d, sessions: [...d.sessions, { startedAt: iso(), kind, minutes: 0 }], updatedAt: iso() });
    },
    endSession() {
      const d = days.get(today());
      if (!d || !d.sessions.length) return;
      const sessions = d.sessions.slice();
      const last = sessions[sessions.length - 1];
      sessions[sessions.length - 1] = { ...last, endedAt: iso() };
      days.set(d.date, { ...d, sessions, updatedAt: iso() });
    },
    async resetAll() {
      store.resets++;
      skills.clear();
      mistakes.clear();
      days.clear();
      meta = { ...baseMeta(), settings: meta.settings };
      emit();
    },
    exportProgress() {
      return JSON.stringify({ app: 'torque', kind: 'progress', data: { meta, skills: [...skills.values()], mistakes: [...mistakes.values()] } });
    },
    importProgress(text: string) {
      try {
        JSON.parse(text);
        return { ok: true, changed: false };
      } catch {
        return { ok: false, changed: false, message: "That file couldn't be read." };
      }
    },
  };
  return store;
}

export interface FakeVoice extends Voice {
  spoken: string[];
}

/** A voice that "speaks" for a while (about 15 characters a second) without making a sound. */
export function createFakeVoice(store: Store, opts: { available?: boolean; latencyMs?: number; charsPerSecond?: number } = {}): FakeVoice {
  const { available = true, latencyMs = 250, charsPerSecond = 15 } = opts;
  const listeners = new Set<(s: 'speaking' | 'idle') => void>();
  let timers: ReturnType<typeof setTimeout>[] = [];
  let resolveCurrent: (() => void) | null = null;
  const set = (s: 'speaking' | 'idle') => listeners.forEach((cb) => cb(s));
  const stop = () => {
    timers.forEach(clearTimeout);
    timers = [];
    if (resolveCurrent) {
      resolveCurrent();
      resolveCurrent = null;
      set('idle');
    }
  };
  const voice: FakeVoice = {
    available,
    spoken: [],
    enabled: () => store.getMeta().settings.voice,
    setEnabled: (on) => store.setMeta({ settings: { ...store.getMeta().settings, voice: on } }),
    setVoiceName: (name: VoiceName) => store.setMeta({ settings: { ...store.getMeta().settings, voiceName: name } }),
    browserVoices: () => [],
    setBrowserVoice: () => undefined,
    onVoicesChanged: () => () => undefined,
    speak(text: string) {
      voice.spoken.push(text);
      if (!available || !voice.enabled() || !text) return Promise.resolve();
      stop();
      return new Promise<void>((resolve) => {
        resolveCurrent = resolve;
        timers.push(
          setTimeout(() => set('speaking'), latencyMs),
          setTimeout(() => {
            resolveCurrent = null;
            set('idle');
            resolve();
          }, latencyMs + (text.length / charsPerSecond) * 1000),
        );
      });
    },
    stop,
    onState(cb) {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
  };
  return voice;
}

/* ── Seeded progress states (dev preview) ─────────────────────────────── */

export type DevState = 'first' | 'evening' | 'late' | 'back' | 'done';

const at = (date: LocalDate, hh: number, mm: number) => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d, hh, mm).toISOString();
};

function attempt(date: LocalDate, i: number, skillId: SkillId, correct: boolean, context: ContextId, tag?: MistakeTag): AttemptRecord {
  return {
    at: at(date, 18, 10 + i * 2),
    skillId,
    templateId: skillId === 'w1.simplify' ? 'w1.simp.fraction' : skillId === 'w1.ratio' ? 'w1.ratio.gear-ratio' : 'w1.fot.teeth',
    seed: 100 + i,
    context,
    mode: 'practice',
    guided: false,
    raw: correct ? 'ok' : 'no',
    correct,
    ...(tag ? { tag } : {}),
    hintRung: 0,
    confidence: 'sure',
    ms: 42_000,
  };
}

function dayLog(date: LocalDate, attempts: AttemptRecord[]): DayLog {
  return { date, sessions: [{ startedAt: at(date, 18, 0), endedAt: at(date, 18, 40), kind: 'normal', minutes: 40 }], attempts, updatedAt: at(date, 18, 40) };
}

function mistake(tag: MistakeTag, count: number, firstSeen: LocalDate, lastSeen: LocalDate, skill: SkillId, status: 'active' | 'beaten', nextReview: LocalDate): MistakeState {
  return {
    tag,
    count,
    firstSeen,
    lastSeen,
    lastSkillId: skill,
    lastTemplateId: 'w1.ratio.gear-ratio',
    beatStreak: status === 'beaten' ? 3 : 0,
    beatDays: [],
    reviewStage: 0,
    nextReview,
    status,
    updatedAt: at(lastSeen, 18, 30),
  };
}

/** Progress seeds for the dev preview. Today is Thursday, December 10, 2026. */
export function devSeed(state: DevState, briefed = true): { seed: Seed; now: Date } {
  const today: LocalDate = '2026-12-10';
  const d = (n: number) => addDays(today, n);
  const briefing = briefed ? { lastBriefingDate: today } : {};
  if (state === 'first') {
    return {
      now: new Date(2026, 11, 10, 8, 12),
      seed: { meta: { firstVisit: today, visitsToday: 0, ...(briefed ? briefing : {}) }, sync: 'local' },
    };
  }
  const midSkills: Seed['skills'] = {
    'w1.fraction-of-turn': { status: 'solid', lessonDone: true, solidOn: d(-3), reviewStage: 1, nextReview: today, attempts: 14, soloCorrect: 9, lastPracticed: d(-2) },
    'w1.simplify': { status: 'solid', lessonDone: true, solidOn: d(-1), reviewStage: 0, nextReview: today, attempts: 11, soloCorrect: 7, lastPracticed: d(-1) },
    'w1.ratio': { status: 'learning', lessonDone: true, soloStreak: 1, streakContexts: ['robot'], attempts: 6, soloCorrect: 2, lastPracticed: d(-1) },
    'w1.multiply-fraction': { status: 'ready' },
    'w1.gear-speed': { status: 'locked' },
    'w1.work-backward': { status: 'locked' },
  };
  const week = [
    dayLog(d(-3), [
      attempt(d(-3), 0, 'w1.fraction-of-turn', true, 'robot'),
      attempt(d(-3), 1, 'w1.fraction-of-turn', true, 'car'),
      attempt(d(-3), 2, 'w1.fraction-of-turn', false, 'bike', 'flipped-fraction'),
      attempt(d(-3), 3, 'w1.fraction-of-turn', true, 'lego'),
    ]),
    dayLog(d(-2), [
      attempt(d(-2), 0, 'w1.simplify', true, 'robot'),
      attempt(d(-2), 1, 'w1.simplify', false, 'car', 'not-simplified'),
      attempt(d(-2), 2, 'w1.ratio', false, 'robot', 'flipped-ratio'),
      attempt(d(-2), 3, 'w1.simplify', true, 'bike'),
    ]),
    dayLog(d(-1), [
      attempt(d(-1), 0, 'w1.simplify', true, 'drill'),
      attempt(d(-1), 1, 'w1.ratio', false, 'car', 'flipped-ratio'),
      attempt(d(-1), 2, 'w1.ratio', true, 'robot'),
      attempt(d(-1), 3, 'w1.ratio', false, 'bike', 'used-one-count'),
      attempt(d(-1), 4, 'w1.ratio', true, 'lego'),
    ]),
  ];
  const midMistakes = [
    mistake('flipped-ratio', 3, d(-4), d(-2), 'w1.ratio', 'active', today),
    mistake('not-simplified', 2, d(-3), d(-1), 'w1.simplify', 'active', d(1)),
    mistake('used-one-count', 1, d(-1), d(-1), 'w1.ratio', 'active', today),
    mistake('flipped-fraction', 3, d(-9), d(-6), 'w1.fraction-of-turn', 'beaten', d(20)),
  ];
  const midMeta: Partial<Meta> = {
    firstVisit: d(-9),
    lastVisit: d(-1),
    prevVisit: d(-2),
    visitsToday: 0,
    lastSolid: { skillId: 'w1.simplify', on: d(-1) },
    ...briefing,
  };
  if (state === 'evening' || state === 'late') {
    return {
      now: state === 'evening' ? new Date(2026, 11, 10, 19, 42) : new Date(2026, 11, 10, 23, 48),
      seed: { meta: { ...midMeta, ...(state === 'late' ? { visitsToday: 1, lastVisit: today, prevVisit: d(-1) } : {}) }, skills: midSkills, mistakes: midMistakes, days: week, sync: 'synced' },
    };
  }
  if (state === 'done') {
    const all: Seed['skills'] = {};
    for (const id of ['w1.fraction-of-turn', 'w1.simplify', 'w1.ratio', 'w1.multiply-fraction', 'w1.gear-speed', 'w1.work-backward'] as SkillId[]) {
      all[id] = { status: 'solid', lessonDone: true, solidOn: d(-2), reviewStage: 2, nextReview: d(5), attempts: 12, soloCorrect: 9, lastPracticed: d(-1) };
    }
    return {
      now: new Date(2026, 11, 10, 15, 20),
      seed: { meta: { ...midMeta, lastVisit: today, visitsToday: 1 }, skills: all, mistakes: [midMistakes[3]], days: week, sync: 'synced' },
    };
  }
  // Welcome back: twelve days away.
  const away = d(-12);
  return {
    now: new Date(2026, 11, 10, 16, 5),
    seed: {
      meta: { firstVisit: d(-20), lastVisit: away, prevVisit: d(-13), visitsToday: 0, lastSolid: { skillId: 'w1.fraction-of-turn', on: d(-14) }, ...briefing },
      skills: {
        'w1.fraction-of-turn': { status: 'solid', lessonDone: true, solidOn: d(-14), reviewStage: 0, nextReview: d(-13), attempts: 12, soloCorrect: 8, lastPracticed: away },
        'w1.simplify': { status: 'confirming', lessonDone: true, confirmAfter: d(-11), soloStreak: 3, streakContexts: ['robot', 'car'], attempts: 9, soloCorrect: 5, lastPracticed: away },
        'w1.ratio': { status: 'ready' },
        'w1.multiply-fraction': { status: 'ready' },
      },
      mistakes: [mistake('not-simplified', 2, d(-15), away, 'w1.simplify', 'active', d(-11))],
      days: [dayLog(away, [attempt(away, 0, 'w1.simplify', true, 'robot'), attempt(away, 1, 'w1.simplify', true, 'car')])],
      sync: 'offline',
    },
  };
}
