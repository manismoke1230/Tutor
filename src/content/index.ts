/* The content registry: weeks, skills, lessons, practice templates and mistake patterns.
 * The export name `content` is the contract.
 *
 * Lookups go through Maps. A missing id is a programming error (ids come from
 * the code, never from the learner), so it throws a descriptive Error, except
 * mistake(), which falls back to a plain entry so a new tag can never take a
 * screen down. */
import type { ContentRegistry, Lesson, MistakeInfo, MistakeTag, ProblemTemplate, SkillDef, SkillId, WeekDef } from '../types';
import { MISTAKES } from './mistakes';
import { WEEKS } from './weeks';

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
    const known = [...map.keys()].map(String).slice(0, 40).join(', ') || 'none';
    throw new Error(`Content not found: no ${what} "${String(id)}". Known ${what} ids: ${known}.`);
  }
  return found;
}

const WEEK_DEFS: WeekDef[] = WEEKS.map((w) => w.def);
const SKILLS: SkillDef[] = WEEKS.flatMap((w) => w.skills);
const LESSONS: Lesson[] = WEEKS.flatMap((w) => w.lessons);
const TEMPLATES: ProblemTemplate[] = WEEKS.flatMap((w) => w.templates);
const ALL_MISTAKES: MistakeInfo[] = [...MISTAKES, ...WEEKS.flatMap((w) => w.mistakes)];

const weeksByNumber = indexBy<number, WeekDef>(WEEK_DEFS, (w) => w.week);
const skillsById = indexBy<SkillId, SkillDef>(SKILLS, (s) => s.id);
const lessonsById = indexBy<string, Lesson>(LESSONS, (l) => l.id);
const templatesById = indexBy<string, ProblemTemplate>(TEMPLATES, (t) => t.id);
const mistakesByTag = indexBy<MistakeTag, MistakeInfo>(ALL_MISTAKES, (m) => m.tag);

/** A plain entry for a tag whose week has not written its notebook entry yet. */
function fallbackMistake(tag: MistakeTag): MistakeInfo {
  const words = tag.replace(/-/g, ' ');
  return {
    tag,
    name: words.charAt(0).toUpperCase() + words.slice(1),
    oneLiner: 'A pattern that showed up in your answers.',
    fix: [{ kind: 'p', text: 'Go back to the lesson for this skill and redo the worked example slowly, saying why each step works.' }],
  };
}

export const content: ContentRegistry = {
  weeks: WEEK_DEFS,
  week: (n: number) => lookup(weeksByNumber, n, 'week'),
  skills: SKILLS,
  skill: (id: SkillId) => lookup(skillsById, id, 'skill'),
  lessons: LESSONS,
  lesson: (id: string) => lookup(lessonsById, id, 'lesson'),
  lessonForSkill: (id: SkillId) => lookup(lessonsById, lookup(skillsById, id, 'skill').lessonId, 'lesson'),
  templates: TEMPLATES,
  template: (id: string) => lookup(templatesById, id, 'template'),
  mistakes: ALL_MISTAKES,
  mistake: (tag: MistakeTag) => mistakesByTag.get(tag) ?? fallbackMistake(tag),
};
