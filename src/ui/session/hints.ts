/* The "I'm stuck" hint ladder. One rung per press:
 *   1 the big idea (+ figure) · 2 the first step · 3 a similar problem, solved
 *   4 hold to see the full solution → solution lines one by one → twin problem.
 * Desktop: a side panel beside the problem. Phone: a bottom sheet over it.
 * The panel element and its scrim are appended to `host` by the caller. */
import type { FigureSpec, ProblemInstance } from '../../types';
import { h } from '../dom';
import { tml } from '../math';
import * as motion from '../motion';
import type { FigureHandle } from '../../viz';
import type { SessionEnv } from './env';
import { createHold, type HoldHandle } from './hold';
import { button, focusQuietly, kbd, reveal, safeFigure, settle } from './util';

export interface HintLadderOptions {
  env: SessionEnv;
  problem: ProblemInstance;
  /** A text rung (1–3) opened, or 4 once the full solution is revealed. */
  onRung(rung: 1 | 2 | 3 | 4): void;
  /** Offer "Try a twin problem" after the solution (omit in the lesson try-it). */
  onTwin?: () => void;
  /** The panel opened or closed. */
  onToggle(open: boolean): void;
  /** Where focus returns when the panel closes. */
  returnFocus(): HTMLElement | null;
}

const RUNG_TITLES = ['The big idea', 'The first step', 'A similar problem', 'The full solution'] as const;

let ladderSeq = 0;

export class HintLadder {
  readonly el: HTMLElement;
  readonly scrim: HTMLElement;
  private readonly body: HTMLElement;
  private readonly foot: HTMLElement;
  private readonly count: HTMLElement;
  private readonly ticks: HTMLElement[];
  private readonly nextBtn: HTMLButtonElement;
  private readonly figures: FigureHandle[] = [];
  private hold: HoldHandle | null = null;
  private textRung: 0 | 1 | 2 | 3 = 0;
  private holdShown = false;
  private solutionShown = false;
  private isOpen = false;
  private readonly id = `ss-hints-${++ladderSeq}`;

  constructor(private readonly opts: HintLadderOptions) {
    this.count = h('span', { class: 'ss-hints-count' }, '0 of 4');
    this.ticks = [0, 1, 2, 3].map(() => h('i'));
    this.body = h('div', { class: 'ss-hints-body' });
    this.nextBtn = button('Next hint', () => this.next(), { key: 'H', ss: 'next-hint', className: 'ss-hints-next' });
    this.foot = h('div', { class: 'ss-hints-foot' }, this.nextBtn);
    const close = h(
      'button',
      { type: 'button', class: 'btn btn-quiet ss-hints-close', 'data-ss': 'close-hints', 'aria-label': 'Close hints', on: { click: () => this.close() } },
      h('span', null, 'Close'),
      kbd('Esc'),
    );
    this.el = h(
      'aside',
      { class: 'ss-hints', id: this.id, 'aria-label': 'Hints', 'data-ss': 'hints', hidden: true },
      h('div', { class: 'ss-hints-grip', 'aria-hidden': 'true' }),
      h(
        'header',
        { class: 'ss-hints-head' },
        h('div', { class: 'ss-hints-row' }, h('p', { class: 'label ss-hints-title' }, 'Hints', h('span', { 'aria-hidden': 'true' }, ' · '), this.count), close),
        h('div', { class: 'ss-hints-ticks', 'aria-hidden': 'true' }, this.ticks),
      ),
      this.body,
      this.foot,
    );
    this.scrim = h('div', { class: 'ss-scrim', hidden: true, 'aria-hidden': 'true', on: { click: () => this.close() } });
  }

  get open(): boolean {
    return this.isOpen;
  }

  /** Rungs opened so far, counting the hold control as the fourth. */
  get opened(): number {
    return this.textRung + (this.holdShown ? 1 : 0);
  }

  get revealed(): boolean {
    return this.solutionShown;
  }

  /** "I'm stuck" / H: open the panel (with rung 1 the first time), or show the next rung when open. */
  press(): void {
    if (!this.isOpen) {
      this.show();
      if (this.opened === 0) this.next();
      return;
    }
    this.next();
  }

  show(): void {
    if (this.isOpen) return;
    this.isOpen = true;
    this.el.hidden = false;
    this.scrim.hidden = false;
    this.opts.onToggle(true);
    void motion.rise(this.el, { distance: 18, duration: 420 });
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.el.hidden = true;
    this.scrim.hidden = true;
    this.opts.onToggle(false);
    focusQuietly(this.opts.returnFocus());
  }

