/* Shared pieces for the Week 4 lessons: plate metadata from the skill definitions (so a lesson
 * can't drift from its skill) and the sources. Sources are OpenStax books, free to read online
 * under the open license stated on each book's page. */
import type { Lesson, SkillId, SourceRef } from '../../../types';
import { WEEK4_SKILL_DEFS } from '../skills';

/** id, skillId, plate and title for a skill's lesson. */
export function lessonMeta(skillId: SkillId): Pick<Lesson, 'id' | 'skillId' | 'plate' | 'title'> {
  const skill = WEEK4_SKILL_DEFS.find((s) => s.id === skillId);
  if (!skill) throw new Error(`lessonMeta: no Week 4 skill with id "${skillId}"`);
  return { id: skill.lessonId, skillId, plate: skill.plate, title: skill.title };
}

/** Raw strings keep LaTeX backslashes intact. */
export const m = String.raw;

const NOTE = 'OpenStax, Rice University. Free to read online under an open license (see the book page).';
const PRE = 'https://openstax.org/books/prealgebra-2e/pages';

export const SRC: Record<string, SourceRef> = {
  measurement: {
    label: 'OpenStax Prealgebra 2e · 7.5 Systems of Measurement',
    url: `${PRE}/7-5-systems-of-measurement`,
    note: `${NOTE} US and metric units, unit conversions, and converting between the two systems.`,
  },
  decimals: {
    label: 'OpenStax Prealgebra 2e · 5.1 Decimals',
    url: `${PRE}/5-1-decimals`,
    note: `${NOTE} Place value, and rounding decimals.`,
  },
  rates: {
    label: 'OpenStax Prealgebra 2e · 5.6 Ratios and Rate',
    url: `${PRE}/5-6-ratios-and-rate`,
    note: `${NOTE} Rates and unit rates, the fractions that rate conversions work on.`,
  },
  volume: {
    label: 'OpenStax Prealgebra 2e · 9.6 Solve Geometry Applications: Volume and Surface Area',
    url: `${PRE}/9-6-solve-geometry-applications-volume-and-surface-area`,
    note: `${NOTE} Square and cubic units, area and volume.`,
  },
};
