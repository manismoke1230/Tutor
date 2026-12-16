/* Geometry figures: right-triangle (with ramp, ladder and robot-arm skins),
 * similar-triangles, circle (and a wheel rolling one turn) and vector.
 * Drawings scale to fit their box; labels stay one size and sit outside the
 * shapes. Only labels the spec gives are drawn (defaults are names like r, d,
 * C and θ, never values). */
import type { FigureSpec } from '../../types';
import type { FigureHandle, FigureOptions } from '../index';
import { clamp, drawScaled, fin, fitText, mountMeasured, str, textW, type Pen, type Pt } from './px';

type Spec<K extends FigureSpec['kind']> = Extract<FigureSpec, { kind: K }>;

const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]];
const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
const mul = (a: Pt, k: number): Pt => [a[0] * k, a[1] * k];
const len = (a: Pt) => Math.hypot(a[0], a[1]);
const unit = (a: Pt): Pt => {
  const l = len(a);
  return l > 1e-9 ? [a[0] / l, a[1] / l] : [1, 0];
};
const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

/**
 * A label beside point p (on a line), pushed along the unit normal n until its
 * whole box clears the line by `gap`, whatever the line's slope and the
 * label's length.
 */
export function labelAway(pen: Pen, p: Pt, n: Pt, gap: number, text: string, cls: string, size = pen.fs): SVGTextElement | null {
  if (!text) return null;
  const hw = textW(text, size) / 2;
  const hh = size * 0.55;
  const d = gap + hw * Math.abs(n[0]) + hh * Math.abs(n[1]);
  const c = add(p, mul(n, d));
  return pen.text(c[0], c[1] + size * 0.36, text, cls, 'middle', size);
}

/** A label centred on a point a distance away along direction n (for angle labels). */
function labelAt(pen: Pen, centre: Pt, n: Pt, dist: number, text: string, cls: string): SVGTextElement | null {
  if (!text) return null;
  const tw = textW(text, pen.fs);
  // Push far enough that the text box clears the arc whichever way n points.
  const reach = dist + Math.abs(n[0]) * (tw / 2) + Math.abs(n[1]) * (pen.fs * 0.45);
  const c = add(centre, mul(n, reach));
  return pen.text(c[0], c[1] + pen.fs * 0.36, text, cls, 'middle');
}

/**
 * An angle mark at `v` between rays a0 and a1 (screen angles, |a1 − a0| < π):
 * an arc and a label on the bisector. In a narrow angle the label moves out
 * until it fits between the rays, and the arc grows to sit just inside it.
 * `maxD` caps how far out the label may go (it stays inside the shape).
 */
export function angleMark(pen: Pen, v: Pt, a0: number, a1: number, text: string, rMin: number, maxD: number, pad = 3): { arc: SVGPathElement | null; label: SVGTextElement | null } {
  const span = Math.abs(a1 - a0);
  const bis = (a0 + a1) / 2;
  const n: Pt = [Math.cos(bis), Math.sin(bis)];
  const tw = textW(text, pen.fs);
  const rho = Math.hypot(tw / 2, pen.fs * 0.5) * 0.95;
  const along = Math.abs(n[0]) * (tw / 2) + Math.abs(n[1]) * (pen.fs * 0.45);
  const fitD = span > 1e-3 ? (rho + pad) / Math.sin(Math.min(Math.PI / 2, span / 2)) : rMin + 4 + along;
  const D = Math.max(rMin + 4 + along, Math.min(fitD, Math.max(rMin + 4 + along, maxD)));
  const r = Math.max(rMin * 0.6, Math.min(D - along - 4, Math.max(rMin, D - rho - 3)));
  const arc = pen.arc(v, r, a0, a1, 'fig-ln fig-ln--2');
  const c = add(v, mul(n, D));
  const label = text ? pen.text(c[0], c[1] + pen.fs * 0.36, text, 'fig-text fig-text--ink', 'middle') : null;
  return { arc, label };
}

