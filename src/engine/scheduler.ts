/* STUB — owned by the Engine workstream. Signatures are the contract; replace the bodies. */
import type {
  AttemptRecord, ContextId, DayLog, Meta, MistakeState, MistakeTag, ProblemTemplate, ReviewItem, SkillDef, SkillId, SkillState, TodayPlan,
} from '../types';

export interface PlanInput {
  now: Date;
  skills: SkillDef[];
  states: SkillState[];
  mistakes: MistakeState[];
  meta: Meta;
  /** Recent day logs, newest first (store.recentDays(14)). */
  recent: DayLog[];
  templates: ProblemTemplate[];
  mode?: 'normal' | 'short';
}

/** Today's plan (see docs/SPEC.md §5). */
export function buildTodayPlan(input: PlanInput): TodayPlan {
  const focus = nextFocusSkill(input.skills, input.states);
  const skill = input.skills.find((s) => s.id === focus);
  return {
    kind: 'normal',
    items: skill
      ? [
          { kind: 'lesson', title: skill.title, minutes: 25, skillId: skill.id },
          { kind: 'corner', title: "Engineer's corner", minutes: 3, skillId: skill.id },
          { kind: 'check', title: 'Solo check', minutes: 5, skillId: skill.id },
        ]
      : [],
    totalMinutes: 33,
    why: skill ? `${skill.title} is next on your path.` : 'Build 01 is complete.',
    focusSkill: focus ?? undefined,
    reviewsDue: 0,
  };
}

/** Due review items (confirming skills, solid skills, mistakes), most important first, at most `cap`. */
export function dueReviews(input: PlanInput, cap: number): ReviewItem[] {
  void input; void cap;
  return [];
}

/** The skill to work on next: the first unlocked skill that isn't solid/confirming, in teaching order. */
export function nextFocusSkill(skills: SkillDef[], states: SkillState[]): SkillId | null {
  for (const s of skills) {
    const st = states.find((x) => x.skillId === s.id);
    if (!st || st.status === 'ready' || st.status === 'learning') return s.id;
  }
  return null;
}

/** A template (from an unlocked skill) whose `targets` include `tag`, preferring a different template/skill than `avoid`. */
export function pickTemplateForTag(
  tag: MistakeTag, templates: ProblemTemplate[], states: SkillState[], avoid?: { templateId?: string; skillId?: SkillId },
): string | null {
  void states; void avoid;
  return templates.find((t) => t.targets.includes(tag))?.id ?? null;
}

/** Next practice problem for a skill: alternate templates and contexts so a streak can span ≥2 contexts. */
export function pickPracticeTemplate(skill: SkillDef, templates: ProblemTemplate[], recent: AttemptRecord[]): { templateId: string; context: ContextId } {
  void recent;
  const t = templates.find((x) => x.id === skill.templateIds[0])!;
  return { templateId: t.id, context: t.contexts[0] };
}
