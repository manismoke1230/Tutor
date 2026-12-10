/* ════════════════════════════════════════════════════════════════════════════
 * Spur-gear geometry (pure, no DOM). Owned by the viz workstream.
 *
 * Teeth are generated the way a real gear is cut: a standard basic rack
 * (20° pressure angle, addendum 1 m, dedendum 1.25 m, tip radius 0.38 m)
 * rolls on the pitch circle, and the tooth flank is the envelope of every
 * rack position. That gives a true involute above the base circle, the
 * trochoidal root fillet, and genuine undercut on small pinions, so any two
 * gears with the same module mesh at centre distance r1 + r2 without the
 * teeth ever crossing.
 *
 * Conventions
 *   • Angles in radians. A gear's `phase` is the angle of tooth 0's centre line.
 *   • The maths is handedness-free: in SVG (y down) positive angles turn
 *     clockwise on screen, in three.js (y up) counter-clockwise. Both gears of
 *     a pair just have to use the same frame.
 *   • Lengths scale with the module m. Profiles are cached per tooth count.
 * ════════════════════════════════════════════════════════════════════════════ */

export type Vec2 = [number, number];

export const PRESSURE_ANGLE = (20 * Math.PI) / 180;
/** Addendum, dedendum and rack tip radius, in modules. */
export const ADDENDUM = 1;
export const DEDENDUM = 1.25;
export const RACK_TIP_RADIUS = 0.38;
/** Total circular backlash of a pair, in modules (split evenly between the two gears). */
export const BACKLASH = 0.04;

const TAU = Math.PI * 2;

export const pitchRadius = (teeth: number, m: number): number => (m * teeth) / 2;
export const tipRadius = (teeth: number, m: number): number => pitchRadius(teeth, m) + ADDENDUM * m;
export const rootRadius = (teeth: number, m: number): number => pitchRadius(teeth, m) - DEDENDUM * m;
export const baseRadius = (teeth: number, m: number): number => pitchRadius(teeth, m) * Math.cos(PRESSURE_ANGLE);
/** Circular pitch: arc length from one tooth to the next on the pitch circle. */
export const circularPitch = (m: number): number => Math.PI * m;
/** Angle from one tooth to the next. */
export const toothAngle = (teeth: number): number => TAU / teeth;

/** Centre distance of two meshing gears: r1 + r2. */
export function centreDistance(t1: number, t2: number, m: number): number {
  return pitchRadius(t1, m) + pitchRadius(t2, m);
}

/** ω2 / ω1 for a meshing pair (exact, negative: they turn opposite ways). */
export function speedRatio(t1: number, t2: number): number {
  return -t1 / t2;
}

/** Involute function inv(φ) = tan φ − φ. */
export function involute(phi: number): number {
  return Math.tan(phi) - phi;
}

/**
 * Rotation of a driven gear that meshes with a driver.
 *
 * The driver (t1 teeth) is turned to `phi1`; the driven gear (t2 teeth) sits in
 * direction `beta` from the driver's centre. Returned angle puts a tooth space of
 * the driven gear exactly opposite a driver tooth on the line of centres, and
 * changes by −t1/t2 per radian of the driver, so the pair stays meshed forever
 * when every frame is computed from phi1 (no drift).
 */
export function drivenPhase(t1: number, t2: number, phi1: number, beta = 0): number {
  return beta + Math.PI - Math.PI / t2 + ((beta - phi1) * t1) / t2;
}

/** Normalise an angle into [0, period). */
export function wrap(angle: number, period = TAU): number {
  const a = angle % period;
  return a < 0 ? a + period : a;
}

/* ──────────────────────────────────────────────────────────────────────────
 * Tooth profile by rack generation (unit module)
 * ────────────────────────────────────────────────────────────────────────── */

/** Tooth half-angle ψ(R): at radius R the tooth spans [centre − ψ, centre + ψ]. Unit module. */
export interface ToothProfile {
  teeth: number;
  /** Radii from root to tip, increasing. */
  r: number[];
  /** Half-angle of the tooth at each radius (backlash applied). */
  psi: number[];
}

