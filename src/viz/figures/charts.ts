/* Chart-like figures: unit-chain (boxes joined by arrows, each arrow carrying
 * its factor) and table (a clean ruled table with an optional highlighted
 * row). Text is the spec's own; nothing is worked out. */
import type { FigureSpec } from '../../types';
import type { FigureHandle, FigureOptions } from '../index';
import { clamp, fitText, mountMeasured, renderFitted, str, textW, wrapText } from './px';

type Spec<K extends FigureSpec['kind']> = Extract<FigureSpec, { kind: K }>;

/* ──────────────────────────────────────────────────────────────────────────
 * unit-chain: in a row when it fits, else a column with factors beside it.
 * ────────────────────────────────────────────────────────────────────────── */

function factorText(f: string): string {
  if (!f) return '';
  return /^(×|÷|\*|x\s|\/)/.test(f) ? f.replace(/^\*\s*/, '× ').replace(/^x\s/, '× ') : `× ${f}`;
}

export function mountUnitChain(container: HTMLElement, spec: Spec<'unit-chain'>, opts: FigureOptions): FigureHandle {
  const start = str(spec.start);
  const steps = (Array.isArray(spec.steps) ? spec.steps : []).slice(0, 8).map((s) => ({ factor: factorText(str(s?.factor)), to: str(s?.to) }));
  const boxes = [start, ...steps.map((s) => s.to)];
  const label =
    `A unit conversion chain starting at ${start || 'a quantity'}` +
    (steps.length ? `: ${steps.map((s) => `${s.factor ? `${s.factor.replace(/^×/, 'times')} ` : ''}gives ${s.to || 'a new quantity'}`).join(', then ')}.` : '.');

  return mountMeasured(container, 'unit-chain', opts, label, (c) => {
    const { w, draw, fs } = c;
    const vfs = fs + 1;
    const ffs = fs;
    const padX = 12;
    const bh = vfs + 18;
    const bw = boxes.map((b) => Math.max(44, textW(b, vfs) + padX * 2));
    const aw = steps.map((s) => Math.max(40, textW(s.factor, ffs) + 16));
    const rowW = bw.reduce((a, b) => a + b, 0) + aw.reduce((a, b) => a + b, 0);
    const horizontal = rowW <= w - 2;

    if (horizontal) {
      return renderFitted(
        c,
        (pen) => {
          let x = 0;
          const y = ffs + 12;
          boxes.forEach((b, i) => {
            const d0 = i * 260;
            draw.stroke(pen.rect(x, y, bw[i], bh, 'fig-ln fig-ln--1'), d0, 520);
            draw.fade(pen.text(x + bw[i] / 2, y + bh / 2 + vfs * 0.36, b, 'fig-text fig-text--value', 'middle', vfs), d0 + 200, 320);
            x += bw[i];
            if (i < steps.length) {
              const a0 = x + 5;
              const a1 = x + aw[i] - 5;
              const ym = y + bh / 2;
              draw.stroke(pen.seg([a0, ym], [a1 - 5, ym], 'fig-ln fig-ln--2'), d0 + 320, 260);
              draw.fade(pen.head([a1, ym], 0, 7, 2.6, 'fig-fill fig-fill--2'), d0 + 540, 140);
              draw.fade(pen.text((a0 + a1) / 2, y - 7, steps[i].factor, 'fig-text', 'middle', ffs), d0 + 360, 320);
              x += aw[i];
            }
          });
        },
        1,
        3,
      );
    }

    // Column: equal boxes, arrows down, factors to the right of each arrow.
    const colW = clamp(Math.max(...bw), 60, Math.max(60, w * 0.55));
    const boxChars = (colW - padX * 2) / (vfs * 0.64);
    const lines = boxes.map((b) => wrapText(b, boxChars, 3));
    const facW = Math.max(40, w - colW / 2 - 18 - 4 - colW / 2);
    const facLines = steps.map((s) => wrapText(s.factor, facW / (ffs * 0.64), 3));
    return renderFitted(
      c,
      (pen) => {
        let y = 0;
        const cx = colW / 2;
        lines.forEach((ls, i) => {
          const h = Math.max(bh, ls.length * vfs * 1.35 + 14);
          const d0 = i * 260;
          draw.stroke(pen.rect(0, y, colW, h, 'fig-ln fig-ln--1'), d0, 520);
          draw.fade(pen.lines(cx, y + h / 2, ls, 'fig-text fig-text--value', 'middle', vfs), d0 + 200, 320);
          y += h;
          if (i < steps.length) {
            const fl = facLines[i];
            const ah = Math.max(34, fl.length * ffs * 1.35 + 14);
            draw.stroke(pen.seg([cx, y + 5], [cx, y + ah - 10], 'fig-ln fig-ln--2'), d0 + 320, 260);
            draw.fade(pen.head([cx, y + ah - 5], Math.PI / 2, 7, 2.6, 'fig-fill fig-fill--2'), d0 + 540, 140);
            draw.fade(pen.lines(cx + 12, y + ah / 2, fl, 'fig-text', 'start', ffs), d0 + 360, 320);
            y += ah;
          }
        });
      },
      1,
      3,
    );
  });
}

/* ──────────────────────────────────────────────────────────────────────────
 * table
 * ────────────────────────────────────────────────────────────────────────── */

