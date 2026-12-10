/* STUB — owned by the Session workstream. `mountSession` is the contract. */
import type { AppContext, SkillId } from '../../types';

export interface SessionParams {
  mode: 'normal' | 'short';
  /** Open one lesson directly (from the library), then return home. */
  lessonSkill?: SkillId;
  /** Practice one skill directly (from the library). */
  practiceSkill?: SkillId;
}

/** Mount the session flow into `container`. Returns an unmount function. */
export function mountSession(ctx: AppContext, container: HTMLElement, params: SessionParams): () => void {
  void ctx; void params;
  container.textContent = 'Session (stub)';
  return () => container.replaceChildren();
}
