/* Machine figures: an engine cylinder in section, a slider-crank (crank,
 * connecting rod, piston in its guide) and a level balance beam. */
import type { FigureSpec } from '../../types';
import type { FigureHandle, FigureOptions } from '../index';
import { arcD, num } from '../svg';
import { clamp, drawScaled, fin, fitText, mountMeasured, renderFitted, str, textW, wrapText, type Pen, type Pt } from './px';

type Spec<K extends FigureSpec['kind']> = Extract<FigureSpec, { kind: K }>;

/** Section hatching for a wall or head (45° lines, no fill). */
function section(pen: Pen, x0: number, y0: number, x1: number, y1: number): SVGGElement | null {
  return pen.hatch(
    [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ],
    5,
    'fig-ln fig-ln--4',
    false,
  );
}

/** A dimension line between a and b with arrowheads at both ends. */
function dimension(pen: Pen, a: Pt, b: Pt, cls = 'fig-ln fig-ln--3'): (SVGElement | null)[] {
  const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const ux = Math.cos(ang);
  const uy = Math.sin(ang);
  return [
    pen.seg([a[0] + ux * 5, a[1] + uy * 5], [b[0] - ux * 5, b[1] - uy * 5], cls),
    pen.head(a, ang + Math.PI, 6.5, 2.3, 'fig-fill fig-fill--3'),
    pen.head(b, ang, 6.5, 2.3, 'fig-fill fig-fill--3'),
  ];
}

/* ──────────────────────────────────────────────────────────────────────────
 * cylinder: bore across the top, stroke down the side, piston at the bottom.
 * ────────────────────────────────────────────────────────────────────────── */