interface ProfileSet {
  dense: ToothProfile;
  simple: ToothProfile;
}

const profileCache = new Map<number, ProfileSet>();

/** Upper half of one rack tooth in rack coordinates (u = depth toward the gear centre, v = along the pitch line). */
function rackHalfTooth(): Vec2[] {
  const a = PRESSURE_ANGLE;
  const rho = RACK_TIP_RADIUS;
  const uc = DEDENDUM - rho;
  const vc = Math.PI / 4 - uc * Math.tan(a) - rho / Math.cos(a);
  const pts: Vec2[] = [[DEDENDUM, 0]];
  const gEnd = Math.PI / 2 - a;
  const n = 18;
  for (let i = 0; i <= n; i++) {
    const g = (gEnd * i) / n;
    pts.push([uc + rho * Math.cos(g), vc + rho * Math.sin(g)]);
  }
  const uTop = -(ADDENDUM + 0.75);
  pts.push([uTop, Math.PI / 4 - uTop * Math.tan(a)]);
  return pts;
}

const RACK = rackHalfTooth();
const RACK_VC = RACK[1][1];

/** Max polar angle where the rack's upper flank (rolled to θ) crosses radius R; −∞ if it doesn't. */
function crossAngle(r: number, theta: number, R: number): number {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  const shift = r * theta;
  let best = -Infinity;
  let px = (r - RACK[0][0]) * c + (RACK[0][1] + shift) * s;
  let py = -(r - RACK[0][0]) * s + (RACK[0][1] + shift) * c;
  const R2 = R * R;
  for (let i = 1; i < RACK.length; i++) {
    const u = RACK[i][0];
    const v = RACK[i][1] + shift;
    const qx = (r - u) * c + v * s;
    const qy = -(r - u) * s + v * c;
    const dx = qx - px;
    const dy = qy - py;
    const A = dx * dx + dy * dy;
    const B = 2 * (px * dx + py * dy);
    const C = px * px + py * py - R2;
    const disc = B * B - 4 * A * C;
    if (A > 0 && disc >= 0) {
      const sq = Math.sqrt(disc);
      for (const t of [(-B - sq) / (2 * A), (-B + sq) / (2 * A)]) {
        if (t >= 0 && t <= 1) {
          const ang = Math.atan2(py + t * dy, px + t * dx);
          if (ang > best) best = ang;
        }
      }
    }
    px = qx;
    py = qy;
  }
  return best;
}

