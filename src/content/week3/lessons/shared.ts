/* Shared pieces for the Week 3 lessons: plate metadata from the skill definitions (so a lesson
 * can't drift from its skill) and the sources. Sources are OpenStax books, free to read online
 * under the open license stated on each book's page. */
import type { Lesson, SkillId, SourceRef } from '../../../types';
import { WEEK3_SKILL_DEFS } from '../skills';

/** id, skillId, plate and title for a skill's lesson. */
export function lessonMeta(skillId: SkillId): Pick<Lesson, 'id' | 'skillId' | 'plate' | 'title'> {
  const skill = WEEK3_SKILL_DEFS.find((s) => s.id === skillId);
  if (!skill) throw new Error(`lessonMeta: no Week 3 skill with id "${skillId}"`);
  return { id: skill.lessonId, skillId, plate: skill.plate, title: skill.title };
}

/** Raw strings keep LaTeX backslashes intact: m`$\frac{1}{3}$`. */
export const m = String.raw;

const NOTE = 'OpenStax, Rice University. Free to read online under an open license (see the book page).';
const PRE = 'https://openstax.org/books/prealgebra-2e/pages';
const ELEM = 'https://openstax.org/books/elementary-algebra-2e/pages';

export const SRC: Record<string, SourceRef> = {
  ratesRatios: {
    label: 'OpenStax Prealgebra 2e · 5.6 Ratios and Rate',
    url: `${PRE}/5-6-ratios-and-rate`,
    note: `${NOTE} Ratios, rates and unit rates, including unit prices.`,
  },
  proportions: {
    label: 'OpenStax Prealgebra 2e · 6.5 Solve Proportions and their Applications',
    url: `${PRE}/6-5-solve-proportions-and-their-applications`,
    note: `${NOTE} Writing and solving proportions, and word problems with them.`,
  },
  similarFigures: {
    label: 'OpenStax Elementary Algebra 2e · 8.7 Solve Proportion and Similar Figure Applications',
    url: `${ELEM}/8-7-solve-proportion-and-similar-figure-applications`,
    note: `${NOTE} Proportions with similar figures and scale.`,
  },
  understandPercent: {
    label: 'OpenStax Prealgebra 2e · 6.1 Understand Percent',
    url: `${PRE}/6-1-understand-percent`,
    note: `${NOTE} Percent as per hundred, and switching between percents, fractions and decimals.`,
  },
  percentApplications: {
    label: 'OpenStax Prealgebra 2e · 6.2 Solve General Applications of Percent',
    url: `${PRE}/6-2-solve-general-applications-of-percent`,
    note: `${NOTE} Finding the part, the whole or the percent with one equation.`,
  },
  salesTax: {
    label: 'OpenStax Prealgebra 2e · 6.3 Solve Sales Tax, Commission, and Discount Applications',
    url: `${PRE}/6-3-solve-sales-tax-commission-and-discount-applications`,
    note: `${NOTE} Discounts and sales tax as percent changes.`,
  },
  percentChange: {
    label: 'OpenStax Elementary Algebra 2e · 3.2 Solve Percent Applications',
    url: `${ELEM}/3-2-solve-percent-applications`,
    note: `${NOTE} Percent increase and decrease, measured from the original amount.`,
  },
  variation: {
    label: 'OpenStax Elementary Algebra 2e · 8.9 Use Direct and Inverse Variation',
    url: `${ELEM}/8-9-use-direct-and-inverse-variation`,
    note: `${NOTE} y = kx and xy = k, finding k, and solving variation problems.`,
  },
};
