/* coord-plane: a light grid, axes with arrowheads, every PlotSpec, points and
 * an optional rise/run slope triangle. Plots are clipped to the plane in data
 * space, so no attribute ever holds a huge or non-finite number. Nothing is
 * computed into a label: equations, slopes and coordinates appear only when
 * the spec writes them as labels. */
import type { FigureSpec, PlotSpec } from '../../types';
import type { FigureHandle, FigureOptions } from '../index';
import { clamp, fin, fitText, fmtN, mountMeasured, polyD, renderFitted, str, textW, type Pt } from './px';
import { keepIn } from './scales';

type Spec = Extract<FigureSpec, { kind: 'coord-plane' }>;
type Box = { x0: number; x1: number; y0: number; y1: number };

/** Clip segment ab to the box (Liang–Barsky). */
export function clipSeg(a: Pt, b: Pt, bx: Box): [Pt, Pt] | null {
  if (![...a, ...b].every(Number.isFinite)) return null;
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  let t0 = 0;
  let t1 = 1;
  const p = [-dx, dx, -dy, dy];
  const q = [a[0] - bx.x0, bx.x1 - a[0], a[1] - bx.y0, bx.y1 - a[1]];
  for (let i = 0; i < 4; i++) {
    if (Math.abs(p[i]) < 1e-15) {
      if (q[i] < 0) return null;
    } else {
      const t = q[i] / p[i];
      if (p[i] < 0) t0 = Math.max(t0, t);
      else t1 = Math.min(t1, t);
      if (t0 > t1) return null;
    }
  }
  return [
    [a[0] + t0 * dx, a[1] + t0 * dy],
    [a[0] + t1 * dx, a[1] + t1 * dy],
  ];
}

/** Runs of a sampled curve y = f(x) that lie inside the box. */
export function curveRuns(f: (x: number) => number, bx: Box, n = 240): Pt[][] {
  const runs: Pt[][] = [];
  let cur: Pt[] | null = null;
  let prev: Pt | null = null;
  for (let i = 0; i <= n; i++) {
    const x = bx.x0 + ((bx.x1 - bx.x0) * i) / n;
    const y = f(x);
    const pt: Pt | null = Number.isFinite(y) ? [x, y] : null;
    if (prev && pt) {
      // Keep slopes sane when one end is astronomically far away.
      const lim = (bx.y1 - bx.y0) * 1e6;
      const a: Pt = [prev[0], clamp(prev[1], bx.y0 - lim, bx.y1 + lim)];
      const b: Pt = [pt[0], clamp(pt[1], bx.y0 - lim, bx.y1 + lim)];
      const c = clipSeg(a, b, bx);
      if (c) {
        const last: Pt | undefined = cur ? cur[cur.length - 1] : undefined;
        if (cur && last && Math.abs(last[0] - c[0][0]) < 1e-9 && Math.abs(last[1] - c[0][1]) < 1e-9) cur.push(c[1]);
        else {
          cur = [c[0], c[1]];
          runs.push(cur);
        }
      } else cur = null;
    } else cur = null;
    prev = pt;
  }
  return runs;
}

/** The part of the box above (or below) y = m·x + b, as a polygon. */
export function halfPlane(m: number, b: number, side: 'above' | 'below', bx: Box): Pt[] {
  const poly: Pt[] = [
    [bx.x0, bx.y0],
    [bx.x1, bx.y0],
    [bx.x1, bx.y1],
    [bx.x0, bx.y1],
  ];
  const g = (p: Pt) => (side === 'above' ? p[1] - (m * p[0] + b) : m * p[0] + b - p[1]);
  const out: Pt[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const c = poly[(i + 1) % poly.length];
    const ga = g(a);
    const gc = g(c);
    if (ga >= 0) out.push(a);
    if ((ga >= 0) !== (gc >= 0)) {
      const t = ga / (ga - gc);
      out.push([a[0] + t * (c[0] - a[0]), a[1] + t * (c[1] - a[1])]);
    }
  }
  return out.every((p) => p.every(Number.isFinite)) ? out : [];
}

function niceStep(raw: number): number {
  if (!(raw > 0) || !Number.isFinite(raw)) return 1;
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
}