  /** Show the next rung (or the hold control after rung 3). */
  next(): void {
    if (this.textRung < 3) {
      const rung = (this.textRung + 1) as 1 | 2 | 3;
      this.textRung = rung;
      this.addRung(rung);
      this.opts.onRung(rung);
    } else if (!this.holdShown) {
      this.holdShown = true;
      this.addHoldRung();
    }
    this.sync();
  }

  destroy(): void {
    this.figures.forEach((f) => f.destroy());
    this.hold?.destroy();
    this.el.remove();
    this.scrim.remove();
  }

  private sync(): void {
    const n = this.opened;
    this.count.textContent = `${n} of 4`;
    this.ticks.forEach((t, i) => t.classList.toggle('on', i < n));
    this.foot.hidden = this.holdShown;
  }

  private rungSection(rung: 1 | 2 | 3 | 4, ...content: (Node | null)[]): HTMLElement {
    const head = h(
      'h3',
      { class: 'ss-rung-head', tabindex: '-1' },
      h('span', { class: 'ss-rung-n' }, `0${rung}`),
      h('span', null, RUNG_TITLES[rung - 1]),
    );
    const section = h('section', { class: 'ss-rung', 'data-rung': String(rung) }, head, h('div', { class: 'ss-rung-body' }, content));
    this.body.append(section);
    void motion.rise(section, { distance: 12, duration: 480 });
    reveal(section, 'nearest');
    focusQuietly(head);
    return section;
  }

  private figure(spec: FigureSpec): HTMLElement {
    const holder = h('div', { class: 'ss-rung-fig' });
    queueMicrotask(() => {
      const f = safeFigure(holder, spec, { size: 'small', reducedMotion: this.opts.env.reduced() });
      if (f) this.figures.push(f);
    });
    return holder;
  }

  private addRung(rung: 1 | 2 | 3): void {
    const { hints } = this.opts.problem;
    if (rung === 1) {
      this.rungSection(1, tml(hints.bigIdea.text, 'p', 'ss-rung-text'), hints.bigIdea.figure ? this.figure(hints.bigIdea.figure) : null);
    } else if (rung === 2) {
      this.rungSection(2, tml(hints.firstStep, 'p', 'ss-rung-text'));
    } else {
      const sim = hints.similar;
      this.rungSection(
        3,
        tml(sim.prompt, 'p', 'ss-rung-text'),
        h('ol', { class: 'ss-rung-steps' }, sim.steps.map((st) => tml(st, 'li'))),
        h('p', { class: 'ss-rung-answer' }, h('span', { class: 'label' }, 'Answer'), tml(sim.answer, 'span')),
      );
    }
  }

  private addHoldRung(): void {
    const intro = h('p', { class: 'ss-rung-text' }, 'Every step, worked out. Read it slowly, then try a twin problem on your own.');
    const lines = h('ol', { class: 'ss-solution', 'data-ss': 'solution', hidden: true });
    const after = h('div', { class: 'ss-solution-after', hidden: true });
    this.hold = createHold({
      label: 'Hold to see the full solution',
      onComplete: () => this.revealSolution(lines, after),
    });
    this.rungSection(4, intro, this.hold.el, lines, after);
  }

  private revealSolution(lines: HTMLElement, after: HTMLElement): void {
    if (this.solutionShown) return;
    this.solutionShown = true;
    this.opts.onRung(4);
    const items = this.opts.problem.solution.map((line) => tml(line, 'li'));
    lines.replaceChildren(...items);
    lines.hidden = false;
    const twin = this.opts.onTwin;
    if (twin) {
      after.replaceChildren(
        h('p', { class: 'ss-solution-note' }, 'Same idea, new numbers. This one is yours.'),
        button('Try a twin problem', () => twin(), { kind: 'primary', ss: 'twin' }),
      );
    } else {
      after.replaceChildren(h('p', { class: 'ss-solution-note' }, 'Now close this and finish the steps on your own.'));
    }
    after.hidden = false;
    after.style.opacity = '0';
    const lineAnim = motion.rise(items, { stagger: 260, distance: 10, duration: 560 });
    reveal(lines, 'nearest');
    // Never wait on a stalled animation for the way forward.
    void settle(lineAnim, items.length * 260 + 800).then(() => {
      after.style.opacity = '';
      void motion.rise(after, { distance: 10 });
      reveal(after, 'nearest');
    });
  }
}
