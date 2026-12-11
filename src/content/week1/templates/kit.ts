/* ════════════════════════════════════════════════════════════════════════════
 * Week 1 template kit.
 *
 * Shared by every Week 1 practice template: contexts (skins) and realistic
 * number ranges, seeded pickers, TML helpers, answer specs, the diagnosis rule
 * runner, and defineTemplate(), which turns a template definition into a
 * ProblemTemplate (curated seeds 0–9, random seeds ≥ 10, contexts, ids).
 * ════════════════════════════════════════════════════════════════════════════ */
import type {
  AnswerSpec, ContextId, Week1ContextId, Diagnosis, FigureSpec, GuidedStep, Hints, MistakeTag, ParsedAnswer,
  ProblemInstance, ProblemTemplate, SkillId, TML,
} from '../../../types';
import { checkAnswer, fmt, gcd, simplify, texNum } from '../../../engine/answer';
import { createRng, type Rng } from '../../../engine/rng';

export type { Rng };
/** Week 1's settings. Later weeks pass their own context type to defineTemplate. */
export type Ctx = Week1ContextId;

/* ──────────────────────────────────────────────────────────────────────────
 * Numbers
 * ────────────────────────────────────────────────────────────────────────── */

export const isWhole = (x: number): boolean => Number.isFinite(x) && Math.abs(x - Math.round(x)) < 1e-9;
export const lcm = (a: number, b: number): number => (a / gcd(a, b)) * b;
export const inRange = (x: number, r: readonly [number, number]): boolean => x >= r[0] && x <= r[1];

/** Real LEGO Technic spur gear sizes. */
export const LEGO_SIZES: readonly number[] = [8, 12, 16, 20, 24, 36, 40];
export const isLego = (teeth: number): boolean => LEGO_SIZES.includes(teeth);

/** Two LEGO Technic gears can be built side by side when their axles sit a whole or half
 *  number of studs apart: (a + b) / 16 studs, so a + b must be a multiple of 8.
 *  That gives 8–16, 8–24, 8–40, 12–20, 12–36, 16–24, 16–40, 20–36 and 24–40. */
export const legoMeshes = (a: number, b: number): boolean => a !== b && isLego(a) && isLego(b) && (a + b) % 8 === 0;

/** Common road, gravel and mountain bike chainrings and rear cogs. */
export const CHAINRINGS: readonly number[] = [28, 30, 32, 34, 36, 38, 39, 40, 42, 44, 46, 48, 50, 52, 53];
export const COGS: readonly number[] = [11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 30, 32, 34];

/** A random multiple of `step` in [lo, hi], or null if there is none. */
export function pickMultiple(rng: Rng, lo: number, hi: number, step: number): number | null {
  const a = Math.ceil(lo / step);
  const b = Math.floor(hi / step);
  if (b < a) return null;
  return rng.int(a, b) * step;
}

/** Try `make` up to `tries` times until it returns a value; else `fallback`. */
export function attempt<T>(tries: number, make: () => T | null, fallback: T): T {
  for (let i = 0; i < tries; i++) {
    const v = make();
    if (v !== null) return v;
  }
  return fallback;
}

/* ──────────────────────────────────────────────────────────────────────────
 * Seeds
 * ────────────────────────────────────────────────────────────────────────── */

/** FNV-1a: a stable 32-bit hash of a string. */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export function mixSeed(...parts: Array<string | number>): number {
  return hashString(parts.join('|'));
}

/** The whole, non-negative seed used for picking (NaN → 0). */
export function seedIndex(seed: number): number {
  return Number.isFinite(seed) ? Math.floor(Math.abs(seed)) : 0;
}

/* ──────────────────────────────────────────────────────────────────────────
 * Text (TML) helpers
 * ────────────────────────────────────────────────────────────────────────── */

/** Prose number: 1200 → "1,200". */
export const n = (x: number): string => fmt(x);
/** TeX number: 1200 → "1{,}200". */
export const t = (x: number): string => texNum(x);
/** Inline math. */
export const m = (tex: string): TML => `$${tex}$`;
/** TeX fraction (no dollars). */
export const fr = (a: number, b: number): string => `\\frac{${texNum(a)}}{${texNum(b)}}`;
/** Inline TML fraction. */
export const F = (a: number, b: number): TML => m(fr(a, b));
/** Plain-text fraction for feedback written as plain text: "25/10". */
export const pf = (a: number, b: number): string => `${fmt(a)}/${fmt(b)}`;

export const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** "a" or "an" before a number said aloud: an 8T gear, an 11T gear, an 80 RPM motor. */
export function an(x: number): 'a' | 'an' {
  const s = String(Math.round(Math.abs(x)));
  if (s.startsWith('8')) return 'an';
  if (x === 11 || x === 18) return 'an';
  if (s.length === 5 && (s.startsWith('11') || s.startsWith('18'))) return 'an';
  return 'a';
}

