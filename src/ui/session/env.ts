/* The session environment: the app context plus safe content lookups and the
 * assistant (caption strip + voice). Every session module gets one of these. */
import type { AppContext, ContentRegistry, Lesson, LocalDate, MistakeTag, ProblemTemplate, SkillDef, SkillId, Timestamp } from '../../types';
import { assistantLine, type AssistantEvent } from '../../engine/briefing';
import { isTouch } from '../dom';
import * as motion from '../motion';

export interface SessionEnv {
  readonly ctx: AppContext;
  readonly content: ContentRegistry;
  nowISO(): Timestamp;
  nowMs(): number;
  today(): LocalDate;
  skill(id: SkillId): SkillDef | undefined;
  lesson(id: SkillId): Lesson | undefined;
  template(id: string): ProblemTemplate | undefined;
  mistakeName(tag: MistakeTag): string | undefined;
  skillTitle(id: SkillId): string;
  /** Show one assistant line in the caption strip and speak it (fire and forget). Returns the line. */
  say(ev: AssistantEvent): string;
  /** True when motion should be reduced (settings or system). */
  reduced(): boolean;
  /** Touch-first device (phone): no auto-focus, no key hints. */
  touch(): boolean;
}

function attempt<T>(fn: () => T): T | undefined {
  try {
    return fn() ?? undefined;
  } catch {
    return undefined;
  }
}

export function createEnv(ctx: AppContext, caption: (line: string) => void): SessionEnv {
  const content = ctx.content;
  return {
    ctx,
    content,
    nowISO: () => ctx.now().toISOString(),
    nowMs: () => ctx.now().getTime(),
    today: () => ctx.today(),
    skill: (id) => attempt(() => content.skill(id)),
    lesson: (id) => attempt(() => content.lessonForSkill(id)),
    template: (id) => attempt(() => content.template(id)),
    mistakeName: (tag) => attempt(() => content.mistake(tag).name),
    skillTitle: (id) => attempt(() => content.skill(id).title) ?? 'this skill',
    say: (ev) => {
      const line = attempt(() => assistantLine(ev, ctx.name)) ?? '';
      if (!line) return '';
      caption(line);
      try {
        if (ctx.voice.enabled()) void ctx.voice.speak(line).catch(() => undefined);
      } catch {
        /* voice is optional */
      }
      return line;
    },
    reduced: () => attempt(() => ctx.reducedMotion()) === true || motion.reduced(),
    touch: () => isTouch(),
  };
}
