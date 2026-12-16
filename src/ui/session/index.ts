/* The session: Robiel's practice time. Owned by the Session workstream.
 * `mountSession` + `SessionParams` are the contract with the shell. */
import '../styles/session.css';
import type { AppContext, SkillId } from '../../types';
import { buildTodayPlan } from '../../engine/scheduler';
import { runFlow, BONUS_PRACTICE_MINUTES, PRACTICE_SET, type FlowSpec } from './runner';

export interface SessionParams {
  mode: 'normal' | 'short';
  /** Open one lesson directly (from the library), then return home. */
  lessonSkill?: SkillId;
  /** Practice one skill directly (from the library). */
  practiceSkill?: SkillId;
}

/** Turn the shell's params into a flow of plan items. */
export function buildFlow(ctx: AppContext, params: SessionParams): FlowSpec {
  const { content, store } = ctx;
  const def = (id: SkillId) => {
    try {
      return content.skill(id);
    } catch {
      return undefined;
    }
  };

  if (params.lessonSkill) {
    const s = def(params.lessonSkill);
    return {
      kind: 'bonus',
      items: [{ kind: 'lesson', title: s?.title ?? 'Lesson', minutes: s?.estMinutes ?? 20, skillId: params.lessonSkill, offerPractice: true }],
    };
  }
  if (params.practiceSkill) {
    const s = def(params.practiceSkill);
    return {
      kind: 'bonus',
      items: [{ kind: 'practice', title: s?.title ?? 'Practice', minutes: BONUS_PRACTICE_MINUTES, skillId: params.practiceSkill, maxProblems: PRACTICE_SET }],
    };
  }

  const mode = params.mode === 'short' ? 'short' : 'normal';
  try {
    const plan = buildTodayPlan({
      now: ctx.now(),
      skills: content.skills,
      states: content.skills.map((s) => store.getSkill(s.id)),
      mistakes: store.getMistakes(),
      meta: store.getMeta(),
      recent: store.recentDays(14),
      templates: content.templates,
      weeks: content.weeks,
      mode,
    });
    return { kind: mode, planKind: plan.kind, why: plan.why, items: plan.items };
  } catch (err) {
    console.warn('[session] buildTodayPlan failed', err);
    return { kind: mode, items: [], why: 'Today’s plan could not be built. Try again from home.' };
  }
}

/** Mount the session flow into `container`. Returns an unmount function. */
export function mountSession(ctx: AppContext, container: HTMLElement, params: SessionParams): () => void {
  return runFlow(ctx, container, buildFlow(ctx, params));
}