export function mountCylinder(container: HTMLElement, spec: Spec<'cylinder'>, opts: FigureOptions): FigureHandle {
  const bore = str(spec.boreLabel);
  const stroke = str(spec.strokeLabel);
  const vol = str(spec.volumeLabel);
  const label =
    `An engine cylinder cut in half, with the piston at the bottom of its travel. ` +
    `The bore (the inside width) is marked across the top${bore ? `, labeled ${bore}` : ''}. ` +
    `The stroke (how far the piston travels, from the dashed top line down to the piston) is marked down the side${stroke ? `, labeled ${stroke}` : ''}.` +
    (vol ? ` The space the piston sweeps is labeled ${vol}.` : '');

  return mountMeasured(container, 'cylinder', opts, label, (c) => {
    const { draw, fs, size } = c;
    const vfs = fs + 1;
    const lbl = 'fig-text fig-text--value';
    const build = (pen: Pen, k: number) => {
      const B = 2 * k; // half bore
      const t = 0.42 * k; // wall thickness
      const hh = 0.7 * k;
      const tdc = hh + 0.45 * k;
      const bdc = tdc + 4.2 * k;
      const ph = 1.9 * k;
      const yb = bdc + ph + 0.35 * k;
      const xo = B + t;
      // Swept space between top and bottom of travel.
      draw.fade(pen.rect(-B, tdc, 2 * B, bdc - tdc, 'fig-area'), 900, 500);
      // Head and walls in section.
      draw.fade(section(pen, -xo, 0, xo, hh), 300, 420);
      draw.fade(section(pen, -xo, hh, -B, yb), 340, 420).fade(section(pen, B, hh, xo, yb), 340, 420);
      draw.stroke(pen.poly([[-B, yb], [-B, hh], [B, hh], [B, yb]], 'fig-ln fig-ln--1'), 0, 900);
      draw.stroke(pen.poly([[-xo, yb], [-xo, 0], [xo, 0], [xo, yb]], 'fig-ln fig-ln--1'), 40, 900);
      draw.stroke(pen.seg([-xo, yb], [-B, yb], 'fig-ln fig-ln--1'), 800, 160).stroke(pen.seg([B, yb], [xo, yb], 'fig-ln fig-ln--1'), 800, 160);
      // Spark plug stub on the head.
      draw.fade(pen.rect(-0.22 * k, -0.42 * k, 0.44 * k, 0.42 * k, 'fig-ln fig-ln--2'), 600, 300);
      // Top of travel, dashed.
      draw.stroke(pen.seg([-B, tdc], [B, tdc], 'fig-ln fig-ln--2 fig-dash'), 700, 420);
      // Piston at the bottom of travel, rings, wrist pin, rod.
      const g = 0.05 * k;
      draw.stroke(pen.poly([[-B + g, bdc + ph], [-B + g, bdc], [B - g, bdc], [B - g, bdc + ph]], 'fig-ln fig-ln--1'), 500, 800);
      for (const y of [0.22, 0.42, 0.62]) draw.fade(pen.seg([-B + g, bdc + y * k], [B - g, bdc + y * k], 'fig-ln fig-ln--3'), 1000, 260);
      const pin: Pt = [0, bdc + ph * 0.58];
      draw.fade(pen.circ(pin, 0.26 * k, 'fig-ln fig-ln--2'), 1050, 260);
      draw.stroke(pen.seg([-0.32 * k, pin[1]], [-0.5 * k, yb + 1.1 * k], 'fig-ln fig-ln--2'), 1100, 420);
      draw.stroke(pen.seg([0.32 * k, pin[1]], [0.5 * k, yb + 1.1 * k], 'fig-ln fig-ln--2'), 1100, 420);
      // Bore: dimension above the head.
      const dy = -0.42 * k - 14;
      draw.stroke(pen.seg([-B, -4], [-B, dy - 5], 'fig-ln fig-ln--3'), 1200, 200).stroke(pen.seg([B, -4], [B, dy - 5], 'fig-ln fig-ln--3'), 1200, 200);
      dimension(pen, [-B, dy], [B, dy]).forEach((el, i) => draw.fade(el, 1300 + i * 60, 300));
      draw.fade(pen.text(0, dy - 7, fitText(bore, 260, vfs), lbl, 'middle', vfs), 1450, 320, 2);
      // Stroke: dimension down the right side.
      const dx = xo + 18;
      draw.stroke(pen.seg([B + 4, tdc], [dx + 5, tdc], 'fig-ln fig-ln--3'), 1300, 200).stroke(pen.seg([B + 4, bdc], [dx + 5, bdc], 'fig-ln fig-ln--3'), 1300, 200);
      dimension(pen, [dx, tdc], [dx, bdc]).forEach((el, i) => draw.fade(el, 1400 + i * 60, 300));
      const sl = fitText(stroke, 200, vfs);
      draw.fade(pen.text(dx + 9, (tdc + bdc) / 2 + vfs * 0.36, sl, lbl, 'start', vfs), 1550, 320, 2);
      if (vol) draw.fade(pen.text(0, (tdc + bdc) / 2 + vfs * 0.36, fitText(vol, 2 * B - 8, vfs), `${lbl} fig-text--halo`, 'middle', vfs), 1650, 320, 2);
    };
    const kMax = size === 'hero' ? 44 : size === 'small' ? 19 : 31;
    return drawScaled(c, build, kMax, 6);
  });
}

/* ──────────────────────────────────────────────────────────────────────────
 * crank: slider-crank in a vertical guide. θ is measured from the horizontal
 * centre line; the pin runs on a dashed circle of radius r (the unit circle,
 * scaled); the pin height is the dashed drop from the pin to the centre line.
 * The r and h labels sit beside the drawing with thin leaders, so they never
 * collide with the moving parts.
 * ────────────────────────────────────────────────────────────────────────── */

const ROD = 2.1;

interface CrankRefs {
  k: number;
  arm: SVGLineElement | null;
  pin: SVGCircleElement | null;
  rod: SVGLineElement | null;
  piston: SVGRectElement | null;
  wrist: SVGCircleElement | null;
  drop: SVGLineElement | null;
  hLab: SVGTextElement | null;
  arc: SVGPathElement | null;
  tLab: SVGTextElement | null;
  rLead: SVGLineElement | null;
  rLab: SVGTextElement | null;
  rAt: Pt;
}

function crankPose(k: number, th: number) {
  const P: Pt = [k * Math.cos(th), -k * Math.sin(th)];
  const Q: Pt = [0, -(k * Math.sin(th) + Math.sqrt(Math.max(0, (ROD * k) ** 2 - (k * Math.cos(th)) ** 2)))];
  return { P, Q };
}

