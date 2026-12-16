/* Pl. 12 · Fractions and decimals: w2.dec.convert (an inch fraction as a decimal: 3/8 = 0.375)
 * and w2.dec.tolerance (the smallest or largest size a ± tolerance allows). */
import type { FigureSpec, GuidedStep, ParsedAnswer, TML } from '../../../types';
import {
  F, attempt, fr, isNum, judge, m, n as num, rule, simplify, slip, step, stepNum, t,
  type Built, type Probe, type Rng, type Worked,
} from '../../shared/kit';
import { Mx, Rules, bar, bars, dec, exactDecimal, isExactly, mixPlain, mixTex, placeName, piece, defineChecked } from './util';

/* ════════════════════════════════════════════════════════════════════════════
 * w2.dec.convert: w n/d as a decimal (d a power of two).
 * ════════════════════════════════════════════════════════════════════════════ */

type ConvCtx = 'drill' | 'shop' | 'car' | 'engine';

export interface ConvParams {
  w: number;
  n: number;
  d: number;
}

/** Real engine dimensions that are exact inch fractions. */
const ENGINES: Array<{ name: string; part: 'bore' | 'stroke'; v: [number, number, number] }> = [
  { name: 'classic Chevy 283 V8', part: 'bore', v: [3, 7, 8] },
  { name: 'Chevy 400 small-block V8', part: 'bore', v: [4, 1, 8] },
  { name: 'Chevy 400 small-block V8', part: 'stroke', v: [3, 3, 4] },
  { name: 'Chevy 454 big-block V8', part: 'bore', v: [4, 1, 4] },
  { name: 'Chrysler 426 Hemi', part: 'stroke', v: [3, 3, 4] },
];
const SOCKET_SIZES: Array<[number, number]> = [[1, 4], [5, 16], [3, 8], [7, 16], [1, 2], [9, 16], [5, 8], [11, 16], [3, 4], [13, 16], [7, 8], [15, 16]];
const isPow2 = (d: number) => [2, 4, 8, 16, 32, 64].includes(d);

function convFits(p: ConvParams, ctx: ConvCtx): boolean {
  // Halves are left out: the big idea starts from 1/2 = 0.5, so that would be the answer itself.
  if (simplify(p.n, p.d)[1] !== p.d || p.n <= 0 || p.n >= p.d || !isPow2(p.d) || p.d < 4) return false;
  switch (ctx) {
    case 'drill': return p.w === 0 && p.d <= 16 && p.n / p.d >= 1 / 16 && p.n / p.d <= 1 / 2;
    case 'shop': return p.w === 0 && p.d <= 32;
    case 'car': return p.w === 0 && SOCKET_SIZES.some(([x, y]) => x === p.n && y === p.d);
    case 'engine': return ENGINES.some((e) => e.v[0] === p.w && e.v[1] === p.n && e.v[2] === p.d);
  }
}

function convPrompt(p: ConvParams, ctx: ConvCtx): TML {
  const A = `${Mx(p.w * p.d + p.n, p.d)} in`;
  switch (ctx) {
    case 'drill': return `Your drill chart lists every bit as a fraction and as a decimal. What is the ${A} bit as a decimal?`;
    case 'shop': return `You're checking a part with digital calipers, which read in decimal inches. The drawing says it's ${A} thick. What is ${A} as an exact decimal?`;
    case 'car': return `The parts catalog lists socket sizes as decimals. What is a ${A} socket as a decimal?`;
    case 'engine': {
      const e = ENGINES.find((x) => x.v[0] === p.w && x.v[1] === p.n && x.v[2] === p.d) ?? ENGINES[0];
      return `The ${e.name} has a ${e.part} of ${A}. Spec sheets list it as a decimal. What is it?`;
    }
  }
}

/** 1/2 = 0.5, 1/4 = 0.25, … down to 1/d, as TeX lines. */
function halvings(d: number): string[] {
  const out: string[] = [];
  for (let k = 2; k <= d; k *= 2) out.push(`${fr(1, k)} = ${dec(1 / k)}`);
  return out;
}

