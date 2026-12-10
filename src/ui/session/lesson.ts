/* A lesson, one calm step at a time (Space / Continue advances):
 *   1 plate + title + goal · 2 the picture first · 3 why it works
 *   4 worked example, steps revealed one by one, each with "why?" · 5 your turn (guided try-it)
 * The step-back refresher reuses stages 2–4 and ends with "Back to the problem". */
import type { Lesson, ProblemInstance, SkillDef } from '../../types';
import { h } from '../dom';
import { renderTex, tml } from '../math';
import { renderBlocks, type BlocksHandle } from '../blocks';
import * as motion from '../motion';
import type { FigureHandle } from '../../viz';
import type { SessionEnv } from './env';
import type { SessionKey } from './keys';
import type { AttemptOutcome } from './pipeline';
import { ProblemView, renderPrompt } from './problem';
import { button, checkMark, figureCaption, focusQuietly, guard, safeFigure, scaleRule, settle } from './util';

type StageId = 'intro' | 'picture' | 'why' | 'worked' | 'try';

const STAGE_TITLES: Record<StageId, string> = {
  intro: 'The plate',
  picture: 'The picture',
  why: 'Why it works',
  worked: 'Worked example',
  try: 'Your turn',
};

interface Stage {
  id: StageId;
  el: HTMLElement;
  /** Space / Continue. Returns false when the stage handled it internally (e.g. revealed a step). */
  advance(): boolean;
  continueLabel(): string;
  onKey?(key: SessionKey): boolean;
  shown?(): void;
  destroy(): void;
}

export interface LessonViewOptions {
  env: SessionEnv;
  lesson: Lesson;
  skill?: SkillDef;
  /** Refresher: picture + why + worked example, then onDone. */
  refresher?: boolean;
  onProgress(fraction: number): void;
  onTryOutcome?(o: AttemptOutcome): void;
  onDone(): void;
}

export class LessonView {
  readonly el: HTMLElement;
  private readonly stageHost: HTMLElement;
  private readonly stageLabel: HTMLElement;
  private readonly foot: HTMLElement;
  private readonly backBtn: HTMLButtonElement;
  private readonly nextBtn: HTMLButtonElement;
  private readonly order: StageId[];
  private readonly built = new Map<StageId, Stage>();
  private index = 0;
  private busy = false;
  private finished = false;

  constructor(private readonly opts: LessonViewOptions) {
    this.order = opts.refresher ? ['picture', 'why', 'worked'] : ['intro', 'picture', 'why', 'worked', 'try'];
    this.stageLabel = h('p', { class: 'label ss-stage-label', 'data-ss': 'stage-label' });
    this.stageHost = h('div', { class: 'ss-stage-host' });
    this.backBtn = button('Back', () => this.go(this.index - 1), { kind: 'quiet', ss: 'back', className: 'ss-back' });
    this.nextBtn = button('Continue', () => this.advance(), { kind: 'primary', key: 'Space', ss: 'continue', className: 'ss-continue' });
    this.foot = h('div', { class: 'ss-foot', 'data-ss': 'lesson-foot' }, this.backBtn, this.nextBtn);
    this.el = h(
      'div',
      { class: `ss-screen ss-lesson${opts.refresher ? ' is-refresher' : ''}`, 'data-ss': opts.refresher ? 'refresher' : 'lesson' },
      opts.refresher ? h('p', { class: 'label ss-refresher-label' }, `Refresher · ${opts.lesson.plate} · ${opts.lesson.title}`) : null,
      this.stageLabel,
      this.stageHost,
      this.foot,
    );
    this.mountStage(false);
  }

  enter(): void {
    this.current().shown?.();
  }

  /** Shown again (a pushed screen was popped): replay the current stage's figures. */
  resume(): void {
    this.current().shown?.();
  }

  onKey(key: SessionKey): boolean {
    const stage = this.current();
    if (stage.onKey?.(key)) return true;
    if (stage.id === 'try') return false;
    if (key === 'space' || key === 'enter') {
      this.advance();
      return true;
    }
    return false;
  }

