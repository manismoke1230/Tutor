/* What one week's folder exports (src/content/week<N>/index.ts → `WEEK<N>`). */
import type { Lesson, MistakeInfo, ProblemTemplate, SkillDef, WeekDef } from '../types';

export interface WeekContent {
  def: WeekDef;
  skills: SkillDef[];
  lessons: Lesson[];
  templates: ProblemTemplate[];
  /** MistakeInfo for the tags this week introduces (docs/COURSE.md lists them). */
  mistakes: MistakeInfo[];
}
