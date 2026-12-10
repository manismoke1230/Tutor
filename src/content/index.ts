/* The content registry: skills, lessons, practice templates and mistake patterns.
 * Owned by the Lessons workstream. The export name `content` is the contract.
 *
 * Lookups go through Maps. A missing id is a programming error (ids come from
 * the code, never from the learner), so it throws a descriptive Error. */
import type { ContentRegistry, Lesson, MistakeInfo, MistakeTag, ProblemTemplate, SkillDef, SkillId } from '../types';
import { MISTAKES } from './mistakes';
import { WEEK1_LESSONS } from './week1/lessons';
import { WEEK1_SKILL_DEFS } from './week1/skills';
import { WEEK1_TEMPLATES } from './week1/templates';

/** Index items by key. The first item wins if a key repeats (the content tests forbid repeats). */
function indexBy<K, T>(items: readonly T[], key: (item: T) => K): Map<K, T> {
  const map = new Map<K, T>();
  for (const item of items) {
    const k = key(item);
    if (!map.has(k)) map.set(k, item);
  }
  return map;
}

function lookup<K, T>(map: Map<K, T>, id: K, what: string): T {
  const found = map.get(id);
  if (found === undefined) {
    const known = [...map.keys()].map(String).join(', ') || 'none';
    throw new Error(`Content not found: no ${what} "${String(id)}". Known ${what} ids: ${known}.`);
  }
  return found;
}

const skillsById = indexBy<SkillId, SkillDef>(WEEK1_SKILL_DEFS, (s) => s.id);
const lessonsById = indexBy<string, Lesson>(WEEK1_LESSONS, (l) => l.id);
const mistakesByTag = indexBy<MistakeTag, MistakeInfo>(MISTAKES, (m) => m.tag);

// Templates are written by another workstream; index them on first use so the
// registry always reflects the final array, however it was assembled.
let templatesById: Map<string, ProblemTemplate> | null = null;
function templateMap(): Map<string, ProblemTemplate> {
  if (!templatesById || templatesById.size !== WEEK1_TEMPLATES.length) {
    templatesById = indexBy<string, ProblemTemplate>(WEEK1_TEMPLATES, (t) => t.id);
  }
  return templatesById;
}

export const content: ContentRegistry = {
  skills: WEEK1_SKILL_DEFS,
  skill: (id: SkillId) => lookup(skillsById, id, 'skill'),
  lessons: WEEK1_LESSONS,
  lesson: (id: string) => lookup(lessonsById, id, 'lesson'),
  lessonForSkill: (id: SkillId) => lookup(lessonsById, lookup(skillsById, id, 'skill').lessonId, 'lesson'),
  templates: WEEK1_TEMPLATES,
  template: (id: string) => lookup(templateMap(), id, 'template'),
  mistakes: MISTAKES,
  mistake: (tag: MistakeTag) => lookup(mistakesByTag, tag, 'mistake'),
};
