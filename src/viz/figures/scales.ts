/* Scale figures, drawn at a fixed text size across the full width:
 * fraction-bars, number-line, percent-bar and powers-of-ten.
 * Only what the spec gives is labelled: no fraction, sum or percent is ever
 * computed into the drawing. */
import { s } from '../../ui/dom';
import type { FigureSpec } from '../../types';
import type { FigureHandle, FigureOptions } from '../index';
import { num } from '../svg';
import { clamp, fin, fitText, fmtN, mountMeasured, renderFitted, str, textW, type Anchor, type Pen, type Pt } from './px';

type Spec<K extends FigureSpec['kind']> = Extract<FigureSpec, { kind: K }>;

/** Keep a label of width tw inside [0, w]: returns the x and anchor to use. */
export function keepIn(x: number, tw: number, w: number, anchor: Anchor = 'middle'): { x: number; anchor: Anchor } {
  const left = anchor === 'start' ? x : anchor === 'end' ? x - tw : x - tw / 2;
  if (left < 1) return { x: 1, anchor: 'start' };
  if (left + tw > w - 1) return { x: w - 1, anchor: 'end' };
  return { x, anchor };
}

/** Bar outline as two halves from the left, so it draws in from its start. */
function barOutline(pen: Pen, x0: number, x1: number, top: number, bh: number, cls = 'fig-ln fig-ln--1'): [SVGPathElement | null, SVGPathElement | null] {
  const mid = top + bh / 2;
  const up = pen.path(`M${num(x0)} ${num(mid)}V${num(top)}H${num(x1)}V${num(mid)}`, [[x0, top], [x1, top]], cls);
  const lo = pen.path(`M${num(x0)} ${num(mid)}V${num(top + bh)}H${num(x1)}V${num(mid)}`, [[x0, top + bh], [x1, top + bh]], cls);
  return [up, lo];
}

/* ──────────────────────────────────────────────────────────────────────────
 * fraction-bars: equal-length bars, each split into parts with `take` shaded.
 * ────────────────────────────────────────────────────────────────────────── */

export function mountFractionBars(container: HTMLElement, spec: Spec<'fraction-bars'>, opts: FigureOptions): FigureHandle {
  const rows = (Array.isArray(spec.rows) ? spec.rows : []).slice(0, 12).map((r) => {
    const parts = clamp(Math.round(fin(r?.parts, 1)), 1, 240);
    const take = clamp(Math.round(fin(r?.take, 0)), 0, parts);
    return { parts, take, label: str(r?.label) };
  });
  if (!rows.length) rows.push({ parts: 1, take: 0, label: '' });
  const describe = (r: (typeof rows)[number]) => `${r.parts === 1 ? 'one whole part' : `${r.parts} equal parts`}, ${r.take} shaded`;
  const label =
    rows.length === 1
      ? `A bar${rows[0].label ? ` labeled ${rows[0].label}` : ''} split into ${describe(rows[0])}.`
      : `${rows.length} bars of the same length, one above the other. ` +
        rows.map((r, i) => `${r.label ? `Bar ${r.label}` : `Bar ${i + 1}`}: ${describe(r)}`).join('. ') +
        '.';

  return mountMeasured(container, 'fraction-bars', opts, label, (c) => {
    const { w, size, draw, fs } = c;
    const lfs = fs + 1;
    const hasLabels = rows.some((r) => r.label);
    const gutterMax = Math.max(48, w * 0.32);
    const gutter = hasLabels ? Math.min(gutterMax, Math.max(...rows.map((r) => textW(r.label, lfs))) + 14) : 0;
    const bh = size === 'small' ? 18 : size === 'hero' ? 30 : 24;
    const gap = size === 'small' ? 12 : 16;
    const x0 = gutter + 0.75;
    const x1 = w - 0.75;
    const H = rows.length * (bh + gap) - gap;
    return renderFitted(
      c,
      (pen) => {
        const datumL = pen.seg([x0, -5], [x0, H + 5], 'fig-ln fig-ln--3');
        const datumR = pen.seg([x1, -5], [x1, H + 5], 'fig-ln fig-ln--4');
        draw.fade(datumL, 0, 360).fade(datumR, 0, 360);
        rows.forEach((r, i) => {
          const top = i * (bh + gap);
          const seg = (x1 - x0) / r.parts;
          const d0 = 100 + i * 140;
          if (r.take > 0) {
            const xe = x0 + seg * r.take;
            const shade = pen.hatch(
              [
                [x0, top],
                [xe, top],
                [xe, top + bh],
                [x0, top + bh],
              ],
              size === 'small' ? 5 : 6,
            );
            draw.fade(shade, d0 + 560, 420);
          }
          const [up, lo] = barOutline(pen, x0, x1, top, bh);
          draw.stroke(up, d0, 760).stroke(lo, d0, 760);
          if (seg >= 2.5) {
            for (let k = 1; k < r.parts; k++) {
              const x = x0 + k * seg;
              const dv = pen.seg([x, top], [x, top + bh], k === r.take ? 'fig-ln fig-ln--1' : 'fig-ln fig-ln--2');
              draw.fade(dv, d0 + 120 + (k / r.parts) * 600, 220);
            }
          }
          if (r.label) {
            const t = pen.text(x0 - 10, top + bh / 2 + lfs * 0.36, fitText(r.label, gutter - 12, lfs), 'fig-text fig-text--value', 'end', lfs);
            draw.fade(t, d0 - 60, 380);
          }
        });
      },
      1,
      6,
    );
  });
}

