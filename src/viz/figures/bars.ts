/* ratio-bars and split-bar. Drawn in a pixel-measured SVG (1 unit = 1 px,
 * re-rendered when the width changes) so text stays a fixed size and hatching
 * stays at 45° at every width. */
import { h, s } from '../../ui/dom';
import type { FigureHandle, FigureOptions } from '../index';
import { DrawIn, isReduced, nextId, watchSize } from '../runtime';
import { arrowHeadD, group, line, num, path, rect, type FigureSize } from '../svg';
import { fmtNumber } from './gears';

interface Ctx {
  svg: SVGSVGElement;
  w: number;
  size: FigureSize;
  draw: DrawIn;
  fs: number;
}

function fontSize(size: FigureSize): number {
  return size === 'small' ? 11 : size === 'hero' ? 13 : 12;
}

function text(x: number, y: number, str: string, cls: string, anchor: 'start' | 'middle' | 'end' = 'start'): SVGTextElement {
  const t = s('text', { x: num(x), y: num(y), class: cls, 'text-anchor': anchor });
  t.textContent = str;
  return t;
}

/** Shared shell: measure, render, re-render on resize, draw in once. */
function mountMeasured(
  container: HTMLElement,
  kind: string,
  opts: FigureOptions,
  label: string,
  render: (c: Ctx) => number,
): FigureHandle {
  const size = opts.size ?? 'inline';
  const rm = isReduced(opts.reducedMotion);
  const svg = s('svg', { class: 'fig-svg-px', 'aria-hidden': 'true', focusable: 'false' });
  const root = h('div', { class: `fig fig--${kind} fig--${size}`, role: 'img', 'aria-label': label }, svg);
  const draw = new DrawIn(svg);
  let width = 0;
  const build = (w: number) => {
    width = w;
    draw.clear();
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    const H = Math.ceil(render({ svg, w, size, draw, fs: fontSize(size) }));
    svg.setAttribute('viewBox', `0 0 ${num(w)} ${H}`);
    svg.setAttribute('width', num(w));
    svg.setAttribute('height', String(H));
  };
  container.append(root);
  const measured = root.getBoundingClientRect?.().width ?? 0;
  build(measured > 40 ? Math.floor(measured) : size === 'small' ? 320 : 560);
  if (opts.drawIn !== false && !rm) void draw.play();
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
      unwatch();
      draw.cancel();
      root.remove();
    },
  };
}

/* ──────────────────────────────────────────────────────────────────────────
 * ratio-bars: two bars with lengths ∝ a and b on one scale, unit ticks ≤ 60.
 * ────────────────────────────────────────────────────────────────────────── */

export function mountRatioBars(
  container: HTMLElement,
  spec: { a: number; b: number; labelA: string; labelB: string },
  opts: FigureOptions,
): FigureHandle {
  const a = Number.isFinite(spec.a) && spec.a > 0 ? spec.a : 0;
  const b = Number.isFinite(spec.b) && spec.b > 0 ? spec.b : 0;
  const label = `Two bars on one scale: ${spec.labelA}, ${fmtNumber(a)}, and ${spec.labelB}, ${fmtNumber(b)}.`;
  return mountMeasured(container, 'ratio-bars', opts, label, ({ svg, w, size, draw, fs }) => {
    const bh = size === 'small' ? 12 : size === 'hero' ? 20 : 16;
    const maxV = Math.max(a, b, 1e-9);
    const digits = Math.max(fmtNumber(a).length, fmtNumber(b).length);
    const gutter = digits * 0.62 * (fs + 1) + 16;
    const x0 = 0.75;
    const trackW = Math.max(40, w - gutter - x0 - 1);
    const unit = trackW / maxV;
    const whole = Number.isInteger(a) && Number.isInteger(b);
    const tickEvery = !whole || maxV > 60 ? 0 : unit >= 3.5 ? 1 : unit * 5 >= 8 ? 5 : 0;
    const rowH = fs + 8 + bh;
    const gap = size === 'small' ? 14 : 20;
    const top = 2;
    const rows = [
      { v: a, label: spec.labelA },
      { v: b, label: spec.labelB },
    ];
    const datum = line(x0, top + fs + 3, x0, top + 2 * rowH + gap + 4, 'fig-ln fig-ln--3');
    svg.append(datum);
    draw.fade(datum, 0, 360);
    rows.forEach((row, i) => {
      const y = top + i * (rowH + gap);
      const barTop = y + fs + 8;
      const len = row.v * unit;
      const g = group('fig-bar');
      const lab = text(x0 + 8, y + fs, row.label, 'fig-text fig-text--label');
      const upper = path(`M${num(x0)} ${num(barTop + bh / 2)}V${num(barTop)}H${num(x0 + len)}V${num(barTop + bh / 2)}`, 'fig-ln fig-ln--1');
      const lower = path(`M${num(x0)} ${num(barTop + bh / 2)}V${num(barTop + bh)}H${num(x0 + len)}V${num(barTop + bh / 2)}`, 'fig-ln fig-ln--1');
      g.append(lab, upper, lower);
      const ticks = group('fig-ticks');
      if (tickEvery > 0) {
        for (let k = tickEvery; k < row.v; k += tickEvery) {
          const x = x0 + k * unit;
          const major = tickEvery === 1 && k % 5 === 0;
          ticks.append(line(x, barTop + (major ? 0 : bh * 0.35), x, barTop + bh, major ? 'fig-ln fig-ln--3' : 'fig-ln fig-ln--4'));
        }
      }
      g.append(ticks);
      const val = text(x0 + len + 10, barTop + bh / 2 + fs * 0.36, fmtNumber(row.v), 'fig-text fig-text--value');
      g.append(val);
      svg.append(g);
      const d0 = 120 + i * 140;
      const dur = 360 + 520 * (row.v / maxV);
      draw.fade(lab, d0 - 80, 380, 0);
      draw.stroke(upper, d0, dur).stroke(lower, d0, dur);
      Array.from(ticks.children).forEach((t, k, all) => draw.fade(t, d0 + dur * ((k + 1) / (all.length + 1)) * 0.9, 220));
      draw.fade(val, d0 + dur - 60, 320, 3);
    });
    return top + 2 * rowH + gap + 6;
  });
}

