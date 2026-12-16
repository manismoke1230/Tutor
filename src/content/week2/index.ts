/* Build 02 · Fraction operations. Outline: docs/COURSE.md. */
import type { WeekContent } from '../week-content';
import { WEEK2_LESSONS } from './lessons';
import { WEEK2_MISTAKES } from './mistakes';
import { WEEK2_SKILL_DEFS } from './skills';
import { WEEK2_TEMPLATES } from './templates';

export const WEEK2: WeekContent = {
  def: { week: 2, code: 'Build 02', title: 'Fraction operations', blurb: 'Shop math: add, subtract, multiply and divide fractions the way a machinist works in inches.' },
  skills: WEEK2_SKILL_DEFS,
  lessons: WEEK2_LESSONS,
  templates: WEEK2_TEMPLATES,
  mistakes: WEEK2_MISTAKES,
};