/* ──────────────────────────────────────────────────────────────────────────
 * number-line
 * ────────────────────────────────────────────────────────────────────────── */

function niceStep(raw: number): number {
  if (!(raw > 0) || !Number.isFinite(raw)) return 1;
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
}

const tidy = (v: number) => Math.round(v * 1e9) / 1e9;

export function numberLineTicks(spec: Pick<Spec<'number-line'>, 'min' | 'max' | 'step' | 'den'>): { min: number; max: number; step: number; den: number; ticks: number[] } {
  let min = fin(spec.min, 0);
  let max = fin(spec.max, 10);
  if (max < min) [min, max] = [max, min];
  if (max - min < 1e-9) max = min + 1;
  const span = max - min;
  let step = fin(spec.step, 0);
  if (!(step > 0)) step = niceStep(span / 10);
  const cap = 120;
  if (span / step > cap) step = step * Math.ceil(span / step / cap);
  const den = Number.isInteger(spec.den) && (spec.den as number) >= 1 && (spec.den as number) <= 1000 ? (spec.den as number) : 0;
  const ticks: number[] = [];
  const n = Math.floor(span / step + 1e-6);
  for (let i = 0; i <= n; i++) ticks.push(tidy(min + i * step));
  return { min, max, step, den, ticks };
}

/** Tick label: a whole number, a decimal, or a fraction over `den`. */
export function tickLabel(v: number, den: number): string {
  if (den > 0) {
    const n = Math.round(v * den);
    if (Math.abs(v * den - n) < 1e-6) {
      if (n % den === 0) return fmtN(n / den);
      return `${n < 0 ? '−' : ''}${Math.abs(n)}/${den}`;
    }
  }
  return fmtN(v);
}

