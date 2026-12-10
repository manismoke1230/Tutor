/* The session frame: a thin segmented progress line across the plan items,
 * the current item label in mono, a quiet "End" with an in-page confirm, and
 * the assistant caption strip (every spoken line is also on screen). */
import { h, s } from '../dom';
import * as motion from '../motion';
import { button, focusQuietly, kbd } from './util';

export interface FrameSegment {
  minutes: number;
}

export interface FrameOptions {
  onEnd(): void;
  /** Speaking state of the voice (optional), to brighten the caption mark. */
  onVoiceState?(cb: (state: 'speaking' | 'idle') => void): () => void;
}

export class Frame {
  readonly el: HTMLElement;
  /** The assistant caption strip (placed under the sticky header, scrolls with the page). */
  readonly captionEl: HTMLElement;
  readonly confirmEl: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly label: HTMLElement;
  private readonly endBtn: HTMLButtonElement;
  private readonly caption: HTMLElement;
  private readonly captionText: HTMLElement;
  private readonly keepBtn: HTMLButtonElement;
  private readonly confirmEnd: HTMLButtonElement;
  private segs: { el: HTMLElement; fill: HTMLElement }[] = [];
  private confirmOpen = false;
  private dimTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly unsubVoice: () => void;

  constructor(private readonly opts: FrameOptions) {
    this.bar = h('div', { class: 'ss-progress', role: 'progressbar', 'aria-label': 'Session progress', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0' });
    this.label = h('p', { class: 'label ss-frame-label', 'data-ss': 'frame-label' });
    this.endBtn = button('End', () => this.openConfirm(), { kind: 'quiet', ss: 'end', className: 'ss-end', ariaLabel: 'End the session' });
    const mark = s(
      'svg',
      { class: 'ss-caption-mark', viewBox: '0 0 20 20', 'aria-hidden': 'true', focusable: 'false' },
      s('circle', { cx: 10, cy: 10, r: 8.5, 'data-nodraw': '' }),
      s('circle', { class: 'ss-caption-core', cx: 10, cy: 10, r: 2.5, 'data-nodraw': '' }),
    );
    this.captionText = h('p', { class: 'ss-caption-text', 'data-ss': 'caption' });
    this.caption = h('div', { class: 'ss-caption', 'aria-live': 'polite', hidden: true }, mark, this.captionText);
    this.captionEl = h('div', { class: 'ss-caption-wrap' }, this.caption);
    this.el = h(
      'header',
      { class: 'ss-head' },
      h('div', { class: 'ss-head-inner' }, this.bar, h('div', { class: 'ss-headrow' }, this.label, this.endBtn)),
    );

    this.keepBtn = button('Keep going', () => this.closeConfirm(), { ss: 'keep-going' });
    this.confirmEnd = button('End', () => {
      this.closeConfirm(false);
      this.opts.onEnd();
    }, { kind: 'primary', ss: 'confirm-end' });
    const card = h(
      'div',
      { class: 'ss-confirm-card', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'ss-confirm-title', 'aria-describedby': 'ss-confirm-text' },
      h('p', { class: 'ss-confirm-title', id: 'ss-confirm-title' }, 'End the session?'),
      h('p', { class: 'ss-confirm-text', id: 'ss-confirm-text' }, 'Everything so far is saved.'),
      h('div', { class: 'ss-confirm-actions' }, this.confirmEnd, this.keepBtn),
      h('p', { class: 'ss-confirm-hint' }, kbd('Esc'), h('span', null, 'keeps going')),
    );
    this.confirmEl = h(
      'div',
      {
        class: 'ss-confirm',
        hidden: true,
        'data-ss': 'confirm',
        on: {
          click: (ev) => {
            if (ev.target === this.confirmEl) this.closeConfirm();
          },
          keydown: (ev) => this.trapTab(ev),
        },
      },
      card,
    );
    this.unsubVoice = opts.onVoiceState?.((state) => this.caption.classList.toggle('is-speaking', state === 'speaking')) ?? (() => undefined);
  }

  setSegments(segs: FrameSegment[]): void {
    this.segs = segs.map((sg) => {
      const fill = h('i', { class: 'ss-seg-fill' });
      const el = h('span', { class: 'ss-seg', style: { '--w': String(Math.max(2, sg.minutes || 1)) } }, fill);
      return { el, fill };
    });
    this.bar.replaceChildren(...this.segs.map((x) => x.el));
    this.bar.hidden = this.segs.length === 0;
  }

  /** Items before `index` are full, `index` is filled to `fraction`, later ones are empty. */
  setProgress(index: number, fraction: number): void {
    const f = Math.max(0, Math.min(1, fraction));
    this.segs.forEach((sg, i) => {
      const v = i < index ? 1 : i === index ? f : 0;
      sg.fill.style.transform = `scaleX(${v})`;
      sg.el.classList.toggle('is-current', i === index);
    });
    const n = this.segs.length || 1;
    this.bar.setAttribute('aria-valuenow', String(Math.round(((Math.min(index, n) + (index < n ? f : 0)) / n) * 100)));
  }

  setLabel(text: string): void {
    this.label.textContent = text;
  }

  showEnd(show: boolean): void {
    this.endBtn.hidden = !show;
  }

  say(line: string): void {
    if (!line) return;
    this.captionText.textContent = line;
    this.caption.hidden = false;
    this.caption.classList.remove('is-dim');
    void motion.rise(this.captionText, { distance: 6, duration: 420 });
    if (this.dimTimer !== undefined) clearTimeout(this.dimTimer);
    this.dimTimer = setTimeout(() => this.caption.classList.add('is-dim'), 9000);
  }

  /** A new screen or stage: a line that has already dimmed belongs to the last one. */
  clearStale(): void {
    if (this.caption.classList.contains('is-dim')) this.caption.hidden = true;
  }

  get confirming(): boolean {
    return this.confirmOpen;
  }

  openConfirm(): void {
    if (this.confirmOpen) return;
    this.confirmOpen = true;
    this.confirmEl.hidden = false;
    void motion.rise(this.confirmEl.firstElementChild, { distance: 12, duration: 380 });
    focusQuietly(this.keepBtn);
  }

  closeConfirm(returnFocus = true): void {
    if (!this.confirmOpen) return;
    this.confirmOpen = false;
    this.confirmEl.hidden = true;
    if (returnFocus) focusQuietly(this.endBtn);
  }

  destroy(): void {
    if (this.dimTimer !== undefined) clearTimeout(this.dimTimer);
    this.unsubVoice();
  }

  private trapTab(ev: KeyboardEvent): void {
    if (ev.key !== 'Tab') return;
    const order = [this.confirmEnd, this.keepBtn];
    const i = order.indexOf(document.activeElement as HTMLButtonElement);
    ev.preventDefault();
    const next = ev.shiftKey ? order[(i + order.length - 1) % order.length] : order[(i + 1) % order.length];
    focusQuietly(next ?? this.keepBtn);
  }
}
