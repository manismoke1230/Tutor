/* Week 4 practice templates, in skill order. */
import type { ProblemTemplate } from '../../../types';
import { factorPick, factorSingle } from './factor';
import { metricLength, metricMassVolume } from './metric';
import { chainCross, chainLength } from './chain';
import { rateMetric, rateRpm, rateSpeed } from './rate';
import { areaSquare, volumeCubic } from './area';
import { estimateRound, estimateSense } from './estimate';

export const WEEK4_TEMPLATES: ProblemTemplate[] = [
  factorSingle, factorPick,
  metricLength, metricMassVolume,
  chainLength, chainCross,
  rateSpeed, rateRpm, rateMetric,
  areaSquare, volumeCubic,
  estimateRound, estimateSense,
];