  destroy(): void {
    this.built.forEach((s) => s.destroy());
    this.built.clear();
  }

  /* ── Navigation ────────────────────────────────────────────────────── */

  private current(): Stage {
    return this.stage(this.order[this.index]);
  }

  private advance(): void {
    if (this.busy || this.finished) return;
    const stage = this.current();
    if (!stage.advance()) {
      this.syncFoot();
      return;
    }
    if (this.index < this.order.length - 1) this.go(this.index + 1);
    else this.finish();
  }

  private finish(): void {
    if (this.finished) return;
    this.finished = true;
    this.opts.onDone();
  }

  private go(i: number): void {
    if (this.busy || i < 0 || i >= this.order.length || i === this.index) return;
    this.index = i;
    this.mountStage(true);
  }

  private mountStage(animate: boolean): void {
    const stage = this.current();
    const n = this.index + 1;
    const total = this.order.length;
    this.stageLabel.textContent = `${n} of ${total} · ${STAGE_TITLES[stage.id]}`;
    this.opts.onProgress(this.index / total);
    const old = Array.from(this.stageHost.children);
    const place = () => {
      this.stageHost.replaceChildren(stage.el);
      this.syncFoot();
      // Each stage starts at the top of the page (the sticky header would cover the stage label
      // otherwise). Before shown(): the try-it then scrolls its answer field into view.
      if (typeof window !== 'undefined' && this.el.isConnected && window.scrollY > 0 && typeof window.scrollTo === 'function') {
        guard(() => window.scrollTo({ top: 0 }), undefined, 'scroll');
      }
      stage.shown?.();
    };
    if (!animate || !old.length || this.opts.env.reduced()) {
      place();
      if (animate) focusQuietly(stage.el.querySelector<HTMLElement>('[data-focus]'));
      return;
    }
    this.busy = true;
    void settle(motion.fadeOut(old, { duration: 160 }), 240).then(() => {
      try {
        place();
      } finally {
        this.busy = false;
      }
      void motion.rise([this.stageLabel, stage.el], { distance: 12, duration: 560, stagger: 40 });
      focusQuietly(stage.el.querySelector<HTMLElement>('[data-focus]'));
    });
  }

  private syncFoot(): void {
    const stage = this.current();
    const inTry = stage.id === 'try';
    this.foot.hidden = inTry;
    this.backBtn.hidden = this.index === 0;
    const label = stage.continueLabel();
    const span = this.nextBtn.querySelector('span');
    if (span) span.textContent = label;
  }

  /* ── Stages ────────────────────────────────────────────────────────── */

  private stage(id: StageId): Stage {
    let s = this.built.get(id);
    if (!s) {
      s = this.build(id);
      this.built.set(id, s);
    }
    return s;
  }

  private build(id: StageId): Stage {
    switch (id) {
      case 'intro':
        return this.buildIntro();
      case 'picture':
        return this.buildPicture();
      case 'why':
        return this.buildWhy();
      case 'worked':
        return this.buildWorked();
      case 'try':
        return this.buildTry();
    }
  }

  private buildIntro(): Stage {
    const { lesson, skill } = this.opts;
    const minutes = skill?.estMinutes;
    const cell = (k: string, v: string) => h('div', { class: 'ss-tb-cell' }, h('span', { class: 'ss-tb-k' }, k), h('span', { class: 'ss-tb-v' }, v));
    const plateNo = lesson.plate.replace(/^Pl\.\s*/i, '');
    const rule = scaleRule('ss-rule ss-intro-rule');
    const el = h(
      'section',
      { class: 'ss-intro-stage' },
      h('p', { class: 'ss-plate-mark' }, lesson.plate),
      h('h1', { class: 'ss-title', tabindex: '-1', 'data-focus': '' }, lesson.title),
      tml(lesson.goal, 'p', 'ss-goal'),
      rule,
      h(
        'div',
        { class: 'ss-titleblock', 'aria-label': 'Lesson details' },
        cell('Build', String(skill?.week ?? 1).padStart(2, '0')),
        cell('Plate', plateNo),
        cell('Time', minutes ? `About ${minutes} min` : 'Short'),
        cell('Steps', 'Picture · why · example · you'),
      ),
    );
    return {
      id: 'intro',
      el,
      advance: () => true,
      continueLabel: () => 'Start with the picture',
      shown: () => void motion.draw(rule, { duration: 900, stagger: 30 }),
      destroy: () => undefined,
    };
  }

