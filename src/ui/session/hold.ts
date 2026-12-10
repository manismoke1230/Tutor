/* Hold-to-reveal: the only way a full solution is ever shown before the
 * learner solves a problem. Press and hold for ~1.2 s while a ring fills;
 * letting go early rewinds the ring. Works with touch, mouse and keyboard
 * (hold Space or Enter while the control has focus). A plain click does nothing. */
import { h, s } from '../dom';
import * as motion from '../motion';

export const HOLD_MS = 1200;

export interface HoldOptions {
  /** "Hold to see the full solution" */
  label: string;
  /** Small line under the label. */
  hint?: string;
  /** Label once the hold has completed. */
  doneLabel?: string;
  /** Accessible name; explains how to use the control. */
  ariaLabel?: string;
  durationMs?: number;
  onComplete(): void;
  /** data-ss hook for tests and previews. */
  ss?: string;
}

export interface HoldHandle {
  el: HTMLButtonElement;
  readonly done: boolean;
  /** Ring fill, 0–1. */
  progress(): number;
  /** Dev previews only: show a partly filled ring without holding. */
  preview(p: number): void;
  destroy(): void;
}

type HoldState = 'idle' | 'holding' | 'rewinding' | 'done';

const R = 19;
const C = 2 * Math.PI * R;
const REWIND_SPEED = 3; // rewinds three times faster than it fills

const raf = (cb: FrameRequestCallback): number =>
  typeof requestAnimationFrame === 'function' ? requestAnimationFrame(cb) : (setTimeout(() => cb(performance.now()), 16) as unknown as number);
const caf = (id: number) => (typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame(id) : clearTimeout(id));

export function createHold(opts: HoldOptions): HoldHandle {
  const duration = opts.durationMs ?? HOLD_MS;
  const hint = opts.hint ?? 'Press and hold';

  const fill = s('circle', {
    class: 'ss-hold-fill',
    cx: 24,
    cy: 24,
    r: R,
    'stroke-dasharray': C.toFixed(2),
    'stroke-dashoffset': C.toFixed(2),
    transform: 'rotate(-90 24 24)',
    'data-nodraw': '',
  });
  const ring = s(
    'svg',
    { class: 'ss-hold-ring', viewBox: '0 0 48 48', 'aria-hidden': 'true', focusable: 'false' },
    s('circle', { class: 'ss-hold-track', cx: 24, cy: 24, r: R, 'data-nodraw': '' }),
    s('circle', { class: 'ss-hold-core', cx: 24, cy: 24, r: 3, 'data-nodraw': '' }),
    fill,
  );
  const label = h('span', { class: 'ss-hold-label' }, opts.label);
  const sub = h('span', { class: 'ss-hold-sub' }, hint);
  const el = h(
    'button',
    {
      type: 'button',
      class: 'ss-hold',
      'data-ss': opts.ss ?? 'hold',
      'data-state': 'idle',
      'aria-label': opts.ariaLabel ?? `${opts.label}. Press and hold for about a second, or hold the Space key.`,
    },
    ring,
    h('span', { class: 'ss-hold-text' }, label, sub),
  );

  let state: HoldState = 'idle';
  let p = 0;
  let startAt = 0;
  let releaseAt = 0;
  let releaseP = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let frame = 0;
  let captured = false;

  const render = () => {
    fill.setAttribute('stroke-dashoffset', (C * (1 - p)).toFixed(2));
    el.style.setProperty('--hold', p.toFixed(3));
    el.dataset.state = state;
  };

  const tick = (t: number) => {
    frame = 0;
    if (state === 'holding') {
      p = Math.min(1, Math.max(0, (t - startAt) / duration));
    } else if (state === 'rewinding') {
      p = Math.max(0, releaseP - ((t - releaseAt) / duration) * REWIND_SPEED);
      if (p === 0) state = 'idle';
    }
    render();
    if (state === 'holding' || state === 'rewinding') frame = raf(tick);
  };
  const kick = () => {
    if (!frame) frame = raf(tick);
  };

  const complete = () => {
    if (state === 'done') return;
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    state = 'done';
    p = 1;
    render();
    label.textContent = opts.doneLabel ?? 'Full solution shown';
    sub.textContent = 'Read it below';
    el.setAttribute('aria-disabled', 'true');
    el.setAttribute('aria-label', 'Full solution shown');
    try {
      opts.onComplete();
    } catch (err) {
      console.warn('[session] hold onComplete failed', err);
    }
  };

  const start = () => {
    if (state === 'done' || state === 'holding') return;
    state = 'holding';
    startAt = performance.now() - p * duration;
    if (timer !== undefined) clearTimeout(timer);
    timer = setTimeout(complete, Math.max(0, (1 - p) * duration));
    sub.textContent = 'Keep holding';
    render();
    kick();
  };

  const release = () => {
    if (state !== 'holding') return;
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    sub.textContent = hint;
    if (motion.reduced()) {
      p = 0;
      state = 'idle';
      render();
      return;
    }
    state = 'rewinding';
    releaseP = p;
    releaseAt = performance.now();
    render();
    kick();
  };

  const isHoldKey = (ev: KeyboardEvent) => ev.key === ' ' || ev.key === 'Spacebar' || ev.key === 'Enter';

  el.addEventListener('pointerdown', (ev) => {
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    ev.preventDefault();
    try {
      el.setPointerCapture(ev.pointerId);
      captured = true;
    } catch {
      captured = false;
    }
    try {
      el.focus({ preventScroll: true });
    } catch {
      /* ignore */
    }
    start();
  });
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
  el.addEventListener('lostpointercapture', () => {
    captured = false;
    release();
  });
  el.addEventListener('pointerleave', () => {
    if (!captured) release();
  });
  el.addEventListener('keydown', (ev) => {
    if (!isHoldKey(ev)) return;
    ev.preventDefault();
    if (!ev.repeat) start();
  });
  el.addEventListener('keyup', (ev) => {
    if (!isHoldKey(ev)) return;
    ev.preventDefault();
    release();
  });
  el.addEventListener('blur', release);
  el.addEventListener('contextmenu', (ev) => ev.preventDefault());
  el.addEventListener('click', (ev) => ev.preventDefault());

  render();

  return {
    el,
    get done() {
      return state === 'done';
    },
    progress: () => p,
    preview: (value: number) => {
      if (state === 'done') return;
      p = Math.min(0.99, Math.max(0, value));
      render();
    },
    destroy: () => {
      if (timer !== undefined) clearTimeout(timer);
      if (frame) caf(frame);
      timer = undefined;
      frame = 0;
    },
  };
}