export const plural = (k: number, one: string, many: string): string => (k === 1 ? one : many);

/** Small whole numbers as words, for "twice", "3 times" style prose. */
export function times(k: number): string {
  if (k === 2) return 'twice';
  return `${n(k)} times`;
}

/* ──────────────────────────────────────────────────────────────────────────
 * Answer specs
 * ────────────────────────────────────────────────────────────────────────── */

const FRACTION_SAMPLES: ReadonlyArray<readonly [number, number]> = [[3, 4], [2, 5], [5, 8], [7, 9], [4, 7]];
const RATIO_SAMPLES: ReadonlyArray<readonly [number, number]> = [[3, 1], [5, 2], [4, 3], [7, 4], [9, 5]];

/** A format example that is never equal to the answer (or to the answer flipped). */
function sampleFor(samples: ReadonlyArray<readonly [number, number]>, a: number, b: number): readonly [number, number] {
  return samples.find(([x, y]) => x * b !== y * a && y * b !== x * a) ?? samples[samples.length - 1];
}

export function fractionPlaceholder(a: number, b: number): string {
  const [x, y] = sampleFor(FRACTION_SAMPLES, a, b);
  return `like ${x}/${y}`;
}

export function ratioPlaceholder(a: number, b: number): string {
  const [x, y] = sampleFor(RATIO_SAMPLES, a, b);
  return `like ${x}:${y}`;
}

export function numberAnswer(value: number, unit: string, placeholder: string): AnswerSpec {
  return { kind: 'number', value, unit, placeholder };
}

/** A fraction answer. Canonical num/den are in lowest terms. */
export function fractionAnswer(num: number, den: number, opts: { simplest?: boolean; unit?: string } = {}): AnswerSpec {
  const [a, b] = simplify(num, den);
  const spec: AnswerSpec = { kind: 'fraction', value: a / b, num: a, den: b, placeholder: fractionPlaceholder(a, b) };
  if (opts.simplest) spec.requireSimplest = true;
  if (opts.unit) spec.unit = opts.unit;
  return spec;
}

/** A ratio answer a:b, lowest terms required. */
export function ratioAnswer(a: number, b: number): AnswerSpec {
  const [x, y] = simplify(a, b);
  return { kind: 'ratio', value: x / y, a: x, b: y, requireSimplest: true, placeholder: ratioPlaceholder(x, y) };
}

/** An amount like a number of turns: a whole number when it divides evenly, else a fraction
 *  (any equivalent form accepted, decimals too: 5/2, 2.5 and 2 1/2 are all right). */
export function amountAnswer(num: number, den: number, unit: string, wholePlaceholder: string): AnswerSpec {
  const [a, b] = simplify(num, den);
  if (b === 1) return numberAnswer(a, unit, wholePlaceholder);
  return { kind: 'fraction', value: a / b, num: a, den: b, unit, placeholder: `${fractionPlaceholder(a, b)} or a decimal` };
}

/** Plain text of the canonical answer: "80", "1/4", "5:2". */
export function answerPlain(spec: AnswerSpec): string {
  if (spec.kind === 'ratio' && spec.a !== undefined && spec.b !== undefined) return `${spec.a}:${spec.b}`;
  if (spec.kind === 'fraction' && spec.num !== undefined && spec.den !== undefined) return `${spec.num}/${spec.den}`;
  return String(spec.value);
}

/* ──────────────────────────────────────────────────────────────────────────
 * Contexts: realistic gear pairs and how to name their parts
 * ────────────────────────────────────────────────────────────────────────── */

export interface PairSkin {
  /** Opens a sentence: "On a robot". */
  where: string;
  /** The driving gear: "motor gear". */
  driver: string;
  /** The driven gear: "wheel gear". */
  driven: string;
  /** What spins the driver: "motor" (as in "faster than the motor"). */
  driverPart: string;
  /** What the driven gear turns: "wheel". */
  drivenPart: string;
  /** One turn of the driver, without "one": "motor turn", "turn of the pedals". */
  turn: string;
  /** Short names under each gear in the figure. */
  names: [string, string];
  /** A chain links the two (bike): the teeth pull chain links instead of meshing. */
  chain?: boolean;
}

const BIKE: PairSkin = {
  where: 'On a bike', driver: 'chainring', driven: 'rear cog', driverPart: 'pedals', drivenPart: 'rear wheel',
  turn: 'turn of the pedals', names: ['chainring', 'cog'], chain: true,
};

