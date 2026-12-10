/* ════════════════════════════════════════════════════════════════════════════
 * Motion primitives. The ONLY place views animate from.
 *
 * Contract (stable API): every function respects reduced motion (resolves
 * immediately with the end state applied) and never throws.
 *
 * Compositor-friendly entrances (rise, fade, glide, flip, draw) run on the
 * Web Animations API. Anime.js 4.5.0 adds what WAAPI cannot do on its own:
 * real spring physics for presses (converted to a CSS linear() easing),
 * choreographed stagger orders, and JS-driven tweens such as counting
 * numbers. If Anime.js fails for any reason we fall back to plain WAAPI or
 * requestAnimationFrame, and if those are missing (jsdom) the end state is
 * applied at once.
 *
 * Every animation started here is tracked, so a whole sequence can be jumped
 * to its end state with finishWithin(root) (the boot screen's "tap to skip").
 * ════════════════════════════════════════════════════════════════════════════ */
import { animate, spring, stagger as animeStagger, waapi } from 'animejs';

export type Targets = Element | Element[] | NodeListOf<Element> | null | undefined;

export const EASE_OUT = 'cubic-bezier(0.16, 1, 0.3, 1)';
export const EASE_IN_OUT = 'cubic-bezier(0.65, 0, 0.35, 1)';
export const EASE_IN = 'cubic-bezier(0.4, 0, 1, 1)';
const EASE_SPRING = 'cubic-bezier(0.34, 1.56, 0.64, 1)';

function list(t: Targets): Element[] {
  if (!t) return [];
  if (t instanceof Element) return [t];
  return Array.from(t as ArrayLike<Element>);
}