function generateProfile(teeth: number): ProfileSet {
  const r = teeth / 2;
  const ra = r + ADDENDUM;
  const rf = r - DEDENDUM;
  const K = 56;
  const radii: number[] = [];
  for (let k = 0; k <= K; k++) {
    const s = k / K;
    // Denser near the root, where the fillet turns quickly.
    radii.push(rf + (ra - rf) * (0.55 * s * s + 0.45 * s));
  }
  const L = Math.sqrt(ra * ra - rf * rf);
  const vMax = RACK[RACK.length - 1][1];
  const t0 = -(L + vMax + 0.2) / r;
  const t1 = (L + 0.2) / r;
  const N = 640;
  const best = new Array<number>(K + 1).fill(-Infinity);
  const bestTheta = new Array<number>(K + 1).fill(0);
  const nr = RACK.length;
  const xs = new Float64Array(nr);
  const ys = new Float64Array(nr);
  for (let i = 0; i <= N; i++) {
    const th = t0 + ((t1 - t0) * i) / N;
    const c = Math.cos(th);
    const s = Math.sin(th);
    const shift = r * th;
    for (let j = 0; j < nr; j++) {
      const u = RACK[j][0];
      const v = RACK[j][1] + shift;
      xs[j] = (r - u) * c + v * s;
      ys[j] = -(r - u) * s + v * c;
    }
    // Coarse scan: only test the radii each rack segment actually spans.
    for (let j = 1; j < nr; j++) {
      const px = xs[j - 1];
      const py = ys[j - 1];
      const dx = xs[j] - px;
      const dy = ys[j] - py;
      const A = dx * dx + dy * dy;
      if (A <= 0) continue;
      const tc = Math.min(1, Math.max(0, -(px * dx + py * dy) / A));
      const rMin = Math.hypot(px + tc * dx, py + tc * dy);
      const rMax = Math.max(Math.hypot(px, py), Math.hypot(xs[j], ys[j]));
      if (rMax < radii[1] || rMin > ra) continue;
      for (let k = 1; k <= K; k++) {
        const R = radii[k];
        if (R < rMin) continue;
        if (R > rMax) break;
        const B = 2 * (px * dx + py * dy);
        const C = px * px + py * py - R * R;
        const disc = B * B - 4 * A * C;
        if (disc < 0) continue;
        const sq = Math.sqrt(disc);
        for (const t of [(-B - sq) / (2 * A), (-B + sq) / (2 * A)]) {
          if (t < 0 || t > 1) continue;
          const ang = Math.atan2(py + t * dy, px + t * dx);
          if (ang > best[k]) {
            best[k] = ang;
            bestTheta[k] = th;
          }
        }
      }
    }
  }
  // Refine each radius around its best sample (golden section on a smooth maximum).
  const h = (t1 - t0) / N;
  const g = (Math.sqrt(5) - 1) / 2;
  for (let k = 1; k <= K; k++) {
    let lo = bestTheta[k] - h;
    let hi = bestTheta[k] + h;
    let x1 = hi - g * (hi - lo);
    let x2 = lo + g * (hi - lo);
    let f1 = crossAngle(r, x1, radii[k]);
    let f2 = crossAngle(r, x2, radii[k]);
    for (let it = 0; it < 40; it++) {
      if (f1 > f2) {
        hi = x2;
        x2 = x1;
        f2 = f1;
        x1 = hi - g * (hi - lo);
        f1 = crossAngle(r, x1, radii[k]);
      } else {
        lo = x1;
        x1 = x2;
        f1 = f2;
        x2 = lo + g * (hi - lo);
        f2 = crossAngle(r, x2, radii[k]);
      }
    }
    best[k] = Math.max(best[k], f1, f2);
  }
  // Root point: the rack tip fillet touches the root circle at angle vc / r.
  best[0] = RACK_VC / r;
  const thin = BACKLASH / (4 * r);
  const half = Math.PI / teeth;
  const psi = best.map((a) => Math.max(0, half - a - thin));
  const dense: ToothProfile = { teeth, r: radii, psi };
  return { dense, simple: simplifyProfile(dense, 0.0025) };
}

/** Ramer–Douglas–Peucker on the flank (in Cartesian), keeping (R, ψ) pairs. */
function simplifyProfile(p: ToothProfile, tol: number): ToothProfile {
  const pts: Vec2[] = p.r.map((R, i) => [R * Math.cos(p.psi[i]), R * Math.sin(p.psi[i])]);
  const keep = new Array<boolean>(pts.length).fill(false);
  keep[0] = keep[pts.length - 1] = true;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop() as [number, number];
    const [ax, ay] = pts[a];
    const [bx, by] = pts[b];
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1;
    let far = -1;
    let farD = tol;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / len;
      if (d > farD) {
        farD = d;
        far = i;
      }
    }
    if (far >= 0) {
      keep[far] = true;
      stack.push([a, far], [far, b]);
    }
  }
  const r: number[] = [];
  const psi: number[] = [];
  keep.forEach((k, i) => {
    if (k) {
      r.push(p.r[i]);
      psi.push(p.psi[i]);
    }
  });
  return { teeth: p.teeth, r, psi };
}