/* ──────────────────────────────────────────────────────────────────────────
 * split-bar: a total split into equal parts, `take` of them hatched.
 * Only the total is labelled (no per-part values: that's the question).
 * ────────────────────────────────────────────────────────────────────────── */

export function mountSplitBar(
  container: HTMLElement,
  spec: { total: number; parts: number; take: number; unit?: string },
  opts: FigureOptions,
): FigureHandle {
  const parts = Math.max(1, Math.min(120, Math.round(Number.isFinite(spec.parts) ? spec.parts : 1)));
  const take = Math.max(0, Math.min(parts, Math.round(Number.isFinite(spec.take) ? spec.take : 0)));
  const totalText = `${fmtNumber(spec.total)}${spec.unit ? ` ${spec.unit}` : ''}`;
  const label = `A bar for ${totalText}, split into ${parts} equal parts, with ${take} of them marked.`;
  return mountMeasured(container, 'split-bar', opts, label, ({ svg, w, size, draw, fs }) => {
    const bh = size === 'small' ? 22 : size === 'hero' ? 38 : 30;
    const x0 = 0.75;
    const x1 = w - 0.75;
    const top = 2;
    const yDim = top + fs + 9;
    const barTop = yDim + 12;
    const seg = (x1 - x0) / parts;

    // Dimension: extension lines, dimension line with arrowheads, the total above.
    const dim = group('fig-dim');
    const ext0 = line(x0, barTop - 3, x0, yDim - 5, 'fig-ln fig-ln--3');
    const ext1 = line(x1, barTop - 3, x1, yDim - 5, 'fig-ln fig-ln--3');
    const mid = (x0 + x1) / 2;
    // Two halves drawn out from the middle; butt caps so they meet without a bright overlap.
    const dimL = path(`M${num(mid)} ${num(yDim)}H${num(x0 + 2)}`, 'fig-ln fig-ln--3 fig-butt');
    const dimR = path(`M${num(mid)} ${num(yDim)}H${num(x1 - 2)}`, 'fig-ln fig-ln--3 fig-butt');
    const ah = 7;
    const headL = path(arrowHeadD(x0 + 0.5, yDim, Math.PI, ah, 2.2), 'fig-fill fig-fill--3');
    const headR = path(arrowHeadD(x1 - 0.5, yDim, 0, ah, 2.2), 'fig-fill fig-fill--3');
    const total = text(mid, yDim - 7, totalText, 'fig-text fig-text--value', 'middle');
    dim.append(ext0, ext1, dimL, dimR, headL, headR, total);
    svg.append(dim);

    // Taken parts: faint fill + 45° hatching, clipped to the run of segments.
    const takenW = take * seg;
    const taken = group('fig-taken');
    if (take > 0) {
      const id = nextId('fig-take');
      const clip = s('clipPath', { id }, rect(x0, barTop, takenW, bh, ''));
      svg.append(s('defs', null, clip));
      taken.append(rect(x0, barTop, takenW, bh, 'fig-area'));
      const hatch = group('fig-hatch');
      hatch.setAttribute('clip-path', `url(#${id})`);
      const sp = size === 'small' ? 5 : 6;
      for (let x = x0 - bh; x < x0 + takenW + bh; x += sp) hatch.append(line(x, barTop + bh, x + bh, barTop, 'fig-ln fig-ln--3'));
      taken.append(hatch);
    }
    svg.append(taken);

    // Bar outline (drawn from the left as two halves) and part dividers.
    const upper = path(`M${num(x0)} ${num(barTop + bh / 2)}V${num(barTop)}H${num(x1)}V${num(barTop + bh / 2)}`, 'fig-ln fig-ln--1');
    const lower = path(`M${num(x0)} ${num(barTop + bh / 2)}V${num(barTop + bh)}H${num(x1)}V${num(barTop + bh / 2)}`, 'fig-ln fig-ln--1');
    const dividers = group('fig-dividers');
    for (let k = 1; k < parts; k++) {
      const x = x0 + k * seg;
      dividers.append(line(x, barTop, x, barTop + bh, k === take ? 'fig-ln fig-ln--1' : 'fig-ln fig-ln--2'));
    }
    // Bracket under the marked run.
    let bracket: SVGPathElement | null = null;
    if (take > 0 && take < parts) {
      const by = barTop + bh + 7;
      bracket = path(`M${num(x0)} ${num(by - 4)}V${num(by)}H${num(x0 + takenW)}V${num(by - 4)}`, 'fig-ln fig-ln--2');
    }
    svg.append(upper, lower, dividers);
    if (bracket) svg.append(bracket);

    draw.fade(total, 0, 420, 3).stroke(ext0, 60, 300).stroke(ext1, 60, 300);
    draw.stroke(dimL, 160, 520).stroke(dimR, 160, 520).fade(headL, 600, 200).fade(headR, 600, 200);
    draw.stroke(upper, 220, 760).stroke(lower, 220, 760);
    Array.from(dividers.children).forEach((d, k) => draw.fade(d, 260 + ((k + 1) / parts) * 640, 240));
    draw.fade(taken, 760, 420);
    draw.stroke(bracket, 880, 360);
    return barTop + bh + (bracket ? 12 : 4);
  });
}
