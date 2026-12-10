/* One gear as an SVG line drawing: tooth outline (primary weight), bore with
 * keyway, hub, lightening holes or spoke windows (secondary), pitch circle
 * (chain line). The rotating parts live in `rot`; set its rotation with
 * setGearAngle(). */
import { gearFeatures, gearPath, pitchRadius, polyPath } from './gear-geometry';
import { circle, group, num, path } from './svg';

export interface GearDrawing {
  teeth: number;
  m: number;
  cx: number;
  cy: number;
  /** Static parts (pitch circle). */
  base: SVGGElement;
  /** Rotating parts. */
  rot: SVGGElement;
  outline: SVGPathElement;
  details: SVGGeometryElement[];
  pitch: SVGCircleElement | null;
  /** The outline's path data (for highlight copies). */
  d: string;
}

export function drawGear(teeth: number, m: number, cx: number, cy: number, opts: { pitch?: boolean; details?: boolean } = {}): GearDrawing {
  const base = group('fig-gear');
  const d = gearPath(teeth, m, 0);
  const rot = group('fig-gear-rot');
  const outline = path(d, 'fig-ln fig-ln--1');
  rot.append(outline);
  const details: SVGGeometryElement[] = [];
  if (opts.details !== false) {
    const f = gearFeatures(teeth, m);
    if (f.hubR !== null) details.push(circle(0, 0, f.hubR, 'fig-ln fig-ln--3'));
    details.push(path(polyPath(f.bore), 'fig-ln fig-ln--2'));
    for (const hole of f.holes) details.push(circle(hole.x, hole.y, hole.r, 'fig-ln fig-ln--2'));
    for (const w of f.windows) details.push(path(polyPath(w), 'fig-ln fig-ln--2'));
    rot.append(...details);
  }
  let pitch: SVGCircleElement | null = null;
  if (opts.pitch !== false) {
    pitch = circle(cx, cy, pitchRadius(teeth, m), 'fig-ln fig-ln--4 fig-chain');
    base.append(pitch);
  }
  base.append(rot);
  const g: GearDrawing = { teeth, m, cx, cy, base, rot, outline, details, pitch, d };
  setGearAngle(g, 0);
  return g;
}

/** Rotation in radians (SVG frame: positive = clockwise on screen). */
export function setGearAngle(g: { cx: number; cy: number; rot: SVGGElement }, angle: number, extra: SVGGElement[] = []): void {
  const t = `translate(${num(g.cx)} ${num(g.cy)}) rotate(${num((angle * 180) / Math.PI, 3)})`;
  g.rot.setAttribute('transform', t);
  for (const e of extra) e.setAttribute('transform', t);
}