function range(r: unknown, fallback: [number, number]): [number, number] {
  if (!Array.isArray(r) || r.length < 2) return fallback;
  let a = fin(r[0], NaN);
  let b = fin(r[1], NaN);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return fallback;
  if (b < a) [a, b] = [b, a];
  if (b - a < 1e-9) b = a + 1;
  if (b - a > 1e9) return fallback;
  return [a, b];
}

function pt(v: unknown): Pt | null {
  if (!Array.isArray(v) || v.length < 2) return null;
  const x = v[0];
  const y = v[1];
  return typeof x === 'number' && typeof y === 'number' && Number.isFinite(x) && Number.isFinite(y) ? [x, y] : null;
}

const PLOT_NAMES: Record<PlotSpec['kind'], string> = {
  line: 'a line',
  vline: 'a vertical line',
  segment: 'a segment',
  polyline: 'a path of segments',
  quadratic: 'a parabola',
  exp: 'an exponential curve',
  shade: 'a shaded region',
};

function validPlot(p: PlotSpec | null | undefined): p is PlotSpec {
  if (!p || typeof p !== 'object') return false;
  const ok = (...v: unknown[]) => v.every((x) => typeof x === 'number' && Number.isFinite(x));
  switch (p.kind) {
    case 'line':
      return ok(p.m, p.b);
    case 'vline':
      return ok(p.x);
    case 'segment':
      return pt(p.from) !== null && pt(p.to) !== null;
    case 'polyline':
      return Array.isArray(p.pts) && p.pts.filter((q) => pt(q)).length >= 2;
    case 'quadratic':
      return ok(p.a, p.b, p.c);
    case 'exp':
      return ok(p.a, p.base) && p.base > 0;
    case 'shade':
      return ok(p.m, p.b) && (p.side === 'above' || p.side === 'below');
    default:
      return false;
  }
}