/** Skins for a small driver turning a bigger gear (slower output). */
export const SLOW_SKINS: Record<Ctx, PairSkin> = {
  robot: { where: 'On a robot', driver: 'motor gear', driven: 'wheel gear', driverPart: 'motor', drivenPart: 'wheel', turn: 'motor turn', names: ['motor', 'wheel'] },
  lego: { where: 'On a LEGO Technic build', driver: 'motor gear', driven: 'axle gear', driverPart: 'motor', drivenPart: 'axle', turn: 'motor turn', names: ['motor', 'axle'] },
  engine: { where: 'In a four-stroke engine', driver: 'crankshaft gear', driven: 'camshaft gear', driverPart: 'crankshaft', drivenPart: 'camshaft', turn: 'crankshaft turn', names: ['crankshaft', 'camshaft'] },
  car: { where: "In a car's final drive", driver: 'pinion gear', driven: 'ring gear', driverPart: 'driveshaft', drivenPart: 'axle', turn: 'driveshaft turn', names: ['driveshaft', 'axle'] },
  printer: { where: "In a 3D printer's extruder", driver: 'stepper gear', driven: 'extruder gear', driverPart: 'stepper motor', drivenPart: 'extruder gear', turn: 'stepper turn', names: ['stepper', 'extruder'] },
  drill: { where: 'Inside a cordless drill', driver: 'motor gear', driven: 'chuck gear', driverPart: 'motor', drivenPart: 'chuck', turn: 'motor turn', names: ['motor', 'chuck'] },
  arm: { where: 'In a robot arm', driver: 'motor gear', driven: 'joint gear', driverPart: 'motor', drivenPart: 'joint', turn: 'motor turn', names: ['motor', 'joint'] },
  bike: BIKE,
};

/** Skins for a big driver turning a smaller gear (faster output). */
export const FAST_SKINS: Record<Ctx, PairSkin> = {
  robot: { where: "On a robot's ball launcher", driver: 'motor gear', driven: 'flywheel gear', driverPart: 'motor', drivenPart: 'flywheel', turn: 'motor turn', names: ['motor', 'flywheel'] },
  lego: { where: 'On a LEGO Technic fan', driver: 'motor gear', driven: 'fan gear', driverPart: 'motor', drivenPart: 'fan', turn: 'motor turn', names: ['motor', 'fan'] },
  engine: { where: 'In an engine with a balance shaft', driver: 'crankshaft gear', driven: 'balance-shaft gear', driverPart: 'crankshaft', drivenPart: 'balance shaft', turn: 'crankshaft turn', names: ['crankshaft', 'balance shaft'] },
  car: { where: "In a car's gearbox, in top gear", driver: 'input gear', driven: 'output gear', driverPart: 'input shaft', drivenPart: 'output shaft', turn: 'input-shaft turn', names: ['input', 'output'] },
  printer: SLOW_SKINS.printer,
  drill: { where: 'On a hand drill', driver: 'crank wheel', driven: 'chuck pinion', driverPart: 'handle', drivenPart: 'chuck', turn: 'turn of the handle', names: ['crank wheel', 'chuck'] },
  arm: SLOW_SKINS.arm,
  bike: BIKE,
};

/** The skin that fits a pair: big driver → fast skin, small driver → slow skin. */
export function skinFor(ctx: Ctx, driverTeeth: number, drivenTeeth: number): PairSkin {
  return driverTeeth > drivenTeeth ? FAST_SKINS[ctx] : SLOW_SKINS[ctx];
}

/** "10 teeth" or, on a chain drive, "48 links of chain". */
export function teethOrLinks(skin: PairSkin, k: number): string {
  return skin.chain ? `${n(k)} ${plural(k, 'link', 'links')} of chain` : `${n(k)} ${plural(k, 'tooth', 'teeth')}`;
}

/** Realistic ranges for a gear pair and its speeds, per context and direction. */
export interface PairProfile {
  /** slow: the driver is the smaller gear; fast: the driver is the bigger gear. */
  dir: 'slow' | 'fast';
  /** Smallest big ÷ small tooth ratio that is realistic (e.g. a car final drive is at least 2.5). */
  minRatio?: number;
  /** Extra rule for which pairs can really mesh (LEGO stud spacing). */
  mesh?: (td: number, tn: number) => boolean;
  /** Driver teeth: a range, or a list of allowed sizes. */
  td: readonly [number, number] | readonly number[];
  tn: readonly [number, number] | readonly number[];
  /** Driver (input) speed range and the step its values come in. */
  rpm: readonly [number, number];
  step: number;
  /** Driven (output) speed range. */
  out: readonly [number, number];
  /** Only this exact ratio driven/driver is realistic (engine timing 2, balance shaft 1/2). */
  exact?: number;
  /** Largest simplified ratio part allowed (keeps speeds whole and friendly). */
  maxPart?: number;
  /** Driver ÷ driven ratio limits (speed-ups), e.g. overdrive 1.1–1.5. */
  speedUp?: readonly [number, number];
}

/** Ranges are [lo, hi] pairs; lists of allowed sizes always have more than two entries. */
const isList = (r: readonly number[]): boolean => r.length > 2;

