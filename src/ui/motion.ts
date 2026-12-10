/* ════════════════════════════════════════════════════════════════════════════
 * Motion primitives. The ONLY place views animate from.
 *
 * Contract (stable API): every function respects reduced motion (resolves
 * immediately with the end state applied) and never throws.
 *
 * This baseline uses the Web Animations API. The shell owner may re-implement
 * internals with Anime.js (animejs 4.5.0) for richer choreography, keeping
 * these exact signatures.
 * ════════════════════════════════════════════════════════════════════════════ */

export type Targets = Element | Element[] | NodeListOf<Element> | null | undefined;

const EASE_OUT = 'cubic-bezier(0.16, 1, 0.3, 1)';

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

function finished(anims: Animation[]): Promise<void> {
  return Promise.all(anims.map((a) => a.finished.catch(() => undefined))).then(() => undefined);
}

/** Fade + rise into place. Elements should start visible in markup; this animates from offset. */
export function rise(targets: Targets, opts: { delay?: number; stagger?: number; distance?: number; duration?: number } = {}): Promise<void> {
  const els = list(targets);
  if (reduced() || !els.length) return Promise.resolve();
  const { delay = 0, stagger = 50, distance = 14, duration = 620 } = opts;
  return finished(
    els.map((el, i) =>
      el.animate(
        [
          { opacity: 0, transform: `translateY(${distance}px)` },
          { opacity: 1, transform: 'translateY(0)' },
        ],
        { duration, delay: delay + i * stagger, easing: EASE_OUT, fill: 'backwards' },
      ),
    ),
  );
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
  return finished(
    els.map((el) =>
      el.animate([{ opacity: 1 }, { opacity: 0, transform: `translateY(${distance}px)` }], { duration, easing: EASE_OUT, fill: 'forwards' }),
    ),
  );
}

/** Split an element's text into letters and rise them in one after another (the greeting). */
export function letters(el: HTMLElement | null, opts: { delay?: number; stagger?: number } = {}): Promise<void> {
  if (!el) return Promise.resolve();
  const text = el.textContent ?? '';
  if (reduced() || !text) return Promise.resolve();
  el.setAttribute('aria-label', text);
  el.textContent = '';
  const spans: HTMLElement[] = [];
  for (const word of text.split(/(\s+)/)) {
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
  const { delay = 0, stagger = 24 } = opts;
  return finished(
    spans.map((c, i) =>
      c.animate(
        [
          { opacity: 0, transform: 'translateY(0.35em)', filter: 'blur(6px)' },
          { opacity: 1, transform: 'translateY(0)', filter: 'blur(0)' },
        ],
        { duration: 700, delay: delay + i * stagger, easing: EASE_OUT, fill: 'backwards' },
      ),
    ),
  );
}

/** Draw SVG strokes in (path, line, polyline, polygon, circle, ellipse, rect). */
export function draw(root: Element | Element[] | null, opts: { duration?: number; stagger?: number; delay?: number } = {}): Promise<void> {
  if (!root) return Promise.resolve();
  const shapes: SVGGeometryElement[] = [];
  const roots = Array.isArray(root) ? root : [root];
  for (const r of roots) {
    if (r instanceof SVGGeometryElement) shapes.push(r);
    r.querySelectorAll?.('path, line, polyline, polygon, circle, ellipse, rect').forEach((s) => {
      if (s instanceof SVGGeometryElement && !s.hasAttribute('data-nodraw')) shapes.push(s);
    });
  }
  if (reduced() || !shapes.length) return Promise.resolve();
  const { duration = 900, stagger = 40, delay = 0 } = opts;
  const anims: Animation[] = [];
  shapes.forEach((shape, i) => {
    let len = 0;
    try {
      len = shape.getTotalLength();
    } catch {
      len = 0;
    }
    if (!len || !Number.isFinite(len)) return;
    const el = shape as unknown as HTMLElement;
    el.style.strokeDasharray = `${len}`;
    const a = shape.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], {
      duration,
      delay: delay + i * stagger,
      easing: 'cubic-bezier(0.65, 0, 0.35, 1)',
      fill: 'backwards',
    });
    a.finished
      .then(() => {
        el.style.strokeDasharray = '';
      })
      .catch(() => undefined);
    anims.push(a);
  });
  return finished(anims);
}

/** Count a number up into el.textContent. */
export function countUp(el: HTMLElement | null, to: number, opts: { from?: number; duration?: number; format?: (n: number) => string } = {}): Promise<void> {
  if (!el) return Promise.resolve();
  const { from = 0, duration = 900, format = (n: number) => String(Math.round(n)) } = opts;
  if (reduced()) {
    el.textContent = format(to);
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 4);
      el.textContent = format(from + (to - from) * eased);
      if (t < 1) requestAnimationFrame(tick);
      else resolve();
    };
    requestAnimationFrame(tick);
  });
}

/** Spring press feedback on pointer down/up. Call once per element. */
export function press(el: HTMLElement | null): void {
  if (!el) return;
  el.addEventListener('pointerdown', () => {
    if (reduced()) return;
    el.animate([{ transform: 'scale(1)' }, { transform: 'scale(0.965)' }], { duration: 120, easing: EASE_OUT, fill: 'forwards' });
  });
  const up = () => {
    if (reduced()) return;
    el.animate([{ transform: 'scale(0.965)' }, { transform: 'scale(1)' }], { duration: 420, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)', fill: 'forwards' });
  };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointerleave', up);
  el.addEventListener('pointercancel', up);
}

/** A small horizontal nudge for "not quite". Never red, never loud. */
export function nudge(el: HTMLElement | null): void {
  if (!el || reduced()) return;
  el.animate(
    [{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(-2px)' }, { transform: 'translateX(0)' }],
    { duration: 360, easing: 'ease-out' },
  );
}

/** A soft one-time glow pulse (e.g. a readout that just changed). */
export function pulse(el: HTMLElement | null): void {
  if (!el || reduced()) return;
  el.animate([{ opacity: 1 }, { opacity: 0.35 }, { opacity: 1 }], { duration: 700, easing: 'ease-in-out' });
}

/** Replace a container's content with a glide: old fades/drifts up, new rises in. */
export async function swap(container: HTMLElement, next: Node): Promise<void> {
  const old = Array.from(container.children);
  if (old.length && !reduced()) await fadeOut(old, { duration: 180 });
  container.replaceChildren(next);
  if (next instanceof Element) await rise(next, { distance: 10, duration: 520 });
}