function convWork(p: ConvParams): Worked {
  const { w, n, d } = p;
  const frac = n / d;
  const lines: TML[] = [
    `A fraction is a division: ${m(`${fr(n, d)} = ${n} \\div ${d}`)}.`,
    `For an inch fraction, halve your way down: ${halvings(d).slice(-2).map((x) => m(x)).join(', ')}.`,
  ];
  if (n > 1) lines.push(`${m(fr(n, d))} is ${n} of those: ${m(`${n} \\times ${dec(1 / d)} = ${dec(frac)}`)}.`);
  if (w > 0) lines.push(`Add the ${w} whole inches: ${m(`${w} + ${dec(frac)} = ${dec(w + frac)}`)}.`);
  return {
    lines,
    answer: `${dec(w + frac)} in`,
    check: `Sense check: ${m(fr(n, d))} is ${frac < 0.5 ? 'less' : 'more'} than half, and ${dec(frac)} is ${frac < 0.5 ? 'less' : 'more'} than 0.5.`,
  };
}

/** A shorter, rounded or cut-off version of an exact decimal (0.38 or 0.37 for 0.375). */
const isRounding = (x: number): Probe => (q) => {
  if (q.value === undefined || Math.abs(q.value - x) < 1e-9) return false;
  for (let k = 1; k <= 4; k++) {
    const f = 10 ** k;
    if ([Math.round(x * f) / f, Math.trunc(x * f) / f].some((r) => Math.abs(r - x) > 1e-9 && Math.abs(q.value! - r) < 1e-9)) return true;
  }
  return false;
};

/** The benchmark interval around v: quarters for a fraction under 1. */
function between(v: number): [string, string] {
  const marks: Array<[number, string]> = [[0, '0'], [0.25, '0.25'], [0.5, '0.5'], [0.75, '0.75'], [1, '1']];
  for (let i = 0; i < marks.length - 1; i++) if (v > marks[i][0] && v < marks[i + 1][0]) return [marks[i][1], marks[i + 1][1]];
  return ['0', '1'];
}