export function inSet(x: number, r: readonly [number, number] | readonly number[]): boolean {
  return isList(r) ? r.includes(x) : x >= r[0] && x <= r[1];
}

export function pickFrom(rng: Rng, r: readonly [number, number] | readonly number[]): number {
  return isList(r) ? rng.pick(r) : rng.int(r[0], r[1]);
}

export const SLOW_PROFILES: Partial<Record<Ctx, PairProfile>> = {
  robot: { dir: 'slow', td: [8, 20], tn: [20, 72], rpm: [100, 1200], step: 10, out: [20, 600], maxPart: 12, minRatio: 1.5 },
  lego: { dir: 'slow', td: LEGO_SIZES, tn: LEGO_SIZES, rpm: [120, 360], step: 10, out: [12, 300], mesh: legoMeshes },
  engine: { dir: 'slow', td: [18, 24], tn: [36, 48], rpm: [600, 6000], step: 100, out: [300, 3000], exact: 2 },
  car: { dir: 'slow', td: [9, 16], tn: [30, 47], rpm: [600, 4000], step: 100, out: [150, 1500], maxPart: 16, minRatio: 2.5 },
  printer: { dir: 'slow', td: [8, 20], tn: [30, 60], rpm: [60, 600], step: 10, out: [10, 200], maxPart: 12, minRatio: 2 },
  drill: { dir: 'slow', td: [8, 20], tn: [24, 60], rpm: [1000, 6000], step: 100, out: [200, 2400], maxPart: 12, minRatio: 1.5 },
  arm: { dir: 'slow', td: [8, 16], tn: [40, 80], rpm: [60, 600], step: 10, out: [3, 60], maxPart: 12, minRatio: 3 },
};

export const FAST_PROFILES: Partial<Record<Ctx, PairProfile>> = {
  bike: { dir: 'fast', td: CHAINRINGS, tn: COGS, rpm: [60, 100], step: 5, out: [60, 400], maxPart: 12 },
  lego: { dir: 'fast', td: LEGO_SIZES, tn: LEGO_SIZES, rpm: [120, 360], step: 10, out: [150, 1800], mesh: legoMeshes },
  engine: { dir: 'fast', td: [32, 48], tn: [16, 24], rpm: [600, 4500], step: 100, out: [1200, 9000], exact: 0.5 },
  car: { dir: 'fast', td: [30, 45], tn: [24, 40], rpm: [1500, 4000], step: 100, out: [1800, 6000], speedUp: [1.1, 1.5], maxPart: 12 },
  drill: { dir: 'fast', td: [40, 64], tn: [10, 16], rpm: [30, 120], step: 10, out: [100, 600], maxPart: 8 },
  robot: { dir: 'fast', td: [24, 60], tn: [12, 30], rpm: [1000, 5000], step: 100, out: [1500, 9000], maxPart: 8, minRatio: 1.25 },
};

/** True when td → tn is a realistic pair for the profile (teeth only). */
export function pairFits(pr: PairProfile, td: number, tn: number): boolean {
  if (!Number.isInteger(td) || !Number.isInteger(tn)) return false;
  if (td === tn || td < 8 || tn < 8 || td > 80 || tn > 80) return false;
  if (pr.dir === 'slow' ? td > tn : td < tn) return false;
  if (!inSet(td, pr.td) || !inSet(tn, pr.tn)) return false;
  if (pr.minRatio !== undefined && Math.max(td, tn) / Math.min(td, tn) < pr.minRatio) return false;
  if (pr.mesh && !pr.mesh(td, tn)) return false;
  if (pr.exact !== undefined && tn !== pr.exact * td) return false;
  if (pr.speedUp && !(td / tn >= pr.speedUp[0] && td / tn <= pr.speedUp[1])) return false;
  const g = gcd(td, tn);
  if (pr.maxPart !== undefined && Math.max(td / g, tn / g) > pr.maxPart && pr.exact === undefined) return false;
  return true;
}

/** The profile for a context and direction, if that context has one. */
export function profileFor(ctx: Ctx, fast: boolean): PairProfile | undefined {
  return fast ? FAST_PROFILES[ctx] : SLOW_PROFILES[ctx];
}

/** True when a full speed problem (teeth and both speeds) is realistic for the context. */
export function speedFits(ctx: Ctx, td: number, tn: number, rpmIn: number, rpmOut: number): boolean {
  const pr = profileFor(ctx, td > tn);
  if (!pr || !pairFits(pr, td, tn)) return false;
  return inRange(rpmIn, pr.rpm) && inRange(rpmOut, pr.out) && isWhole(rpmIn) && isWhole(rpmOut);
}

