/* Week 3 practice templates, in skill order. */
import type { ProblemTemplate } from '../../../types';
import { ratePerOne, rateUnitPrice } from './rate';
import { propMix, propTrip } from './prop';
import { scaleBlueprint, scaleModel } from './scale';
import { pctOf, pctWhat, pctWhole } from './pct';
import { changeNewValue, changePercent } from './change';
import { varyGears, varyWhich } from './vary';

export const WEEK3_TEMPLATES: ProblemTemplate[] = [
  ratePerOne, rateUnitPrice,
  propTrip, propMix,
  scaleModel, scaleBlueprint,
  pctOf, pctWhole, pctWhat,
  changePercent, changeNewValue,
  varyGears, varyWhich,
];