/** Where θ's arc and label go for a crank at angle th (radians, 0 ≤ th < 2π). */
function thetaMark(k: number, th: number, fs: number): { r: number; at: Pt } {
  const tw = textW('θ', fs);
  const rho = Math.hypot(tw / 2, fs * 0.5) * 0.95;
  const bis = -th / 2;
  const along = Math.abs(Math.cos(bis)) * (tw / 2) + Math.abs(Math.sin(bis)) * fs * 0.45;
  const base = clamp(0.3 * k, 12, 26);
  const fit = (rho + 3) / Math.sin(clamp(th / 2, 0.05, Math.PI / 2));
  const D = Math.max(base + 4 + along, Math.min(fit, 0.8 * k));
  const r = Math.max(base * 0.7, Math.min(base, D - rho - 3));
  return { r, at: [Math.cos(bis) * D, Math.sin(bis) * D] };
}

export function mountCrank(container: HTMLElement, spec: Spec<'crank'>, opts: FigureOptions): FigureHandle {
  const deg = ((fin(spec.angleDeg, 40) % 360) + 360) % 360;
  let theta = (deg * Math.PI) / 180;
  const rl = str(spec.radiusLabel);
  const hl = str(spec.heightLabel);
  const animate = spec.animate === true;
  const label =
    `A crank and piston: the crank turns about its centre at an angle θ from the horizontal, and a rod links the crank pin to a piston that slides in a guide. ` +
    `The pin travels on a dashed circle` +
    (rl ? `; the crank radius is labeled ${rl}` : '') +
    (hl ? `; the height of the crank pin above the centre line is marked with a dashed line, labeled ${hl}` : '') +
    (animate ? '. The crank turns slowly' : '') +
    '.';
  let refs: CrankRefs | null = null;

  const pose = (r: CrankRefs, th: number, fs: number) => {
    const { k } = r;
    const { P, Q } = crankPose(k, th);
    const set = (el: Element | null, attrs: Record<string, number | string>) => {
      if (el) for (const [a, v] of Object.entries(attrs)) el.setAttribute(a, typeof v === 'number' ? num(v) : v);
    };
    set(r.arm, { x1: 0, y1: 0, x2: P[0], y2: P[1] });
    set(r.pin, { cx: P[0], cy: P[1] });
    set(r.rod, { x1: P[0], y1: P[1], x2: Q[0], y2: Q[1] });
    set(r.piston, { y: Q[1] - 0.4 * k });
    set(r.wrist, { cx: Q[0], cy: Q[1] });
    const showDrop = Math.abs(P[1]) > 9;
    const vis = showDrop ? 'visible' : 'hidden';
    set(r.drop, { x1: P[0], y1: P[1], x2: P[0], y2: 0, visibility: vis });
    // The height label rides beside the drop, on its outer side.
    const out = P[0] >= 0 ? 1 : -1;
    set(r.hLab, { x: P[0] + out * 9, y: P[1] / 2 + (fs + 1) * 0.36, 'text-anchor': out > 0 ? 'start' : 'end', visibility: vis });
    set(r.rLead, { x1: r.rAt[0] - 5, y1: r.rAt[1] - 4, x2: P[0] * 0.55, y2: P[1] * 0.55 });
    const mk = thetaMark(k, th, fs);
    r.arc?.setAttribute('d', th > 0.03 ? arcD(0, 0, mk.r, 0, -th) : '');
    set(r.tLab, { x: mk.at[0], y: mk.at[1] + fs * 0.36, visibility: th > 0.12 && th < Math.PI * 2 - 0.12 ? 'visible' : 'hidden' });
  };

  return mountMeasured(container, 'crank', opts, label, (c) => {
    const { draw, fs, size } = c;
    const vfs = fs + 1;
    const lbl = 'fig-text fig-text--value';
    const build = (pen: Pen, k: number) => {
      const pw = 1.05 * k;
      const wallX = pw / 2 + 0.05 * k;
      const top = -(1 + ROD) * k - 0.4 * k - 0.15 * k;
      const bottom = -(ROD - 1) * k + 0.3 * k;
      // Static parts: centre line, the pin's path, guide walls.
      draw.fade(pen.seg([-k - 12, 0], [k + 12, 0], 'fig-ln fig-ln--4 fig-chain'), 0, 400);
      draw.stroke(pen.arc([0, 0], k, -Math.PI / 2, Math.PI * 1.5, 'fig-ln fig-ln--3 fig-dash'), 0, 900);
      draw.stroke(pen.seg([-wallX, bottom], [-wallX, top], 'fig-ln fig-ln--1'), 100, 700).stroke(pen.seg([wallX, bottom], [wallX, top], 'fig-ln fig-ln--1'), 100, 700);
      const wallHatch = (x0: number, x1: number) =>
        pen.hatch(
          [
            [x0, top],
            [x1, top],
            [x1, bottom],
            [x0, bottom],
          ],
          5,
          'fig-ln fig-ln--4',
          false,
        );
      draw.fade(wallHatch(-wallX - 7, -wallX), 400, 400).fade(wallHatch(wallX, wallX + 7), 400, 400);
      // The radius callout sits up and to the right of the pin's circle, with a leader.
      const rAt: Pt = [k + 18, -0.95 * k];
      const rLab = rl ? pen.text(rAt[0], rAt[1], fitText(rl, 180, vfs), lbl, 'start', vfs) : null;
      const hText = fitText(hl, 160, vfs);
      const hLab = hl ? pen.text(0, 0, hText, `${lbl} fig-text--halo`, 'start', vfs) : null;
      if (hl) {
        // Room for the height label on either side, wherever the pin is.
        pen.extend(-k - 9 - textW(hText, vfs), 0);
        pen.extend(k + 9 + textW(hText, vfs), 0);
      }
      // Moving parts (placed by pose()).
      const { P, Q } = crankPose(k, theta);
      pen.extend(-pw / 2 - 2, top);
      pen.extend(k + 6, k + 6);
      pen.extend(-k - 6, k + 6);
      const drop = hl ? pen.seg(P, [P[0], 0], 'fig-ln fig-ln--2 fig-dash') : null;
      const rLead = rl ? pen.seg(P, P, 'fig-ln fig-ln--4') : null;
      const arc = pen.path('M0 0', [], 'fig-ln fig-ln--2');
      const piston = pen.rect(-pw / 2, Q[1] - 0.4 * k, pw, 0.7 * k, 'fig-hole fig-ln fig-ln--1');
      const rod = pen.seg(P, Q, 'fig-ln fig-ln--1');
      const wrist = pen.circ(Q, 0.11 * k, 'fig-hole fig-ln fig-ln--1');
      const arm = pen.seg([0, 0], P, 'fig-ln fig-ln--1 fig-ln--ray');
      const hub = pen.circ([0, 0], 0.13 * k, 'fig-hole fig-ln fig-ln--1');
      const pin = pen.circ(P, 0.09 * k + 1.5, 'fig-hole fig-ln fig-ln--1');
      const tLab = pen.text(0, 0, 'θ', 'fig-text fig-text--ink fig-text--halo', 'middle');
      if (!pen.live) return;
      refs = { k, arm, pin, rod, piston, wrist, drop, hLab, arc, tLab, rLead, rLab, rAt };
      pose(refs, theta, fs);
      draw.stroke(arm, 700, 420).fade(hub, 600, 200).fade(pin, 1000, 200).stroke(rod, 900, 520).fade(piston, 800, 360).fade(wrist, 1100, 200);
      draw.stroke(drop, 1200, 360).fade(arc, 1100, 300).fade(tLab, 1200, 300);
      draw.fade(rLead, 1300, 300).fade(rLab, 1300, 300, 2).fade(hLab, 1400, 300, 2);
    };
    const kMax = size === 'hero' ? 90 : size === 'small' ? 38 : 66;
    const height = drawScaled(c, build, kMax, 6);
    return {
      height,
      tick: animate
        ? (dt: number) => {
            theta = (theta + dt * ((Math.PI * 2) / 9)) % (Math.PI * 2);
            if (refs) pose(refs, theta, fs);
          }
        : undefined,
    };
  });
}