/** Pick a realistic pair td → tn for the profile. */
export function pickPair(rng: Rng, pr: PairProfile, ok: (td: number, tn: number) => boolean = () => true): [number, number] | null {
  for (let i = 0; i < 60; i++) {
    const td = pickFrom(rng, pr.td);
    const tn = pr.exact !== undefined ? pr.exact * td : pickFrom(rng, pr.tn);
    if (pairFits(pr, td, tn) && ok(td, tn)) return [td, tn];
  }
  return null;
}

/** Pick a driver speed so the output speed is whole and both are in range. */
export function pickSpeeds(rng: Rng, pr: PairProfile, td: number, tn: number): [number, number] | null {
  const g = gcd(td, tn);
  const q = tn / g;
  const unit = lcm(q, pr.step);
  for (let i = 0; i < 12; i++) {
    const x = pickMultiple(rng, pr.rpm[0], pr.rpm[1], unit) ?? pickMultiple(rng, pr.rpm[0], pr.rpm[1], q);
    if (x === null) return null;
    const y = (x * td) / tn;
    if (isWhole(y) && inRange(y, pr.out) && y !== td && y !== tn && y !== x && x !== td && x !== tn) return [x, y];
  }
  return null;
}

/* ──────────────────────────────────────────────────────────────────────────
 * Diagnosis helpers
 * ────────────────────────────────────────────────────────────────────────── */

export type Probe = (p: ParsedAnswer) => boolean;

/** A known misconception: when `test` matches, answer with `tag` and `say`. */
export interface Rule {
  /** 'unknown' marks a pattern we can explain but do not track. */
  tag: MistakeTag;
  test: Probe;
  say: TML | ((p: ParsedAnswer) => TML);
  almost?: boolean;
}

export function rule(tag: MistakeTag, test: Probe, say: Rule['say'], almost = false): Rule {
  return almost ? { tag, test, say, almost } : { tag, test, say };
}

const valueOf = (p: ParsedAnswer): number | null =>
  p.ok && p.value !== undefined && Number.isFinite(p.value) ? p.value : null;

/** What the learner typed, tidied for feedback: "500", "2.5", "36/9", "2:5". */
export function said(p: ParsedAnswer): string {
  if (p.form === 'fraction' && p.num !== undefined && p.den !== undefined) return `${p.num}/${p.den}`;
  if (p.form === 'ratio' && p.a !== undefined && p.b !== undefined) return `${fmt(p.a)}:${fmt(p.b)}`;
  if (p.form === 'mixed') return p.raw.trim();
  const v = valueOf(p);
  return v === null ? p.raw.trim() : fmt(v);
}

/** Rounded or cut-off versions of a value someone might type: 333.33 → 333, 333.3. */
function roundings(x: number): number[] {
  const out: number[] = [];
  for (const d of [1, 2]) {
    const f = 10 ** d;
    out.push(Math.round(x * f) / f, Math.trunc(x * f) / f);
  }
  if (Math.abs(x) >= 10) out.push(Math.round(x), Math.trunc(x));
  return out.filter((r) => r !== 0);
}

/** True when the typed value equals `target` (or a sensible rounding of a non-whole target). */
export function near(p: ParsedAnswer, target: number): boolean {
  const v = valueOf(p);
  if (v === null || !Number.isFinite(target)) return false;
  if (Math.abs(v - target) <= 1e-9 * Math.max(1, Math.abs(target))) return true;
  if (isWhole(target) || (p.form !== 'decimal' && p.form !== 'integer')) return false;
  return roundings(target).some((r) => Math.abs(v - r) <= 1e-9 * Math.max(1, Math.abs(r)));
}

export const isNum = (target: number): Probe => (p) => near(p, target);
export const isAnyNum = (targets: number[]): Probe => (p) => targets.some((x) => near(p, x));
/** Typed as a plain number (not a fraction or ratio) and equal to one of the targets: adding or taking away gives whole numbers. */
export const isAnyPlain = (targets: number[]): Probe => (p) => p.form !== 'fraction' && p.form !== 'ratio' && isAnyNum(targets)(p);

/** Same value as num/den (exact for fractions, sensible roundings for decimals). */
export const isFrac = (num: number, den: number): Probe => (p) =>
  den !== 0 && (p.num !== undefined && p.den !== undefined ? p.num * den === p.den * num : near(p, num / den));

/** A fraction typed with exactly this top and bottom. */
export const isPair = (num: number, den: number): Probe => (p) =>
  (p.form === 'fraction' || p.form === 'mixed') && p.num === num && p.den === den;

/** A ratio typed with exactly these two numbers. */
export const isRatio = (a: number, b: number): Probe => (p) => p.form === 'ratio' && p.a === a && p.b === b;

/** A ratio equal in value to a:b. */
export const sameRatio = (a: number, b: number): Probe => (p) =>
  p.form === 'ratio' && p.a !== undefined && p.b !== undefined && p.a * b === p.b * a;

