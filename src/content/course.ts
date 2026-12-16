/* The whole course at a glance: every planned skill, built or not (from docs/COURSE.md).
 * Used where the site needs the full map before a build's lessons exist: the progress
 * plate map and the ALEKS readiness estimate. Built skills take their live data from the
 * registry; keep this list in step with COURSE.md. */
import type { SkillId } from '../types';

export interface CourseSkill {
  id: SkillId;
  week: number;
  plate: string;
  title: string;
  /** 0 not on ALEKS · 1 touches it · 2 on it · 3 core. */
  aleks: 0 | 1 | 2 | 3;
}

export const COURSE_WEEK_TITLES: Record<number, string> = {
  1: 'Fractions as ratios',
  2: 'Fraction operations',
  3: 'Ratios, rates and percents',
  4: 'Units and conversions',
  5: 'Expressions and formulas',
  6: 'Lines and slope',
  7: 'Exponents, roots and scientific notation',
  8: 'Right triangles and circles',
  9: 'Right-triangle trig',
  10: 'Functions and graphs',
  11: 'Systems and inequalities',
  12: 'Quadratics and the bridge to precalculus',
};

/** Weeks 2–12 as planned. Week 1 comes from the registry (it has no ALEKS weights in the outline). */
export const COURSE_PLAN: readonly CourseSkill[] = [
  { id: 'w2.compare-fractions', week: 2, plate: 'Pl. 07', title: 'Comparing fractions', aleks: 2 },
  { id: 'w2.add-fractions', week: 2, plate: 'Pl. 08', title: 'Adding and subtracting fractions', aleks: 3 },
  { id: 'w2.mixed-numbers', week: 2, plate: 'Pl. 09', title: 'Mixed numbers', aleks: 2 },
  { id: 'w2.multiply-fractions', week: 2, plate: 'Pl. 10', title: 'Multiplying fractions and mixed numbers', aleks: 3 },
  { id: 'w2.divide-fractions', week: 2, plate: 'Pl. 11', title: 'Dividing fractions', aleks: 3 },
  { id: 'w2.decimals', week: 2, plate: 'Pl. 12', title: 'Fractions and decimals', aleks: 2 },
  { id: 'w3.unit-rate', week: 3, plate: 'Pl. 13', title: 'Unit rates', aleks: 2 },
  { id: 'w3.proportions', week: 3, plate: 'Pl. 14', title: 'Solving proportions', aleks: 3 },
  { id: 'w3.scale', week: 3, plate: 'Pl. 15', title: 'Scale models and drawings', aleks: 1 },
  { id: 'w3.percent-of', week: 3, plate: 'Pl. 16', title: 'Percents', aleks: 3 },
  { id: 'w3.percent-change', week: 3, plate: 'Pl. 17', title: 'Percent increase and decrease', aleks: 3 },
  { id: 'w3.inverse-variation', week: 3, plate: 'Pl. 18', title: 'Direct and inverse variation', aleks: 1 },
  { id: 'w4.conversion-factors', week: 4, plate: 'Pl. 19', title: 'Conversion factors', aleks: 2 },
  { id: 'w4.metric', week: 4, plate: 'Pl. 20', title: 'Metric units and prefixes', aleks: 1 },
  { id: 'w4.chain-conversion', week: 4, plate: 'Pl. 21', title: 'Chains of conversions', aleks: 2 },
  { id: 'w4.rate-conversion', week: 4, plate: 'Pl. 22', title: 'Converting rates', aleks: 1 },
  { id: 'w4.area-volume-units', week: 4, plate: 'Pl. 23', title: 'Squared and cubed units', aleks: 1 },
  { id: 'w4.estimation', week: 4, plate: 'Pl. 24', title: 'Estimating and sense checks', aleks: 1 },
  { id: 'w5.negatives', week: 5, plate: 'Pl. 25', title: 'Negative numbers', aleks: 3 },
  { id: 'w5.order-of-operations', week: 5, plate: 'Pl. 26', title: 'Order of operations', aleks: 3 },
  { id: 'w5.evaluate', week: 5, plate: 'Pl. 27', title: 'Plugging into formulas', aleks: 3 },
  { id: 'w5.like-terms', week: 5, plate: 'Pl. 28', title: 'Distributing and combining like terms', aleks: 3 },
  { id: 'w5.solve-linear', week: 5, plate: 'Pl. 29', title: 'Solving linear equations', aleks: 3 },
  { id: 'w5.rearrange', week: 5, plate: 'Pl. 30', title: 'Rearranging formulas', aleks: 3 },
  { id: 'w6.coordinates', week: 6, plate: 'Pl. 31', title: 'Points on a grid', aleks: 2 },
  { id: 'w6.slope', week: 6, plate: 'Pl. 32', title: 'Slope as rise over run', aleks: 3 },
  { id: 'w6.slope-intercept', week: 6, plate: 'Pl. 33', title: 'y = mx + b', aleks: 3 },
  { id: 'w6.line-equation', week: 6, plate: 'Pl. 34', title: 'Writing the equation of a line', aleks: 3 },
  { id: 'w6.parallel-perpendicular', week: 6, plate: 'Pl. 35', title: 'Parallel and perpendicular lines', aleks: 2 },
  { id: 'w6.linear-models', week: 6, plate: 'Pl. 36', title: 'Straight-line models', aleks: 2 },
  { id: 'w7.exponent-rules', week: 7, plate: 'Pl. 37', title: 'Exponent rules', aleks: 3 },
  { id: 'w7.zero-negative', week: 7, plate: 'Pl. 38', title: 'Zero and negative exponents', aleks: 3 },
  { id: 'w7.sci-notation', week: 7, plate: 'Pl. 39', title: 'Scientific notation', aleks: 2 },
  { id: 'w7.sci-operations', week: 7, plate: 'Pl. 40', title: 'Multiplying and dividing in scientific notation', aleks: 2 },
  { id: 'w7.square-roots', week: 7, plate: 'Pl. 41', title: 'Square roots and simplifying radicals', aleks: 3 },
  { id: 'w7.engineering-prefixes', week: 7, plate: 'Pl. 42', title: 'Engineering notation and SI prefixes', aleks: 1 },
  { id: 'w8.pythagorean', week: 8, plate: 'Pl. 43', title: 'The Pythagorean theorem', aleks: 3 },
  { id: 'w8.missing-leg', week: 8, plate: 'Pl. 44', title: 'Finding a missing leg', aleks: 3 },
  { id: 'w8.distance', week: 8, plate: 'Pl. 45', title: 'Distance between two points', aleks: 2 },
  { id: 'w8.circles', week: 8, plate: 'Pl. 46', title: 'Circumference and area', aleks: 3 },
  { id: 'w8.volume', week: 8, plate: 'Pl. 47', title: 'Area and volume', aleks: 2 },
  { id: 'w8.similar-triangles', week: 8, plate: 'Pl. 48', title: 'Similar triangles and scale', aleks: 2 },
  { id: 'w9.trig-ratios', week: 9, plate: 'Pl. 49', title: 'Sine, cosine and tangent', aleks: 3 },
  { id: 'w9.find-side', week: 9, plate: 'Pl. 50', title: 'Finding a side', aleks: 3 },
  { id: 'w9.find-angle', week: 9, plate: 'Pl. 51', title: 'Finding an angle', aleks: 3 },
  { id: 'w9.ramps-grades', week: 9, plate: 'Pl. 52', title: 'Ramps and road grades', aleks: 1 },
  { id: 'w9.components', week: 9, plate: 'Pl. 53', title: 'Force components', aleks: 1 },
  { id: 'w9.radians', week: 9, plate: 'Pl. 54', title: 'Degrees and radians', aleks: 2 },
  { id: 'w10.function-notation', week: 10, plate: 'Pl. 55', title: 'Function notation', aleks: 3 },
  { id: 'w10.reading-graphs', week: 10, plate: 'Pl. 56', title: 'Reading graphs', aleks: 2 },
  { id: 'w10.domain-range', week: 10, plate: 'Pl. 57', title: 'Domain and range', aleks: 3 },
  { id: 'w10.transformations', week: 10, plate: 'Pl. 58', title: 'Shifting and stretching graphs', aleks: 2 },
  { id: 'w10.composition', week: 10, plate: 'Pl. 59', title: 'Combining functions', aleks: 2 },
  { id: 'w10.inverse-functions', week: 10, plate: 'Pl. 60', title: 'Inverse functions', aleks: 2 },
  { id: 'w11.inequalities', week: 11, plate: 'Pl. 61', title: 'Linear inequalities', aleks: 3 },
  { id: 'w11.compound-abs', week: 11, plate: 'Pl. 62', title: 'Tolerances and absolute value', aleks: 2 },
  { id: 'w11.systems-graphing', week: 11, plate: 'Pl. 63', title: 'Systems by graphing', aleks: 2 },
  { id: 'w11.systems-substitution', week: 11, plate: 'Pl. 64', title: 'Solving systems by substitution', aleks: 3 },
  { id: 'w11.systems-elimination', week: 11, plate: 'Pl. 65', title: 'Solving systems by elimination', aleks: 3 },
  { id: 'w11.systems-models', week: 11, plate: 'Pl. 66', title: 'Systems in the real world', aleks: 2 },
  { id: 'w12.polynomials', week: 12, plate: 'Pl. 67', title: 'Multiplying polynomials', aleks: 3 },
  { id: 'w12.factoring', week: 12, plate: 'Pl. 68', title: 'Factoring', aleks: 3 },
  { id: 'w12.quadratic-equations', week: 12, plate: 'Pl. 69', title: 'Solving quadratics', aleks: 3 },
  { id: 'w12.parabolas', week: 12, plate: 'Pl. 70', title: 'Parabolas', aleks: 2 },
  { id: 'w12.exponential', week: 12, plate: 'Pl. 71', title: 'Exponential growth and decay', aleks: 3 },
  { id: 'w12.logarithms', week: 12, plate: 'Pl. 72', title: 'Logarithms', aleks: 3 },
];