function profiles(teeth: number): ProfileSet {
  if (!Number.isFinite(teeth) || teeth < 4 || teeth > 400 || Math.round(teeth) !== teeth) {
    throw new RangeError(`gear teeth must be a whole number from 4 to 400 (got ${teeth})`);
  }
  let p = profileCache.get(teeth);
  if (!p) {
    p = generateProfile(teeth);
    profileCache.set(teeth, p);
  }
  return p;
}

/** The generated tooth profile (unit module). `dense` for measurement, otherwise simplified for drawing. */
export function toothProfile(teeth: number, dense = false): ToothProfile {
  const p = profiles(teeth);
  return dense ? p.dense : p.simple;
}

/** Tooth half-angle at radius R (any module). NaN outside [root, tip]. */
export function toothHalfAngle(teeth: number, m: number, R: number): number {
  const p = profiles(teeth).dense;
  const x = R / m;
  const n = p.r.length;
  if (x < p.r[0] - 1e-9 || x > p.r[n - 1] + 1e-9) return NaN;
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (p.r[mid] <= x) lo = mid;
    else hi = mid;
  }
  const span = p.r[hi] - p.r[lo];
  const t = span > 0 ? Math.min(1, Math.max(0, (x - p.r[lo]) / span)) : 0;
  return p.psi[lo] + (p.psi[hi] - p.psi[lo]) * t;
}

/** Signed clearance of a point from a gear's material, in length units:
 *  > 0 outside the gear, < 0 inside (penetration), measured along the arc at that radius. */
export function gearClearance(teeth: number, m: number, phase: number, cx: number, cy: number, x: number, y: number): number {
  const dx = x - cx;
  const dy = y - cy;
  const R = Math.hypot(dx, dy);
  const ra = tipRadius(teeth, m);
  const rf = rootRadius(teeth, m);
  if (R >= ra) return R - ra;
  if (R <= rf) return -(rf - R);
  const step = TAU / teeth;
  const rel = wrap(Math.atan2(dy, dx) - phase + step / 2, step) - step / 2;
  const psi = toothHalfAngle(teeth, m, R);
  return (Math.abs(rel) - psi) * R;
}

/* ──────────────────────────────────────────────────────────────────────────
 * Outlines
 * ────────────────────────────────────────────────────────────────────────── */

function arcPoints(out: Vec2[], R: number, a0: number, a1: number, tol: number): void {
  // Interior points of an arc from a0 to a1 (exclusive of both ends).
  const span = a1 - a0;
  if (R <= 0 || Math.abs(span) < 1e-12) return;
  const maxStep = 2 * Math.acos(Math.max(-1, 1 - tol / R));
  const n = Math.max(1, Math.ceil(Math.abs(span) / Math.max(1e-3, maxStep)));
  for (let i = 1; i < n; i++) {
    const a = a0 + (span * i) / n;
    out.push([R * Math.cos(a), R * Math.sin(a)]);
  }
}

/**
 * Closed outline of a whole gear (all teeth), centred at the origin.
 * Points run in increasing angle; the last point connects back to the first.
 */
export function gearOutline(teeth: number, m: number, phase = 0, opts: { tolerance?: number } = {}): Vec2[] {
  const p = toothProfile(teeth);
  const tol = (opts.tolerance ?? 0.004) * m;
  const step = TAU / teeth;
  const n = p.r.length;
  const rf = p.r[0] * m;
  const ra = p.r[n - 1] * m;
  const psi0 = p.psi[0];
  const psiA = p.psi[n - 1];
  const out: Vec2[] = [];
  for (let i = 0; i < teeth; i++) {
    const c = phase + i * step;
    // Root land from the previous tooth to this one.
    out.push([rf * Math.cos(c - step + psi0), rf * Math.sin(c - step + psi0)]);
    arcPoints(out, rf, c - step + psi0, c - psi0, tol);
    // Leading flank, root → tip.
    for (let k = 0; k < n; k++) {
      const a = c - p.psi[k];
      const R = p.r[k] * m;
      out.push([R * Math.cos(a), R * Math.sin(a)]);
    }
    arcPoints(out, ra, c - psiA, c + psiA, tol);
    // Trailing flank, tip → root.
    for (let k = n - 1; k >= 0; k--) {
      const a = c + p.psi[k];
      const R = p.r[k] * m;
      out.push([R * Math.cos(a), R * Math.sin(a)]);
    }
  }
  return dedupe(out);
}

