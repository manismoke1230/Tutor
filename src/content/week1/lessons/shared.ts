/* Shared pieces for the Week 1 lessons: plate metadata pulled from the skill
 * definitions (so a lesson can never drift from its skill) and the source list.
 * Every URL below was checked to resolve (Dec 2026). */
import type { Lesson, SkillId, SourceRef } from '../../../types';
import { WEEK1_SKILL_DEFS } from '../skills';

/** id, skillId, plate and title for a skill's lesson. */
export function lessonMeta(skillId: SkillId): Pick<Lesson, 'id' | 'skillId' | 'plate' | 'title'> {
  const skill = WEEK1_SKILL_DEFS.find((s) => s.id === skillId);
  if (!skill) throw new Error(`lessonMeta: no Week 1 skill with id "${skillId}"`);
  return { id: skill.lessonId, skillId, plate: skill.plate, title: skill.title };
}

/** Raw strings keep LaTeX backslashes intact: m`$\frac{1}{3}$`. */
export const m = String.raw;

const OPENSTAX_NOTE = 'OpenStax, Rice University. Free to read online, licensed CC BY-NC-SA 4.0.';

export const SRC = {
  visualizeFractions: {
    label: 'OpenStax Prealgebra 2e · 4.1 Visualize Fractions',
    url: 'https://openstax.org/books/prealgebra-2e/pages/4-1-visualize-fractions',
    note: `${OPENSTAX_NOTE} Parts of a whole and equivalent fractions.`,
  },
  multiplyFractions: {
    label: 'OpenStax Prealgebra 2e · 4.2 Multiply and Divide Fractions',
    url: 'https://openstax.org/books/prealgebra-2e/pages/4-2-multiply-and-divide-fractions',
    note: `${OPENSTAX_NOTE} Simplifying fractions and multiplying by a fraction.`,
  },
  ratiosAndRate: {
    label: 'OpenStax Prealgebra 2e · 5.6 Ratios and Rate',
    url: 'https://openstax.org/books/prealgebra-2e/pages/5-6-ratios-and-rate',
    note: `${OPENSTAX_NOTE} Writing a ratio as a fraction and simplifying it.`,
  },
  proportions: {
    label: 'OpenStax Prealgebra 2e · 6.5 Solve Proportions and their Applications',
    url: 'https://openstax.org/books/prealgebra-2e/pages/6-5-solve-proportions-and-their-applications',
    note: `${OPENSTAX_NOTE} Solving for the missing number when two ratios must be equal.`,
  },
  angles: {
    label: 'OpenStax Algebra and Trigonometry 2e · 7.1 Angles',
    url: 'https://openstax.org/books/algebra-and-trigonometry-2e/pages/7-1-angles',
    note: `${OPENSTAX_NOTE} A full turn is 360 degrees.`,
  },
  rotationalPower: {
    label: 'OpenStax University Physics Volume 1 · 10.8 Work and Power for Rotational Motion',
    url: 'https://openstax.org/books/university-physics-volume-1/pages/10-8-work-and-power-for-rotational-motion',
    note: `${OPENSTAX_NOTE} Power equals torque times rotational speed: the reason gears trade speed for push.`,
  },
} satisfies Record<string, SourceRef>;
