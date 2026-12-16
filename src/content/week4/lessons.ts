/* Week 4 lessons, one per skill, in teaching order (same order as WEEK4_SKILL_DEFS). */
import type { Lesson } from '../../types';
import { LESSON_FACTORS } from './lessons/factors';
import { LESSON_METRIC } from './lessons/metric';
import { LESSON_CHAIN } from './lessons/chain';
import { LESSON_RATES } from './lessons/rates';
import { LESSON_AREA } from './lessons/area';
import { LESSON_ESTIMATE } from './lessons/estimate';

export const WEEK4_LESSONS: Lesson[] = [LESSON_FACTORS, LESSON_METRIC, LESSON_CHAIN, LESSON_RATES, LESSON_AREA, LESSON_ESTIMATE];