/** The typed fraction as a pair of positive whole numbers, or null. */
export function typedPair(p: ParsedAnswer): [number, number] | null {
  if (p.form !== 'fraction' || p.num === undefined || p.den === undefined) return null;
  if (p.num <= 0 || p.den <= 0 || !isWhole(p.num) || !isWhole(p.den)) return null;
  return [p.num, p.den];
}

/** All whole numbers that divide x evenly, smallest first. */
export function divisors(x: number): number[] {
  const out: number[] = [];
  for (let d = 1; d <= x; d++) if (x % d === 0) out.push(d);
  return out;
}

/** A calculation slip: within 10%, off by one, one digit off by one, or two neighbouring digits swapped. */
export const slip = (target: number): Probe => (p) => {
  const v = valueOf(p);
  if (v === null || p.form === 'ratio' || v === target || v <= 0 || target <= 0) return false;
  if (Math.abs(v - target) <= 0.1 * target) return true;
  if (!isWhole(v) || !isWhole(target)) return false;
  if (Math.abs(v - target) === 1) return true;
  const a = String(Math.round(v));
  const b = String(Math.round(target));
  if (a.length !== b.length) return false;
  const diff: number[] = [];
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff.push(i);
  // One digit off by one, but not a leading digit that doubles or halves the answer (100 for 200).
  if (diff.length === 1) return Math.abs(Number(a[diff[0]]) - Number(b[diff[0]])) === 1 && Math.abs(v - target) <= 0.25 * target;
  return diff.length === 2 && diff[1] === diff[0] + 1 && a[diff[0]] === b[diff[1]] && a[diff[1]] === b[diff[0]];
};

function apply(r: Rule, p: ParsedAnswer): Diagnosis {
  const d: Diagnosis = { correct: false, tag: r.tag, feedback: typeof r.say === 'function' ? r.say(p) : r.say };
  if (r.almost) d.almost = true;
  return d;
}

/** Final-answer verdict: generic check first, then the template's known mistakes, then a nudge. */
export function judge(p: ParsedAnswer, spec: AnswerSpec, o: { right: TML; rules: Rule[]; otherwise: TML }): Diagnosis {
  const base = checkAnswer(p, spec);
  if (base.correct) {
    // "Write it in lowest terms" asks for a fraction: 0.75 is the right amount but skips the skill.
    if (spec.kind === 'fraction' && spec.requireSimplest && p.form === 'decimal') {
      return { correct: false, almost: true, feedback: `Right amount, but as a decimal. This one asks for a fraction in lowest terms, written with a slash, ${example(spec)}.` };
    }
    return { correct: true, feedback: o.right };
  }
  for (const r of o.rules) if (r.test(p)) return apply(r, p);
  const decimalRatio = decimalRatioCheck(p, spec);
  if (decimalRatio) return decimalRatio;
  if (base.almost && base.tag === undefined) return { ...base, feedback: withExample(base.feedback, spec) };
  if (base.almost || (base.tag !== undefined && base.tag !== 'unknown')) return base;
  return { correct: false, tag: 'unknown', feedback: o.otherwise };
}

/** The spec's own format example ("like 4:3"), which is never the answer or the answer flipped. */
function example(spec: AnswerSpec): string {
  const ph = spec.placeholder?.replace(/\s+or a decimal$/, '');
  if (ph && /^like \d/.test(ph)) return ph;
  return spec.kind === 'ratio' ? `like ${ratioPlaceholder(spec.a ?? 1, spec.b ?? 1).slice(5)}` : `like ${fractionPlaceholder(spec.num ?? 1, spec.den ?? 1).slice(5)}`;
}

/** The generic checker's format nudges end with a fixed example (", like 3:1."), which can be the
 *  answer or the answer flipped. Swap in the spec's own example. */
function withExample(feedback: TML, spec: AnswerSpec): TML {
  return feedback.replace(/, like \d+[:/]\d+\.$/, `, ${example(spec)}.`);
}

/** A ratio typed with a decimal part, like 2.5:1 (the way car specs write it), when the question wants
 *  whole numbers in lowest terms. Not a mistake pattern, so no tag. */
function decimalRatioCheck(p: ParsedAnswer, spec: AnswerSpec): Diagnosis | null {
  if (spec.kind !== 'ratio' || p.form !== 'ratio' || p.a === undefined || p.b === undefined || p.value === undefined) return null;
  if (isWhole(p.a) && isWhole(p.b)) return null;
  const off = Math.abs(p.value - spec.value);
  if (off <= 1e-9 * Math.max(1, spec.value)) {
    return { correct: false, almost: true, feedback: `Right size: that's the same ratio written “to 1”, the way car specs do it. Here, give it with whole numbers in lowest terms, ${example(spec)}.` };
  }
  if (off <= 0.006 * Math.max(1, spec.value)) {
    return { correct: false, almost: true, feedback: `Close, but that decimal is rounded. Use the whole tooth counts and simplify, so the ratio is exact, ${example(spec)}.` };
  }
  return null;
}

