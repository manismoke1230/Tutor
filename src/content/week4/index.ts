/* Build 04 · Units and conversions. Outline: docs/COURSE.md. */
import type { WeekContent } from '../week-content';
import { WEEK4_LESSONS } from './lessons';
import { WEEK4_MISTAKES } from './mistakes';
import { WEEK4_SKILL_DEFS } from './skills';
import { WEEK4_TEMPLATES } from './templates';

export const WEEK4: WeekContent = {
  def: { week: 4, code: 'Build 04', title: 'Units and conversions', blurb: 'Conversion factors that equal one, chains like mph to feet per second, and sense checks.' },
  skills: WEEK4_SKILL_DEFS,
  lessons: WEEK4_LESSONS,
  templates: WEEK4_TEMPLATES,
  mistakes: WEEK4_MISTAKES,
};