function convBuild(p: ConvParams, ctx: ConvCtx): Built {
  const { w, n, d } = p;
  const frac = n / d;
  const value = w + frac;
  const answer = exactDecimal(value, 'in');
  const A = Mx(w * d + n, d);
  const [lo, hi] = w > 0 ? [String(w), String(w + 1)] : between(frac);
  const R = new Rules(value);
  R.add(rule('unknown', isRounding(value),
    `Close, but that's rounded. ${ctx === 'drill' ? 'Drill charts list' : 'The question asks for'} the exact decimal: keep going until it comes out even.`, true));
  for (const k of [10, 100, 0.1, 0.01]) {
    R.at('decimal-place', value * k, isExactly(value * k),
      `The digits look right, but the decimal point is in the wrong place. ${w > 0 ? `${A} in is between ${lo} and ${hi}` : `${A} is between ${lo} and ${hi}`}, so the decimal has to be too.`);
  }
  const digits = Number(`${w > 0 ? w : n}.${w > 0 ? `${n}${d}` : d}`);
  R.at('decimal-place', digits, isExactly(digits),
    `${A} isn't the digits ${w > 0 ? `${w}, ${n} and ${d}` : `${n} and ${d}`} with a point between them. The fraction bar means divide: ${n} ÷ ${d}.`);
  if (w === 0) {
    R.at('flipped-fraction', d / n, (q) => isNum(d / n)(q), `That's ${d} ÷ ${n}, the fraction flipped. ${A} is less than 1, so its decimal is less than 1 too. Divide the top by the bottom.`);
  } else {
    R.at('mixed-number', frac, isExactly(frac), `That's only the fraction part. Add the ${w} whole inches.`);
  }
  if (n > 1) R.at('unknown', w + 1 / d, isExactly(w + 1 / d), `That's one ${piece(d)}${w > 0 ? ' plus the wholes' : ''}. You have ${n} of them, so multiply by ${n}.`);
  R.add(rule('arithmetic', slip(value), `Close. Check the arithmetic: find ${m(fr(1, d))} as a decimal first, then multiply by ${n}.`));

  const steps: GuidedStep[] = [];
  if (n > 1 || w > 0) {
    steps.push(step('one-piece', `Start with one ${piece(d)}. What is ${F(1, d)} as a decimal? Halve your way down from ${m(`${fr(1, 2)} = 0.5`)}.`, stepNum(1 / d),
      `Each halving: ${halvings(d).map((x) => m(x)).join(', ')}.`,
      [rule('decimal-place', (q) => isExactly(10 / d)(q) || isExactly(0.1 / d)(q), `Check the decimal point: ${m(fr(1, d))} is one of ${d} equal pieces of an inch, so it's less than ${m(`${fr(1, 2)} = 0.5`)}, but not by that much.`)]));
  }
  if (n > 1 && w > 0) {
    steps.push(step('times', `${F(n, d)} is ${n} of those. What's ${n} × ${dec(1 / d)}?`, stepNum(frac),
      `${m(`${n} \\times ${dec(1 / d)} = ${dec(frac)}`)}.`));
  }
  steps.push(step('answer', w > 0
    ? `Add the ${w} whole inches. What is ${A} in as a decimal?`
    : n > 1 ? `${A} is ${n} of those. What's ${n} × ${dec(1 / d)}?` : `What is ${A} as a decimal?`,
  answer, w > 0 ? `${m(`${w} + ${dec(frac)} = ${dec(value)}`)}.` : `${m(`${fr(n, d)} = ${dec(frac)}`)}.`));

  const benchmarks = [[0.5, '1/2 = 0.5'], [0.25, '1/4 = 0.25'], [0.75, '3/4 = 0.75']] as const;
  const marks = benchmarks.filter(([at]) => Math.abs(at - frac) > 1e-9).map(([at, label]) => ({ at, label }));
  const figure: FigureSpec = w > 0
    ? { kind: 'number-line', min: w, max: w + 1, step: 1 / Math.min(d, 16), den: Math.min(d, 16), marks: [{ at: value, label: mixPlain(w * d + n, d) }] }
    : bars(bar(n, d));
  return {
    figure,
    figureCaption: w > 0 ? `${mixPlain(w * d + n, d)} in between ${w} and ${w + 1}` : `${n}/${d} of an inch`,
    answer,
    steps,
    bigIdea: {
      // Quarters are the answer itself (or most of it) when the problem is in quarters, so keep the example general.
      text: d <= 4
        ? `A fraction is a division: the top divided by the bottom. Inch fractions are easiest by halving: start from ${m(`${fr(1, 2)} = 0.5`)}, and each smaller piece is half the one before. Find one piece, then multiply by the top.`
        : `A fraction is a division: the top divided by the bottom. Inch fractions are easiest by halving: ${m(`${fr(1, 2)} = 0.5`)}, half of that is ${m(`${fr(1, 4)} = 0.25`)}, and so on. Find one piece, then multiply by the top.`,
      figure: { kind: 'number-line', min: 0, max: 1, step: 1 / 8, den: 8, marks },
    },
    firstStep: `Find ${F(1, d)} as a decimal by halving 0.5 until the pieces are ${piece(d, 2)}.`,
    diagnose: (q: ParsedAnswer) => (q.form === 'fraction' || q.form === 'mixed') && isExactly(value)(q)
      ? { correct: false, almost: true, feedback: `Same amount, but still a fraction. This one asks for the decimal: divide the top by the bottom.` }
      : judge(q, answer, {
        right: `Right: ${m(`${mixTex(w * d + n, d)} = ${dec(value)}`)}.`,
        rules: R.list,
        otherwise: `Not quite. Divide the top by the bottom: find ${m(fr(1, d))} as a decimal, then multiply by ${n}${w > 0 ? `, and add the ${w} wholes` : ''}.`,
      }),
  };
}