/** A guided step's misconception check: null means "use the generic checker". */
export function stepCheck(spec: AnswerSpec, rules: Rule[]): (p: ParsedAnswer) => Diagnosis | null {
  return (p) => {
    try {
      if (!p.ok || p.value === undefined) return null;
      if (checkAnswer(p, spec).correct) return null;
      for (const r of rules) if (r.test(p)) return apply(r, p);
      return null;
    } catch {
      return null;
    }
  };
}

/** A number answer for a guided step. */
export const stepNum = (value: number, unit?: string): AnswerSpec => (unit ? { kind: 'number', value, unit } : { kind: 'number', value });

export function step(id: string, prompt: TML, answer: AnswerSpec, why: TML, rules: Rule[] = []): GuidedStep {
  const s: GuidedStep = { id, prompt, answer, why };
  if (rules.length > 0) s.diagnose = stepCheck(answer, rules);
  return s;
}

function formatHint(spec: AnswerSpec): string {
  if (spec.kind === 'fraction') return `Type a fraction with a slash, ${spec.placeholder ?? 'like 2/5'}.`;
  if (spec.kind === 'ratio') return `Type a ratio with a colon, ${spec.placeholder ?? 'like 3:1'}.`;
  if (spec.kind === 'choice') return 'Pick one of the options.';
  if (spec.kind === 'pair') return `Type both numbers in order, ${spec.placeholder ?? 'like (1, 2)'}.`;
  if (spec.kind === 'set') return `Type each answer with a comma between, ${spec.placeholder ?? 'like -1, 2'}.`;
  return 'Type your answer as a number, using digits.';
}

/** Never throws: bad input gets the parser's message (no tag), errors fall back to the generic checker. */
function guard(fn: (p: ParsedAnswer) => Diagnosis, spec: AnswerSpec): (p: ParsedAnswer) => Diagnosis {
  return (p) => {
    if (!p || !p.ok || p.value === undefined || !Number.isFinite(p.value)) {
      return { correct: false, feedback: p?.error ?? formatHint(spec) };
    }
    try {
      return fn(p);
    } catch {
      try {
        return checkAnswer(p, spec);
      } catch {
        return { correct: false, feedback: formatHint(spec) };
      }
    }
  };
}

/* ──────────────────────────────────────────────────────────────────────────
 * Templates
 * ────────────────────────────────────────────────────────────────────────── */

/** What a template builds for one set of numbers in one context. */
export interface Built {
  figure?: FigureSpec;
  /** Plain-text figure caption without "Fig. 1 ·" (never the answer). */
  figureCaption?: string;
  answer: AnswerSpec;
  steps: GuidedStep[];
  bigIdea: Hints['bigIdea'];
  firstStep: TML;
  diagnose(p: ParsedAnswer): Diagnosis;
}

/** A fully worked solution (used for the solution and for the similar problem). */
export interface Worked {
  /** Worked lines in order, without the answer line. */
  lines: TML[];
  /** The answer with its unit: "80 RPM", "$\frac{1}{4}$ of a turn". */
  answer: TML;
  /** One sense-check line. */
  check: TML;
}

export interface Curated<P, C extends ContextId = Ctx> {
  context: C;
  params: P;
}

export interface TemplateDef<P, C extends ContextId = Ctx> {
  id: string;
  skillId: SkillId;
  contexts: C[];
  targets: MistakeTag[];
  /** Seeds 0–9: hand-picked, friendly to trickier. */
  curated: Curated<P, C>[];
  /** A random problem in the context. With `like`, keep its kind so a twin matches. */
  random(rng: Rng, ctx: C, like?: P): P;
  /** Whether a curated problem's numbers are realistic in another context. */
  fits(params: P, ctx: C): boolean;
  /** The numbers that show in the prompt (a twin must differ). */
  key(params: P): string;
  prompt(params: P, ctx: C): TML;
  work(params: P, ctx: C): Worked;
  build(params: P, ctx: C): Built;
  /** ALEKS would show its calculator on this kind of problem. */
  calculator?: boolean;
}

export interface DefinedTemplate<P, C extends ContextId = Ctx> extends ProblemTemplate {
  /** The numbers and context generate() uses for a seed (for tests and tools). */
  paramsFor(seed: number, context?: ContextId): { params: P; context: C };
}