export function mountNumberLine(container: HTMLElement, spec: Spec<'number-line'>, opts: FigureOptions): FigureHandle {
  const { min, max, step, den, ticks } = numberLineTicks(spec);
  const within = (v: number) => v >= min - 1e-9 && v <= max + 1e-9;
  const marks = (Array.isArray(spec.marks) ? spec.marks : [])
    .filter((m) => Number.isFinite(m?.at) && within(m.at))
    .slice(0, 24)
    .map((m) => ({ at: m.at, label: str(m.label) }));
  const jumps = (Array.isArray(spec.jumps) ? spec.jumps : [])
    .filter((j) => Number.isFinite(j?.from) && Number.isFinite(j?.to))
    .slice(0, 24)
    .map((j) => ({ from: clamp(j.from, min, max), to: clamp(j.to, min, max), label: str(j.label) }))
    .filter((j) => Math.abs(j.to - j.from) > 1e-9);
  const ray =
    spec.ray && Number.isFinite(spec.ray.from)
      ? { from: clamp(spec.ray.from, min, max), dir: spec.ray.dir === 'left' ? ('left' as const) : ('right' as const), closed: spec.ray.closed === true }
      : null;

  const parts = [`A number line from ${tickLabel(min, den)} to ${tickLabel(max, den)}`];
  if (marks.length) parts.push(`${marks.length} marked point${marks.length === 1 ? '' : 's'}${marks.some((m) => m.label) ? ` (${marks.map((m) => m.label).filter(Boolean).join(', ')})` : ''}`);
  if (jumps.length) parts.push(`${jumps.length} jump${jumps.length === 1 ? '' : 's'} drawn as arcs${jumps.some((j) => j.label) ? ` (${jumps.map((j) => j.label).filter(Boolean).join(', ')})` : ''}`);
  if (ray) parts.push(`a ray shaded to the ${ray.dir} from ${tickLabel(ray.from, den)}, with ${ray.closed ? 'a closed' : 'an open'} dot`);
  const label = `${parts.join(', ')}.`;

  return mountMeasured(container, 'number-line', opts, label, (c) => {
    const { w, draw, fs, size } = c;
    const labels = ticks.map((v) => tickLabel(v, den));
    const lw = (t: string) => textW(t, fs);
    const maxLW = Math.max(...labels.map(lw), 8);
    const arrow = 14;
    const padL = Math.max(arrow + 4, lw(labels[0]) / 2 + 2);
    const padR = Math.max(arrow + 4, lw(labels[labels.length - 1]) / 2 + 2);
    const xa = padL;
    const xb = Math.max(xa + 20, w - padR);
    const X = (v: number) => xa + ((v - min) / (max - min)) * (xb - xa);
    const spacing = ticks.length > 1 ? (xb - xa) / (ticks.length - 1) : xb - xa;
    // Label every n-th tick; with fractions, n divides den or is a multiple of it,
    // so the labelled ticks land on whole numbers and even fractions.
    const divisors = den > 0 ? Array.from({ length: den }, (_, i) => i + 1).filter((d) => den % d === 0) : [];
    const steps = den > 0 && Math.abs(step * den - Math.round(step * den)) < 1e-9 && Math.round(step * den) === 1 ? [...divisors, ...[2, 4, 5, 10, 20, 50].map((m) => m * den)] : [1, 2, 4, 5, 10, 20, 25, 50, 100];
    const every = steps.find((k) => k * spacing >= maxLW + 8) ?? Math.ceil((maxLW + 8) / Math.max(1, spacing));
    const unitV = every * step;
    const onGrid = (v: number) => Math.abs(v / unitV - Math.round(v / unitV)) < 1e-6;
    const aligned = ticks.some(onGrid);
    const labelled = new Set<number>();
    ticks.forEach((v, i) => {
      if (aligned ? onGrid(v) : i % every === 0) labelled.add(i);
    });
    // Label both ends too when there is room.
    const lab = [...labelled].sort((x, y) => x - y);
    const last = ticks.length - 1;
    if (lab.length && !labelled.has(0) && lab[0] * spacing >= (lw(labels[0]) + lw(labels[lab[0]])) / 2 + 8) labelled.add(0);
    if (lab.length && !labelled.has(last)) {
      const prev = lab[lab.length - 1];
      if ((last - prev) * spacing >= (lw(labels[prev]) + lw(labels[last])) / 2 + 8) labelled.add(last);
    }
    if (!lab.length) labelled.add(0);
    const marksBelow = jumps.length > 0;

    return renderFitted(
      c,
      (pen) => {
        const y = 0;
        // Base line with arrowheads: the line goes on past both ends.
        const base = pen.seg([xa - arrow, y], [xb + arrow, y], 'fig-ln fig-ln--2');
        const hL = pen.head([xa - arrow - 1, y], Math.PI, 7, 2.6, 'fig-fill fig-fill--2');
        const hR = pen.head([xb + arrow + 1, y], 0, 7, 2.6, 'fig-fill fig-fill--2');
        draw.stroke(base, 0, 700).fade(hL, 560, 200).fade(hR, 560, 200);

        // Ticks and labels.
        const tickG = pen.g('fig-ticks');
        ticks.forEach((v, i) => {
          const x = X(v);
          const whole = den > 0 && Math.abs(v - Math.round(v)) < 1e-9;
          const lab = labelled.has(i);
          const tl = whole ? 10 : lab ? 8 : 5;
          const t = pen.seg([x, y - tl / 2], [x, y + tl / 2], whole || (den === 0 && lab) ? 'fig-ln fig-ln--1' : 'fig-ln fig-ln--3', tickG);
          draw.fade(t, 120 + (i / Math.max(1, ticks.length)) * 520, 200);
          if (lab) {
            const tx = pen.text(x, y + 9 + fs, labels[i], whole ? 'fig-text fig-text--2' : 'fig-text', 'middle', fs, tickG);
            draw.fade(tx, 260 + (i / Math.max(1, ticks.length)) * 520, 260);
          }
        });

        // Ray: a heavy run along the line to an arrow past the end, from an open or closed dot.
        if (ray) {
          const x = X(ray.from);
          const end = ray.dir === 'right' ? xb + arrow + 3 : xa - arrow - 3;
          const ang = ray.dir === 'right' ? 0 : Math.PI;
          const runEnd = end - Math.cos(ang) * 6;
          const run = pen.seg([x + Math.cos(ang) * 4.5, y], [runEnd, y], 'fig-ln fig-ln--1 fig-ln--ray');
          const head = pen.head([end, y], ang, 10, 4.2, 'fig-fill fig-fill--1');
          const dot = pen.circ([x, y], 4.5, ray.closed ? 'fig-fill fig-fill--1' : 'fig-hole fig-ln fig-ln--1 fig-ln--b');
          draw.stroke(run, 700, 620).fade(head, 1240, 200).fade(dot, 640, 240);
        }

        // Jumps: arcs above the line with an arrowhead at the landing point.
        const boxes: { x0: number; x1: number; y0: number; y1: number }[] = [];
        jumps.forEach((j, i) => {
          const xf = X(j.from);
          const xt = X(j.to);
          const dx = xt - xf;
          if (Math.abs(dx) < 1) return;
          const hgt = clamp(Math.abs(dx) * 0.34, 12, size === 'small' ? 34 : 46);
          const y0 = y - 4;
          const xm = (xf + xt) / 2;
          const arc = pen.path(`M${num(xf)} ${num(y0)}Q${num(xm)} ${num(y0 - 2 * hgt)} ${num(xt)} ${num(y0)}`, [[xf, y0], [xm, y0 - hgt], [xt, y0]], 'fig-ln fig-ln--1');
          const ang = Math.atan2(2 * hgt, xt - xm);
          const head = pen.head([xt, y0], ang, 7, 2.8, 'fig-fill fig-fill--1');
          const d0 = 900 + i * 260;
          draw.stroke(arc, d0, 520).fade(head, d0 + 480, 180);
          if (j.label) {
            const t = fitText(j.label, w - 4, fs);
            const tw = textW(t, fs);
            const k = keepIn(xm, tw, w);
            const left = k.anchor === 'start' ? k.x : k.anchor === 'end' ? k.x - tw : k.x - tw / 2;
            let ly = y0 - hgt - 7;
            for (let tries = 0; tries < 5; tries++) {
              const clash = boxes.some((b) => left < b.x1 + 4 && left + tw > b.x0 - 4 && ly - fs < b.y1 && ly + 3 > b.y0);
              if (!clash) break;
              ly -= fs + 4;
            }
            boxes.push({ x0: left, x1: left + tw, y0: ly - fs, y1: ly + 3 });
            draw.fade(pen.text(k.x, ly, t, 'fig-text fig-text--value', k.anchor), d0 + 300, 300);
          }
        });

        // Marks: dots on the line, labels above (or under the tick labels when jumps use the space above).
        const rowsEnd: number[] = [];
        const sorted = marks.map((m, i) => ({ ...m, i })).sort((a, b) => a.at - b.at);
        sorted.forEach((m) => {
          const x = X(m.at);
          const dot = pen.circ([x, y], 3.6, 'fig-fill fig-fill--1');
          draw.fade(dot, 820 + m.i * 90, 240);
          if (!m.label) return;
          const t = fitText(m.label, w - 4, fs + 1);
          const tw = textW(t, fs + 1);
          const k = keepIn(x, tw, w);
          const left = k.anchor === 'start' ? k.x : k.anchor === 'end' ? k.x - tw : k.x - tw / 2;
          let row = rowsEnd.findIndex((end) => left > end + 6);
          if (row < 0) {
            row = rowsEnd.length;
            rowsEnd.push(-Infinity);
          }
          rowsEnd[row] = left + tw;
          const ly = marksBelow ? y + 9 + fs + 10 + (fs + 1) + row * (fs + 6) : y - 10 - row * (fs + 6);
          const tx = pen.text(k.x, ly, t, 'fig-text fig-text--value', k.anchor, fs + 1);
          draw.fade(tx, 900 + m.i * 90, 300, 2);
          if (marksBelow || row > 0) {
            const y1 = marksBelow ? ly - fs - 2 : ly + 4;
            const lead = pen.seg([x, marksBelow ? y + 9 + fs + 4 : y - 6], [x, y1], 'fig-ln fig-ln--4');
            draw.fade(lead, 900 + m.i * 90, 300);
          }
        });
      },
      1,
      4,
    );
  });
}

