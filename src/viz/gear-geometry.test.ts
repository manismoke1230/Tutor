import { describe, expect, it } from 'vitest';
import {
  BACKLASH,
  PRESSURE_ANGLE,
  baseRadius,
  centreDistance,
  drivenPhase,
  gearClearance,
  gearFeatures,
  gearOutline,
  gearPath,
  involute,
  openPath,
  outlineRun,
  pitchRadius,
  rootRadius,
  speedRatio,
  teethPath,
  tipRadius,
  toothAngle,
  toothHalfAngle,
  toothOutline,
  trainPhases,
  trainSpeeds,
  visualSpeed,
  wrap,
} from './gear-geometry';

const PAIRS: [number, number][] = [
  [8, 40],
  [12, 36],
  [10, 25],
  [24, 24],
  [40, 8],
  [9, 13],
  [16, 64],
];

function rotate(pts: [number, number][], a: number, ox: number, oy: number): [number, number][] {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return pts.map(([x, y]) => [ox + x * c - y * s, oy + x * s + y * c]);
}

describe('gear basics', () => {
  it('sizes a spur gear from module and teeth', () => {
    expect(pitchRadius(12, 2)).toBe(12);
    expect(tipRadius(12, 2)).toBe(14);
    expect(rootRadius(12, 2)).toBe(9.5);
    expect(baseRadius(20, 1)).toBeCloseTo(10 * Math.cos(PRESSURE_ANGLE), 12);
    expect(toothAngle(36)).toBeCloseTo((2 * Math.PI) / 36, 12);
  });

  it('puts meshing centres at r1 + r2', () => {
    expect(centreDistance(12, 36, 1)).toBe(24);
    expect(centreDistance(10, 25, 3)).toBeCloseTo(pitchRadius(10, 3) + pitchRadius(25, 3), 12);
  });

  it('turns the driven gear by the exact ratio, the other way', () => {
    expect(speedRatio(12, 36)).toBeCloseTo(-1 / 3, 15);
    expect(speedRatio(10, 25)).toBeCloseTo(-0.4, 15);
    for (const [t1, t2] of PAIRS) {
      const a = drivenPhase(t1, t2, 0.3);
      const b = drivenPhase(t1, t2, 0.3 + 0.01);
      expect((b - a) / 0.01).toBeCloseTo(-t1 / t2, 12);
    }
  });

  it('faces a driven tooth space toward a driver tooth on the line of centres', () => {
    for (const [t1, t2] of PAIRS) {
      // Driver tooth 0 points straight at the driven gear (angle 0).
      const phi2 = drivenPhase(t1, t2, 0, 0);
      const step = (2 * Math.PI) / t2;
      // Angle from the driven centre back to the driver is π: a space centre must sit there.
      const spaceOffset = wrap(Math.PI - (phi2 + step / 2), step);
      expect(Math.min(spaceOffset, step - spaceOffset)).toBeLessThan(1e-9);
      // ...for any driver angle that brings a tooth to the line of centres again.
      const phi2b = drivenPhase(t1, t2, (2 * Math.PI) / t1, 0);
      const off2 = wrap(Math.PI - (phi2b + step / 2), step);
      expect(Math.min(off2, step - off2)).toBeLessThan(1e-9);
    }
  });

  it('works in any direction (beta) and along a train', () => {
    const phases = trainPhases([12, 24, 36], 0.2);
    expect(phases[1]).toBeCloseTo(drivenPhase(12, 24, 0.2), 12);
    expect(phases[2]).toBeCloseTo(drivenPhase(24, 36, phases[1]), 12);
    const sp = trainSpeeds([12, 24, 36], 1);
    expect(sp).toEqual([1, -0.5, 12 / 36]);
    // rotating the whole layout by beta keeps the mesh
    const beta = 0.7;
    const a = drivenPhase(12, 36, beta, beta);
    const b = drivenPhase(12, 36, 0, 0);
    expect(wrap(a - beta - b, (2 * Math.PI) / 36)).toBeCloseTo(0, 9);
  });
});

