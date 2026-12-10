/* Week 1 lessons, one per skill, in teaching order (same order as WEEK1_SKILL_DEFS).
 * Each lesson lives in its own file under ./lessons/. Owned by the Lessons workstream. */
import type { Lesson } from '../../types';
import { LESSON_FRACTION_OF_TURN } from './lessons/fraction-of-turn';
import { LESSON_SIMPLIFY } from './lessons/simplify';
import { LESSON_RATIO } from './lessons/ratio';
import { LESSON_MULTIPLY_FRACTION } from './lessons/multiply-fraction';
import { LESSON_GEAR_SPEED } from './lessons/gear-speed';
import { LESSON_WORK_BACKWARD } from './lessons/work-backward';

export const WEEK1_LESSONS: Lesson[] = [
  LESSON_FRACTION_OF_TURN,
  LESSON_SIMPLIFY,
  LESSON_RATIO,
  LESSON_MULTIPLY_FRACTION,
  LESSON_GEAR_SPEED,
  LESSON_WORK_BACKWARD,
];
