/* STUB — owned by the Engine workstream. Signatures are the contract; replace the bodies. */
import type { DayLog, LocalDate, Meta, MistakeTag, Readouts, SkillState, Timestamp } from '../types';

export function computeReadouts(input: { today: LocalDate; states: SkillState[]; meta: Meta; recent: DayLog[]; reviewsDue: number }): Readouts {
  return {
    soloRate: null,
    sessionsThisWeek: 0,
    skillsSolid: input.states.filter((s) => s.status === 'solid').length + input.meta.knownSkills.length,
    reviewsDue: input.reviewsDue,
  };
}

export interface SessionSummary {
  solo: number;
  hinted: number;
  sawSolution: number;
  wrong: number;
  tags: MistakeTag[];
  minutes: number;
}

/** Summarise attempts in `day` made at or after `since`. */
export function sessionSummary(day: DayLog, since: Timestamp): SessionSummary {
  void day; void since;
  return { solo: 0, hinted: 0, sawSolution: 0, wrong: 0, tags: [], minutes: 0 };
}