describe('tooth profile', () => {
  it('has tooth thickness of half the circular pitch on the pitch circle (minus backlash)', () => {
    for (const t of [6, 8, 10, 12, 17, 25, 36, 40, 64, 120]) {
      const r = pitchRadius(t, 1);
      const thickness = 2 * toothHalfAngle(t, 1, r) * r;
      expect(thickness).toBeCloseTo(Math.PI / 2 - BACKLASH / 2, 3);
    }
  });

  it('is a true involute between the base and tip circles', () => {
    for (const t of [24, 40, 80]) {
      const rb = baseRadius(t, 1);
      const r = pitchRadius(t, 1);
      const thin = BACKLASH / (4 * r);
      for (const R of [r - 0.4, r, r + 0.5, tipRadius(t, 1) - 0.05]) {
        if (R < rb + 0.3) continue;
        const phiR = Math.acos(rb / R);
        const expected = Math.PI / (2 * t) + involute(PRESSURE_ANGLE) - involute(phiR) - thin;
        expect(toothHalfAngle(t, 1, R)).toBeCloseTo(expected, 4);
      }
    }
  });

  it('undercuts small pinions (narrower just above the root than higher up)', () => {
    const rf = rootRadius(8, 1);
    const near = toothHalfAngle(8, 1, rf + 0.5) * (rf + 0.5);
    const above = toothHalfAngle(8, 1, baseRadius(8, 1)) * baseRadius(8, 1);
    expect(near).toBeLessThan(above);
  });

  it('produces closed, finite outlines inside the root..tip band', () => {
    for (const t of [6, 8, 12, 25, 36, 40, 60, 100]) {
      const m = 2.5;
      const pts = gearOutline(t, m, 0.3);
      expect(pts.length).toBeGreaterThan(t * 8);
      for (const [x, y] of pts) {
        expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
        const R = Math.hypot(x, y);
        expect(R).toBeGreaterThanOrEqual(rootRadius(t, m) - 1e-6);
        expect(R).toBeLessThanOrEqual(tipRadius(t, m) + 1e-6);
      }
      // closed: consecutive points (including last → first) are short steps
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(m * 1.2);
      }
      const d = gearPath(t, m, 0);
      expect(d.startsWith('M')).toBe(true);
      expect(d.endsWith('Z')).toBe(true);
      expect(d).not.toMatch(/NaN|Infinity/);
    }
  });

  it('traces an open run over consecutive teeth, space centre to space centre', () => {
    const t = 24;
    const step = (2 * Math.PI) / t;
    const run = outlineRun(t, 1, 0, 0, 6);
    const ang = (p: [number, number]) => Math.atan2(p[1], p[0]);
    expect(ang(run[0])).toBeCloseTo(-step / 2, 6);
    expect(ang(run[run.length - 1])).toBeCloseTo(6 * step - step / 2, 6);
    for (const [x, y] of run) {
      const R = Math.hypot(x, y);
      expect(R).toBeGreaterThanOrEqual(rootRadius(t, 1) - 1e-6);
      expect(R).toBeLessThanOrEqual(tipRadius(t, 1) + 1e-6);
    }
    expect(openPath(run)).not.toMatch(/Z$/);
    expect(teethPath(t, 1, 0, 0, 3).match(/M/g)?.length).toBe(3);
  });

  it('builds a closed single-tooth shape', () => {
    const pts = toothOutline(36, 1, 0);
    expect(pts.length).toBeGreaterThan(10);
    for (const [x, y] of pts) expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
  });

  it('rejects impossible tooth counts', () => {
    expect(() => gearOutline(2, 1)).toThrow();
    expect(() => gearOutline(12.5, 1)).toThrow();
  });
});

