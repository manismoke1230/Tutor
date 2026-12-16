/* Week 2 lessons, one per skill, in teaching order (same order as WEEK2_SKILL_DEFS). */
import type { Lesson } from '../../types';
import { LESSON_COMPARE } from './lessons/compare';
import { LESSON_ADD } from './lessons/add';
import { LESSON_MIXED } from './lessons/mixed';
import { LESSON_MULTIPLY } from './lessons/multiply';
import { LESSON_DIVIDE } from './lessons/divide';
import { LESSON_DECIMALS } from './lessons/decimals';

export const WEEK2_LESSONS: Lesson[] = [LESSON_COMPARE, LESSON_ADD, LESSON_MIXED, LESSON_MULTIPLY, LESSON_DIVIDE, LESSON_DECIMALS];
