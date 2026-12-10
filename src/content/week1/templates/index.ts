/* Week 1 practice templates, in docs/SPEC.md §4 order (two per skill). */
import type { ProblemTemplate } from '../../../types';
import { fotDegrees, fotTeeth } from './fot';
import { simpFraction, simpTeeth } from './simp';
import { gearRatio, ratioTurns } from './ratio';
import { multRpm, multTeeth } from './mult';
import { speedSlowDown, speedSpeedUp } from './speed';
import { backInputSpeed, backTeethForRatio } from './back';

/** All Week 1 practice templates (ids listed in docs/SPEC.md §4). */
export const WEEK1_TEMPLATES: ProblemTemplate[] = [
  fotTeeth,
  fotDegrees,
  simpFraction,
  simpTeeth,
  gearRatio,
  ratioTurns,
  multRpm,
  multTeeth,
  speedSlowDown,
  speedSpeedUp,
  backTeethForRatio,
  backInputSpeed,
];