/** True when motion should be reduced: <html data-motion="reduced">, or system setting unless data-motion="full". */
export function reduced(): boolean {
  if (typeof document === 'undefined') return true;
  const pref = document.documentElement.dataset.motion;
  if (pref === 'reduced') return true;
  if (pref === 'full') return false;
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/* ── Tracking (for skip-to-end) ─────────────────────────────────────────── */

interface Live {
  targets: Element[];
  finish(): void;
}

const live = new Set<Live>();

function track(targets: Element[], finish: () => void, done: Promise<unknown>): void {
  const entry: Live = { targets, finish };
  live.add(entry);
  done.then(
    () => live.delete(entry),
    () => live.delete(entry),
  );
}

/** Jump every finite animation inside `root` to its end state (looping ones keep running). */
export function finishWithin(root: Element | null | undefined): void {
  if (!root) return;
  for (const entry of Array.from(live)) {
    if (entry.targets.some((t) => t === root || root.contains(t))) {
      try {
        entry.finish();
      } catch {
        /* never throw */
      }
    }
  }
  // Animations started elsewhere (e.g. a figure that animates itself with WAAPI).
  try {
    const anims = typeof root.getAnimations === 'function' ? root.getAnimations({ subtree: true }) : [];
    for (const a of anims) {
      const end = a.effect?.getComputedTiming().endTime;
      if (typeof end === 'number' && Number.isFinite(end)) {
        try {
          a.finish();
        } catch {
          /* ignore */
        }
      }
    }
  } catch {
    /* ignore */
  }
}

/* ── Low-level helpers ──────────────────────────────────────────────────── */

function run(el: Element, frames: Keyframe[], opts: KeyframeAnimationOptions): Animation | null {
  if (typeof el.animate !== 'function') return null;
  try {
    return el.animate(frames, opts);
  } catch {
    return null;
  }
}

function settle(anims: (Animation | null)[]): Promise<void> {
  const real = anims.filter((a): a is Animation => !!a);
  return Promise.all(real.map((a) => a.finished.catch(() => undefined))).then(() => undefined);
}

/** Start WAAPI animations on targets, track them, and resolve when all have finished or been cancelled. */
function play(els: Element[], make: (el: Element, i: number) => Animation | null): Promise<void> {
  const anims = els.map((el, i) => make(el, i));
  const done = settle(anims);
  track(
    els,
    () =>
      anims.forEach((a) => {
        try {
          a?.finish();
        } catch {
          /* ignore */
        }
      }),
    done,
  );
  return done;
}

/** Stagger delays with Anime.js (supports from: 'center' etc.), falling back to a plain linear stagger. */
function delays(els: Element[], step: number, start: number, from: 'first' | 'center' | 'last' = 'first'): number[] {
  if (els.length <= 1 || step <= 0) return els.map(() => start);
  try {
    const fn = animeStagger(step, { start, from });
    // Anime registers targets on elements; give it plain objects so the DOM stays untouched.
    const proxies = els.map(() => ({}));
    return proxies.map((p, i) => {
      const v = Number(fn(p, i, proxies));
      return Number.isFinite(v) ? v : start + i * step;
    });
  } catch {
    return els.map((_, i) => start + i * step);
  }
}

let springCache: { easing: string; duration: number } | null = null;

/** A real spring (Anime.js) expressed as a CSS linear() easing, so it still runs on the compositor. */
function springEasing(): { easing: string; duration: number } {
  if (springCache) return springCache;
  let result = { easing: EASE_SPRING, duration: 420 };
  try {
    const supportsLinear = typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('transition-timing-function', 'linear(0, 1)');
    if (supportsLinear) {
      const sp = spring({ bounce: 0.42, duration: 360 });
      const easing = waapi.convertEase(sp.ease, 60);
      const duration = Math.round(Math.min(900, Math.max(380, sp.settlingDuration)));
      if (easing.startsWith('linear(')) result = { easing, duration };
    }
  } catch {
    /* keep the cubic-bezier fallback */
  }
  springCache = result;
  return result;
}

/* ── Public primitives ──────────────────────────────────────────────────── */

/** Fade + rise into place. Elements should start visible in markup; this animates from offset. */
export function rise(
  targets: Targets,
  opts: { delay?: number; stagger?: number; distance?: number; duration?: number; from?: 'first' | 'center' | 'last'; blur?: number } = {},
): Promise<void> {
  const els = list(targets);
  if (reduced() || !els.length) return Promise.resolve();
  const { delay = 0, stagger = 50, distance = 14, duration = 620, from = 'first', blur = 0 } = opts;
  const ds = delays(els, stagger, delay, from);
  return play(els, (el, i) =>
    run(
      el,
      [
        { opacity: 0, transform: `translateY(${distance}px)`, filter: blur ? `blur(${blur}px)` : 'none' },
        { opacity: 1, transform: 'translateY(0)', filter: 'none' },
      ],
      { duration, delay: ds[i], easing: EASE_OUT, fill: 'backwards' },
    ),
  );
}

/** Fade in (opacity only). */
export function fadeIn(targets: Targets, opts: { delay?: number; stagger?: number; duration?: number } = {}): Promise<void> {
  const els = list(targets);
  if (reduced() || !els.length) return Promise.resolve();
  const { delay = 0, stagger = 0, duration = 420 } = opts;
  return play(els, (el, i) => run(el, [{ opacity: 0 }, { opacity: 1 }], { duration, delay: delay + i * stagger, easing: EASE_OUT, fill: 'backwards' }));
}

/** Fade out (and optionally drift up). Leaves elements at opacity 0. */
export function fadeOut(targets: Targets, opts: { duration?: number; distance?: number } = {}): Promise<void> {
  const els = list(targets);
  if (!els.length) return Promise.resolve();
  if (reduced()) {
    els.forEach((el) => ((el as HTMLElement).style.opacity = '0'));
    return Promise.resolve();
  }
  const { duration = 220, distance = -8 } = opts;
  return play(els, (el) => {
    const a = run(el, [{ opacity: 1 }, { opacity: 0, transform: `translateY(${distance}px)` }], { duration, easing: EASE_OUT, fill: 'forwards' });
    if (!a) (el as HTMLElement).style.opacity = '0';
    return a;
  });
}

/** Split an element's text into letters and rise them in one after another (the greeting). */
export function letters(el: HTMLElement | null, opts: { delay?: number; stagger?: number; duration?: number } = {}): Promise<void> {
  if (!el) return Promise.resolve();
  const text = el.textContent ?? '';
  if (reduced() || !text) return Promise.resolve();
  el.setAttribute('aria-label', text);
  el.textContent = '';
  const spans: HTMLElement[] = [];
  for (const word of text.split(/(\s+)/)) {
    if (!word) continue;
    if (/^\s+$/.test(word)) {
      el.appendChild(document.createTextNode(word));
      continue;
    }
    const w = document.createElement('span');
    w.style.display = 'inline-block';
    w.style.whiteSpace = 'nowrap';
    w.setAttribute('aria-hidden', 'true');
    for (const ch of word) {
      const c = document.createElement('span');
      c.textContent = ch;
      c.style.display = 'inline-block';
      w.appendChild(c);
      spans.push(c);
    }
    el.appendChild(w);
  }
  const { delay = 0, stagger = 24, duration = 760 } = opts;
  return play(spans, (c, i) =>
    run(
      c,
      [
        { opacity: 0, transform: 'translateY(0.32em)', filter: 'blur(8px)' },
        { opacity: 1, transform: 'translateY(0)', filter: 'blur(0px)' },
      ],
      { duration, delay: delay + i * stagger, easing: EASE_OUT, fill: 'backwards' },
    ),
  );
}

/** Draw SVG strokes in (path, line, polyline, polygon, circle, ellipse, rect). */
export function draw(root: Element | Element[] | null, opts: { duration?: number; stagger?: number; delay?: number } = {}): Promise<void> {
  if (!root) return Promise.resolve();
  const shapes: SVGGeometryElement[] = [];
  const roots = Array.isArray(root) ? root : [root];
  for (const r of roots) {
    if (typeof SVGGeometryElement !== 'undefined' && r instanceof SVGGeometryElement) shapes.push(r);
    r.querySelectorAll?.('path, line, polyline, polygon, circle, ellipse, rect').forEach((sh) => {
      if (typeof SVGGeometryElement !== 'undefined' && sh instanceof SVGGeometryElement && !sh.hasAttribute('data-nodraw')) shapes.push(sh);
    });
  }
  if (reduced() || !shapes.length) return Promise.resolve();
  const { duration = 900, stagger = 40, delay = 0 } = opts;
  return play(shapes, (shape, i) => {
    const geo = shape as SVGGeometryElement;
    let len = 0;
    try {
      len = geo.getTotalLength();
    } catch {
      len = 0;
    }
    if (!len || !Number.isFinite(len)) return null;
    const style = (shape as SVGElement).style;
    // A non-scaling stroke is dashed in screen pixels, not in the path's own units, so the dash
    // would be the wrong length. Draw it as a normal stroke of the same on-screen width, then
    // hand it back (the same trick as DrawIn in viz/runtime.ts).
    let nonScaling = false;
    try {
      const cs = getComputedStyle(shape);
      if (cs.getPropertyValue('vector-effect').trim() === 'non-scaling-stroke') {
        const m = geo.getScreenCTM();
        const px = m ? Math.hypot(m.a, m.b) : 0;
        const w = parseFloat(cs.strokeWidth) || 1;
        if (px > 0 && Number.isFinite(px)) {
          nonScaling = true;
          style.setProperty('vector-effect', 'none');
          style.setProperty('stroke-width', String(w / px));
        }
      }
    } catch {
      /* draw as is */
    }
    const L = len + 1;
    style.strokeDasharray = `${L} ${L}`;
    const a = run(shape, [{ strokeDashoffset: L }, { strokeDashoffset: 0 }], {
      duration,
      delay: delay + i * stagger,
      easing: EASE_IN_OUT,
      fill: 'backwards',
    });
    const clean = () => {
      style.strokeDasharray = '';
      if (nonScaling) {
        style.removeProperty('vector-effect');
        style.removeProperty('stroke-width');
      }
    };
    if (a) a.finished.then(clean, clean);
    else clean();
    return a;
  });
}

/** Count a number up into el.textContent. */
export function countUp(el: HTMLElement | null, to: number, opts: { from?: number; duration?: number; format?: (n: number) => string; delay?: number } = {}): Promise<void> {
  if (!el) return Promise.resolve();
  const { from = 0, duration = 900, format = (n: number) => String(Math.round(n)), delay = 0 } = opts;
  if (reduced() || !Number.isFinite(to) || !Number.isFinite(from) || from === to) {
    el.textContent = format(to);
    return Promise.resolve();
  }
  let skip: () => void = () => undefined;
  const promise = new Promise<void>((resolve) => {
    let done = false;
    let stop: () => void = () => undefined;
    const finishNow = () => {
      if (done) return;
      done = true;
      el.textContent = format(to);
      resolve();
    };
    skip = () => {
      stop();
      finishNow();
    };
    const state = { v: from };
    el.textContent = format(from);
    try {
      const anim = animate(state, {
        v: to,
        duration,
        delay,
        ease: 'outQuart',
        onUpdate: () => {
          if (!done) el.textContent = format(state.v);
        },
        onComplete: finishNow,
      });
      stop = () => {
        try {
          anim.cancel();
        } catch {
          /* ignore */
        }
      };
    } catch {
      // Fallback: a plain requestAnimationFrame tween.
      if (typeof requestAnimationFrame !== 'function') {
        finishNow();
        return;
      }
      const start = performance.now() + delay;
      let raf = 0;
      const tick = (now: number) => {
        if (done) return;
        const t = Math.max(0, Math.min(1, (now - start) / duration));
        el.textContent = format(from + (to - from) * (1 - Math.pow(1 - t, 4)));
        if (t < 1) raf = requestAnimationFrame(tick);
        else finishNow();
      };
      raf = requestAnimationFrame(tick);
      stop = () => cancelAnimationFrame(raf);
    }
  });
  track([el], () => skip(), promise);
  return promise;
}

/** Spring press feedback on pointer down/up. Call once per element. */
export function press(el: HTMLElement | null): void {
  if (!el) return;
  let down = false;
  el.addEventListener('pointerdown', () => {
    if (reduced()) return;
    down = true;
    run(el, [{ transform: 'scale(1)' }, { transform: 'scale(0.965)' }], { duration: 110, easing: EASE_OUT, fill: 'forwards' });
  });
  const up = () => {
    if (!down) return;
    down = false;
    if (reduced()) return;
    const sp = springEasing();
    run(el, [{ transform: 'scale(0.965)' }, { transform: 'scale(1)' }], { duration: sp.duration, easing: sp.easing, fill: 'forwards' });
  };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointerleave', up);
  el.addEventListener('pointercancel', up);
}

/** A small horizontal nudge for "not quite". Never red, never loud. */
export function nudge(el: HTMLElement | null): void {
  if (!el || reduced()) return;
  run(
    el,
    [{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(-2px)' }, { transform: 'translateX(0)' }],
    { duration: 360, easing: 'ease-out' },
  );
}

/** A soft one-time glow pulse (e.g. a readout that just changed). */
export function pulse(el: HTMLElement | null): void {
  if (!el || reduced()) return;
  run(el, [{ opacity: 1 }, { opacity: 0.35 }, { opacity: 1 }], { duration: 700, easing: 'ease-in-out' });
}

/** Replace a container's content with a glide: old fades/drifts up, new rises in. */
export async function swap(container: HTMLElement, next: Node): Promise<void> {
  const old = Array.from(container.children);
  if (old.length && !reduced()) await fadeOut(old, { duration: 180 });
  container.replaceChildren(next);
  if (next instanceof Element) await rise(next, { distance: 10, duration: 520 });
}

/* ── Shell additions ────────────────────────────────────────────────────── */

/** Screen glide: the outgoing screen fades and drifts up while the incoming one rises in (~250 ms). */
export function glide(outgoing: Element | null, incoming: Element | null, opts: { duration?: number; distance?: number } = {}): Promise<void> {
  if (reduced()) return Promise.resolve();
  const { duration = 260, distance = 12 } = opts;
  const out = outgoing
    ? play([outgoing], (el) =>
        run(el, [{ opacity: 1, transform: 'translateY(0)' }, { opacity: 0, transform: `translateY(${-Math.round(distance * 0.5)}px)` }], {
          duration: Math.round(duration * 0.72),
          easing: EASE_IN,
          fill: 'forwards',
        }),
      )
    : Promise.resolve();
  const inc = incoming
    ? play([incoming], (el) =>
        run(el, [{ opacity: 0, transform: `translateY(${distance}px)` }, { opacity: 1, transform: 'translateY(0)' }], {
          duration,
          delay: Math.round(duration * 0.22),
          easing: EASE_OUT,
          fill: 'backwards',
        }),
      )
    : Promise.resolve();
  return Promise.all([out, inc]).then(() => undefined);
}

export interface RectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** FLIP: animate an element that now sits at `last` so it appears to travel from `first`. */
export function flip(el: Element | null, first: RectLike, last: RectLike, opts: { duration?: number; easing?: string } = {}): Promise<void> {
  if (!el || reduced() || !last.width || !last.height || !first.width || !first.height) return Promise.resolve();
  const { duration = 820, easing = EASE_IN_OUT } = opts;
  const scale = Math.sqrt((first.width * first.height) / (last.width * last.height));
  const dx = first.left + first.width / 2 - (last.left + last.width / 2);
  const dy = first.top + first.height / 2 - (last.top + last.height / 2);
  if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5 && Math.abs(scale - 1) < 0.003) return Promise.resolve();
  return play([el], (target) =>
    run(
      target,
      [
        { transform: `translate(${dx}px, ${dy}px) scale(${scale})`, transformOrigin: '50% 50%' },
        { transform: 'translate(0px, 0px) scale(1)', transformOrigin: '50% 50%' },
      ],
      { duration, easing, fill: 'backwards' },
    ),
  );
}

/** Instrument-style text reveal: characters resolve left to right out of mono glyphs. */
export function decode(el: HTMLElement | null, opts: { text?: string; delay?: number; duration?: number } = {}): Promise<void> {
  if (!el) return Promise.resolve();
  const text = opts.text ?? el.textContent ?? '';
  if (reduced() || !text || typeof requestAnimationFrame !== 'function') {
    el.textContent = text;
    return Promise.resolve();
  }
  const { delay = 0, duration = Math.min(1100, 30 * text.length + 280) } = opts;
  const GLYPHS = 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789+-/:=';
  let seed = 1 + (text.length * 7919) % 2147483646;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const blank = (from: number) => text.slice(from).replace(/\S/g, '\u00a0');
  let skip: () => void = () => undefined;
  const promise = new Promise<void>((resolve) => {
    let done = false;
    let raf = 0;
    let started = -1;
    let lastSwap = 0;
    let scramble = '';
    const finishNow = () => {
      if (done) return;
      done = true;
      cancelAnimationFrame(raf);
      el.textContent = text;
      resolve();
    };
    const frame = (now: number) => {
      if (done) return;
      if (started < 0) started = now + delay;
      const t = (now - started) / duration;
      if (t < 0) {
        raf = requestAnimationFrame(frame);
        return;
      }
      if (t >= 1) {
        finishNow();
        return;
      }
      const shown = Math.floor(t * text.length);
      if (now - lastSwap > 45 || !scramble) {
        lastSwap = now;
        scramble = '';
        for (let i = 0; i < 4; i++) scramble += GLYPHS[Math.floor(rnd() * GLYPHS.length)];
      }
      let out = text.slice(0, shown);
      for (let i = shown, k = 0; i < text.length; i++) {
        const c = text[i];
        if (/\s/.test(c)) out += c;
        else if (k < 3) out += scramble[k++];
        else {
          out += blank(i);
          break;
        }
      }
      el.textContent = out;
      raf = requestAnimationFrame(frame);
    };
    el.textContent = blank(0);
    raf = requestAnimationFrame(frame);
    skip = finishNow;
  });
  track([el], () => skip(), promise);
  return promise;
}

/** An endless, gentle loop (pulsing ring, speaking bars). Returns stop(). No-op under reduced motion. */
export function loop(
  el: Element | null,
  frames: Keyframe[],
  opts: { duration: number; delay?: number; easing?: string; direction?: PlaybackDirection },
): () => void {
  if (!el || reduced()) return () => undefined;
  const a = run(el, frames, { duration: opts.duration, delay: opts.delay ?? 0, easing: opts.easing ?? 'ease-in-out', direction: opts.direction ?? 'normal', iterations: Infinity });
  return () => {
    try {
      a?.cancel();
    } catch {
      /* ignore */
    }
  };
}

/** A soft light that follows the pointer (laptop home). Returns a controller; inert under reduced motion. */
export function pointerLight(el: HTMLElement): { start(): void; stop(): void } {
  let raf = 0;
  let on = false;
  let x = -9999;
  let y = -9999;
  let tx = x;
  let ty = y;
  let seen = false;
  const size = () => el.offsetWidth || 640;
  const render = () => {
    raf = 0;
    if (!on) return;
    x += (tx - x) * 0.16;
    y += (ty - y) * 0.16;
    const half = size() / 2;
    el.style.transform = `translate3d(${(x - half).toFixed(1)}px, ${(y - half).toFixed(1)}px, 0)`;
    if (Math.abs(tx - x) > 0.4 || Math.abs(ty - y) > 0.4) raf = requestAnimationFrame(render);
  };
  const move = (e: PointerEvent) => {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    if (reduced()) {
      el.style.opacity = '0';
      return;
    }
    tx = e.clientX;
    ty = e.clientY;
    if (!seen) {
      seen = true;
      x = tx;
      y = ty;
    }
    el.style.opacity = '1';
    if (!raf && typeof requestAnimationFrame === 'function') raf = requestAnimationFrame(render);
  };
  const leave = () => {
    el.style.opacity = '0';
  };
  return {
    start() {
      if (on || typeof window === 'undefined') return;
      on = true;
      window.addEventListener('pointermove', move, { passive: true });
      document.documentElement.addEventListener('pointerleave', leave);
    },
    stop() {
      if (!on) return;
      on = false;
      seen = false;
      window.removeEventListener('pointermove', move);
      document.documentElement.removeEventListener('pointerleave', leave);
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      el.style.opacity = '0';
    },
  };
}
