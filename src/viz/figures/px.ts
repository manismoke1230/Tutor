/* Pixel-measured figures: drawn in an SVG where 1 unit = 1 CSS px and
 * re-rendered when the width changes, so text stays one size, hatching stays
 * at 45° and strokes stay thin at every width.
 *
 * A Pen draws into a group and tracks the bounding box of everything it draws
 * (text by an estimate of its mono advance). With no parent it only measures,
 * which lets a figure find the largest drawing scale that fits its box before
 * it draws for real (fitScale + renderFitted). */
import { h, s } from '../../ui/dom';
import type { FigureHandle, FigureOptions } from '../index';
import { createLoop, DrawIn, isReduced, nextId, watchSize, type Loop } from '../runtime';
import { arcD, arrowHeadD, num, type FigureSize } from '../svg';

export type Pt = [number, number];
export type Anchor = 'start' | 'middle' | 'end';

export interface PxCtx {
  svg: SVGSVGElement;
  /** Width of the figure in px. */
  w: number;
  size: FigureSize;
  draw: DrawIn;
  /** Label font size in px (matches --fig-fs). */
  fs: number;
  /** The tallest the drawing should get, in px. */
  maxH: number;
}

export interface PxResult {
  height: number;
  /** Per-frame update for figures that move (runs only with motion allowed). */
  tick?: (dt: number) => void;
}

export function fontSize(size: FigureSize): number {
  return size === 'small' ? 11 : size === 'hero' ? 13 : 12;
}

export function maxHeight(size: FigureSize): number {
  return size === 'small' ? 210 : size === 'hero' ? 480 : 340;
}

/** Estimated width of mono text (advance 0.6em + 0.04em letter-spacing). */
export function textW(str: string, fs: number): number {
  return Array.from(str).length * fs * 0.64;
}

/** A finite number, or the fallback. */
export function fin(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

/** Plain text from any spec value (labels may arrive as anything). */
export function str(v: unknown): string {
  if (typeof v === 'string') return v.replace(/\s+/g, ' ').trim();
  if (typeof v === 'number' && Number.isFinite(v)) return fmtN(v);
  return '';
}

/** A number for a label: up to `dec` decimals, trailing zeros dropped, true minus sign. */
export function fmtN(v: number, dec = 3): string {
  if (!Number.isFinite(v)) return '';
  const r = Math.round(v * 10 ** dec) / 10 ** dec;
  let t = Number.isInteger(r) ? String(r) : r.toFixed(dec).replace(/0+$/, '').replace(/\.$/, '');
  if (t === '-0') t = '0';
  return t.replace(/^-/, '−');
}

/** Shorten a label to fit `maxW` px, with an ellipsis. */
export function fitText(text: string, maxW: number, fs: number): string {
  const chars = Array.from(text);
  const max = Math.max(1, Math.floor(maxW / (fs * 0.64)));
  if (chars.length <= max) return text;
  return `${chars.slice(0, Math.max(1, max - 1)).join('').trimEnd()}…`;
}

/** Break text into lines of at most `maxChars` (on spaces where possible), at most `maxLines`. */
export function wrapText(text: string, maxChars: number, maxLines = 3): string[] {
  const max = Math.max(3, Math.floor(maxChars));
  const words = text.split(' ').filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const word of words) {
    let wd = word;
    while (Array.from(wd).length > max) {
      if (cur) {
        lines.push(cur);
        cur = '';
      }
      const chars = Array.from(wd);
      lines.push(chars.slice(0, max).join(''));
      wd = chars.slice(max).join('');
    }
    if (!wd) continue;
    const next = cur ? `${cur} ${wd}` : wd;
    if (Array.from(next).length <= max) cur = next;
    else {
      lines.push(cur);
      cur = wd;
    }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = fitText(`${kept[maxLines - 1]} ${lines.slice(maxLines).join(' ')}`, max * 0.64, 1);
    return kept;
  }
  return lines.length ? lines : [''];
}

export function polyD(pts: Pt[], close = false): string {
  if (!pts.length) return '';
  return pts.map((p, i) => `${i ? 'L' : 'M'}${num(p[0])} ${num(p[1])}`).join('') + (close ? 'Z' : '');
}

/* ──────────────────────────────────────────────────────────────────────────
 * Pen
 * ────────────────────────────────────────────────────────────────────────── */

export class Pen {
  x0 = Infinity;
  y0 = Infinity;
  x1 = -Infinity;
  y1 = -Infinity;

  constructor(
    readonly fs: number,
    readonly parent: SVGElement | null,
  ) {}

  get live(): boolean {
    return this.parent !== null;
  }

  get w(): number {
    return this.x1 > this.x0 ? this.x1 - this.x0 : 0;
  }

  get h(): number {
    return this.y1 > this.y0 ? this.y1 - this.y0 : 0;
  }

