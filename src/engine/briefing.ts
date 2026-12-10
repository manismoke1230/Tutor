/* STUB — owned by the Engine workstream. Signatures are the contract; replace the bodies. */
import type { Readouts, SkillId, TodayPlan } from '../types';

/** Things the assistant reacts to with one short line. */
export type AssistantEvent =
  | { kind: 'session-start'; planKind: TodayPlan['kind'] }
  | { kind: 'lesson-start'; skillTitle: string }
  | { kind: 'correct-solo'; streak: number }
  | { kind: 'confirming'; skillTitle: string; nextTitle?: string }
  | { kind: 'solid'; skillTitle: string }
  | { kind: 'unlocked'; skillTitle: string }
  | { kind: 'step-back'; toTitle: string }
  | { kind: 'mistake-beaten'; mistakeName: string }
  | { kind: 'hint'; rung: 1 | 2 | 3 }
  | { kind: 'solution-shown' }
  | { kind: 'solo-check' }
  | { kind: 'session-done'; solo: number; total: number; minutes: number; nextReview?: string }
  | { kind: 'welcome-back' };

export interface BriefingContext {
  name: string;
  plan: TodayPlan;
  readouts: Readouts;
  skillTitle: (id: SkillId) => string;
  now: Date;
}

/** The boot/home briefing. `lines` show on screen; `spoken` is the text to speak (≤ 2,000 chars). */
export function buildBriefing(ctx: BriefingContext): { lines: string[]; spoken: string } {
  const line = `${ctx.plan.why} About ${ctx.plan.totalMinutes} minutes. Ready when you are.`;
  return { lines: [line], spoken: line };
}

/** One short assistant line for an event. Never contains an answer. */
export function assistantLine(ev: AssistantEvent, name: string): string {
  void ev;
  return `Nice work, ${name}.`;
}