export function mountTable(container: HTMLElement, spec: Spec<'table'>, opts: FigureOptions): FigureHandle {
  const head = (Array.isArray(spec.head) ? spec.head : []).slice(0, 8).map(str);
  const rows = (Array.isArray(spec.rows) ? spec.rows : [])
    .slice(0, 30)
    .map((r) => (Array.isArray(r) ? r.slice(0, 8).map(str) : []));
  const cols = clamp(Math.max(head.length, ...rows.map((r) => r.length), 1), 1, 8);
  const hl = Number.isInteger(spec.highlight) && (spec.highlight as number) >= 0 && (spec.highlight as number) < rows.length ? (spec.highlight as number) : -1;
  const cell = (r: string[], j: number) => r[j] ?? '';
  const label =
    `A table with ${cols} column${cols === 1 ? '' : 's'}${head.some(Boolean) ? ` (${head.filter(Boolean).join(', ')})` : ''} and ${rows.length} row${rows.length === 1 ? '' : 's'}. ` +
    rows.map((r, i) => `Row ${i + 1}: ${Array.from({ length: cols }, (_, j) => cell(r, j) || 'blank').join(', ')}.`).join(' ') +
    (hl >= 0 ? ` Row ${hl + 1} is highlighted.` : '');

  return mountMeasured(container, 'table', opts, label, (c) => {
    const { w, draw, fs } = c;
    const vfs = fs + 1;
    const hfs = fs;
    const natural = Array.from({ length: cols }, (_, j) => Math.max(textW(head[j] ?? '', hfs), ...rows.map((r) => textW(cell(r, j), vfs)), 14));
    let padX = 16;
    let sum = natural.reduce((a, b) => a + b, 0);
    if (sum + cols * padX * 2 > w - 2) padX = 9;
    const avail = w - 2 - cols * padX * 2;
    const widths = sum <= avail ? natural.slice() : natural.map((n) => Math.max(24, (n / sum) * avail));
    sum = widths.reduce((a, b) => a + b, 0);
    const colW = widths.map((cw) => cw + padX * 2);
    const tableW = Math.min(w - 2, Math.max(sum + cols * padX * 2, Math.min(w - 2, 220)));
    const extra = (tableW - colW.reduce((a, b) => a + b, 0)) / cols;
    const cw = colW.map((x) => x + Math.max(0, extra));
    const xs = cw.reduce<number[]>((acc, x, i) => [...acc, acc[i] + x], [0]);
    const wrapCell = (t: string, j: number, size: number) => wrapText(t, widths[j] / (size * 0.64), 3).map((l) => fitText(l, widths[j] + 2, size));
    const headLines = Array.from({ length: cols }, (_, j) => wrapCell(head[j] ?? '', j, hfs));
    const bodyLines = rows.map((r) => Array.from({ length: cols }, (_, j) => wrapCell(cell(r, j), j, vfs)));
    const lh = 1.35;
    const padY = 9;
    const headH = head.some(Boolean) ? Math.max(...headLines.map((l) => l.length)) * hfs * lh + padY * 2 : 0;
    const rowH = bodyLines.map((r) => Math.max(...r.map((l) => l.length)) * vfs * lh + padY * 2);

    return renderFitted(
      c,
      (pen) => {
        const W = xs[cols];
        let y = 0;
        draw.stroke(pen.seg([0, y], [W, y], 'fig-ln fig-ln--2'), 0, 600);
        if (headH > 0) {
          const g = pen.g();
          headLines.forEach((ls, j) => {
            const t = pen.lines(xs[j] + cw[j] / 2, y + headH / 2, ls, 'fig-text fig-text--head', 'middle', hfs);
            if (t) g?.append(t);
          });
          draw.fade(g, 160, 360);
          y += headH;
          draw.stroke(pen.seg([0, y], [W, y], 'fig-ln fig-ln--2'), 120, 600);
        }
        const top = y;
        rowH.forEach((h, i) => {
          const isHl = i === hl;
          const d0 = 280 + i * 90;
          if (isHl) {
            draw.fade(pen.rect(0, y, W, h, 'fig-area'), d0, 360);
            draw.fade(pen.seg([0, y + 3], [0, y + h - 3], 'fig-ln fig-ln--1 fig-ln--ray'), d0, 360);
            draw.fade(pen.seg([W, y + 3], [W, y + h - 3], 'fig-ln fig-ln--1 fig-ln--ray'), d0, 360);
          }
          const g = pen.g();
          bodyLines[i].forEach((ls, j) => {
            const t = pen.lines(xs[j] + cw[j] / 2, y + h / 2, ls, hl >= 0 && !isHl ? 'fig-text fig-text--cell fig-text--2' : 'fig-text fig-text--value', 'middle', vfs);
            if (t) g?.append(t);
          });
          draw.fade(g, d0 + 60, 320, 2);
          y += h;
          draw.stroke(pen.seg([0, y], [W, y], i === rowH.length - 1 ? 'fig-ln fig-ln--2' : 'fig-ln fig-ln--4'), d0, 520);
        });
        if (!rowH.length) y += 4;
        for (let j = 1; j < cols; j++) draw.fade(pen.seg([xs[j], 0], [xs[j], Math.max(top, y)], 'fig-ln fig-ln--4'), 200, 400);
      },
      1,
      3,
    );
  });
}
