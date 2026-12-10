/* SVG + frame helpers for figures. Every figure is a black/white line drawing:
 * strokes come from .fig-* classes in figures.css (never inline colours). */
import { h, s } from '../ui/dom';

export type FigureSize = 'hero' | 'inline' | 'small';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Compact number for SVG attributes. */
export function num(v: number, p = 2): string {
  if (!Number.isFinite(v)) return '0';
  const t = v.toFixed(p);
  const out = t.includes('.') ? t.replace(/0+$/, '').replace(/\.$/, '') : t;
  return out === '-0' ? '0' : out;
}

export function svgRoot(vb: Box, cls = 'fig-svg'): SVGSVGElement {
  return s('svg', {
    class: cls,
    viewBox: `${num(vb.x)} ${num(vb.y)} ${num(vb.w)} ${num(vb.h)}`,
    preserveAspectRatio: 'xMidYMid meet',
    'aria-hidden': 'true',
    focusable: 'false',
  });
}

export const group = (cls?: string, transform?: string): SVGGElement => s('g', { class: cls, transform });

export const line = (x1: number, y1: number, x2: number, y2: number, cls: string): SVGLineElement =>
  s('line', { x1: num(x1), y1: num(y1), x2: num(x2), y2: num(y2), class: cls });

export const circle = (cx: number, cy: number, r: number, cls: string): SVGCircleElement =>
  s('circle', { cx: num(cx), cy: num(cy), r: num(Math.max(0, r)), class: cls });

export const path = (d: string, cls: string): SVGPathElement => s('path', { d, class: cls });

export const rect = (x: number, y: number, w: number, hh: number, cls: string): SVGRectElement =>
  s('rect', { x: num(x), y: num(y), width: num(Math.max(0, w)), height: num(Math.max(0, hh)), class: cls });

/** Arc path from angle a0 to a1 (radians; SVG frame, increasing = clockwise on screen). */
export function arcD(cx: number, cy: number, r: number, a0: number, a1: number): string {
  const span = a1 - a0;
  if (Math.abs(span) >= Math.PI * 2 - 1e-6) {
    // full circle as two halves
    const am = a0 + span / 2;
    return `${arcD(cx, cy, r, a0, am)}${arcD(cx, cy, r, am, a1).replace(/^M[^A]+/, '')}`;
  }
  const x0 = cx + r * Math.cos(a0);
  const y0 = cy + r * Math.sin(a0);
  const x1 = cx + r * Math.cos(a1);
  const y1 = cy + r * Math.sin(a1);
  const large = Math.abs(span) > Math.PI ? 1 : 0;
  const sweep = span > 0 ? 1 : 0;
  return `M${num(x0)} ${num(y0)}A${num(r)} ${num(r)} 0 ${large} ${sweep} ${num(x1)} ${num(y1)}`;
}

/** Filled, slender arrowhead with its tip at (x, y), pointing along `angle`. */
export function arrowHeadD(x: number, y: number, angle: number, len: number, halfWidth: number): string {
  const bx = x - len * Math.cos(angle);
  const by = y - len * Math.sin(angle);
  const nx = -Math.sin(angle) * halfWidth;
  const ny = Math.cos(angle) * halfWidth;
  return `M${num(x)} ${num(y)}L${num(bx + nx)} ${num(by + ny)}L${num(bx - nx)} ${num(by - ny)}Z`;
}

/* ──────────────────────────────────────────────────────────────────────────
 * Frame: .fig > .fig-plate > (.fig-stage > svg) + .fig-legend
 * The plate keeps the drawing's aspect ratio so % positions in the legend
 * line up with the drawing at every width; text never scales with it.
 * ────────────────────────────────────────────────────────────────────────── */

/**
 * Keep legend callouts from colliding. Measures the laid-out labels: two that
 * touch split to either side of their centre lines; in a crowded row of three
 * or more, every other label drops to a second row. No-op when not laid out.
 */
export function declutter(legend: HTMLElement | null): void {
  if (!legend) return;
  const items = Array.from(legend.querySelectorAll<HTMLElement>('.fig-callout'));
  items.forEach((el) => {
    el.classList.remove('fig-callout--start', 'fig-callout--end');
    el.classList.add('fig-callout--center');
    el.removeAttribute('data-drop');
  });
  legend.removeAttribute('data-stagger');
  if (items.length < 2) return;
  const rects = items.map((el) => el.getBoundingClientRect());
  if (!rects.every((r) => r.width > 0)) return;
  const gap = 10;
  let crowded = false;
  for (let i = 0; i + 1 < rects.length; i++) if (rects[i].right + gap > rects[i + 1].left) crowded = true;
  if (!crowded) return;
  if (items.length === 2) {
    items[0].classList.replace('fig-callout--center', 'fig-callout--end');
    items[1].classList.replace('fig-callout--center', 'fig-callout--start');
    return;
  }
  legend.setAttribute('data-stagger', '');
  items.forEach((el, i) => {
    if (i % 2 === 1) el.setAttribute('data-drop', '');
  });
}

export interface Frame {
  root: HTMLElement;
  plate: HTMLElement;
  stage: HTMLElement;
  svg: SVGSVGElement;
  vb: Box;
  legend: HTMLElement | null;
  /** Add a legend callout under x (user units). Lines are [text, class][]. */
  callout(x: number, lines: { text: string; cls: string }[], align?: 'center' | 'start' | 'end'): HTMLElement;
}

export function frame(kind: string, size: FigureSize, vb: Box, label: string, withLegend: boolean): Frame {
  const svg = svgRoot(vb);
  const stage = h('div', { class: 'fig-stage' }, svg);
  const legend = withLegend ? h('div', { class: 'fig-legend', 'aria-hidden': 'true' }) : null;
  const plate = h('div', { class: 'fig-plate', style: { '--fig-ar': num(vb.w / vb.h, 4) } }, stage, legend);
  const root = h('div', { class: `fig fig--${kind} fig--${size}`, role: 'img', 'aria-label': label }, plate);
  let maxLines = 0;
  return {
    root,
    plate,
    stage,
    svg,
    vb,
    legend,
    callout(x, lines, align = 'center') {
      const pct = ((x - vb.x) / vb.w) * 100;
      const el = h(
        'div',
        { class: `fig-callout fig-callout--${align}`, style: { left: `${num(pct, 3)}%` } },
        lines.map((l) => h('span', { class: l.cls }, l.text)),
      );
      legend?.append(el);
      maxLines = Math.max(maxLines, lines.length);
      legend?.style.setProperty('--fig-legend-lines', String(maxLines));
      return el;
    },
  };
}
