/* gear-pair and gear-train: a row of meshing spur gears drawn like an
 * engineering plate. Driver on the left. Labels sit in a legend under each
 * gear, joined to it by the gear's vertical centre line. Never shows a
 * computed result (driven RPM etc.): these figures appear inside problems. */
import { s } from '../../ui/dom';
import type { FigureHandle, FigureOptions } from '../index';
import { teethPath, trainPhases, visualSpeed } from '../gear-geometry';
import { drawGear, setGearAngle, type GearDrawing } from '../gear-svg';
import { DrawIn, createLoop, isReduced, nextId, watchSize } from '../runtime';
import { arcD, arrowHeadD, circle, declutter, frame, group, line, path, type Box } from '../svg';

export interface GearRowSpec {
  kind: 'gear-pair' | 'gear-train';
  teeth: number[];
  names?: (string | undefined)[];
  driverRpm?: number;
  labels: boolean;
  highlightMesh: boolean;
  animate: boolean;
}

/** Whole tooth count in a drawable range. */
export function cleanTeeth(t: number): number {
  return Number.isFinite(t) ? Math.min(240, Math.max(4, Math.round(t))) : 12;
}

export function fmtNumber(v: number): string {
  if (!Number.isFinite(v)) return '';
  if (Number.isInteger(v)) return String(v);
  return v.toFixed(1).replace(/\.0$/, '');
}

const EXT = 1.6; // centre-line overshoot beyond the tip circle, in modules
const DESIGN_W = 640; // user units across the drawing

function describe(spec: GearRowSpec, teeth: number[]): string {
  const rpm = spec.driverRpm !== undefined && Number.isFinite(spec.driverRpm) ? `, the first turning at ${fmtNumber(spec.driverRpm)} RPM` : '';
  const named = (i: number) => {
    const n = spec.names?.[i];
    return n ? `${teeth[i]}-tooth ${n} gear` : `${teeth[i]}-tooth gear`;
  };
  if (spec.kind === 'gear-pair' && teeth.length === 2) {
    return `Two meshing gears: a ${named(0)} driving a ${named(1)}${rpm}.`;
  }
  return `A row of ${teeth.length} meshing gears, left to right: ${teeth.map((_, i) => named(i)).join(', ')}${rpm}.`;
}

