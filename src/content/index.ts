/* STUB — owned by the Lessons workstream. The export name `content` is the contract. */
import type { ContentRegistry, MistakeTag, SkillId } from '../types';
import { WEEK1_TEMPLATES } from './week1/templates';

function missing(what: string): never {
  throw new Error(`Content not found: ${what}`);
}

/** The content registry: skills, lessons, templates and mistake patterns. */
export const content: ContentRegistry = {
  skills: [],
  skill: (id: SkillId) => missing(`skill ${id}`),
  lessons: [],
  lesson: (id: string) => missing(`lesson ${id}`),
  lessonForSkill: (id: SkillId) => missing(`lesson for ${id}`),
  templates: WEEK1_TEMPLATES,
  template: (id: string) => WEEK1_TEMPLATES.find((t) => t.id === id) ?? missing(`template ${id}`),
  mistakes: [],
  mistake: (tag: MistakeTag) => missing(`mistake ${tag}`),
};