  private buildPicture(): Stage {
    const { lesson, env } = this.opts;
    const holder = h('div', { class: 'ss-hero-art' });
    const el = h(
      'section',
      { class: 'ss-picture-stage' },
      h('figure', { class: 'ss-hero-fig' }, holder, h('figcaption', { class: 'label ss-hero-cap', tabindex: '-1', 'data-focus': '' }, tml(lesson.picture.caption, 'span'))),
    );
    let fig: FigureHandle | null = null;
    return {
      id: 'picture',
      el,
      advance: () => true,
      continueLabel: () => 'Why it works',
      shown: () => {
        if (!fig) fig = safeFigure(holder, lesson.picture.figure, { size: 'hero', reducedMotion: env.reduced() });
        else fig.replay();
      },
      destroy: () => fig?.destroy(),
    };
  }

  private buildWhy(): Stage {
    const { lesson, env } = this.opts;
    const body = h('div', { class: 'ss-why-body' });
    const el = h('section', { class: 'ss-why-stage' }, h('h2', { class: 'ss-h2', tabindex: '-1', 'data-focus': '' }, 'Why it works'), body);
    if (!this.opts.refresher && lesson.sources.length) {
      el.append(
        h(
          'footer',
          { class: 'ss-sources' },
          h('p', { class: 'label' }, 'Sources'),
          h(
            'ul',
            null,
            lesson.sources.map((src) =>
              h(
                'li',
                null,
                h('a', { href: src.url, target: '_blank', rel: 'noopener noreferrer' }, src.label),
                src.note ? h('span', { class: 'ss-source-note' }, ` · ${src.note}`) : null,
              ),
            ),
          ),
        ),
      );
    }
    let blocks: BlocksHandle | null = null;
    return {
      id: 'why',
      el,
      advance: () => true,
      continueLabel: () => 'See it worked out',
      shown: () => {
        if (!blocks) blocks = guard(() => renderBlocks(body, lesson.why, { figureSize: 'inline', reducedMotion: env.reduced() }), null, 'blocks');
        else blocks.replay();
      },
      destroy: () => blocks?.destroy(),
    };
  }