function randomConv(rng: Rng, ctx: ConvCtx): ConvParams {
  if (ctx === 'engine') {
    const [w, n, d] = rng.pick(ENGINES).v;
    return { w, n, d };
  }
  return attempt(60, () => {
    let p: ConvParams;
    if (ctx === 'car') {
      const [n, d] = rng.pick(SOCKET_SIZES);
      p = { w: 0, n, d };
    } else {
      const d = ctx === 'drill' ? rng.pick([8, 16]) : rng.pick([4, 8, 16, 32]);
      p = { w: 0, n: rng.int(1, d - 1), d };
    }
    return convFits(p, ctx) ? p : null;
  }, { w: 0, n: 3, d: 8 });
}

export const decConvert = defineChecked<ConvParams, ConvCtx>({
  id: 'w2.dec.convert',
  skillId: 'w2.decimals',
  contexts: ['drill', 'shop', 'car', 'engine'],
  targets: ['decimal-place', 'flipped-fraction', 'mixed-number', 'arithmetic'],
  curated: [
    { context: 'drill', params: { w: 0, n: 3, d: 8 } },
    { context: 'shop', params: { w: 0, n: 1, d: 4 } },
    { context: 'car', params: { w: 0, n: 5, d: 8 } },
    { context: 'engine', params: { w: 3, n: 7, d: 8 } },
    { context: 'drill', params: { w: 0, n: 5, d: 16 } },
    { context: 'shop', params: { w: 0, n: 3, d: 4 } },
    { context: 'car', params: { w: 0, n: 9, d: 16 } },
    { context: 'engine', params: { w: 4, n: 1, d: 8 } },
    { context: 'drill', params: { w: 0, n: 3, d: 16 } },
    { context: 'shop', params: { w: 0, n: 11, d: 32 } },
  ],
  random: (rng, ctx) => randomConv(rng, ctx),
  fits: convFits,
  key: (p) => `${p.w} ${p.n}/${p.d}`,
  prompt: convPrompt,
  work: (p) => convWork(p),
  build: convBuild,
});

/* ════════════════════════════════════════════════════════════════════════════
 * w2.dec.tolerance: nominal ± tolerance → the smallest or largest size that passes.
 * Sizes are kept as whole counts of the last decimal place (0.375 → 375 thousandths).
 * ════════════════════════════════════════════════════════════════════════════ */

type TolCtx = 'shop' | 'printer' | 'engine' | 'robot';

export interface TolParams {
  /** Nominal size in units of 10^-places. */
  nom: number;
  /** Tolerance in the same units. */
  tol: number;
  places: number;
  dir: 'min' | 'max';
}

const TOL_UNIT: Record<TolCtx, string> = { shop: 'in', printer: 'mm', engine: 'in', robot: 'in' };
const TOL_SPECS: Record<TolCtx, { noms: number[]; tols: number[]; places: number }> = {
  shop: { noms: [250, 375, 500, 625, 750, 1000], tols: [1, 2, 5, 10], places: 3 },
  printer: { noms: [175, 285], tols: [2, 3, 5], places: 2 },
  engine: { noms: [30, 35, 40, 44, 50], tols: [2, 3, 4], places: 3 },
  robot: { noms: [875, 1125, 1375], tols: [1, 2], places: 3 },
};

const show = (units: number, places: number) => dec(units / 10 ** places, places);

function tolWords(p: TolParams, ctx: TolCtx): { what: string; ask: string } {
  const most = p.dir === 'min' ? 'smallest' : 'largest';
  switch (ctx) {
    case 'shop': return { what: 'shaft diameter', ask: `What's the ${most} diameter that still passes?` };
    case 'printer': return { what: 'filament', ask: `What's the ${p.dir === 'min' ? 'thinnest' : 'thickest'} the filament can be and still be in spec?` };
    case 'engine': return { what: 'spark plug gap', ask: `What's the ${most} gap that's still in spec?` };
    case 'robot': return { what: 'bearing hole', ask: `What's the ${most} hole that still meets the spec?` };
  }
}