/* ──────────────────────────────────────────────────────────────────────────
 * balance: a level beam on a pivot with a pan at each end.
 * ────────────────────────────────────────────────────────────────────────── */

export function mountBalance(container: HTMLElement, spec: Spec<'balance'>, opts: FigureOptions): FigureHandle {
  const left = str(spec.left);
  const right = str(spec.right);
  const note = str(spec.note);
  const label = `A level balance. The left pan holds ${left || 'nothing'}; the right pan holds ${right || 'nothing'}.${note ? ` ${note}` : ''}`;

  return mountMeasured(container, 'balance', opts, label, (c) => {
    const { w, draw, fs, size } = c;
    const vfs = size === 'small' ? fs + 1 : fs + 2;
    const W = Math.min(w - 4, size === 'small' ? 320 : size === 'hero' ? 560 : 460);
    const lw = Math.max(textW(left, vfs), textW(right, vfs));
    const pw = clamp(lw + 28, 76, W * 0.46);
    const maxChars = (pw - 12) / (vfs * 0.64);
    const lLines = wrapText(left, maxChars, 3);
    const rLines = wrapText(right, maxChars, 3);
    const cx = W / 2 - pw / 2;
    return renderFitted(
      c,
      (pen) => {
        const postH = 20;
        const panY = -postH;
        // Stand and base.
        const baseY = 52;
        draw.stroke(pen.poly([[-24, baseY], [0, 6], [24, baseY]], 'fig-ln fig-ln--1'), 0, 600);
        draw.stroke(pen.seg([-58, baseY], [58, baseY], 'fig-ln fig-ln--1'), 200, 420);
        draw.fade(
          pen.hatch(
            [
              [-58, baseY + 0.5],
              [58, baseY + 0.5],
              [58, baseY + 7],
              [-58, baseY + 7],
            ],
            5,
            'fig-ln fig-ln--4',
            false,
          ),
          400,
          400,
        );
        // Beam with its pivot and a level pointer.
        const bx = cx + 10;
        const beam = pen.rect(-bx, -3.5, 2 * bx, 7, 'fig-ln fig-ln--1');
        draw.fade(beam, 300, 500);
        draw.fade(pen.circ([0, 0], 3.2, 'fig-hole fig-ln fig-ln--1'), 500, 240);
        // Level pointer under a fixed index mark: they line up when both sides match.
        draw.stroke(pen.seg([0, -3.5], [0, -18], 'fig-ln fig-ln--1'), 650, 240);
        draw.fade(pen.path(`M0 -21L-3.5 -27H3.5Z`, [[-3.5, -27], [3.5, -21]], 'fig-fill fig-fill--2'), 760, 240);
        // Pans on posts, loads on the pans.
        const pan = (x: number, lines: string[], d0: number) => {
          draw.stroke(pen.seg([x, -3.5], [x, panY], 'fig-ln fig-ln--1'), d0, 240);
          const half = pw / 2;
          draw.stroke(
            pen.poly(
              [
                [x - half, panY - 6],
                [x - half + 6, panY],
                [x + half - 6, panY],
                [x + half, panY - 6],
              ],
              'fig-ln fig-ln--1',
            ),
            d0 + 160,
            420,
          );
          const lh = vfs * 1.3;
          const yLast = panY - 11;
          const g = pen.g();
          lines.forEach((l, i) => pen.text(x, yLast - (lines.length - 1 - i) * lh, l, 'fig-text fig-text--load', 'middle', vfs, g));
          draw.fade(g, d0 + 500, 360, 3);
        };
        pan(-cx, lLines, 500);
        pan(cx, rLines, 600);
        if (note) {
          const nl = wrapText(note, (w - 8) / (fs * 0.64), 2);
          const g = pen.g();
          nl.forEach((l, i) => pen.text(0, baseY + 10 + fs + 6 + i * fs * 1.4, l, 'fig-text fig-text--2', 'middle', fs, g));
          draw.fade(g, 1100, 360);
        }
      },
      1,
      4,
    );
  });
}
