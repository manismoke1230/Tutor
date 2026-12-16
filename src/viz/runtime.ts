/* Shared runtime for figures: animation loop that sleeps offscreen / in hidden
 * tabs, and the stroke draw-in sequencer. No figure-specific code here. */
import { reduced } from '../ui/motion';

export const EASE_DRAW = 'cubic-bezier(0.6, 0, 0.3, 1)';
export const EASE_OUT = 'cubic-bezier(0.16, 1, 0.3, 1)';

/** Reduced motion: explicit override wins, else the app/system preference. */
export function isReduced(override?: boolean): boolean {
  if (typeof override === 'boolean') return override;
  try {
    return reduced();
  } catch {
    return true;
  }
}

const hasRAF = () => typeof requestAnimationFrame === 'function' && typeof cancelAnimationFrame === 'function';

export interface Loop {
  /** Ask the loop to run (it still sleeps while offscreen or hidden). */
  start(): void;
  /** Ask the loop to stop. */
  stop(): void;
  readonly running: boolean;
  destroy(): void;
}

/**
 * A requestAnimationFrame loop bound to an element: it only ticks while wanted,
 * while the element is on screen and while the tab is visible. `frame` gets the
 * elapsed seconds since the last tick (clamped, so a resume never jumps).
 */
export function createLoop(target: Element, frame: (dt: number, now: number) => void): Loop {
  let wanted = false;
  let onScreen = true;
  let pageVisible = typeof document === 'undefined' || document.visibilityState !== 'hidden';
  let raf = 0;
  let last = -1;
  let dead = false;

  const tick = (now: number) => {
    raf = 0;
    if (!active()) return;
    const dt = last < 0 ? 0 : Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    try {
      frame(dt, now);
    } catch {
      // a broken frame must never take the page down
    }
    schedule();
  };
  const active = () => wanted && onScreen && pageVisible && !dead;
  const schedule = () => {
    if (!raf && active() && hasRAF()) raf = requestAnimationFrame(tick);
  };
  const halt = () => {
    if (raf && hasRAF()) cancelAnimationFrame(raf);
    raf = 0;
    last = -1;
  };
  const sync = () => (active() ? schedule() : halt());

  let io: IntersectionObserver | null = null;
  if (typeof IntersectionObserver === 'function') {
    io = new IntersectionObserver(
      (entries) => {
        const e = entries[entries.length - 1];
        if (e) onScreen = e.isIntersecting;
        sync();
      },
      { rootMargin: '64px' },
    );
    io.observe(target);
  }
  const onVis = () => {
    pageVisible = document.visibilityState !== 'hidden';
    sync();
  };
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVis);

  return {
    start() {
      wanted = true;
      sync();
    },
    stop() {
      wanted = false;
      sync();
    },
    get running() {
      return active();
    },
    destroy() {
      dead = true;
      halt();
      io?.disconnect();
      io = null;
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVis);
    },
  };
}

/* ──────────────────────────────────────────────────────────────────────────
 * Draw-in
 *
 * Strokes use vector-effect: non-scaling-stroke so they stay ~1.25px at any
 * size. Browsers dash such strokes in screen space, so a dash-offset reveal
 * would not match getTotalLength(). While a stroke draws in we switch it to a
 * user-space stroke of the same on-screen width, then hand it back.
 * ────────────────────────────────────────────────────────────────────────── */

type Step =
  | { kind: 'stroke'; el: SVGGeometryElement; delay: number; duration: number; easing?: string }
  | { kind: 'fade'; el: Element; delay: number; duration: number; rise?: number; to?: number };

export class DrawIn {
  private steps: Step[] = [];
  private anims: Animation[] = [];

  constructor(private svg: SVGSVGElement | null) {}

  /** Trace a stroke from start to end. */
  stroke(el: SVGGeometryElement | null | undefined, delay: number, duration = 700, easing?: string): this {
    if (!el) return this;
    // A dash-offset reveal would hide a dashed or chain line's own pattern
    // while it draws: those fade in over the same span instead.
    const cl = el.classList;
    if (cl && (cl.contains('fig-dash') || cl.contains('fig-chain'))) this.steps.push({ kind: 'fade', el, delay, duration: Math.min(duration, 520) });
    else this.steps.push({ kind: 'stroke', el, delay, duration, easing });
    return this;
  }

  /** Fade an element in (optionally rising a few px). */
  fade(el: Element | null | undefined, delay: number, duration = 420, rise = 0, to?: number): this {
    if (el) this.steps.push({ kind: 'fade', el, delay, duration, rise, to });
    return this;
  }

