/* Week 3 lessons, one per skill, in teaching order (same order as WEEK3_SKILL_DEFS). */
import type { Lesson } from '../../types';
import { LESSON_RATE } from './lessons/rate';
import { LESSON_PROP } from './lessons/prop';
import { LESSON_SCALE } from './lessons/scale';
import { LESSON_PERCENT } from './lessons/percent';
import { LESSON_CHANGE } from './lessons/change';
import { LESSON_VARY } from './lessons/vary';

export const WEEK3_LESSONS: Lesson[] = [LESSON_RATE, LESSON_PROP, LESSON_SCALE, LESSON_PERCENT, LESSON_CHANGE, LESSON_VARY];
