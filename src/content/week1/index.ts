/* Build 01 · Fractions as ratios. Week 1's mistake patterns live in ../mistakes.ts. */
import type { WeekContent } from '../week-content';
import { WEEK1_LESSONS } from './lessons';
import { WEEK1_SKILL_DEFS } from './skills';
import { WEEK1_TEMPLATES } from './templates';

export const WEEK1: WeekContent = {
  def: { week: 1, code: 'Build 01', title: 'Fractions as ratios', blurb: 'Six plates. Each one unlocks the next, and every gear problem stands on them.' },
  skills: WEEK1_SKILL_DEFS,
  lessons: WEEK1_LESSONS,
  templates: WEEK1_TEMPLATES,
  mistakes: [],
};