function tolPrompt(p: TolParams, ctx: TolCtx): TML {
  const N = `${show(p.nom, p.places)} ${TOL_UNIT[ctx]}`;
  const T = `${show(p.tol, p.places)} ${TOL_UNIT[ctx]}`;
  const { ask } = tolWords(p, ctx);
  switch (ctx) {
    case 'shop': return `A drawing calls for a shaft ${N} across, ${m('\\pm')} ${T}. ${ask}`;
    case 'printer': return `Your 3D printer filament is sold as ${N} thick, ${m('\\pm')} ${T}. ${ask}`;
    case 'engine': return `The spark plug gap should be ${N}, ${m('\\pm')} ${T}. ${ask}`;
    case 'robot': return `The bearing hole in your robot's plate should be ${N} across, ${m('\\pm')} ${T}. ${ask}`;
  }
}

function tolFits(p: TolParams, ctx: TolCtx): boolean {
  const s = TOL_SPECS[ctx];
  return p.places === s.places && s.noms.includes(p.nom) && s.tols.includes(p.tol) && p.tol * 4 < p.nom;
}

function tolWork(p: TolParams, ctx: TolCtx): Worked {
  const sign = p.dir === 'min' ? -1 : 1;
  const res = p.nom + sign * p.tol;
  const pl = placeName(p.places);
  return {
    lines: [
      `${m('\\pm')} ${show(p.tol, p.places)} means the size may be up to ${show(p.tol, p.places)} ${TOL_UNIT[ctx]} ${p.dir === 'min' ? 'smaller' : 'bigger'} than ${show(p.nom, p.places)}, so ${p.dir === 'min' ? 'subtract' : 'add'}.`,
      `Count in ${pl}: ${show(p.nom, p.places)} is ${num(p.nom)} ${pl} and ${show(p.tol, p.places)} is ${num(p.tol)} ${pl}.`,
      `${m(`${t(p.nom)} ${sign === -1 ? '-' : '+'} ${t(p.tol)} = ${t(res)}`)} ${pl}, which is ${show(res, p.places)} ${TOL_UNIT[ctx]}.`,
    ],
    answer: `${show(res, p.places)} ${TOL_UNIT[ctx]}`,
    check: `Sense check: it's only a hair ${p.dir === 'min' ? 'under' : 'over'} ${show(p.nom, p.places)}, as a tolerance should be.`,
  };
}