function dedupe(pts: Vec2[]): Vec2[] {
  const out: Vec2[] = [];
  for (const q of pts) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(q[0] - last[0], q[1] - last[1]) > 1e-9) out.push(q);
  }
  const first = out[0];
  const last = out[out.length - 1];
  if (out.length > 1 && Math.hypot(first[0] - last[0], first[1] - last[1]) <= 1e-9) out.pop();
  return out;
}

/** One tooth as a closed shape (flank, tip, flank, closed along the root circle). Used to highlight teeth. */
export function toothOutline(teeth: number, m: number, centre: number): Vec2[] {
  const p = toothProfile(teeth);
  const n = p.r.length;
  const out: Vec2[] = [];
  for (let k = 0; k < n; k++) {
    const a = centre - p.psi[k];
    out.push([p.r[k] * m * Math.cos(a), p.r[k] * m * Math.sin(a)]);
  }
  arcPoints(out, p.r[n - 1] * m, centre - p.psi[n - 1], centre + p.psi[n - 1], 0.004 * m);
  for (let k = n - 1; k >= 0; k--) {
    const a = centre + p.psi[k];
    out.push([p.r[k] * m * Math.cos(a), p.r[k] * m * Math.sin(a)]);
  }
  arcPoints(out, p.r[0] * m, centre + p.psi[0], centre - p.psi[0], 0.004 * m);
  return dedupe(out);
}

/**
 * Open run of the outline over `count` consecutive teeth, starting at tooth
 * `first`: from the middle of the space before it to the middle of the space
 * after the last one, in increasing angle. Used to trace marked teeth.
 */
export function outlineRun(teeth: number, m: number, phase: number, first: number, count: number): Vec2[] {
  const p = toothProfile(teeth);
  const tol = 0.004 * m;
  const step = TAU / teeth;
  const n = p.r.length;
  const rf = p.r[0] * m;
  const ra = p.r[n - 1] * m;
  const out: Vec2[] = [];
  const k = Math.max(0, Math.min(teeth, Math.round(count)));
  for (let i = 0; i < k; i++) {
    const c = phase + (first + i) * step;
    const a0 = c - step / 2;
    out.push([rf * Math.cos(a0), rf * Math.sin(a0)]);
    arcPoints(out, rf, a0, c - p.psi[0], tol);
    for (let j = 0; j < n; j++) {
      const a = c - p.psi[j];
      out.push([p.r[j] * m * Math.cos(a), p.r[j] * m * Math.sin(a)]);
    }
    arcPoints(out, ra, c - p.psi[n - 1], c + p.psi[n - 1], tol);
    for (let j = n - 1; j >= 0; j--) {
      const a = c + p.psi[j];
      out.push([p.r[j] * m * Math.cos(a), p.r[j] * m * Math.sin(a)]);
    }
    arcPoints(out, rf, c + p.psi[0], c + step / 2, tol);
    out.push([rf * Math.cos(c + step / 2), rf * Math.sin(c + step / 2)]);
  }
  const res: Vec2[] = [];
  for (const q of out) {
    const last = res[res.length - 1];
    if (!last || Math.hypot(q[0] - last[0], q[1] - last[1]) > 1e-9) res.push(q);
  }
  return res;
}

/** SVG path data for an open polyline. */
export function openPath(pts: readonly Vec2[], ox = 0, oy = 0, precision = 2): string {
  return polyPath(pts, ox, oy, precision).replace(/Z$/, '');
}