  private buildWorked(): Stage {
    const { lesson, env } = this.opts;
    const w = lesson.worked;
    let figHolder: HTMLElement | null = null;
    let fig: FigureHandle | null = null;
    const figure = w.figure
      ? h('figure', { class: 'ss-pfig' }, (figHolder = h('div', { class: 'ss-pfig-art' })), h('figcaption', { class: 'label' }, figureCaption(w.figure)))
      : null;
    const list = h('ol', { class: 'ss-wsteps', 'data-ss': 'worked-steps' });
    const sense = w.check
      ? h('p', { class: 'ss-sense', hidden: true }, checkMark('ss-check ss-check-sm'), h('span', { class: 'label' }, 'Sense check'), tml(w.check, 'span', 'ss-sense-text'))
      : null;
    const el = h(
      'section',
      { class: 'ss-worked-stage' },
      h('h2', { class: 'ss-h2', tabindex: '-1', 'data-focus': '' }, 'Worked example'),
      renderPrompt(w.prompt, 'ss-prompt ss-prompt-worked'),
      figure,
      list,
      sense,
    );
    let shown = 0;
    const total = w.steps.length;
    const revealStep = () => {
      const step = w.steps[shown];
      if (!step) return;
      shown++;
      const why = tml(step.why, 'p', 'ss-why');
      why.hidden = true;
      const toggle = h(
        'button',
        {
          type: 'button',
          class: 'ss-why-toggle',
          'aria-expanded': 'false',
          'data-ss': 'why',
          on: {
            click: () => {
              why.hidden = !why.hidden;
              toggle.setAttribute('aria-expanded', String(!why.hidden));
              toggle.textContent = why.hidden ? 'why?' : 'hide why';
              if (!why.hidden) void motion.rise(why, { distance: 6, duration: 360 });
            },
          },
        },
        'why?',
      );
      const li = h(
        'li',
        { class: 'ss-wstep' },
        h('span', { class: 'ss-step-n', 'aria-hidden': 'true' }, String(shown).padStart(2, '0')),
        h(
          'div',
          { class: 'ss-wstep-main' },
          tml(step.text, 'p', 'ss-wstep-text'),
          step.math ? h('div', { class: 'ss-wstep-math' }, renderTex(step.math, true)) : null,
          toggle,
          why,
        ),
      );
      list.append(li);
      void motion.rise(li, { distance: 10 });
      if (shown === total && sense) {
        sense.hidden = false;
        const check = sense.querySelector('svg');
        void motion.rise(sense, { delay: 160, distance: 8 });
        if (check) void motion.draw(check, { delay: 200, duration: 600 });
      }
      li.scrollIntoView?.({ block: 'nearest', behavior: motion.reduced() ? 'auto' : 'smooth' });
    };
    return {
      id: 'worked',
      el,
      advance: () => {
        if (shown < total) {
          revealStep();
          return false;
        }
        return true;
      },
      continueLabel: () => (shown < total ? (shown === 0 ? 'Show the first step' : 'Next step') : this.opts.refresher ? 'Back to the problem' : 'Your turn'),
      shown: () => {
        if (figHolder && w.figure) {
          if (!fig) fig = safeFigure(figHolder, w.figure, { size: 'inline', reducedMotion: env.reduced() });
          else fig.replay();
        }
      },
      destroy: () => fig?.destroy(),
    };
  }

  private buildTry(): Stage {
    const { lesson, env } = this.opts;
    const el = h('section', { class: 'ss-try-stage' });
    const template = env.template(lesson.tryIt.templateId);
    const problem: ProblemInstance | null = template
      ? guard(() => template.generate(lesson.tryIt.seed, lesson.tryIt.context), null, 'try-it generate')
      : null;
    if (!problem) {
      el.append(
        h('h2', { class: 'ss-h2' }, 'Your turn'),
        h('p', { class: 'ss-quiet' }, 'The practice problem for this lesson is not ready yet.'),
        button('Finish the lesson', () => this.finish(), { kind: 'primary', ss: 'continue' }),
      );
      return { id: 'try', el, advance: () => true, continueLabel: () => 'Finish', destroy: () => undefined };
    }
    const view = new ProblemView({
      env,
      problem,
      mode: 'lesson',
      header: '',
      intro: 'Same idea, new numbers. One step at a time, and hints if you need them.',
      guidedOnly: true,
      hints: true,
      allowWalk: false,
      readout: false,
      nextLabel: 'Finish the lesson',
      onOutcome: (o) => this.opts.onTryOutcome?.(o),
      onDone: () => this.finish(),
    });
    view.el.classList.add('ss-try-view');
    el.append(h('h2', { class: 'ss-h2 ss-try-title', tabindex: '-1' }, 'Your turn'), view.el);
    const back = button('Back to the example', () => this.go(this.index - 1), { kind: 'quiet', ss: 'back-to-example', className: 'ss-try-back' });
    el.prepend(back);
    let entered = false;
    return {
      id: 'try',
      el,
      advance: () => true,
      continueLabel: () => 'Finish',
      onKey: (key) => view.onKey(key),
      shown: () => {
        if (!entered) {
          entered = true;
          view.enter();
        } else view.resume();
      },
      destroy: () => view.destroy(),
    };
  }
}
