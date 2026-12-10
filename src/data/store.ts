/* STUB — owned by the Platform workstream. `createStore` is the contract. In-memory only. */
import type { AttemptRecord, DayLog, LocalDate, Meta, MistakeState, SessionRecord, SkillId, SkillState, Store } from '../types';
import { toLocalDate } from '../engine/dates';
import { defaultSkillState } from '../engine/mastery';

export function createStore(_opts: { namespace?: string; remote?: boolean } = {}): Store {
  const now = () => new Date().toISOString();
  let meta: Meta = {
    version: 1, firstVisit: toLocalDate(new Date()), visitsToday: 0,
    settings: { voice: true, voiceName: 'glassy', motion: 'system' }, knownSkills: ['slope-two-points'], updatedAt: now(),
  };
  const skills = new Map<SkillId, SkillState>();
  const mistakes = new Map<string, MistakeState>();
  const days = new Map<LocalDate, DayLog>();
  const listeners = new Set<() => void>();
  const day = (d: LocalDate): DayLog => days.get(d) ?? { date: d, sessions: [], attempts: [], updatedAt: now() };
  return {
    ready: Promise.resolve(),
    syncState: () => 'local',
    onChange: (cb) => { listeners.add(cb); return () => listeners.delete(cb); },
    getMeta: () => meta,
    setMeta: (patch) => { meta = { ...meta, ...patch, updatedAt: now() }; },
    getSkill: (id) => skills.get(id) ?? defaultSkillState(id, id === 'w1.fraction-of-turn' ? 'ready' : 'locked', now()),
    allSkills: () => [...skills.values()],
    putSkill: (s) => { skills.set(s.skillId, s); },
    getMistakes: () => [...mistakes.values()],
    putMistake: (m) => { mistakes.set(m.tag, m); },
    getDay: (d) => day(d),
    recentDays: (n) => [...days.values()].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, n),
    logAttempt: (a: AttemptRecord) => {
      const d = day(toLocalDate(new Date(a.at)));
      days.set(d.date, { ...d, attempts: [...d.attempts, a], updatedAt: now() });
    },
    startSession: (kind: SessionRecord['kind']) => {
      const d = day(toLocalDate(new Date()));
      days.set(d.date, { ...d, sessions: [...d.sessions, { startedAt: now(), kind, minutes: 0 }], updatedAt: now() });
    },
    endSession: () => {},
    resetAll: async () => { skills.clear(); mistakes.clear(); days.clear(); },
  };
}