/** SVG path data for every tooth as its own closed shape (above the root circle): fills only the teeth. */
export function teethPath(teeth: number, m: number, phase = 0, first = 0, count = teeth): string {
  let d = '';
  const step = TAU / teeth;
  for (let i = 0; i < count; i++) d += polyPath(toothOutline(teeth, m, phase + (first + i) * step));
  return d;
}

/** SVG path data for a closed polyline. */
export function polyPath(pts: readonly Vec2[], ox = 0, oy = 0, precision = 2): string {
  if (!pts.length) return '';
  const f = (v: number) => {
    const s = v.toFixed(precision);
    return s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s;
  };
  let d = `M${f(pts[0][0] + ox)} ${f(pts[0][1] + oy)}`;
  for (let i = 1; i < pts.length; i++) d += `L${f(pts[i][0] + ox)} ${f(pts[i][1] + oy)}`;
  return d + 'Z';
}

/** SVG path data for a gear outline. */
export function gearPath(teeth: number, m: number, phase = 0): string {
  return polyPath(gearOutline(teeth, m, phase));
}

/* ──────────────────────────────────────────────────────────────────────────
 * Body features: bore with keyway, hub, lightening holes or spoke windows
 * ────────────────────────────────────────────────────────────────────────── */

export interface Circle {
  x: number;
  y: number;
  r: number;
}

export interface GearFeatures {
  boreR: number;
  /** Bore outline with its keyway (closed). The keyway points along angle −π/2. */
  bore: Vec2[];
  /** Hub boss radius, or null when the gear is too small for a separate hub. */
  hubR: number | null;
  /** Inner rim radius (spoked gears), or null. */
  rimR: number | null;
  holes: Circle[];
  /** Closed windows between spokes. */
  windows: Vec2[][];
}

const featureCache = new Map<number, GearFeatures>();

function scaleFeatures(f: GearFeatures, m: number): GearFeatures {
  const sc = (pts: Vec2[]): Vec2[] => pts.map(([x, y]) => [x * m, y * m]);
  return {
    boreR: f.boreR * m,
    bore: sc(f.bore),
    hubR: f.hubR === null ? null : f.hubR * m,
    rimR: f.rimR === null ? null : f.rimR * m,
    holes: f.holes.map((c) => ({ x: c.x * m, y: c.y * m, r: c.r * m })),
    windows: f.windows.map(sc),
  };
}

/** Bore, hub, holes and spokes sized like a real cut gear (pure; scaled by m). */
export function gearFeatures(teeth: number, m: number): GearFeatures {
  let f = featureCache.get(teeth);
  if (!f) {
    f = unitFeatures(teeth);
    featureCache.set(teeth, f);
  }
  return scaleFeatures(f, m);
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function unitFeatures(teeth: number): GearFeatures {
  profiles(teeth); // validates the count
  const r = teeth / 2;
  const rf = r - DEDENDUM;
  const boreR = clamp(0.2 * r, 0.55, 2);
  const bore = boreWithKeyway(boreR);
  let hubR: number | null = boreR * 1.9;
  if (hubR > rf - 0.9) hubR = null;
  const rimR = rf - Math.max(1.15, 0.1 * r);
  const holes: Circle[] = [];
  let windows: Vec2[][] = [];
  let rim: number | null = null;
  if (hubR !== null) {
    const span = rimR - hubR;
    if (teeth >= 30 && span >= 6) {
      const n = teeth >= 52 ? 6 : 5;
      const w = Math.max(0.85, 0.085 * rimR);
      windows = spokeWindows(n, w, hubR + 0.85, rimR, Math.min(1.1, 0.12 * span));
      if (windows.length) rim = rimR;
    }
    if (!windows.length && span >= 2.4) {
      const cR = (hubR + rimR) / 2;
      const hr = 0.36 * span;
      const n = clamp(Math.floor((TAU * cR) / (2 * hr * 1.75)), 3, 6);
      for (let i = 0; i < n; i++) {
        const a = Math.PI / 2 + (i * TAU) / n;
        holes.push({ x: cR * Math.cos(a), y: cR * Math.sin(a), r: hr });
      }
    }
  }
  return { boreR, bore, hubR, rimR: rim, holes, windows };
}

function boreWithKeyway(R: number): Vec2[] {
  const kw = 0.5 * R;
  const kd = 0.28 * R;
  const half = Math.asin(kw / 2 / R);
  const up = -Math.PI / 2; // keyway direction
  const out: Vec2[] = [];
  // Arc from one keyway edge all the way round to the other.
  const a0 = up + half;
  const a1 = up - half + TAU;
  const n = 56;
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    out.push([R * Math.cos(a), R * Math.sin(a)]);
  }
  // Keyway: straight sides out to depth kd beyond the bore circle.
  const dir: Vec2 = [Math.cos(up), Math.sin(up)];
  const nrm: Vec2 = [-dir[1], dir[0]];
  const depth = Math.sqrt(R * R - (kw / 2) * (kw / 2)) + kd;
  out.push([dir[0] * depth - nrm[0] * (kw / 2), dir[1] * depth - nrm[1] * (kw / 2)]);
  out.push([dir[0] * depth + nrm[0] * (kw / 2), dir[1] * depth + nrm[1] * (kw / 2)]);
  return out;
}

