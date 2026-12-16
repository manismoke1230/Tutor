/* Build 03 · Ratios, rates and percents. Outline: docs/COURSE.md. */
import type { WeekContent } from '../week-content';
import { WEEK3_LESSONS } from './lessons';
import { WEEK3_MISTAKES } from './mistakes';
import { WEEK3_SKILL_DEFS } from './skills';
import { WEEK3_TEMPLATES } from './templates';

export const WEEK3: WeekContent = {
  def: { week: 3, code: 'Build 03', title: 'Ratios, rates and percents', blurb: 'Unit rates, proportions, scale models and percent changes, from fuel economy to horsepower gains.' },
  skills: WEEK3_SKILL_DEFS,
  lessons: WEEK3_LESSONS,
  templates: WEEK3_TEMPLATES,
  mistakes: WEEK3_MISTAKES,
};