/* ──────────────────────────────────────────────────────────────────────────
 * percent-bar: the whole is 100 %; `percent` of it shaded. The percent itself
 * is not printed (it may be the question); the shading and 10 % ticks show it.
 * ────────────────────────────────────────────────────────────────────────── */

export function mountPercentBar(container: HTMLElement, spec: Spec<'percent-bar'>, opts: FigureOptions): FigureHandle {
  const p = clamp(fin(spec.percent, 0), 0, 100);
  const whole = str(spec.wholeLabel);
  const part = str(spec.partLabel);
  const label =
    `A bar showing a whole as 100%${whole ? `, labeled ${whole}` : ''}, ` +
    `with ${p <= 0 ? 'none' : p >= 100 ? 'all' : 'part'} of it shaded${part ? `, labeled ${part}` : ''}.`;

  return mountMeasured(container, 'percent-bar', opts, label, (c) => {
    const { w, draw, fs, size } = c;
    const bh = size === 'small' ? 22 : size === 'hero' ? 36 : 30;
    const x0 = 0.75;
    const x1 = w - 0.75;
    const W = x1 - x0;
    const xe = x0 + (W * p) / 100;
    return renderFitted(
      c,
      (pen) => {
        const top = fs + 10;
        // Percent scale above the bar.
        const z = pen.text(x0, fs, '0%', 'fig-text', 'start');
        const hund = pen.text(x1, fs, '100%', 'fig-text', 'end');
        draw.fade(z, 0, 320).fade(hund, 80, 320);
        for (let i = 1; i < 10; i++) {
          const x = x0 + (W * i) / 10;
          const t = pen.seg([x, top - (i === 5 ? 6 : 4)], [x, top], 'fig-ln fig-ln--3');
          draw.fade(t, 200 + i * 40, 200);
        }
        if (p > 0) {
          const shade = pen.hatch(
            [
              [x0, top],
              [xe, top],
              [xe, top + bh],
              [x0, top + bh],
            ],
            size === 'small' ? 5 : 6,
          );
          draw.fade(shade, 720, 420);
        }
        const [up, lo] = barOutline(pen, x0, x1, top, bh);
        draw.stroke(up, 120, 760).stroke(lo, 120, 760);
        if (p > 0 && p < 100) draw.stroke(pen.seg([xe, top], [xe, top + bh], 'fig-ln fig-ln--1'), 760, 260);

        let y = top + bh;
        // Part bracket and label.
        if (p > 0) {
          const by = y + 8;
          const br = pen.path(`M${num(x0)} ${num(by - 4)}V${num(by)}H${num(xe)}V${num(by - 4)}`, [[x0, by - 4], [xe, by]], 'fig-ln fig-ln--2');
          draw.stroke(br, 900, 360);
          y = by;
          if (part) {
            const t = fitText(part, w - 4, fs + 1);
            const k = keepIn((x0 + xe) / 2, textW(t, fs + 1), w);
            draw.fade(pen.text(k.x, y + fs + 6, t, 'fig-text fig-text--value', k.anchor, fs + 1), 1000, 320, 2);
            y += fs + 8;
          }
        }
        // Whole: a dimension under everything.
        if (whole) {
          const dy = y + 12;
          const mid = (x0 + x1) / 2;
          const l = pen.seg([mid, dy], [x0 + 2, dy], 'fig-ln fig-ln--3 fig-butt');
          const r = pen.seg([mid, dy], [x1 - 2, dy], 'fig-ln fig-ln--3 fig-butt');
          const hl = pen.head([x0 + 0.5, dy], Math.PI, 7, 2.2, 'fig-fill fig-fill--3');
          const hr = pen.head([x1 - 0.5, dy], 0, 7, 2.2, 'fig-fill fig-fill--3');
          draw.stroke(l, 1000, 460).stroke(r, 1000, 460).fade(hl, 1400, 200).fade(hr, 1400, 200);
          const t = fitText(whole, w - 4, fs);
          const tw = textW(t, fs);
          // The label sits in a gap in the dimension line.
          pen.rect(mid - tw / 2 - 6, dy - fs * 0.7, tw + 12, fs * 1.3, 'fig-hole');
          draw.fade(pen.text(mid, dy + fs * 0.36, t, 'fig-text fig-text--ink', 'middle'), 1100, 320);
        }
      },
      1,
      3,
    );
  });
}