  extend(x: number, y: number): void {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (x < this.x0) this.x0 = x;
    if (x > this.x1) this.x1 = x;
    if (y < this.y0) this.y0 = y;
    if (y > this.y1) this.y1 = y;
  }

  private put<T extends SVGElement>(el: T, into?: Element | null): T {
    (into ?? this.parent)?.append(el);
    return el;
  }

  g(cls?: string, into?: Element | null): SVGGElement | null {
    if (!this.parent) return null;
    return this.put(s('g', { class: cls }), into);
  }

  path(d: string, pts: Pt[], cls: string, into?: Element | null): SVGPathElement | null {
    for (const p of pts) this.extend(p[0], p[1]);
    if (!this.parent || !d) return null;
    return this.put(s('path', { d, class: cls }), into);
  }

  poly(pts: Pt[], cls: string, close = false, into?: Element | null): SVGPathElement | null {
    return this.path(polyD(pts, close), pts, cls, into);
  }

  seg(a: Pt, b: Pt, cls: string, into?: Element | null): SVGLineElement | null {
    this.extend(a[0], a[1]);
    this.extend(b[0], b[1]);
    if (!this.parent) return null;
    return this.put(s('line', { x1: num(a[0]), y1: num(a[1]), x2: num(b[0]), y2: num(b[1]), class: cls }), into);
  }

  circ(c: Pt, r: number, cls: string, into?: Element | null): SVGCircleElement | null {
    const rr = Math.max(0, r);
    this.extend(c[0] - rr, c[1] - rr);
    this.extend(c[0] + rr, c[1] + rr);
    if (!this.parent) return null;
    return this.put(s('circle', { cx: num(c[0]), cy: num(c[1]), r: num(rr), class: cls }), into);
  }

  rect(x: number, y: number, w: number, hh: number, cls: string, into?: Element | null): SVGRectElement | null {
    this.extend(x, y);
    this.extend(x + w, y + hh);
    if (!this.parent) return null;
    return this.put(s('rect', { x: num(x), y: num(y), width: num(Math.max(0, w)), height: num(Math.max(0, hh)), class: cls }), into);
  }

  /** Arc around c from a0 to a1 (radians, screen frame: increasing = clockwise). */
  arc(c: Pt, r: number, a0: number, a1: number, cls: string, into?: Element | null): SVGPathElement | null {
    const pts: Pt[] = [];
    for (let i = 0; i <= 8; i++) {
      const a = a0 + ((a1 - a0) * i) / 8;
      pts.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]);
    }
    if (!(r > 0) || Math.abs(a1 - a0) < 1e-4) return null;
    return this.path(arcD(c[0], c[1], r, a0, a1), pts, cls, into);
  }

  /** Filled arrowhead with its tip at `tip`, pointing along `angle`. */
  head(tip: Pt, angle: number, len: number, hw: number, cls = 'fig-fill fig-fill--1', into?: Element | null): SVGPathElement | null {
    this.extend(tip[0], tip[1]);
    this.extend(tip[0] - len * Math.cos(angle), tip[1] - len * Math.sin(angle));
    if (!this.parent) return null;
    return this.put(s('path', { d: arrowHeadD(tip[0], tip[1], angle, len, hw), class: cls }), into);
  }

  /** One line of text; (x, y) is the baseline point. */
  text(x: number, y: number, t: string, cls: string, anchor: Anchor = 'start', size = this.fs, into?: Element | null): SVGTextElement | null {
    if (!t) return null;
    const tw = textW(t, size);
    const left = anchor === 'start' ? x : anchor === 'end' ? x - tw : x - tw / 2;
    this.extend(left, y - size * 0.8);
    this.extend(left + tw, y + size * 0.25);
    if (!this.parent) return null;
    const el = s('text', { x: num(x), y: num(y), class: cls, 'text-anchor': anchor });
    el.textContent = t;
    return this.put(el, into);
  }

  /** Several lines centred on (x, yMid) vertically. Returns a group holding them. */
  lines(x: number, yMid: number, ls: string[], cls: string, anchor: Anchor = 'middle', size = this.fs, gap = 1.35): SVGGElement | null {
    const lh = size * gap;
    const top = yMid - ((ls.length - 1) * lh) / 2 + size * 0.35;
    const g = this.g();
    ls.forEach((l, i) => this.text(x, top + i * lh, l, cls, anchor, size, g));
    return g;
  }

  /** 45° hatching clipped to the closed outline `clip`, plus a faint fill under it. */
  hatch(clip: Pt[], spacing: number, cls = 'fig-ln fig-ln--3', withFill = true, into?: Element | null): SVGGElement | null {
    if (clip.length < 3) return null;
    for (const p of clip) this.extend(p[0], p[1]);
    if (!this.parent) return null;
    const xs = clip.map((p) => p[0]);
    const ys = clip.map((p) => p[1]);
    const bx0 = Math.min(...xs);
    const bx1 = Math.max(...xs);
    const by0 = Math.min(...ys);
    const by1 = Math.max(...ys);
    const bh = by1 - by0;
    if (!(bx1 - bx0 > 0.5) || !(bh > 0.5)) return null;
    const id = nextId('fig-clip');
    const d = polyD(clip, true);
    const out = this.put(s('g', { class: 'fig-hatch-wrap' }), into);
    out.append(s('defs', null, s('clipPath', { id }, s('path', { d }))));
    if (withFill) out.append(s('path', { d, class: 'fig-area' }));
    const lines = s('g', { class: 'fig-hatch', 'clip-path': `url(#${id})` });
    const sp = Math.max(3, spacing);
    for (let x = bx0 - bh; x < bx1 + sp; x += sp) {
      lines.append(s('line', { x1: num(x), y1: num(by1), x2: num(x + bh), y2: num(by0), class: cls }));
    }
    out.append(lines);
    return out;
  }
}

