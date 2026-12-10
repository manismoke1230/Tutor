/* fraction-turn: one gear with `count` of its teeth marked and an arc that
 * sweeps the same angle from a start index at 12 o'clock. No fraction text:
 * counting the teeth is the learner's job. */
import type { FigureHandle, FigureOptions } from '../index';
import { openPath, outlineRun, polyPath, toothOutline } from '../gear-geometry';
import { drawGear } from '../gear-svg';
import { DrawIn, isReduced } from '../runtime';
import { arcD, arrowHeadD, frame, group, line, path, type Box } from '../svg';
import { cleanTeeth } from './gears';

const DESIGN_W = 420;

export function mountFractionTurn(
  container: HTMLElement,
  spec: { teeth: number; count: number; name?: string },
  opts: FigureOptions,
): FigureHandle {
  const size = opts.size ?? 'inline';
  const rm = isReduced(opts.reducedMotion);
  const T = cleanTeeth(spec.teeth);
  const count = Math.max(0, Math.min(T, Math.round(Number.isFinite(spec.count) ? spec.count : 0)));
  const step = (Math.PI * 2) / T;
  const start = -Math.PI / 2;
  // Tooth centres sit half a pitch after the index, so the index falls in a space.
  const phase = start + step / 2;

  const raM = T / 2 + 1;
  const sweepM = raM + 1.5;
  const reachM = sweepM + 1.6;
  const m = DESIGN_W / (2 * reachM);
  const pad = 6;
  const vb: Box = { x: -reachM * m - pad, y: -reachM * m - pad, w: 2 * reachM * m + 2 * pad, h: 2 * reachM * m + 2 * pad };
  const label =
    `A ${T}-tooth${spec.name ? ` ${spec.name}` : ''} gear. ${count} of its teeth are marked, ` +
    `starting at the top and going clockwise, with an arc showing how far the gear turns.`;
  const withLegend = true;
  const f = frame('fraction-turn', size, vb, label, withLegend);
  const svg = f.svg;
  const draw = new DrawIn(svg);

  // Centre lines.
  const centre = group('fig-centres');
  const reach = reachM * m;
  centre.append(
    line(-reach, 0, reach, 0, 'fig-ln fig-ln--4 fig-chain'),
    line(0, -(raM + 0.6) * m, 0, vb.y + vb.h, 'fig-ln fig-ln--4 fig-chain'),
  );
  svg.append(centre);

  // The gear, turned so the index at 12 o'clock falls in a tooth space.
  const gear = drawGear(T, m, 0, 0);
  gear.rot.setAttribute('transform', `rotate(${((phase * 180) / Math.PI).toFixed(4)})`);
  svg.append(gear.base);

  // Marked teeth, counted clockwise from the index: a faint fill on each tooth
  // and the outline over them traced a little heavier.
  const marked = group('fig-marked');
  const teethEls: SVGPathElement[] = [];
  for (let i = 0; i < count; i++) {
    const el = path(polyPath(toothOutline(T, m, phase + i * step)), 'fig-hl-fill');
    teethEls.push(el);
    marked.append(el);
  }
  const run = count > 0 ? path(openPath(outlineRun(T, m, phase, 0, count)), 'fig-ln fig-ln--hl fig-ln--run') : null;
  if (run) marked.append(run);
  svg.append(marked);

  // Index (start) marker: a radial line through the space at the top, plus a small pointer.
  const sweepR = sweepM * m;
  const idx = group('fig-index');
  const idxLine = line(0, -(raM - 1.6) * m, 0, -(sweepR + 0.95 * m), 'fig-ln fig-ln--2');
  const ptr = path(arrowHeadD(0, -(sweepR - 0.35 * m), Math.PI / 2, 0.75 * m, 0.3 * m), 'fig-fill fig-fill--2');
  idx.append(idxLine, ptr);
  svg.append(idx);

  // End marker + sweep arc with arrowhead.
  const end = start + count * step;
  let sweep: SVGPathElement | null = null;
  let head: SVGPathElement | null = null;
  let endLine: SVGLineElement | null = null;
  if (count > 0) {
    endLine = line(
      Math.cos(end) * (raM - 1.6) * m,
      Math.sin(end) * (raM - 1.6) * m,
      Math.cos(end) * (sweepR + 0.6 * m),
      Math.sin(end) * (sweepR + 0.6 * m),
      'fig-ln fig-ln--3 fig-dash',
    );
    const gap = Math.min(0.3 * step, 0.08);
    sweep = path(arcD(0, 0, sweepR, start + 0.02, end - gap), 'fig-ln fig-ln--1');
    const len = Math.max(8, 0.7 * m);
    const tx = Math.cos(end) * sweepR;
    const ty = Math.sin(end) * sweepR;
    head = path(arrowHeadD(tx, ty, end + Math.PI / 2, len, len * 0.3), 'fig-fill fig-fill--1');
    svg.append(endLine, sweep, head);
  }

  const call = f.callout(0, [
    { text: `${T}T`, cls: 'fig-callout-main' },
    ...(spec.name ? [{ text: spec.name, cls: 'fig-callout-name' }] : []),
  ]);

  // Choreography: gear draws, index drops in, then the sweep runs and the
  // passed teeth light up in step with it.
  draw.fade(centre, 0, 420).fade(gear.pitch, 120, 480).stroke(gear.outline, 60, 860);
  gear.details.forEach((d, j) => draw.stroke(d, 360 + j * 40, 480));
  draw.stroke(idxLine, 420, 380).fade(ptr, 640, 240);
  const sweepStart = 700;
  const sweepDur = Math.min(900, 260 + count * 36);
  const sweepEase = 'cubic-bezier(0.3, 0, 0.7, 1)';
  draw.stroke(sweep, sweepStart, sweepDur, sweepEase).stroke(run, sweepStart, sweepDur, sweepEase);
  teethEls.forEach((el, i) => draw.fade(el, sweepStart + ((i + 0.5) / Math.max(1, count)) * sweepDur - 80, 260));
  draw.fade(head, sweepStart + sweepDur - 60, 220).fade(endLine, sweepStart + sweepDur - 40, 320);
  draw.fade(call, 760, 460, 4);

  container.append(f.root);
  if (opts.drawIn !== false && !rm) void draw.play();

  return {
    el: f.root,
    replay() {
      if (!isReduced(opts.reducedMotion)) void draw.play();
    },
    destroy() {
      draw.cancel();
      f.root.remove();
    },
  };
}