function arcBetween(out: Vec2[], cx: number, cy: number, R: number, from: Vec2, to: Vec2, ccwShort: boolean, n: number): void {
  const a0 = Math.atan2(from[1] - cy, from[0] - cx);
  let a1 = Math.atan2(to[1] - cy, to[0] - cx);
  if (ccwShort) {
    // shortest way round
    let d = a1 - a0;
    while (d > Math.PI) d -= TAU;
    while (d < -Math.PI) d += TAU;
    a1 = a0 + d;
  }
  for (let i = 1; i < n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    out.push([cx + R * Math.cos(a), cy + R * Math.sin(a)]);
  }
}

/** Windows between n straight spokes of half-width w, from radius ri to ro, corner fillets f. */
function spokeWindows(n: number, w: number, ri: number, ro: number, f: number): Vec2[][] {
  const wins: Vec2[][] = [];
  for (let j = 0; j < n; j++) {
    const sA = Math.PI / 2 + (j * TAU) / n;
    const sB = Math.PI / 2 + ((j + 1) * TAU) / n;
    const dA: Vec2 = [Math.cos(sA), Math.sin(sA)];
    const nA: Vec2 = [-dA[1], dA[0]];
    const dB: Vec2 = [Math.cos(sB), Math.sin(sB)];
    const nB: Vec2 = [-dB[1], dB[0]];
    // Fillet centres: distance w+f from the spoke edge line, on circles ro−f / ri+f.
    const along = (rad: number) => {
      const v = rad * rad - (w + f) * (w + f);
      return v > 0 ? Math.sqrt(v) : NaN;
    };
    const aOut = along(ro - f);
    const aIn = along(ri + f);
    if (!Number.isFinite(aOut) || !Number.isFinite(aIn) || aIn >= aOut) return [];
    const cAo: Vec2 = [dA[0] * aOut + nA[0] * (w + f), dA[1] * aOut + nA[1] * (w + f)];
    const cAi: Vec2 = [dA[0] * aIn + nA[0] * (w + f), dA[1] * aIn + nA[1] * (w + f)];
    const cBo: Vec2 = [dB[0] * aOut - nB[0] * (w + f), dB[1] * aOut - nB[1] * (w + f)];
    const cBi: Vec2 = [dB[0] * aIn - nB[0] * (w + f), dB[1] * aIn - nB[1] * (w + f)];
    // Tangent points.
    const onLineA = (cc: Vec2): Vec2 => [cc[0] - nA[0] * f, cc[1] - nA[1] * f];
    const onLineB = (cc: Vec2): Vec2 => [cc[0] + nB[0] * f, cc[1] + nB[1] * f];
    const onCircle = (cc: Vec2, R: number): Vec2 => {
      const l = Math.hypot(cc[0], cc[1]);
      return [(cc[0] * R) / l, (cc[1] * R) / l];
    };
    const tAi = onLineA(cAi);
    const tAo = onLineA(cAo);
    const tAoC = onCircle(cAo, ro);
    const tBoC = onCircle(cBo, ro);
    const tBo = onLineB(cBo);
    const tBi = onLineB(cBi);
    const tBiC = onCircle(cBi, ri);
    const tAiC = onCircle(cAi, ri);
    const oA = Math.atan2(tAoC[1], tAoC[0]);
    let oB = Math.atan2(tBoC[1], tBoC[0]);
    while (oB <= oA) oB += TAU;
    if (oB - oA > TAU / n) return [];
    const win: Vec2[] = [tAi, tAo];
    arcBetween(win, cAo[0], cAo[1], f, tAo, tAoC, true, 8);
    win.push(tAoC);
    const nOut = Math.max(2, Math.ceil((oB - oA) / 0.05));
    for (let i = 1; i < nOut; i++) {
      const a = oA + ((oB - oA) * i) / nOut;
      win.push([ro * Math.cos(a), ro * Math.sin(a)]);
    }
    win.push(tBoC);
    arcBetween(win, cBo[0], cBo[1], f, tBoC, tBo, true, 8);
    win.push(tBo, tBi);
    arcBetween(win, cBi[0], cBi[1], f, tBi, tBiC, true, 8);
    win.push(tBiC);
    const iB = Math.atan2(tBiC[1], tBiC[0]);
    let iA = Math.atan2(tAiC[1], tAiC[0]);
    while (iA >= iB) iA -= TAU;
    const nIn = Math.max(2, Math.ceil((iB - iA) / 0.08));
    for (let i = 1; i < nIn; i++) {
      const a = iB + ((iA - iB) * i) / nIn;
      win.push([ri * Math.cos(a), ri * Math.sin(a)]);
    }
    win.push(tAiC);
    arcBetween(win, cAi[0], cAi[1], f, tAiC, tAi, true, 8);
    wins.push(dedupe(win));
  }
  return wins;
}