export function defineTemplate<P, C extends ContextId = Ctx>(def: TemplateDef<P, C>): DefinedTemplate<P, C> {
  if (def.curated.length !== 10) throw new Error(`${def.id}: needs exactly 10 curated seeds`);

  const paramsFor = (seed: number, context?: ContextId): { params: P; context: C } => {
    const s = seedIndex(seed);
    const wanted = context !== undefined && (def.contexts as ContextId[]).includes(context) ? (context as C) : undefined;
    if (s < 10) {
      const c = def.curated[s];
      if (wanted !== undefined && wanted !== c.context && def.fits(c.params, wanted)) return { params: c.params, context: wanted };
      return { params: c.params, context: c.context };
    }
    const ctx = wanted ?? createRng(mixSeed(def.id, s, 'context')).pick(def.contexts);
    return { params: def.random(createRng(mixSeed(def.id, s, ctx)), ctx), context: ctx };
  };

  /** The similar problem (hint rung 3): different numbers AND a different answer, or the hint
   *  would hand over the answer. Some settings always give the same answer (an engine's timing
   *  gears are always 2:1), so as a last resort the twin borrows another setting. */
  const twinOf = (s: number, ctx: C, params: P): { params: P; ctx: C } => {
    const rng = createRng(mixSeed(def.id, s, ctx, 'twin'));
    const key = def.key(params);
    const value = def.build(params, ctx).answer.value;
    const fresh = (tw: P, c: C) => def.key(tw) !== key && Math.abs(def.build(tw, c).answer.value - value) > 1e-9;
    for (let i = 0; i < 40; i++) {
      const tw = def.random(rng, ctx, params);
      if (fresh(tw, ctx)) return { params: tw, ctx };
    }
    for (let i = 0; i < 40; i++) {
      const tw = def.random(rng, ctx);
      if (fresh(tw, ctx)) return { params: tw, ctx };
    }
    for (const c of rng.shuffle(def.contexts.filter((x) => x !== ctx))) {
      for (let i = 0; i < 10; i++) {
        const tw = def.random(rng, c, params);
        if (fresh(tw, c)) return { params: tw, ctx: c };
      }
    }
    const tw = def.curated.map((c) => c.params).find((c) => def.key(c) !== key) ?? params;
    return { params: tw, ctx };
  };

  const generate = (seed: number, context?: ContextId): ProblemInstance => {
    const { params, context: ctx } = paramsFor(seed, context);
    const b = def.build(params, ctx);
    const w = def.work(params, ctx);
    const twin = twinOf(seedIndex(seed), ctx, params);
    const tw = def.work(twin.params, twin.ctx);
    const inst: ProblemInstance = {
      id: `${def.id}:${seed}:${ctx}`,
      templateId: def.id,
      skillId: def.skillId,
      seed,
      context: ctx,
      prompt: def.prompt(params, ctx),
      answer: b.answer,
      steps: b.steps,
      hints: {
        bigIdea: b.bigIdea,
        firstStep: b.firstStep,
        similar: { prompt: def.prompt(twin.params, twin.ctx), steps: tw.lines, answer: tw.answer },
      },
      solution: [...w.lines, `**Answer:** ${w.answer}.`, w.check],
      diagnose: guard(b.diagnose, b.answer),
    };
    if (b.figure) inst.figure = b.figure;
    if (b.figureCaption) inst.figureCaption = b.figureCaption;
    return inst;
  };

  const out: DefinedTemplate<P, C> = { id: def.id, skillId: def.skillId, contexts: def.contexts, targets: def.targets, generate, paramsFor };
  if (def.calculator) out.calculator = true;
  return out;
}

/** The gear-pair figure for a skin. Chain drives (bike) are drawn still, since meshing
 *  gears would spin the wrong way for a chain. Never pass the output speed. */
export function pairFigure(skin: PairSkin, driverTeeth: number, drivenTeeth: number, driverRpm?: number): FigureSpec {
  const fig: FigureSpec = { kind: 'gear-pair', driverTeeth, drivenTeeth, labels: true, names: skin.names };
  if (driverRpm !== undefined) fig.driverRpm = driverRpm;
  if (skin.chain) fig.animate = false;
  return fig;
}

/** A value as TeX: whole → "3", else a fraction, with a mixed number when it's more than 1. */
export function amountTex(num: number, den: number): string {
  const [a, b] = simplify(num, den);
  if (b === 1) return t(a);
  if (a < b) return fr(a, b);
  const whole = Math.floor(a / b);
  return `${fr(a, b)} = ${t(whole)}${fr(a - whole * b, b)}`;
}

/** num/den as a chain of equal forms: \frac{50}{20} = \frac{5}{2} = 2\frac{1}{2}, or \frac{48}{16} = 3. */
export function turnsTex(num: number, den: number): string {
  const [a, b] = simplify(num, den);
  const parts = [fr(num, den)];
  if (b === 1) parts.push(t(a));
  else {
    if (a !== num) parts.push(fr(a, b));
    if (a > b) {
      const whole = Math.floor(a / b);
      parts.push(`${t(whole)}${fr(a - whole * b, b)}`);
    }
  }
  return parts.join(' = ');
}