/** Outward unit normal of side ab, away from point `inner`. */
function outward(a: Pt, b: Pt, inner: Pt): Pt {
  const d = unit(sub(b, a));
  let n: Pt = [d[1], -d[0]];
  const m = mid(a, b);
  if ((inner[0] - m[0]) * n[0] + (inner[1] - m[1]) * n[1] > 0) n = [-n[0], -n[1]];
  return n;
}

/** Short 45° hatch strip: ground under a line, or a wall beside one. */
function groundStrip(pen: Pen, x0: number, x1: number, y: number, depth = 7): SVGGElement | null {
  return pen.hatch(
    [
      [x0, y],
      [x1, y],
      [x1, y + depth],
      [x0, y + depth],
    ],
    5,
    'fig-ln fig-ln--4',
    false,
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * right-triangle
 * ────────────────────────────────────────────────────────────────────────── */

export function mountRightTriangle(container: HTMLElement, spec: Spec<'right-triangle'>, opts: FigureOptions): FigureHandle {
  const a = str(spec.a);
  const b = str(spec.b);
  const cl = str(spec.c);
  const skin = spec.skin === 'ramp' || spec.skin === 'ladder' || spec.skin === 'arm' ? spec.skin : 'plain';
  const shape = Array.isArray(spec.shape) ? spec.shape : [];
  const sp = clamp(Math.abs(fin(shape[0], 4)) || 4, 1e-6, 1e6);
  const sq = clamp(Math.abs(fin(shape[1], 3)) || 3, 1e-6, 1e6);
  // Legs in drawing units: the longer one is 4, the ratio kept within 0.15–5.
  const ratio = clamp(sq / sp, 0.15, 5);
  const P = 4 / Math.max(1, ratio);
  const Q = P * ratio;
  const angle = spec.angle && (spec.angle.at === 'base' || spec.angle.at === 'top') ? { at: spec.angle.at, label: str(spec.angle.label) } : null;

  const side = (name: string, t: string) => `${name}${t ? ` labeled ${t}` : ''}`;
  const skinText =
    skin === 'ramp'
      ? ' drawn as a ramp with a cart on it'
      : skin === 'ladder'
        ? ' drawn as a ladder leaning against a wall (the ladder is the long side)'
        : skin === 'arm'
          ? ' drawn as a robot arm (the arm is the long side)'
          : '';
  const label =
    `A right triangle${skinText}: ${side('the horizontal leg a', a)}, ${side('the vertical leg b', b)}, ` +
    `${side('the hypotenuse c', cl)}, with the right angle marked at the bottom right` +
    (angle ? `, and the angle at the ${angle.at === 'base' ? 'bottom left' : 'top'} marked${angle.label ? ` ${angle.label}` : ''}` : '') +
    '.';

  return mountMeasured(container, 'right-triangle', opts, label, (c) => {
    const { draw, fs, size } = c;
    const vfs = fs + 1;
    const build = (pen: Pen, k: number) => {
      const A: Pt = [0, 0];
      const C: Pt = [k * P, 0];
      const B: Pt = [k * P, -k * Q];
      const L = len(sub(B, A));
      const u = unit(sub(B, A));
      const nOut: Pt = [u[1], -u[0]]; // up-left, away from the triangle
      const legCls = skin === 'arm' ? 'fig-ln fig-ln--2 fig-dash' : 'fig-ln fig-ln--1';
      let groundBelow = 0;

      // Skin underlay.
      if (skin === 'ramp') {
        draw.fade(pen.poly([A, C, B], 'fig-area', true), 700, 420);
        const g0 = -Math.max(14, 0.12 * k * P);
        const g1 = C[0] + Math.max(14, 0.12 * k * P);
        draw.stroke(pen.seg([g0, 0], [g1, 0], 'fig-ln fig-ln--3'), 0, 520).fade(groundStrip(pen, g0, g1, 0.5), 300, 420);
        groundBelow = 8;
      } else if (skin === 'ladder') {
        const g0 = -Math.max(16, 0.15 * k * P);
        const top = B[1] - Math.max(14, 0.15 * k * Q);
        draw.stroke(pen.seg([g0, 0], [C[0] + 9, 0], 'fig-ln fig-ln--3'), 0, 520).fade(groundStrip(pen, g0, C[0] + 9, 0.5), 300, 420);
        draw.stroke(pen.seg([C[0], 0], [C[0], top], 'fig-ln fig-ln--3'), 120, 520);
        draw.fade(
          pen.hatch(
            [
              [C[0] + 0.5, top],
              [C[0] + 8, top],
              [C[0] + 8, 0],
              [C[0] + 0.5, 0],
            ],
            5,
            'fig-ln fig-ln--4',
            false,
          ),
          300,
          420,
        );
        groundBelow = 8;
      } else if (skin === 'arm') {
        const ped = pen.poly(
          [
            [-9, 7],
            [9, 7],
            [13, 18],
            [-13, 18],
          ],
          'fig-ln fig-ln--2',
          true,
        );
        const g0 = -22;
        const g1 = Math.max(C[0] + 10, 24);
        draw.fade(ped, 200, 360).stroke(pen.seg([g0, 18], [g1, 18], 'fig-ln fig-ln--3'), 0, 520).fade(groundStrip(pen, g0, g1, 18.5), 300, 420);
        draw.stroke(pen.seg([0, 6], [0, 7], 'fig-ln fig-ln--2'), 200, 100);
      }

      // Legs (and the hypotenuse for the plain and ramp drawings).
      if (skin === 'plain' || skin === 'ramp') {
        draw.stroke(pen.seg(A, C, legCls), 80, 520).stroke(pen.seg(C, B, legCls), 420, 420).stroke(pen.seg(B, A, legCls), 640, 620);
      } else {
        draw.stroke(pen.seg(A, C, legCls), 80, 520).stroke(pen.seg(C, B, legCls), 420, 420);
      }

      // Right-angle mark.
      const m = clamp(Math.min(k * P, k * Q) * 0.16, 6, 12);
      draw.stroke(
        pen.poly(
          [
            [C[0] - m, 0],
            [C[0] - m, -m],
            [C[0], -m],
          ],
          'fig-ln fig-ln--2',
        ),
        760,
        260,
      );

      // Hypotenuse skins.
      let cGap = 6;
      if (skin === 'ladder') {
        const off = 3.6;
        // Each rail runs from the ground (y = 0) to the wall (x = C).
        const rail = (o: number): [Pt, Pt] => {
          const s0 = add(A, mul(nOut, o));
          const t0 = Math.abs(u[1]) > 1e-6 ? (0 - s0[1]) / u[1] : 0;
          const t1 = Math.abs(u[0]) > 1e-6 ? (C[0] - 0.75 - s0[0]) / u[0] : L;
          return [add(s0, mul(u, t0)), add(s0, mul(u, Math.max(t0, t1)))];
        };
        const [p1, q1] = rail(off);
        const [p2, q2] = rail(-off);
        const r1 = pen.seg(p1, q1, 'fig-ln fig-ln--1');
        const r2 = pen.seg(p2, q2, 'fig-ln fig-ln--1');
        draw.stroke(r1, 500, 760).stroke(r2, 540, 760);
        const n = Math.max(3, Math.min(24, Math.floor(L / 13)));
        for (let i = 1; i < n; i++) {
          const p = add(A, mul(u, (L * i) / n));
          draw.fade(pen.seg(add(p, mul(nOut, off)), add(p, mul(nOut, -off)), 'fig-ln fig-ln--2'), 700 + (i / n) * 500, 160);
        }
        cGap = 10;
      } else if (skin === 'arm') {
        const jr = clamp(L * 0.045, 4.5, 7);
        const off = jr * 0.7;
        const s0 = add(A, mul(u, jr));
        const s1 = add(B, mul(u, -jr * 0.85));
        draw.stroke(pen.seg(add(s0, mul(nOut, off)), add(s1, mul(nOut, off)), 'fig-ln fig-ln--1'), 500, 700);
        draw.stroke(pen.seg(add(s0, mul(nOut, -off)), add(s1, mul(nOut, -off)), 'fig-ln fig-ln--1'), 540, 700);
        draw.fade(pen.circ(A, jr, 'fig-ln fig-ln--1'), 420, 260).fade(pen.circ(A, 1.6, 'fig-fill fig-fill--1'), 420, 260);
        draw.fade(pen.circ(B, jr * 0.85, 'fig-ln fig-ln--1'), 1100, 260);
        // Gripper: two jaws opening past the wrist.
        const w0 = add(B, mul(u, jr * 0.85));
        const w1 = add(w0, mul(u, 5));
        const jaw = (sgn: number) => {
          const spread = add(w1, add(mul(u, 7), mul(nOut, sgn * 5)));
          return pen.poly([w1, add(w1, mul(nOut, sgn * 4)), spread], 'fig-ln fig-ln--1');
        };
        draw.stroke(pen.seg(w0, w1, 'fig-ln fig-ln--1'), 1200, 140).stroke(jaw(1), 1300, 220).stroke(jaw(-1), 1300, 220);
        cGap = 5 + off;
      } else if (skin === 'ramp') {
        const cartL = clamp(0.2 * L, 18, 46);
        const ch = cartL * 0.42;
        const wr = cartL * 0.13;
        const s = add(A, mul(u, L * 0.72));
        const lift = (p: Pt, h: number) => add(p, mul(nOut, h));
        const w1 = lift(add(s, mul(u, -cartL * 0.3)), wr);
        const w2 = lift(add(s, mul(u, cartL * 0.3)), wr);
        const b0 = lift(add(s, mul(u, -cartL / 2)), wr * 1.5);
        const b1 = lift(add(s, mul(u, cartL / 2)), wr * 1.5);
        const body = pen.poly([b0, b1, lift(b1, ch), lift(b0, ch)], 'fig-ln fig-ln--1', true);
        draw.fade(pen.circ(w1, wr, 'fig-ln fig-ln--2'), 1100, 240).fade(pen.circ(w2, wr, 'fig-ln fig-ln--2'), 1100, 240).stroke(body, 1150, 420);
      }

      // Angle arc.
      if (angle) {
        const atBase = angle.at === 'base';
        const v = atBase ? A : B;
        const a0 = atBase ? Math.atan2(B[1], B[0]) : Math.PI / 2;
        const a1 = atBase ? 0 : Math.atan2(A[1] - B[1], A[0] - B[0]);
        const rMin = clamp(0.24 * Math.min(L, k * (atBase ? P : Q)), 14, 30);
        const mk = angleMark(pen, v, a0, a1, angle.label, rMin, 0.62 * Math.min(L, k * (atBase ? P : Q)), skin === 'ladder' || skin === 'arm' ? 8 : 3);
        draw.stroke(mk.arc, 900, 320).fade(mk.label, 1050, 300);
      }

      // Side labels.
      const lbl = 'fig-text fig-text--value';
      draw.fade(pen.text(k * P * 0.5, (skin === 'arm' ? 25 : groundBelow) + vfs + 8, a, lbl, 'middle', vfs), 1000, 320, 2);
      draw.fade(pen.text(C[0] + (skin === 'ladder' ? 16 : 10), -k * Q * 0.5 + vfs * 0.36, b, lbl, 'start', vfs), 1080, 320, 2);
      draw.fade(labelAway(pen, mid(A, B), nOut, cGap, cl, lbl, vfs), 1160, 320, 2);
    };
    const kMax = size === 'hero' ? 95 : size === 'small' ? 42 : 68;
    return drawScaled(c, build, kMax, 4);
  });
}

/* ──────────────────────────────────────────────────────────────────────────
 * similar-triangles: same shape, two sizes. Matching angles carry matching
 * arcs; sides are labelled base, right, left in the spec's order.
 * ────────────────────────────────────────────────────────────────────────── */

const TRI: [Pt, Pt, Pt] = [
  [0, 0],
  [4, 0],
  [1.35, -2.7],
];
const BIG = 1.7;

export function mountSimilarTriangles(container: HTMLElement, spec: Spec<'similar-triangles'>, opts: FigureOptions): FigureHandle {
  const three = (v: unknown): [string, string, string] => {
    const arr = Array.isArray(v) ? v : [];
    return [str(arr[0]), str(arr[1]), str(arr[2])];
  };
  const small = three(spec.small);
  const big = three(spec.big);
  const desc = (t: [string, string, string]) =>
    ['base', 'right side', 'left side'].map((n, i) => `${n} ${t[i] || 'unlabeled'}`).join(', ');
  const label =
    `Two similar triangles with the same angles, a small one and a big one. Matching angles carry matching arcs. ` +
    `Small triangle: ${desc(small)}. Big triangle: ${desc(big)}.`;

  return mountMeasured(container, 'similar-triangles', opts, label, (c) => {
    const { draw, fs, size } = c;
    const vfs = fs + 1;
    const maxLab = Math.max(...[...small, ...big].map((t) => textW(t, vfs)), 0);
    const build = (pen: Pen, k: number) => {
      const gap = Math.max(1.2 * k, maxLab + 28);
      const tri = (scale: number, x0: number, labels: [string, string, string], d0: number) => {
        const v = TRI.map((p) => [x0 + p[0] * scale * k, p[1] * scale * k] as Pt) as [Pt, Pt, Pt];
        const cen: Pt = [(v[0][0] + v[1][0] + v[2][0]) / 3, (v[0][1] + v[1][1] + v[2][1]) / 3];
        draw.stroke(pen.poly([v[0], v[1], v[2], v[0]], 'fig-ln fig-ln--1'), d0, 1000);
        // Angle arcs: one at the bottom left, two at the bottom right.
        const r = clamp(scale * k * 0.42, 10, 22);
        const aA = Math.atan2(v[2][1] - v[0][1], v[2][0] - v[0][0]);
        draw.stroke(pen.arc(v[0], r, aA, 0, 'fig-ln fig-ln--2'), d0 + 800, 260);
        // Direction from B to C, taken past π so the arc runs the short way from BA (π).
        const aBraw = Math.atan2(v[2][1] - v[1][1], v[2][0] - v[1][0]);
        const aB = aBraw < 0 ? aBraw + Math.PI * 2 : aBraw;
        draw.stroke(pen.arc(v[1], r, Math.PI, aB, 'fig-ln fig-ln--2'), d0 + 860, 260);
        draw.stroke(pen.arc(v[1], r + 4, Math.PI, aB, 'fig-ln fig-ln--2'), d0 + 900, 260);
        const sides: [Pt, Pt][] = [
          [v[0], v[1]],
          [v[1], v[2]],
          [v[2], v[0]],
        ];
        sides.forEach(([p, q], i) => {
          draw.fade(labelAway(pen, mid(p, q), outward(p, q, cen), 5, fitText(labels[i], 200, vfs), 'fig-text fig-text--value', vfs), d0 + 900 + i * 80, 300, 2);
        });
        return v[1][0];
      };
      const end = tri(1, 0, small, 0);
      tri(BIG, end + gap, big, 260);
    };
    const kMax = size === 'hero' ? 60 : size === 'small' ? 26 : 40;
    return drawScaled(c, build, kMax, 3);
  });
}

/* ──────────────────────────────────────────────────────────────────────────
 * circle: radius, diameter, circumference; wheel look; one turn rolled out.
 * ────────────────────────────────────────────────────────────────────────── */

export function mountCircle(container: HTMLElement, spec: Spec<'circle'>, opts: FigureOptions): FigureHandle {
  const show = new Set(Array.isArray(spec.show) ? spec.show : []);
  const rL = show.has('radius') ? str(spec.radiusLabel) || 'r' : '';
  const dL = show.has('diameter') ? str(spec.diameterLabel) || 'd' : '';
  const roll = spec.roll === true;
  const cL = roll ? str(spec.circumferenceLabel) || 'one turn' : show.has('circumference') ? str(spec.circumferenceLabel) || 'C' : '';
  const wheel = spec.wheel === true || roll;
  const marks = [rL && `the radius marked ${rL}`, dL && `the diameter marked ${dL}`, !roll && cL && `the distance around marked ${cL}`].filter(Boolean);
  const label =
    (roll
      ? `A wheel rolling one full turn along the ground; a point on its rim traces its path, and the distance covered is marked ${cL}`
      : `A ${wheel ? 'wheel' : 'circle'} with its centre marked`) +
    (marks.length ? `${roll ? '. The wheel has' : ', and'} ${marks.join(' and ')}` : '') +
    '.';

  return mountMeasured(container, 'circle', opts, label, (c) => {
    const { draw, fs, size } = c;
    const vfs = fs + 1;
    const lbl = 'fig-text fig-text--value fig-text--halo';
    const drawWheel = (pen: Pen, O: Pt, R: number, d0: number) => {
      draw.stroke(pen.arc(O, R, -Math.PI / 2, Math.PI * 1.5, `fig-ln fig-ln--1${!roll && cL ? ' fig-ln--b' : ''}`), d0, 900);
      if (wheel) {
        draw.stroke(pen.arc(O, R * 0.82, -Math.PI / 2, Math.PI * 1.5, 'fig-ln fig-ln--2'), d0 + 200, 800);
        draw.fade(pen.circ(O, R * 0.17, 'fig-ln fig-ln--2'), d0 + 500, 300);
        for (let i = 0; i < 8; i++) {
          const a = Math.PI / 8 + (i * Math.PI) / 4;
          const dir: Pt = [Math.cos(a), Math.sin(a)];
          draw.stroke(pen.seg(add(O, mul(dir, R * 0.17)), add(O, mul(dir, R * 0.82)), 'fig-ln fig-ln--3'), d0 + 560 + i * 40, 260);
        }
      } else if (!dL) {
        const e = R + 7;
        draw.fade(pen.seg([O[0] - e, O[1]], [O[0] + e, O[1]], 'fig-ln fig-ln--4 fig-chain'), d0, 400);
        draw.fade(pen.seg([O[0], O[1] - e], [O[0], O[1] + e], 'fig-ln fig-ln--4 fig-chain'), d0, 400);
      }
      draw.fade(pen.circ(O, 2.2, 'fig-fill fig-fill--1'), d0 + 300, 240);
      if (dL) {
        const l: Pt = [O[0] - R, O[1]];
        const r: Pt = [O[0] + R, O[1]];
        draw.stroke(pen.seg(add(l, [6, 0]), add(r, [-6, 0]), 'fig-ln fig-ln--1'), d0 + 800, 420);
        draw.fade(pen.head(l, Math.PI, 7, 2.6), d0 + 1150, 160).fade(pen.head(r, 0, 7, 2.6), d0 + 1150, 160);
        draw.fade(pen.text(O[0], O[1] + vfs + 5, dL, lbl, 'middle', vfs), d0 + 1200, 300, 2);
      }
      if (rL) {
        const a = -Math.PI / 4;
        const dir: Pt = [Math.cos(a), Math.sin(a)];
        const tip = add(O, mul(dir, R));
        draw.stroke(pen.seg(O, add(tip, mul(dir, -6)), 'fig-ln fig-ln--1'), d0 + 950, 380);
        draw.fade(pen.head(tip, a, 7, 2.6), d0 + 1300, 160);
        const n: Pt = [-Math.SQRT1_2, -Math.SQRT1_2];
        draw.fade(labelAway(pen, add(O, mul(dir, R * 0.5)), n, 4, rL, lbl, vfs), d0 + 1300, 300, 2);
      }
    };

    if (!roll) {
      const build = (pen: Pen, k: number) => {
        const O: Pt = [0, 0];
        const R = k;
        drawWheel(pen, O, R, 0);
        if (cL) {
          const rr = R + 9;
          const a0 = (-150 * Math.PI) / 180;
          const a1 = (-30 * Math.PI) / 180;
          draw.stroke(pen.arc(O, rr, a0, a1, 'fig-ln fig-ln--2'), 1200, 520);
          const tip: Pt = [rr * Math.cos(a1), rr * Math.sin(a1)];
          draw.fade(pen.head(tip, a1 + Math.PI / 2, 7, 2.6, 'fig-fill fig-fill--2'), 1680, 160);
          draw.fade(pen.text(0, -rr - 8, cL, lbl, 'middle', vfs), 1500, 320, 2);
        }
      };
      const kMax = size === 'hero' ? 150 : size === 'small' ? 70 : 110;
      return drawScaled(c, build, kMax, 6);
    }

    const build = (pen: Pen, k: number) => {
      const R = k;
      const run = 2 * Math.PI * R;
      const O: Pt = [0, -R];
      // Ground, the rolled-out distance, the ghost wheel after one turn.
      const g0 = -R * 1.15;
      const g1 = run + R * 1.25;
      draw.stroke(pen.seg([g0, 0], [g1, 0], 'fig-ln fig-ln--3'), 0, 700).fade(groundStrip(pen, g0, g1, 0.5), 300, 420);
      draw.fade(pen.arc([run, -R], R, -Math.PI / 2, Math.PI * 1.5, 'fig-ln fig-ln--4 fig-dash'), 1300, 400);
      draw.fade(pen.circ([run, -R], 2, 'fig-fill fig-fill--3'), 1300, 400);
      drawWheel(pen, O, R, 120);
      // The rim point's path (a cycloid), from the start contact to the end contact.
      const pts: Pt[] = [];
      for (let i = 0; i <= 64; i++) {
        const t = (i / 64) * Math.PI * 2;
        pts.push([R * (t - Math.sin(t)), -R * (1 - Math.cos(t))]);
      }
      draw.stroke(pen.poly(pts, 'fig-ln fig-ln--3 fig-dash'), 1400, 1100);
      draw.stroke(pen.seg([0, 0], [run, 0], 'fig-ln fig-ln--1 fig-ln--ray'), 1500, 1000);
      draw.fade(pen.circ([0, 0], 3.2, 'fig-fill fig-fill--1'), 1400, 200).fade(pen.circ([run, 0], 3.2, 'fig-fill fig-fill--1'), 2400, 200);
      // Distance dimension under the ground.
      const dy = 22;
      draw.stroke(pen.seg([0, 9], [0, dy + 5], 'fig-ln fig-ln--3'), 2300, 200).stroke(pen.seg([run, 9], [run, dy + 5], 'fig-ln fig-ln--3'), 2300, 200);
      const midX = run / 2;
      draw.stroke(pen.seg([midX, dy], [2, dy], 'fig-ln fig-ln--3 fig-butt'), 2400, 420).stroke(pen.seg([midX, dy], [run - 2, dy], 'fig-ln fig-ln--3 fig-butt'), 2400, 420);
      draw.fade(pen.head([0.5, dy], Math.PI, 7, 2.2, 'fig-fill fig-fill--3'), 2780, 160).fade(pen.head([run - 0.5, dy], 0, 7, 2.2, 'fig-fill fig-fill--3'), 2780, 160);
      const t = fitText(cL, run - 30, vfs);
      const tw = textW(t, vfs);
      pen.rect(midX - tw / 2 - 6, dy - vfs * 0.7, tw + 12, vfs * 1.3, 'fig-hole');
      draw.fade(pen.text(midX, dy + vfs * 0.36, t, lbl, 'middle', vfs), 2600, 320);
    };
    const kMax = size === 'hero' ? 80 : size === 'small' ? 34 : 56;
    return drawScaled(c, build, kMax, 6);
  });
}

/* ──────────────────────────────────────────────────────────────────────────
 * vector: an arrow at an angle with dashed x and y components.
 * ────────────────────────────────────────────────────────────────────────── */

export function mountVector(container: HTMLElement, spec: Spec<'vector'>, opts: FigureOptions): FigureHandle {
  const deg = ((fin(spec.angleDeg, 30) % 360) + 360) % 360;
  const th = (deg * Math.PI) / 180;
  const comps = spec.showComponents !== false;
  const mag = str(spec.magLabel);
  const xl = comps ? str(spec.xLabel) : '';
  const yl = comps ? str(spec.yLabel) : '';
  const label =
    `An arrow at an angle θ from the horizontal${mag ? `, labeled ${mag}` : ''}` +
    (comps ? `, with its horizontal part${xl ? ` (${xl})` : ''} and its vertical part${yl ? ` (${yl})` : ''} drawn as dashed arrows` : '') +
    '.';

  return mountMeasured(container, 'vector', opts, label, (c) => {
    const { draw, fs, size } = c;
    const vfs = fs + 1;
    const lbl = 'fig-text fig-text--value';
    const build = (pen: Pen, k: number) => {
      const L = 4 * k;
      const O: Pt = [0, 0];
      const T: Pt = [L * Math.cos(th), -L * Math.sin(th)];
      const corner: Pt = [T[0], 0];
      // Faint axes through the tail.
      const ex = 0.5 * k + 6;
      draw.fade(pen.seg([Math.min(0, T[0]) - ex, 0], [Math.max(0, T[0]) + ex, 0], 'fig-ln fig-ln--4'), 0, 400);
      draw.fade(pen.seg([0, Math.max(0, T[1]) + ex], [0, Math.min(0, T[1]) - ex], 'fig-ln fig-ln--4'), 0, 400);
      // Components.
      if (comps) {
        if (Math.abs(T[0]) > 10) {
          const sg = Math.sign(T[0]);
          draw.stroke(pen.seg(O, [T[0] - sg * 6, 0], 'fig-ln fig-ln--2 fig-dash'), 900, 420);
          draw.fade(pen.head(corner, sg > 0 ? 0 : Math.PI, 6.5, 2.4, 'fig-fill fig-fill--2'), 1280, 160);
          const below = T[1] < 0;
          draw.fade(pen.text(T[0] / 2, below ? vfs + 7 : -8, xl, lbl, 'middle', vfs), 1300, 300, 2);
        }
        if (Math.abs(T[1]) > 10) {
          const sg = Math.sign(T[1]);
          draw.stroke(pen.seg(corner, [T[0], T[1] - sg * 6], 'fig-ln fig-ln--2 fig-dash'), 1200, 420);
          draw.fade(pen.head(T, sg > 0 ? Math.PI / 2 : -Math.PI / 2, 6.5, 2.4, 'fig-fill fig-fill--2'), 1580, 160);
          const right = T[0] >= 0;
          draw.fade(pen.text(T[0] + (right ? 9 : -9), T[1] / 2 + vfs * 0.36, yl, lbl, right ? 'start' : 'end', vfs), 1600, 300, 2);
        }
      }
      // The vector itself.
      const u = unit(T);
      draw.stroke(pen.seg(O, sub(T, mul(u, 8)), 'fig-ln fig-ln--1 fig-ln--ray'), 200, 700);
      draw.fade(pen.head(T, Math.atan2(T[1], T[0]), 11, 4.2), 860, 180);
      draw.fade(pen.circ(O, 2.4, 'fig-fill fig-fill--1'), 150, 200);
      // Angle arc and θ.
      if (deg > 2 && deg < 358) {
        const r = clamp(L * 0.2, 16, 34);
        if (th < Math.PI) {
          const mk = angleMark(pen, O, 0, -th, 'θ', r, L * 0.6);
          draw.stroke(mk.arc, 1000, 320).fade(mk.label, 1150, 300);
        } else {
          draw.stroke(pen.arc(O, r, 0, -th, 'fig-ln fig-ln--2'), 1000, 320);
          const bis = -th / 2;
          draw.fade(labelAt(pen, O, [Math.cos(bis), Math.sin(bis)], r + 4, 'θ', 'fig-text fig-text--ink'), 1150, 300);
        }
      }
      // Magnitude label on the side away from the components.
      if (mag) {
        const m = mid(O, T);
        let n: Pt = [u[1], -u[0]];
        if ((corner[0] - m[0]) * n[0] + (corner[1] - m[1]) * n[1] > 0) n = [-n[0], -n[1]];
        draw.fade(labelAway(pen, m, n, 6, mag, lbl, vfs), 1000, 320, 2);
      }
    };
    const kMax = size === 'hero' ? 80 : size === 'small' ? 34 : 56;
    return drawScaled(c, build, kMax, 4);
  });
}