export function mountGearRow(container: HTMLElement, spec: GearRowSpec, opts: FigureOptions): FigureHandle {
  const size = opts.size ?? 'inline';
  const rm = isReduced(opts.reducedMotion);
  const teeth = (spec.teeth.length ? spec.teeth : [12, 36]).map(cleanTeeth);
  const n = teeth.length;

  // Layout in modules: centres on one horizontal line, each meshing with the next.
  const xsM: number[] = [0];
  for (let i = 1; i < n; i++) xsM.push(xsM[i - 1] + (teeth[i - 1] + teeth[i]) / 2);
  const raM = teeth.map((t) => t / 2 + 1);
  const reach = Math.max(...raM) + EXT;
  const leftM = xsM[0] - raM[0] - EXT;
  const rightM = xsM[n - 1] + raM[n - 1] + EXT;
  const m = DESIGN_W / (rightM - leftM);
  const pad = 6;
  const vb: Box = { x: leftM * m - pad, y: -reach * m - pad, w: (rightM - leftM) * m + 2 * pad, h: 2 * reach * m + 2 * pad };
  const cy = 0;
  const xs = xsM.map((x) => x * m);

  const hasLegend = spec.labels || !!spec.names?.some(Boolean) || spec.driverRpm !== undefined;
  const f = frame(spec.kind, size, vb, describe(spec, teeth), hasLegend);
  const svg = f.svg;
  const defs = s('defs');
  svg.append(defs);

  const draw = new DrawIn(svg);

  // Centre lines (static): one horizontal through all centres, one vertical per gear.
  const centre = group('fig-centres');
  const hLine = line(vb.x + pad * 0.4, cy, vb.x + vb.w - pad * 0.4, cy, 'fig-ln fig-ln--4 fig-chain');
  centre.append(hLine);
  const vLines = xs.map((x, i) => {
    const top = cy - (raM[i] + EXT) * m;
    const bottom = hasLegend ? vb.y + vb.h : cy + (raM[i] + EXT) * m;
    return line(x, top, x, bottom, 'fig-ln fig-ln--4 fig-chain');
  });
  centre.append(...vLines);
  svg.append(centre);

  // Gears.
  const gears: GearDrawing[] = teeth.map((t, i) => drawGear(t, m, xs[i], cy));
  const gearLayer = group('fig-gears');
  gearLayer.append(...gears.map((g) => g.base));
  svg.append(gearLayer);

  // Mesh detail circles: heavier, lightly filled teeth where they pass the contact point.
  const extras: SVGGElement[][] = gears.map(() => []);
  const meshMarks: Element[] = [];
  if (spec.highlightMesh) {
    for (let i = 0; i + 1 < n; i++) {
      const px = xs[i] + (teeth[i] / 2) * m;
      const R = 2.1 * m;
      const id = nextId('fig-mesh');
      defs.append(s('clipPath', { id }, circle(px, cy, R, '')));
      const hl = group('fig-mesh');
      hl.setAttribute('clip-path', `url(#${id})`);
      for (const j of [i, i + 1]) {
        // Faint fill on the teeth only (not the gear body), outline a little heavier.
        const copy = group();
        copy.append(path(teethPath(teeth[j], m), 'fig-hl-fill'), path(gears[j].d, 'fig-ln fig-ln--hl'));
        extras[j].push(copy);
        hl.append(copy);
      }
      const ring = circle(px, cy, R, 'fig-ln fig-ln--3 fig-dash');
      const tick = path(`M${px} ${cy - R - 0.5 * m}V${cy - R - 1.1 * m}`, 'fig-ln fig-ln--3');
      svg.append(hl, ring, tick);
      meshMarks.push(hl, ring, tick);
    }
  }

  // Driver rotation arrow (only with an RPM readout: it marks the input).
  let arrow: SVGPathElement | null = null;
  let arrowHead: SVGPathElement | null = null;
  if (spec.driverRpm !== undefined) {
    const R = (raM[0] + 0.85) * m;
    const a0 = Math.PI * 1.1;
    const a1 = Math.PI * 1.36;
    arrow = path(arcD(xs[0], cy, R, a0, a1), 'fig-ln fig-ln--2');
    const tipX = xs[0] + R * Math.cos(a1);
    const tipY = cy + R * Math.sin(a1);
    const len = Math.max(7, 0.55 * m);
    arrowHead = path(arrowHeadD(tipX + len * 0.5 * -Math.sin(a1), tipY + len * 0.5 * Math.cos(a1), a1 + Math.PI / 2, len, len * 0.32), 'fig-fill fig-fill--2');
    svg.append(arrow, arrowHead);
  }

  // Legend: tooth count, name, driver RPM.
  const callouts: HTMLElement[] = [];
  if (hasLegend) {
    teeth.forEach((t, i) => {
      const lines: { text: string; cls: string }[] = [];
      if (spec.labels) lines.push({ text: `${t}T`, cls: 'fig-callout-main' });
      const name = spec.names?.[i];
      if (name) lines.push({ text: name, cls: 'fig-callout-name' });
      if (i === 0 && spec.driverRpm !== undefined && Number.isFinite(spec.driverRpm)) {
        lines.push({ text: `${fmtNumber(spec.driverRpm)} RPM`, cls: 'fig-callout-read' });
      }
      if (lines.length) callouts.push(f.callout(xs[i], lines));
    });
  }

  // Motion: exact ratio, every frame computed from the driver angle (no drift).
  let phi = 0;
  const omega = visualSpeed(spec.driverRpm, teeth);
  const apply = () => {
    const ph = trainPhases(teeth, phi);
    gears.forEach((g, i) => setGearAngle(g, ph[i], extras[i]));
  };
  apply();

  const spin = spec.animate && !rm;
  const wantDraw = opts.drawIn !== false && !rm;
  let rampT = wantDraw ? -0.75 : 0;
  const loop = createLoop(f.root, (dt) => {
    rampT += dt;
    const x = Math.min(1, Math.max(0, rampT / 1.4));
    phi += omega * dt * x * x * (3 - 2 * x);
    apply();
  });

  // Draw-in choreography (~1.1 s).
  draw.fade(centre, 0, 450);
  gears.forEach((g, i) => {
    draw.fade(g.pitch, 120 + i * 90, 500);
    draw.stroke(g.outline, 60 + i * 140, 900);
    g.details.forEach((d, j) => draw.stroke(d, 380 + i * 120 + j * 35, 520));
  });
  meshMarks.forEach((el) => draw.fade(el, 760, 420));
  draw.stroke(arrow, 640, 420).fade(arrowHead, 920, 260);
  callouts.forEach((c, i) => draw.fade(c, 640 + i * 70, 460, 4));

  container.append(f.root);
  if (wantDraw) void draw.play();
  if (spin) loop.start();

  // Labels: keep neighbours apart at every width (re-check on resize and once fonts land).
  let alive = true;
  const tidy = () => alive && declutter(f.legend);
  tidy();
  const unwatch = f.legend ? watchSize(f.plate, tidy) : () => undefined;
  document.fonts?.ready.then(tidy, () => undefined);

  return {
    el: f.root,
    replay() {
      if (!isReduced(opts.reducedMotion)) void draw.play();
    },
    destroy() {
      alive = false;
      unwatch();
      loop.destroy();
      draw.cancel();
      f.root.remove();
    },
  };
}