  /** Total length of the choreography in ms. */
  get total(): number {
    return this.steps.reduce((t, s) => Math.max(t, s.delay + s.duration), 0);
  }

  clear(): void {
    this.cancel();
    this.steps = [];
  }

  cancel(): void {
    for (const a of this.anims) {
      try {
        a.cancel();
      } catch {
        /* already gone */
      }
    }
    this.anims = [];
  }

  /** Run every step. Resolves when done (immediately when nothing can animate). */
  play(): Promise<void> {
    this.cancel();
    const k = this.scale();
    for (const s of this.steps) {
      const a =
        s.kind === 'stroke' ? strokeIn(s.el, k, s.delay, s.duration, s.easing) : fadeIn(s.el, s.delay, s.duration, s.rise ?? 0, s.to);
      if (a) this.anims.push(a);
    }
    return Promise.all(this.anims.map((a) => a.finished.catch(() => undefined))).then(() => undefined);
  }

  /** On-screen px per SVG user unit (0 when the SVG can't be measured). */
  private scale(): number {
    const svg = this.svg;
    if (!svg || typeof svg.getBoundingClientRect !== 'function') return 0;
    const vb = svg.viewBox?.baseVal;
    const rect = svg.getBoundingClientRect();
    if (!vb || !vb.width || !vb.height || !rect.width) return 0;
    return Math.min(rect.width / vb.width, rect.height / vb.height);
  }
}

function strokeIn(el: SVGGeometryElement, k: number, delay: number, duration: number, easing = EASE_DRAW): Animation | null {
  if (typeof el.animate !== 'function' || !(k > 0)) return null;
  let len = 0;
  try {
    len = el.getTotalLength();
  } catch {
    return null;
  }
  if (!(len > 0) || !Number.isFinite(len)) return null;
  const st = (el as unknown as ElementCSSInlineStyle).style;
  let w = 1.25;
  try {
    w = parseFloat(getComputedStyle(el).strokeWidth) || 1.25;
  } catch {
    /* keep default */
  }
  // On-screen px per user unit of this element (viewBox scale × any group scale; rotation keeps it).
  let px = k;
  try {
    const m = el.getScreenCTM();
    const s = m ? Math.hypot(m.a, m.b) : 0;
    if (s > 0 && Number.isFinite(s)) px = s;
  } catch {
    px = k;
  }
  const L = len + 1;
  st.setProperty('vector-effect', 'none');
  st.setProperty('stroke-width', String(w / px));
  st.setProperty('stroke-dasharray', `${L} ${L}`);
  const a = el.animate([{ strokeDashoffset: L }, { strokeDashoffset: 0 }], {
    duration,
    delay,
    easing,
    fill: 'backwards',
  });
  const done = () => {
    st.removeProperty('vector-effect');
    st.removeProperty('stroke-width');
    st.removeProperty('stroke-dasharray');
  };
  a.finished.then(done, done);
  return a;
}

function fadeIn(el: Element, delay: number, duration: number, rise: number, to?: number): Animation | null {
  if (typeof (el as HTMLElement).animate !== 'function') return null;
  const end = to ?? 1;
  const frames: Keyframe[] = rise
    ? [
        { opacity: 0, translate: `0 ${rise}px` },
        { opacity: end, translate: '0 0' },
      ]
    : [{ opacity: 0 }, { opacity: end }];
  return (el as HTMLElement).animate(frames, { duration, delay, easing: EASE_OUT, fill: 'backwards' });
}

/** Watch an element's size. Returns a disconnect function. No-op where ResizeObserver is missing. */
export function watchSize(el: Element, cb: (width: number, height: number) => void): () => void {
  if (typeof ResizeObserver !== 'function') return () => undefined;
  let lastW = -1;
  let lastH = -1;
  const ro = new ResizeObserver((entries) => {
    const e = entries[entries.length - 1];
    if (!e) return;
    const w = e.contentRect.width;
    const h = e.contentRect.height;
    if (Math.abs(w - lastW) < 0.5 && Math.abs(h - lastH) < 0.5) return;
    lastW = w;
    lastH = h;
    cb(w, h);
  });
  ro.observe(el);
  return () => ro.disconnect();
}

let uid = 0;
/** Unique id for clip paths etc. (many figures can share one document). */
export function nextId(prefix = 'fig'): string {
  uid += 1;
  return `${prefix}-${uid.toString(36)}`;
}