function tolBuild(p: TolParams, ctx: TolCtx): Built {
  const { nom, tol, places, dir } = p;
  const u = 10 ** places;
  const sign = dir === 'min' ? -1 : 1;
  const res = nom + sign * tol;
  const value = res / u;
  const unit = TOL_UNIT[ctx];
  const answer = exactDecimal(value, unit);
  const pl = placeName(places);
  const T = show(tol, places);
  const N = show(nom, places);
  const R = new Rules(value);
  for (const [k, place] of [[10, places - 1], [0.1, places + 1]] as const) {
    const v = (nom + sign * tol * k) / u;
    if (v > 0) {
      R.at('decimal-place', v, isExactly(v),
        `The tolerance landed in the wrong decimal place. ${T} is ${tol} ${pl}, not ${tol} ${placeName(place)}. Line up the decimal points, or count everything in ${pl}, before you ${dir === 'min' ? 'subtract' : 'add'}.`);
    }
  }
  R.at('unknown', (nom - sign * tol) / u, isExactly((nom - sign * tol) / u),
    `That's the ${dir === 'min' ? 'largest' : 'smallest'} size. The ${dir === 'min' ? 'smallest' : 'largest'} one is ${T} ${dir === 'min' ? 'under' : 'over'} ${N}.`);
  R.at('unknown', nom / u, isExactly(nom / u), `That's the size the drawing aims for. ${m('\\pm')} ${T} means it may be up to ${T} ${dir === 'min' ? 'smaller' : 'bigger'}: find that size.`);
  R.at('unknown', tol / u, isExactly(tol / u), `That's the tolerance itself. ${dir === 'min' ? 'Take it away from' : 'Add it to'} ${N}.`);
  R.add(rule('arithmetic', (q) => q.value !== undefined && Math.abs(q.value - value) <= 2.5 / u && Math.abs(q.value - value) > 1e-9,
    `Close, but not exact. Count in ${pl}: ${N} is ${num(nom)} ${pl}, and the tolerance is ${tol}.`));

  return {
    answer,
    steps: [
      step('tol', `Count in ${pl}. How many ${pl} is the tolerance, ${T} ${unit}?`, stepNum(tol, pl),
        `${T} has its last digit in the ${placeName(places, 1)}s place, so it's ${tol} ${pl}.`,
        [
          rule('decimal-place', (q) => isNum(tol * 10)(q) || isNum(tol / 10)(q) || isNum(tol * 100)(q),
            `Check the place value: count the digits after the point in ${T}. There are ${places}, so its last digit is in the ${placeName(places, 1)}s place. How many ${pl} is that?`),
        ]),
      step('count', `${N} is ${num(nom)} ${pl}. ${dir === 'min' ? 'Take away' : 'Add'} ${tol} ${pl}: how many ${pl} is that?`, stepNum(res, pl),
        `${m(`${t(nom)} ${sign === -1 ? '-' : '+'} ${t(tol)} = ${t(res)}`)}.`),
      step('answer', `Write ${num(res)} ${pl} as a decimal. ${tolWords(p, ctx).ask}`, answer,
        `${num(res)} ${pl} is ${show(res, places)} ${unit}: the last digit sits in the ${placeName(places, 1)}s place.`),
    ],
    bigIdea: {
      text: `${m('\\pm')} means plus or minus: the part may be up to that much smaller or bigger than the size on the drawing. Line up the decimal points (or count everything in the smallest place) before you add or subtract.`,
    },
    firstStep: `Work out which decimal place the tolerance's last digit is in, and count ${N} in the same place.`,
    diagnose: (q: ParsedAnswer) => judge(q, answer, {
      right: `Right: ${N} ${sign === -1 ? '−' : '+'} ${T} = ${show(res, places)} ${unit}.`,
      rules: R.list,
      otherwise: `Not quite. ${dir === 'min' ? 'Take' : 'Add'} ${T} ${dir === 'min' ? 'away from' : 'to'} ${N}, lining up the decimal points.`,
    }),
  };
}

function randomTol(rng: Rng, ctx: TolCtx): TolParams {
  const s = TOL_SPECS[ctx];
  return attempt(40, () => {
    const p: TolParams = { nom: rng.pick(s.noms), tol: rng.pick(s.tols), places: s.places, dir: rng.chance(0.5) ? 'min' : 'max' };
    return tolFits(p, ctx) ? p : null;
  }, { nom: s.noms[0], tol: s.tols[0], places: s.places, dir: 'min' });
}

export const decTolerance = defineChecked<TolParams, TolCtx>({
  id: 'w2.dec.tolerance',
  skillId: 'w2.decimals',
  contexts: ['shop', 'printer', 'engine', 'robot'],
  targets: ['decimal-place', 'arithmetic'],
  curated: [
    { context: 'shop', params: { nom: 750, tol: 5, places: 3, dir: 'min' } },
    { context: 'printer', params: { nom: 175, tol: 3, places: 2, dir: 'max' } },
    { context: 'engine', params: { nom: 35, tol: 2, places: 3, dir: 'min' } },
    { context: 'robot', params: { nom: 1125, tol: 1, places: 3, dir: 'max' } },
    { context: 'shop', params: { nom: 375, tol: 10, places: 3, dir: 'max' } },
    { context: 'printer', params: { nom: 285, tol: 5, places: 2, dir: 'min' } },
    { context: 'engine', params: { nom: 44, tol: 4, places: 3, dir: 'max' } },
    { context: 'robot', params: { nom: 875, tol: 2, places: 3, dir: 'min' } },
    { context: 'shop', params: { nom: 1000, tol: 5, places: 3, dir: 'min' } },
    { context: 'printer', params: { nom: 175, tol: 5, places: 2, dir: 'min' } },
  ],
  random: (rng, ctx) => randomTol(rng, ctx),
  fits: tolFits,
  key: (p) => `${p.nom}±${p.tol}:${p.dir}`,
  prompt: tolPrompt,
  work: tolWork,
  build: tolBuild,
});
