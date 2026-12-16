/* Shared pieces for the Week 2 lessons: plate metadata from the skill definitions (so a lesson
 * can't drift from its skill) and the sources. OpenStax section URLs checked Dec 2026; the book
 * pages state CC BY-NC-SA 4.0. */
import type { Lesson, SkillId, SourceRef } from '../../../types';
import { WEEK2_SKILL_DEFS } from '../skills';

/** id, skillId, plate and title for a skill's lesson. */
export function lessonMeta(skillId: SkillId): Pick<Lesson, 'id' | 'skillId' | 'plate' | 'title'> {
  const skill = WEEK2_SKILL_DEFS.find((s) => s.id === skillId);
  if (!skill) throw new Error(`lessonMeta: no Week 2 skill with id "${skillId}"`);
  return { id: skill.lessonId, skillId, plate: skill.plate, title: skill.title };
}

/** Raw strings keep LaTeX backslashes intact: m`$\frac{1}{3}$`. */
export const m = String.raw;

const NOTE = 'OpenStax, Rice University. Free to read online, licensed CC BY-NC-SA 4.0.';
const BOOK = 'https://openstax.org/books/prealgebra-2e/pages';

export const SRC = {
  visualize: {
    label: 'OpenStax Prealgebra 2e · 4.1 Visualize Fractions',
    url: `${BOOK}/4-1-visualize-fractions`,
    note: `${NOTE} Equivalent fractions, fractions on a number line, and ordering fractions.`,
  },
  multiplyDivide: {
    label: 'OpenStax Prealgebra 2e · 4.2 Multiply and Divide Fractions',
    url: `${BOOK}/4-2-multiply-and-divide-fractions`,
    note: `${NOTE} Multiplying fractions, reciprocals, and dividing by a fraction.`,
  },
  mixedMultiply: {
    label: 'OpenStax Prealgebra 2e · 4.3 Multiply and Divide Mixed Numbers and Complex Fractions',
    url: `${BOOK}/4-3-multiply-and-divide-mixed-numbers-and-complex-fractions`,
    note: `${NOTE} Changing mixed numbers to improper fractions before multiplying or dividing.`,
  },
  commonDenominators: {
    label: 'OpenStax Prealgebra 2e · 4.4 Add and Subtract Fractions with Common Denominators',
    url: `${BOOK}/4-4-add-and-subtract-fractions-with-common-denominators`,
    note: `${NOTE} Why the bottom stays the same when you add same-size pieces.`,
  },
  differentDenominators: {
    label: 'OpenStax Prealgebra 2e · 4.5 Add and Subtract Fractions with Different Denominators',
    url: `${BOOK}/4-5-add-and-subtract-fractions-with-different-denominators`,
    note: `${NOTE} The least common denominator and renaming fractions to use it.`,
  },
  mixedAddSubtract: {
    label: 'OpenStax Prealgebra 2e · 4.6 Add and Subtract Mixed Numbers',
    url: `${BOOK}/4-6-add-and-subtract-mixed-numbers`,
    note: `${NOTE} Carrying and borrowing with mixed numbers.`,
  },
  decimals: {
    label: 'OpenStax Prealgebra 2e · 5.1 Decimals',
    url: `${BOOK}/5-1-decimals`,
    note: `${NOTE} Place value, and comparing and rounding decimals.`,
  },
  decimalsFractions: {
    label: 'OpenStax Prealgebra 2e · 5.3 Decimals and Fractions',
    url: `${BOOK}/5-3-decimals-and-fractions`,
    note: `${NOTE} Turning a fraction into a decimal by dividing, and back again.`,
  },
} satisfies Record<string, SourceRef>;