export function mountCoordPlane(container: HTMLElement, spec: Spec, opts: FigureOptions): FigureHandle {
  const [xmin, xmax] = range(spec.x, [-5, 5]);
  const [ymin, ymax] = range(spec.y, [-5, 5]);
  const data: Box = { x0: xmin, x1: xmax, y0: ymin, y1: ymax };
  const ax = Array.isArray(spec.axisLabels) ? spec.axisLabels : [];
  const xName = str(ax[0]) || 'x';
  const yName = str(ax[1]) || 'y';
  const inside = (x: number, y: number) => x >= xmin - 1e-9 && x <= xmax + 1e-9 && y >= ymin - 1e-9 && y <= ymax + 1e-9;
  const points = (Array.isArray(spec.points) ? spec.points : [])
    .filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y) && inside(p.x, p.y))
    .slice(0, 40)
    .map((p) => ({ x: p.x, y: p.y, label: str(p.label), open: p.open === true }));
  const plots = (Array.isArray(spec.plots) ? spec.plots : []).filter(validPlot).slice(0, 16);
  const st = spec.slopeTriangle;
  const sFrom = st ? pt(st.from) : null;
  const sTo = st ? pt(st.to) : null;
  const slope = sFrom && sTo && inside(...sFrom) && inside(...sTo) && (sFrom[0] !== sTo[0] || sFrom[1] !== sTo[1]) ? { from: sFrom, to: sTo, rise: str(st?.riseLabel) || 'rise', run: str(st?.runLabel) || 'run' } : null;

  const bits = [`A coordinate plane, x from ${fmtN(xmin)} to ${fmtN(xmax)} and y from ${fmtN(ymin)} to ${fmtN(ymax)}`];
  if (xName !== 'x' || yName !== 'y') bits.push(`the horizontal axis is ${xName} and the vertical axis is ${yName}`);
  if (points.length) {
    const named = points.map((p) => p.label).filter(Boolean);
    bits.push(`${points.length} point${points.length === 1 ? '' : 's'}${named.length ? ` (${named.join(', ')})` : ''}`);
  }
  plots.forEach((p) => {
    const name = p.kind === 'shade' ? `a region shaded ${p.side} a line` : PLOT_NAMES[p.kind];
    const lab = p.kind !== 'shade' ? str(p.label) : '';
    bits.push(`${name}${lab ? ` labeled ${lab}` : ''}${p.kind !== 'shade' && p.dashed ? ', dashed' : ''}`);
  });
  if (slope) bits.push(`a slope triangle marking ${slope.rise} and ${slope.run}`);
  const label = `${bits.join('; ')}.`;

  return mountMeasured(container, 'coord-plane', opts, label, (c) => {
    const { w, draw, fs, size } = c;
    const maxH = size === 'small' ? 230 : size === 'hero' ? 520 : 400;
    const xspan = xmax - xmin;
    const yspan = ymax - ymin;
    const tfs = fs - 1;
    const grid = fin(spec.grid, 1) > 0 ? fin(spec.grid, 1) : 1;
    let gx = grid;
    let gy = grid;
    if (xspan / gx > 40) gx = niceStep(xspan / 10);
    if (yspan / gy > 40) gy = niceStep(yspan / 10);
    const ticksOf = (lo: number, hi: number, g: number) => {
      const out: number[] = [];
      const start = Math.ceil(lo / g - 1e-9);
      for (let i = start; i * g <= hi + 1e-9 && out.length < 200; i++) out.push(Math.round(i * g * 1e9) / 1e9);
      return out;
    };
    const ox = clamp(0, xmin, xmax);
    const oy = clamp(0, ymin, ymax);
    const yTicks = ticksOf(ymin, ymax, gy);
    const yLabW = Math.max(...yTicks.map((v) => textW(fmtN(v), tfs)), 6);
    const ext = 12;
    const xLong = textW(xName, fs) > w * 0.2;
    const mL = (ox <= xmin + 1e-9 ? yLabW + 8 : 4) + (xmin < 0 ? ext : 2);
    const mR = (xLong ? 6 : textW(xName, fs) + 10) + ext;
    const mT = fs + 10 + ext;
    const mB = (oy <= ymin + 1e-9 ? tfs + 10 : 6) + (ymin < 0 ? ext : 2) + (xLong ? fs + 8 : 0);
    const PW = Math.max(60, w - mL - mR);
    const PH = Math.max(60, maxH - mT - mB);
    let ux = PW / xspan;
    let uy = PH / yspan;
    if (ux / uy < 2.5 && uy / ux < 2.5) ux = uy = Math.min(ux, uy);
    else if (uy > ux) uy = Math.max(ux, Math.min(uy, (PW * 0.9) / yspan));
    const pw = xspan * ux;
    const ph = yspan * uy;
    const left = mL;
    const top = mT;
    const X = (x: number) => left + (x - xmin) * ux;
    const Y = (y: number) => top + (ymax - y) * uy;
    const S = (p: Pt): Pt => [X(p[0]), Y(p[1])];
    const xTicks = ticksOf(xmin, xmax, gx);
    const xLabW = Math.max(...xTicks.map((v) => textW(fmtN(v), tfs)), 6);
    const pick = (px: number, need: number) => [1, 2, 4, 5, 10, 20, 25, 50].find((k) => k * px >= need) ?? Math.max(1, Math.ceil(need / Math.max(px, 1e-6)));
    const xEvery = pick(gx * ux, xLabW + 8);
    const yEvery = pick(gy * uy, tfs + 6);
    const gridOk = (g: number, u: number) => g * u >= 5;

    return renderFitted(
      c,
      (pen) => {
        // Grid.
        const gridG = pen.g('fig-grid');
        pen.rect(left, top, pw, ph, 'fig-ln fig-ln--grid', gridG);
        if (gridOk(gx, ux)) xTicks.forEach((v) => pen.seg([X(v), top], [X(v), top + ph], 'fig-ln fig-ln--grid', gridG));
        if (gridOk(gy, uy)) yTicks.forEach((v) => pen.seg([left, Y(v)], [left + pw, Y(v)], 'fig-ln fig-ln--grid', gridG));
        draw.fade(gridG, 0, 420);

        // Shaded half-planes sit under everything else.
        plots.forEach((p, i) => {
          if (p.kind !== 'shade') return;
          const poly = halfPlane(p.m, p.b, p.side, data).map(S);
          draw.fade(pen.hatch(poly, size === 'small' ? 6 : 7, 'fig-ln fig-ln--4'), 700 + i * 120, 480);
        });

        // Axes with arrowheads, tick labels, axis names.
        const axY = Y(oy);
        const axX = X(ox);
        const xa0 = xmin < 0 ? left - ext : left;
        const ya1 = ymin < 0 ? top + ph + ext : top + ph;
        const xAxis = pen.seg([xa0, axY], [left + pw + ext, axY], 'fig-ln fig-ln--2');
        const yAxis = pen.seg([axX, ya1], [axX, top - ext], 'fig-ln fig-ln--2');
        draw.stroke(xAxis, 120, 640).stroke(yAxis, 180, 640);
        draw.fade(pen.head([left + pw + ext + 1, axY], 0, 7, 2.6, 'fig-fill fig-fill--2'), 700, 200);
        draw.fade(pen.head([axX, top - ext - 1], -Math.PI / 2, 7, 2.6, 'fig-fill fig-fill--2'), 760, 200);
        if (xmin < 0) draw.fade(pen.head([xa0 - 1, axY], Math.PI, 7, 2.6, 'fig-fill fig-fill--2'), 700, 200);
        if (ymin < 0) draw.fade(pen.head([axX, ya1 + 1], Math.PI / 2, 7, 2.6, 'fig-fill fig-fill--2'), 760, 200);

        const labG = pen.g('fig-ticklabels');
        const origin = ox === 0 && oy === 0;
        xTicks.forEach((v, i) => {
          const zeroIdx = xTicks.indexOf(0);
          if (zeroIdx >= 0 ? (i - zeroIdx) % xEvery !== 0 : i % xEvery !== 0) return;
          if (origin && v === 0) return;
          const x = X(v);
          pen.seg([x, axY - 3], [x, axY + 3], 'fig-ln fig-ln--3', labG);
          pen.text(x, axY + tfs + 6, fmtN(v), 'fig-text fig-text--sm', 'middle', tfs, labG);
        });
        yTicks.forEach((v, i) => {
          const zeroIdx = yTicks.indexOf(0);
          if (zeroIdx >= 0 ? (i - zeroIdx) % yEvery !== 0 : i % yEvery !== 0) return;
          if (origin && v === 0) return;
          const y = Y(v);
          // Just under the x-axis the x tick labels own the space.
          if (y > axY + 0.5 && y - axY < tfs + 9 && xmin < ox) return;
          pen.seg([axX - 3, y], [axX + 3, y], 'fig-ln fig-ln--3', labG);
          pen.text(axX - 6, y + tfs * 0.36, fmtN(v), 'fig-text fig-text--sm', 'end', tfs, labG);
        });
        if (origin) pen.text(axX - 5, axY + tfs + 5, '0', 'fig-text fig-text--sm', 'end', tfs, labG);
        draw.fade(labG, 420, 420);

        const nameG = pen.g('fig-axisnames');
        if (xLong) pen.text(left + pw, axY + tfs + 8 + fs + 4, fitText(xName, w - 8, fs), 'fig-text fig-text--2', 'end', fs, nameG);
        else pen.text(left + pw + ext + 6, axY + fs * 0.36, xName, 'fig-text fig-text--2', 'start', fs, nameG);
        const yn = fitText(yName, w - 8, fs);
        const ynW = textW(yn, fs);
        const ynk = ynW <= 3 * fs ? keepIn(axX, ynW, w) : axX - 4 + ynW <= w - 1 ? { x: axX - 4, anchor: 'start' as const } : { x: w - 1, anchor: 'end' as const };
        pen.text(ynk.x, top - ext - 8, yn, 'fig-text fig-text--2', ynk.anchor, fs, nameG);
        draw.fade(nameG, 520, 420);

        // Plots.
        const plotRect = { x0: left, x1: left + pw, y0: top, y1: top + ph };
        const taken: { x0: number; x1: number; y0: number; y1: number }[] = [];
        /** Place a label near the first anchor that has room: inside the plane, clear of other labels. */
        const placeLabel = (t: string, anchors: Pt | Pt[], prefer: 'above' | 'below' | 'right' | 'left', delay: number) => {
          const vfs = fs + 1; // .fig-text--value is a pixel larger than plain labels
          const txt = fitText(t, Math.max(60, pw * 0.6), vfs);
          const tw = textW(txt, vfs);
          const list: Pt[] = (Array.isArray(anchors[0]) ? anchors : [anchors]) as Pt[];
          const offsets = (at: Pt): Pt[] =>
            prefer === 'right'
              ? [
                  [at[0] + 7, at[1] - 7],
                  [at[0] + 7, at[1] + fs + 5],
                  [at[0] - 7 - tw, at[1] - 7],
                  [at[0] - 7 - tw, at[1] + fs + 5],
                ]
              : prefer === 'left'
                ? [
                    [at[0] - 7 - tw, at[1] - 7],
                    [at[0] - 7 - tw, at[1] + fs + 5],
                    [at[0] + 7, at[1] - 7],
                    [at[0] + 7, at[1] + fs + 5],
                  ]
                : prefer === 'below'
                  ? [
                      [at[0] - tw / 2, at[1] + fs + 6],
                      [at[0] - tw / 2, at[1] - 8],
                    ]
                  : [
                      [at[0] - tw / 2, at[1] - 8],
                      [at[0] - tw / 2, at[1] + fs + 6],
                    ];
          const tries = list.flatMap(offsets);
          let best: Pt | null = null;
          let fallback: Pt | null = null;
          for (const cand of tries) {
            const bx = { x0: cand[0], x1: cand[0] + tw, y0: cand[1] - fs, y1: cand[1] + 3 };
            const inPlot = bx.x0 >= plotRect.x0 - 2 && bx.x1 <= plotRect.x1 + mR - 2 && bx.y0 >= plotRect.y0 - 2 && bx.y1 <= plotRect.y1 + 2;
            const clash = taken.some((o) => bx.x0 < o.x1 + 6 && bx.x1 > o.x0 - 6 && bx.y0 < o.y1 + 2 && bx.y1 > o.y0 - 2);
            if (inPlot && !fallback) fallback = cand;
            if (inPlot && !clash) {
              best = cand;
              break;
            }
          }
          best = best ?? fallback ?? tries[0];
          const bx0 = clamp(best[0], 1, w - tw - 1);
          taken.push({ x0: bx0, x1: bx0 + tw, y0: best[1] - fs, y1: best[1] + 3 });
          draw.fade(pen.text(bx0, best[1], txt, 'fig-text fig-text--value fig-text--halo', 'start', vfs), delay, 320);
        };

        const order = plots.filter((p) => p.kind !== 'shade');
        order.forEach((p, i) => {
          const cls = `fig-ln fig-ln--1 fig-ln--plot${'dashed' in p && p.dashed ? ' fig-dash' : ''}`;
          let runs: Pt[][] = [];
          let prefer: 'above' | 'below' | 'right' | 'left' = 'left';
          switch (p.kind) {
            case 'line': {
              const cl = clipSeg([xmin, p.m * xmin + p.b], [xmax, p.m * xmax + p.b], data);
              if (cl) runs = [cl];
              break;
            }
            case 'vline': {
              if (p.x >= xmin - 1e-9 && p.x <= xmax + 1e-9) runs = [[[p.x, ymin], [p.x, ymax]]];
              break;
            }
            case 'segment': {
              const cl = clipSeg(pt(p.from) as Pt, pt(p.to) as Pt, data);
              if (cl) runs = [cl];
              break;
            }
            case 'polyline': {
              const pts = p.pts.map(pt).filter((q): q is Pt => q !== null);
              let cur: Pt[] | null = null;
              for (let k = 1; k < pts.length; k++) {
                const cl = clipSeg(pts[k - 1], pts[k], data);
                if (!cl) {
                  cur = null;
                  continue;
                }
                const last: Pt | undefined = cur ? cur[cur.length - 1] : undefined;
                if (cur && last && Math.abs(last[0] - cl[0][0]) < 1e-9 && Math.abs(last[1] - cl[0][1]) < 1e-9) cur.push(cl[1]);
                else {
                  cur = [cl[0], cl[1]];
                  runs.push(cur);
                }
              }
              prefer = 'right';
              break;
            }
            case 'quadratic':
              runs = curveRuns((x) => p.a * x * x + p.b * x + p.c, data);
              break;
            case 'exp':
              runs = curveRuns((x) => p.a * p.base ** x, data);
              break;
            default:
              break;
          }
          if (!runs.length) return;
          const sr = runs.map((r) => r.map(S));
          const d = sr.map((r) => polyD(r)).join('');
          const el = pen.path(d, sr.flat(), cls);
          const d0 = 900 + i * 300;
          draw.stroke(el, d0, 900);
          const lab = str(p.label);
          if (!lab) return;
          if (p.kind === 'vline') {
            placeLabel(lab, [X(p.x) - 2, top + fs + 6], 'right', d0 + 700);
            return;
          }
          if (p.kind === 'segment') {
            const r = sr[0];
            placeLabel(lab, [(r[0][0] + r[r.length - 1][0]) / 2, (r[0][1] + r[r.length - 1][1]) / 2], 'above', d0 + 700);
            return;
          }
          // Try the end of the curve first, then points back along it.
          const lastRun = sr[sr.length - 1];
          const n = lastRun.length - 1;
          const along = [1, 0.85, 0.7, 0.55, 0.4].map((f) => lastRun[Math.round(n * f)]);
          placeLabel(lab, along, prefer, d0 + 700);
        });

        // Slope triangle: run across, then rise, with a right-angle mark at the corner.
        if (slope) {
          const a = S(slope.from);
          const b = S(slope.to);
          const corner: Pt = [b[0], a[1]];
          const d0 = 900 + order.length * 300 + 200;
          const runPx = corner[0] - a[0];
          const risePx = b[1] - corner[1];
          if (Math.abs(runPx) > 2) {
            const sgn = Math.sign(runPx);
            draw.stroke(pen.seg(a, [corner[0] - sgn * 5, corner[1]], 'fig-ln fig-ln--2'), d0, 420);
            draw.fade(pen.head(corner, sgn > 0 ? 0 : Math.PI, 6, 2.3, 'fig-fill fig-fill--2'), d0 + 380, 160);
          }
          if (Math.abs(risePx) > 2) {
            const sgn = Math.sign(risePx);
            draw.stroke(pen.seg(corner, [b[0], b[1] - sgn * 5], 'fig-ln fig-ln--2'), d0 + 440, 420);
            draw.fade(pen.head(b, sgn > 0 ? Math.PI / 2 : -Math.PI / 2, 6, 2.3, 'fig-fill fig-fill--2'), d0 + 820, 160);
          }
          if (Math.abs(runPx) > 10 && Math.abs(risePx) > 10) {
            const sx = -Math.sign(runPx) * 7;
            const sy = Math.sign(risePx) * 7;
            pen.poly(
              [
                [corner[0] + sx, corner[1]],
                [corner[0] + sx, corner[1] + sy],
                [corner[0], corner[1] + sy],
              ],
              'fig-ln fig-ln--3',
            );
          }
          if (Math.abs(runPx) > 2) {
            const below = risePx < 0; // rising: the run is the bottom edge
            const at: Pt = [(a[0] + corner[0]) / 2, corner[1] + (below ? 3 : -3)];
            placeLabel(slope.run, at, below ? 'below' : 'above', d0 + 500);
          }
          if (Math.abs(risePx) > 2) {
            const at: Pt = [corner[0], (corner[1] + b[1]) / 2 + fs * 0.36 + 7];
            placeLabel(slope.rise, at, runPx >= 0 ? 'right' : 'left', d0 + 900);
          }
        }

        // Points on top.
        points.forEach((p, i) => {
          const at = S([p.x, p.y]);
          const dot = pen.circ(at, p.open ? 3.8 : 3.6, p.open ? 'fig-hole fig-ln fig-ln--1 fig-ln--b' : 'fig-fill fig-fill--1');
          const d0 = 1100 + i * 110;
          draw.fade(dot, d0, 240);
          if (p.label) placeLabel(p.label, at, 'right', d0 + 120);
        });
      },
      1,
      2,
    );
  });
}