/* ──────────────────────────────────────────────────────────────────────────
 * powers-of-ten: a ruler of exponents with labelled marks above it.
 * ────────────────────────────────────────────────────────────────────────── */

const SUP_MINUS = '−';

function supText(pen: Pen, x: number, y: number, exp: number, cls: string, anchor: Anchor, fs: number, into?: Element | null): SVGTextElement | null {
  const e = exp < 0 ? `${SUP_MINUS}${Math.abs(exp)}` : String(exp);
  // Measure as "10" plus a smaller exponent.
  const tw = textW('10', fs) + textW(e, fs * 0.74);
  const left = anchor === 'start' ? x : anchor === 'end' ? x - tw : x - tw / 2;
  pen.extend(left, y - fs * 1.2);
  pen.extend(left + tw, y + fs * 0.25);
  if (!pen.live) return null;
  const t = s('text', { x: num(x), y: num(y), class: cls, 'text-anchor': anchor });
  t.append('10');
  const sup = s('tspan', { class: 'fig-sup', dy: '-0.55em' });
  sup.textContent = e;
  t.append(sup);
  (into ?? pen.parent)?.append(t);
  return t;
}

export function mountPowersOfTen(container: HTMLElement, spec: Spec<'powers-of-ten'>, opts: FigureOptions): FigureHandle {
  let from = Math.round(clamp(fin(spec.from, 0), -30, 30));
  let to = Math.round(clamp(fin(spec.to, 6), -30, 30));
  if (to < from) [from, to] = [to, from];
  if (to === from) to = from + 1;
  if (to - from > 24) to = from + 24;
  const marks = (Array.isArray(spec.marks) ? spec.marks : [])
    .filter((m) => Number.isFinite(m?.exp) && m.exp >= from - 1e-9 && m.exp <= to + 1e-9 && str(m.label))
    .slice(0, 16)
    .map((m) => ({ exp: m.exp, label: str(m.label) }));
  const sup = (e: number) => `10^${e < 0 ? '−' : ''}${Math.abs(e)}`;
  const label =
    `A powers-of-ten ruler from ${sup(from)} to ${sup(to)}, each step ten times the last` +
    (marks.length ? `, with marks: ${marks.map((m) => m.label).join(', ')}.` : '.');

  return mountMeasured(container, 'powers-of-ten', opts, label, (c) => {
    const { w, draw, fs, size } = c;
    const n = to - from;
    const labW = (e: number) => textW('10', fs) + textW(String(Math.abs(e)) + (e < 0 ? '−' : ''), fs * 0.74);
    const pad = Math.max(labW(from), labW(to)) / 2 + 4;
    const xa = pad;
    const xb = Math.max(xa + 40, w - pad);
    const X = (e: number) => xa + ((e - from) / n) * (xb - xa);
    const spacing = (xb - xa) / n;
    const maxLab = Math.max(labW(from), labW(to), labW(from + 1));
    const every = [1, 2, 3, 4, 5, 6, 8, 10, 12].find((k) => k * spacing >= maxLab + 8) ?? 12;
    const rh = size === 'small' ? 18 : 22;
    return renderFitted(
      c,
      (pen) => {
        // Marks above the ruler: greedy rows so labels never overlap.
        const rows: number[] = [];
        const placed = marks
          .map((m, i) => ({ ...m, i, x: X(m.exp) }))
          .sort((a, b) => a.x - b.x)
          .map((m) => {
            const t = fitText(m.label, w - 4, fs);
            const tw = textW(t, fs);
            const k = keepIn(m.x, tw, w);
            const left = k.anchor === 'start' ? k.x : k.anchor === 'end' ? k.x - tw : k.x - tw / 2;
            let row = rows.findIndex((end) => left > end + 8);
            if (row < 0) {
              row = Math.min(rows.length, 4);
              if (row === rows.length) rows.push(-Infinity);
            }
            rows[row] = Math.max(rows[row], left + tw);
            return { ...m, t, k, row };
          });
        const top = rows.length ? rows.length * (fs + 8) + 10 : 0;
        // Ruler body.
        const [up, lo] = barOutline(pen, xa - 6, xb + 6, top, rh, 'fig-ln fig-ln--2');
        draw.stroke(up, 0, 760).stroke(lo, 0, 760);
        for (let e = from; e <= to; e++) {
          const x = X(e);
          const i = e - from;
          const t = pen.seg([x, top], [x, top + rh * 0.62], 'fig-ln fig-ln--1');
          draw.fade(t, 200 + (i / n) * 560, 200);
          if (e < to && spacing >= 44) {
            for (let m = 2; m <= 9; m++) {
              const xm = x + Math.log10(m) * spacing;
              draw.fade(pen.seg([xm, top], [xm, top + rh * (m === 5 ? 0.4 : 0.28)], 'fig-ln fig-ln--4'), 300 + (i / n) * 560, 200);
            }
          }
          if (i % every === 0 || e === to) {
            if (e === to && i % every !== 0 && (i % every) * spacing < maxLab + 8) continue;
            const tx = supText(pen, x, top + rh + fs + 8, e, 'fig-text fig-text--2', 'middle', fs);
            draw.fade(tx, 320 + (i / n) * 560, 260);
          }
        }
        // Mark pointers, leaders and labels.
        placed.forEach((m) => {
          const ly = top - 10 - m.row * (fs + 8);
          const ptr = pen.path(`M${num(m.x)} ${num(top - 1)}L${num(m.x - 3.5)} ${num(top - 7)}H${num(m.x + 3.5)}Z`, [[m.x, top]], 'fig-fill fig-fill--1');
          const lead = pen.seg([m.x, top - 7], [m.x, ly + 4], 'fig-ln fig-ln--4');
          const tx = pen.text(m.k.x, ly, m.t, 'fig-text fig-text--ink', m.k.anchor);
          const d0 = 900 + m.i * 120;
          draw.fade(ptr, d0, 200).stroke(lead, d0 + 60, 260).fade(tx, d0 + 200, 300, 2);
        });
      },
      1,
      3,
    );
  });
}

export type { Pt };