describe('meshing', () => {
  it.each(PAIRS)('%iT driving %iT: teeth never cross and stay in contact over a full tooth cycle', (t1, t2) => {
    const m = 1;
    const C = centreDistance(t1, t2, m);
    const out1 = gearOutline(t1, m, 0, { tolerance: 0.001 });
    const out2 = gearOutline(t2, m, 0, { tolerance: 0.001 });
    const steps = 30;
    let worst = Infinity;
    for (let i = 0; i < steps; i++) {
      const phi1 = ((2 * Math.PI) / t1) * (i / steps);
      const phi2 = drivenPhase(t1, t2, phi1);
      const p1 = rotate(out1, phi1, 0, 0);
      const p2 = rotate(out2, phi2, C, 0);
      let closest = Infinity;
      for (const [x, y] of p2) {
        if (Math.hypot(x, y) > tipRadius(t1, m) + 0.2) continue;
        const cl = gearClearance(t1, m, phi1, 0, 0, x, y);
        closest = Math.min(closest, cl);
      }
      for (const [x, y] of p1) {
        if (Math.hypot(x - C, y) > tipRadius(t2, m) + 0.2) continue;
        const cl = gearClearance(t2, m, phi2, C, 0, x, y);
        closest = Math.min(closest, cl);
      }
      // never inside the other gear (beyond drawing tolerance)…
      expect(closest).toBeGreaterThan(-0.004);
      // …and always touching within the backlash: they really mesh.
      expect(closest).toBeLessThan(BACKLASH);
      worst = Math.min(worst, closest);
    }
    expect(worst).toBeGreaterThan(-0.004);
  });

  it('would collide if the phase were off by a quarter pitch (the test can fail)', () => {
    const [t1, t2] = [12, 36];
    const C = centreDistance(t1, t2, 1);
    const phi2 = drivenPhase(t1, t2, 0) + (2 * Math.PI) / t2 / 4;
    const p2 = rotate(gearOutline(t2, 1, 0), phi2, C, 0);
    let closest = Infinity;
    for (const [x, y] of p2) closest = Math.min(closest, gearClearance(t1, 1, 0, 0, 0, x, y));
    expect(closest).toBeLessThan(-0.1);
  });
});

describe('features', () => {
  it('scales with the module and keeps holes inside the body', () => {
    for (const t of [8, 12, 18, 24, 36, 40, 60]) {
      const f = gearFeatures(t, 2);
      const rf = rootRadius(t, 2);
      expect(f.boreR).toBeGreaterThan(0);
      expect(f.bore.length).toBeGreaterThan(10);
      if (f.hubR !== null) expect(f.hubR).toBeLessThan(rf);
      for (const h of f.holes) expect(Math.hypot(h.x, h.y) + h.r).toBeLessThan(rf);
      for (const w of f.windows) {
        for (const [x, y] of w) {
          expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
          expect(Math.hypot(x, y)).toBeLessThan(rf);
          expect(Math.hypot(x, y)).toBeGreaterThan(f.hubR ?? 0);
        }
      }
    }
    expect(gearFeatures(40, 1).windows.length).toBeGreaterThan(0);
    expect(gearFeatures(24, 1).holes.length).toBeGreaterThan(0);
  });
});

describe('visual speed', () => {
  it('is calm, proportional to RPM inside its band, and caps the fastest gear', () => {
    const rpm = (w: number) => (w * 60) / (2 * Math.PI);
    expect(rpm(visualSpeed(300, [12, 36]))).toBeCloseTo(5, 9);
    expect(rpm(visualSpeed(200, [12, 36]))).toBeCloseTo(200 / 60, 9);
    expect(rpm(visualSpeed(undefined, [12, 36]))).toBeCloseTo(4, 9);
    expect(rpm(visualSpeed(100000, [12, 36]))).toBeLessThanOrEqual(7);
    // 40T driving 8T: the 8T would spin 5x faster, so the driver slows to keep it calm
    const w = visualSpeed(400, [40, 8]);
    expect(rpm(w) * 5).toBeLessThanOrEqual(12 + 1e-9);
    // ratio is exact regardless
    const sp = trainSpeeds([40, 8], w);
    expect(sp[1] / sp[0]).toBeCloseTo(-5, 12);
  });
});
