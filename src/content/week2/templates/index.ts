/* Week 2 practice templates, in skill order (two per skill). */
import type { ProblemTemplate } from '../../../types';
import { compareBigger, compareRename } from './compare';
import { addStack, addTrim } from './add';
import { mixedAdd, mixedBorrow } from './mixed';
import { mulMixed, mulOf } from './mul';
import { divFit, divTurns } from './div';
import { decConvert, decTolerance } from './dec';

export const WEEK2_TEMPLATES: ProblemTemplate[] = [
  compareBigger, compareRename,
  addStack, addTrim,
  mixedAdd, mixedBorrow,
  mulOf, mulMixed,
  divFit, divTurns,
  decConvert, decTolerance,
];