/** Largest scale k in [kMin, kMax] whose drawing fits maxW × maxH (kMin if nothing fits). */
export function fitScale(build: (pen: Pen, k: number) => void, fs: number, maxW: number, maxH: number, kMax: number, kMin = 0.01): number {
  const fits = (k: number) => {
    const p = new Pen(fs, null);
    build(p, k);
    return p.w <= maxW + 0.5 && p.h <= maxH + 0.5;
  };
  if (!(kMax > kMin)) return Math.max(kMin, 0);
  if (fits(kMax)) return kMax;
  let lo = kMin;
  let hi = kMax;
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** Draw `build` at scale k, centred across the figure. Returns the height used. */
export function renderFitted(c: PxCtx, build: (pen: Pen, k: number) => void, k: number, pad = 2): number {
  const probe = new Pen(c.fs, null);
  build(probe, k);
  const g = s('g', { class: 'fig-scene' });
  c.svg.append(g);
  const pen = new Pen(c.fs, g);
  build(pen, k);
  if (!(probe.w > 0) && !(probe.h > 0)) return 8;
  const tx = (c.w - probe.w) / 2 - probe.x0;
  const ty = pad - probe.y0;
  g.setAttribute('transform', `translate(${num(tx)} ${num(ty)})`);
  return probe.h + pad * 2;
}

/** Fit then draw: the usual path for a scalable drawing with fixed-size labels. */
export function drawScaled(c: PxCtx, build: (pen: Pen, k: number) => void, kMax: number, kMin = 0.01, maxW = c.w - 2): number {
  const k = fitScale(build, c.fs, maxW, c.maxH, kMax, kMin);
  return renderFitted(c, build, k);
}

/* ──────────────────────────────────────────────────────────────────────────
 * Mount: measure, render, re-render on resize, draw in once, optional loop.
 * ────────────────────────────────────────────────────────────────────────── */

export function mountMeasured(
  container: HTMLElement,
  kind: string,
  opts: FigureOptions,
  label: string,
  render: (c: PxCtx) => number | PxResult,
): FigureHandle {
  const size = opts.size ?? 'inline';
  const rm = isReduced(opts.reducedMotion);
  const svg = s('svg', { class: 'fig-svg-px', 'aria-hidden': 'true', focusable: 'false' });
  const root = h('div', { class: `fig fig--${kind} fig--${size}`, role: 'img', 'aria-label': label }, svg);
  const draw = new DrawIn(svg);
  let width = 0;
  let tick: ((dt: number) => void) | undefined;
  const build = (w: number) => {
    width = w;
    draw.clear();
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    let out: number | PxResult = 0;
    try {
      out = render({ svg, w, size, draw, fs: fontSize(size), maxH: maxHeight(size) });
    } catch {
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      out = 1;
    }
    const raw = typeof out === 'number' ? out : out.height;
    const H = Math.max(1, Math.ceil(Number.isFinite(raw) ? raw : 1));
    tick = typeof out === 'number' ? undefined : out.tick;
    svg.setAttribute('viewBox', `0 0 ${num(w)} ${H}`);
    svg.setAttribute('width', num(w));
    svg.setAttribute('height', String(H));
  };
  container.append(root);
  const measured = root.getBoundingClientRect?.().width ?? 0;
  build(measured > 40 ? Math.floor(measured) : size === 'small' ? 320 : 560);
  const drawIn = opts.drawIn !== false && !rm;
  if (drawIn) void draw.play();
  let loop: Loop | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  if (tick && !rm) {
    loop = createLoop(root, (dt) => tick?.(dt));
    timer = setTimeout(() => loop?.start(), drawIn ? Math.min(1600, draw.total) : 0);
  }
  const unwatch = watchSize(root, (w) => {
    const next = Math.floor(w);
    if (next > 40 && Math.abs(next - width) >= 1) build(next);
  });
  return {
    el: root,
    replay() {
      if (!isReduced(opts.reducedMotion)) void draw.play();
    },
    destroy() {
      if (timer) clearTimeout(timer);
      loop?.destroy();
      unwatch();
      draw.cancel();
      root.remove();
    },
  };
}