/* ──────────────────────────────────────────────────────────────────────────
 * Motion
 * ────────────────────────────────────────────────────────────────────────── */

/**
 * Calm on-screen angular speed of the first gear of a train, in rad/s.
 * Proportional to the real RPM inside a comfortable band (2–7 visual RPM,
 * 4 when no RPM is given), then capped so the fastest gear of the train never
 * exceeds `fastest` visual RPM. Every other gear follows by the exact ratio.
 */
export function visualSpeed(
  driverRpm: number | undefined,
  teeth: readonly number[],
  opts: { min?: number; max?: number; fastest?: number; fallback?: number } = {},
): number {
  const { min = 2, max = 7, fastest = 12, fallback = 4 } = opts;
  let v = driverRpm !== undefined && Number.isFinite(driverRpm) && driverRpm > 0 ? clamp(driverRpm / 60, min, max) : fallback;
  if (teeth.length) {
    const t1 = teeth[0];
    const tMin = Math.min(...teeth);
    if ((v * t1) / tMin > fastest) v = (fastest * tMin) / t1;
  }
  return (v * TAU) / 60;
}

/** Angular velocity of every gear in a row given the first gear's (exact ratios, alternating sign). */
export function trainSpeeds(teeth: readonly number[], omega1: number): number[] {
  return teeth.map((t, i) => ((i % 2 === 0 ? 1 : -1) * omega1 * teeth[0]) / t);
}

/** Rotation of every gear in a horizontal row (each meshing with the next) for a driver angle. */
export function trainPhases(teeth: readonly number[], phi1: number): number[] {
  const out: number[] = [];
  teeth.forEach((t, i) => {
    out.push(i === 0 ? phi1 : drivenPhase(teeth[i - 1], t, out[i - 1], 0));
  });
  return out;
}
