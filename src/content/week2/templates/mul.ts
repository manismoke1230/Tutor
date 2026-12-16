/* Pl. 10 · Multiplying fractions and mixed numbers: w2.mul.of (a/b of c/d), w2.mul.mixed
 * (mixed numbers: scale a part, weight of a bar, laps of a track). */
import type { GuidedStep, ParsedAnswer, TML } from '../../../types';
import {
  F, attempt, fr, gcd, isFrac, isNum, judge, m, rule, simplify, step, stepNum, t,
  type Built, type Rng, type Worked,
} from '../../shared/kit';
import { Rules, Mx, MxS, bar, bars, improperMixed, impTex, lengthAnswer, lowest, mixPlain, mixTex, onePieceOff, piece, defineChecked } from './util';

const SHARE_DENS = [2, 3, 4, 5, 6, 8, 10, 12];

/* ════════════════════════════════════════════════════════════════════════════
 * w2.mul.of: a/b of c/d.
 * ════════════════════════════════════════════════════════════════════════════ */

type OfCtx = 'printer' | 'race' | 'drone' | 'kart' | 'shop';

export interface OfParams {
  a: number;
  b: number;
  c: number;
  d: number;
}

const OF_UNIT: Record<OfCtx, string> = { printer: 'of a spool', race: 'of a tank', drone: 'of a full charge', kart: 'of a tank', shop: 'in' };
const OF_ASK: Record<OfCtx, string> = {
  printer: 'What fraction of a full spool does it use?',
  race: 'What fraction of a full tank does the stint burn?',
  drone: 'What fraction of a full charge is that?',
  kart: 'What fraction of a full tank is that?',
  shop: 'How thick is it on the drawing?',
};
/** Drawing scales used in the shop, and the part sizes on them. */
const SCALES: Array<[number, number]> = [[1, 2], [1, 4]];

function ofPrompt(p: OfParams, ctx: OfCtx): TML {
  const A = F(p.a, p.b);
  const C = F(p.c, p.d);
  switch (ctx) {
    case 'printer': return `Your spool has ${C} of its filament left. The next print uses ${A} of what's left. ${OF_ASK.printer}`;
    case 'race': return `The race car's tank is ${C} full. The first stint burns ${A} of that fuel. ${OF_ASK.race}`;
    case 'drone': return `Your drone's battery is at ${C} of a full charge. The flight home takes ${A} of the charge that's left. ${OF_ASK.drone}`;
    case 'kart': return `Your kart's tank is ${C} full. A practice session burns ${A} of the fuel in it. ${OF_ASK.kart}`;
    case 'shop': return `A drawing at ${A} scale shows a part that is really ${C} in thick. ${OF_ASK.shop}`;
  }
}

function ofFits(p: OfParams, ctx: OfCtx): boolean {
  if (!lowest(p.a, p.b) || !lowest(p.c, p.d) || p.a >= p.b || p.c >= p.d) return false;
  if (ctx === 'shop') return SCALES.some(([x, y]) => x === p.a && y === p.b) && [2, 4, 8, 16].includes(p.d);
  return SHARE_DENS.includes(p.b) && SHARE_DENS.includes(p.d) && p.b * p.d <= 60;
}

function ofWork(p: OfParams, ctx: OfCtx): Worked {
  const top = p.a * p.c;
  const bot = p.b * p.d;
  const [sn, sd] = simplify(top, bot);
  const lines: TML[] = [
    `“${F(p.a, p.b)} of” means multiply: ${m(`${fr(p.a, p.b)} \\times ${fr(p.c, p.d)}`)}.`,
    `Tops times tops, bottoms times bottoms: ${m(`\\frac{${p.a} \\times ${p.c}}{${p.b} \\times ${p.d}} = ${fr(top, bot)}`)}.`,
  ];
  if (sd !== bot) lines.push(`Simplify: ${m(`${fr(top, bot)} = ${fr(sn, sd)}`)}.`);
  return {
    lines,
    answer: `${F(sn, sd)} ${OF_UNIT[ctx]}`,
    check: `Sense check: part of a part is smaller than both: ${F(sn, sd)} is less than ${F(p.c, p.d)} and less than ${F(p.a, p.b)}.`,
  };
}

const OF_EXAMPLES: Array<[number, number, number, number]> = [[1, 2, 1, 3], [1, 2, 1, 4], [1, 3, 1, 4]];

function ofBuild(p: OfParams, ctx: OfCtx): Built {
  const { a, b, c, d } = p;
  const top = a * c;
  const bot = b * d;
  const [sn, sd] = simplify(top, bot);
  const answer = lengthAnswer(sn, sd, OF_UNIT[ctx]);
  const A = F(a, b);
  const C = F(c, d);
  const R = new Rules(sn / sd)
    .at('across-add', (a + c) / (b + d), isFrac(a + c, b + d), `You added straight across. “${A} of” means multiply, so multiply the tops and multiply the bottoms.`)
    .at('added-instead', a / b + c / d, isFrac(a * d + c * b, b * d), `You added the fractions. Taking ${A} of something means multiplying, and a part of a part should come out smaller than both.`)
    .at('flipped-fraction', (a * d) / (b * c), isFrac(a * d, b * c), `That's ${A} ÷ ${C}: one fraction got flipped. Multiplying needs no flip, just tops times tops and bottoms times bottoms.`)
    .at('flipped-fraction', (b * c) / (a * d), isFrac(b * c, a * d), `That's ${C} ÷ ${A}: one fraction got flipped. Multiplying needs no flip, just tops times tops and bottoms times bottoms.`)
    .at('numerator-only', top / d, isFrac(top, d), `You multiplied the tops but kept only one bottom. The bottoms multiply too: ${b} × ${d}.`)
    .at('numerator-only', top / b, isFrac(top, b), `You multiplied the tops but kept only one bottom. The bottoms multiply too: ${b} × ${d}.`)
    .at('unknown', c / d - top / bot, isFrac(c * b - a * c, bot), `That's what's left over after ${ctx === 'shop' ? 'scaling' : 'the share is used'}. The question asks for the share itself: ${A} of ${C}.`)
    .at('unknown', a / b, isFrac(a, b), ctx === 'shop'
      ? `That's the scale itself. Use it on the part: find ${A} of ${C} in.`
      : `${A} is the share of what's there, not of a full ${ctx === 'printer' ? 'spool' : ctx === 'drone' ? 'charge' : 'tank'}. Find ${A} of ${C}.`);
  R.add(rule('arithmetic', onePieceOff(sn, sd), `So close. Check the multiplication and the simplifying: ${a} × ${c} on top, ${b} × ${d} below.`));

  const steps: GuidedStep[] = [
    step('tops', `“${A} of” means multiply: ${m(`${fr(a, b)} \\times ${fr(c, d)}`)}. Multiply the tops: what's ${a} × ${c}?`, stepNum(top),
      `The tops count how many pieces you take: ${m(`${a} \\times ${c} = ${top}`)}.`,
      [rule('added-instead', isNum(a + c), `That's ${a} + ${c}. Multiplying fractions multiplies the tops: ${a} × ${c}.`)]),
    step('bottoms', `Multiply the bottoms: what's ${b} × ${d}?`, stepNum(bot),
      `Taking ${piece(b, 2)} of ${piece(d, 2)} cuts the whole into ${b} × ${d} = ${bot} pieces.`,
      [rule('across-add', isNum(b + d), `That's ${b} + ${d}. The bottoms multiply: cutting ${piece(d, 2)} into ${b} parts makes ${b} × ${d} pieces in the whole.`)]),
    step('result', `So it's ${m(fr(top, bot))}.${sd !== bot ? ' Simplify it.' : ''} ${OF_ASK[ctx]}`, answer,
      sd !== bot ? `${m(`${fr(top, bot)} = ${fr(sn, sd)}`)}: divide the top and bottom by ${gcd(top, bot)}.` : `${m(fr(top, bot))} is already in lowest terms.`),
  ];
  // A small example that never shows this problem's answer, as a factor or as the product.
  const [ea, eb, ec, ed] = OF_EXAMPLES.find(([u, v, x, y]) => [(u * x) / (v * y), u / v, x / y].every((e) => Math.abs(e - sn / sd) > 1e-9)) ?? OF_EXAMPLES[0];
  return {
    figure: bars(bar(c, d)),
    figureCaption: ctx === 'shop' ? `The real part: ${c}/${d} of an inch` : `What's there to start: ${c}/${d}`,
    answer,
    steps,
    bigIdea: {
      text: `“Of” means multiply. Taking ${m(fr(ea, eb))} of ${m(fr(ec, ed))} cuts each ${piece(ed)} into ${eb} pieces, so the whole now has ${eb} × ${ed} = ${eb * ed} pieces: ${m(`${fr(ea, eb)} \\times ${fr(ec, ed)} = ${fr(ea * ec, eb * ed)}`)}. Tops times tops, bottoms times bottoms.`,
      figure: bars(bar(ec, ed), bar(ea * ec, eb * ed)),
    },
    firstStep: `Write it as a multiplication, ${m(`${fr(a, b)} \\times ${fr(c, d)}`)}, then multiply the tops.`,
    diagnose: (q: ParsedAnswer) => judge(q, answer, {
      right: `Right: ${m(`${fr(a, b)} \\times ${fr(c, d)} = ${fr(sn, sd)}`)}.`,
      rules: R.list,
      otherwise: `Not quite. Multiply the tops, multiply the bottoms, then simplify.`,
    }),
  };
}

export const mulOf = defineChecked<OfParams, OfCtx>({
  id: 'w2.mul.of',
  skillId: 'w2.multiply-fractions',
  contexts: ['printer', 'race', 'drone', 'kart', 'shop'],
  targets: ['across-add', 'added-instead', 'flipped-fraction', 'numerator-only', 'arithmetic'],
  curated: [
    { context: 'printer', params: { a: 2, b: 5, c: 1, d: 2 } },
    { context: 'race', params: { a: 1, b: 2, c: 3, d: 4 } },
    { context: 'drone', params: { a: 1, b: 4, c: 2, d: 3 } },
    { context: 'kart', params: { a: 2, b: 3, c: 1, d: 2 } },
    { context: 'shop', params: { a: 1, b: 2, c: 5, d: 8 } },
    { context: 'printer', params: { a: 3, b: 4, c: 2, d: 3 } },
    { context: 'race', params: { a: 3, b: 4, c: 5, d: 6 } },
    { context: 'drone', params: { a: 2, b: 3, c: 3, d: 5 } },
    { context: 'shop', params: { a: 1, b: 4, c: 7, d: 8 } },
    { context: 'kart', params: { a: 3, b: 8, c: 4, d: 5 } },
  ],
  random(rng, ctx) {
    return attempt(80, () => {
      let a: number; let b: number; let c: number; let d: number;
      if (ctx === 'shop') {
        [a, b] = rng.pick(SCALES);
        d = rng.pick([4, 8, 16]);
        [c, d] = simplify(rng.int(1, d - 1), d);
      } else {
        b = rng.pick(SHARE_DENS);
        d = rng.pick(SHARE_DENS);
        [a, b] = simplify(rng.int(1, b - 1), b);
        [c, d] = simplify(rng.int(1, d - 1), d);
      }
      const p = { a, b, c, d };
      return ofFits(p, ctx) ? p : null;
    }, ctx === 'shop' ? { a: 1, b: 2, c: 3, d: 8 } : { a: 1, b: 3, c: 3, d: 4 });
  },
  fits: ofFits,
  key: (p) => `${p.a}/${p.b}*${p.c}/${p.d}`,
  prompt: ofPrompt,
  work: ofWork,
  build: ofBuild,
});

/* ════════════════════════════════════════════════════════════════════════════
 * w2.mul.mixed: (w1 a/b) × (w2 c/d), at least one a mixed number.
 * ════════════════════════════════════════════════════════════════════════════ */

type MixCtx = 'printer' | 'kart' | 'shop' | 'robot';

export interface MulMixedParams {
  w1: number;
  a: number;
  b: number;
  w2: number;
  c: number;
  d: number;
}

const MIX_UNIT: Record<MixCtx, string> = { printer: 'in', kart: 'miles', shop: 'lb', robot: 'in' };
const MIX_ASK: Record<MixCtx, string> = {
  printer: 'How long is the new bracket?',
  kart: 'How far do you drive?',
  shop: 'How much does it weigh?',
  robot: 'How long is the new arm?',
};
type M3 = [number, number, number];
/** Round steel bar, pounds per foot (rounded): 1/2 in about 2/3, 3/4 in about 1 1/2, 1 in about 2 2/3. */
const BAR_WEIGHTS: Array<{ rate: M3; size: TML }> = [
  { rate: [0, 2, 3], size: `${F(1, 2)} in` },
  { rate: [1, 1, 2], size: `${F(3, 4)} in` },
  { rate: [2, 2, 3], size: '1 in' },
];
const BAR_FEET: M3[] = [[1, 1, 2], [2, 1, 4], [2, 1, 2], [2, 3, 4], [3, 1, 2], [3, 3, 4], [4, 1, 2], [5, 1, 4]];
const SCALE_BY: M3[] = [[0, 1, 2], [0, 3, 4], [1, 1, 4], [1, 1, 2], [2, 1, 2]];
const LONGER: M3[] = [[1, 1, 4], [1, 1, 2], [1, 3, 4]];
const TRACKS: M3[] = [[0, 1, 2], [0, 5, 8], [0, 3, 4], [0, 7, 8]];
const LAPS: M3[] = [[1, 1, 2], [2, 1, 2], [3, 1, 2], [4, 1, 2], [5, 1, 2]];
const isM = (list: M3[], w: number, n: number, d: number) => list.some(([x, y, z]) => x === w && y === n && z === d);

const imp = (w: number, n: number, d: number): [number, number] => [w * d + n, d];

/** Teaching examples for the big idea (improper tops and bottoms); one is picked that isn't the problem. */
const MIX_EXAMPLES: Array<[[number, number], [number, number]]> = [[[3, 2], [5, 2]], [[5, 4], [3, 2]], [[7, 4], [3, 2]], [[5, 2], [5, 2]]];
const sameProduct = (e: [[number, number], [number, number]], x: [number, number], y: [number, number]): boolean => {
  const eq = (u: [number, number], v: [number, number]) => u[0] * v[1] === u[1] * v[0];
  return (eq(e[0], x) && eq(e[1], y)) || (eq(e[0], y) && eq(e[1], x));
};
const mixed = (w: number, n: number, d: number): TML => (n === 0 ? t(w) : Mx(w * d + n, d));

function mixPrompt(p: MulMixedParams, ctx: MixCtx): TML {
  const A = mixed(p.w1, p.a, p.b);
  const B = mixed(p.w2, p.c, p.d);
  switch (ctx) {
    case 'printer': return `You scale a ${A} in bracket to ${B} times its size in your slicer. ${MIX_ASK.printer}`;
    case 'robot': return `Your robot's arm is ${A} in long. The new design makes it ${B} times as long. ${MIX_ASK.robot}`;
    case 'kart': return `One lap of the kart track is ${A} mile. ${MIX_ASK.kart.replace('?', '')} in ${B} laps?`;
    case 'shop': {
      const bw = BAR_WEIGHTS.find((x) => x.rate[0] === p.w1 && x.rate[1] === p.a && x.rate[2] === p.b);
      return `${bw ? `A ${bw.size}` : 'A'} round steel bar weighs about ${A} lb per foot. How much does a ${B} ft piece weigh?`;
    }
  }
}

function mixFits(p: MulMixedParams, ctx: MixCtx): boolean {
  if (!(p.a > 0 && p.w1 > 0) && !(p.c > 0 && p.w2 > 0)) return false;
  switch (ctx) {
    case 'printer': return p.w1 >= 1 && p.w1 <= 5 && p.a > 0 && [2, 4, 8].includes(p.b) && isM(SCALE_BY, p.w2, p.c, p.d);
    case 'robot': return p.w1 >= 8 && p.w1 <= 16 && p.a > 0 && [2, 4, 8].includes(p.b) && isM(LONGER, p.w2, p.c, p.d);
    case 'kart': return isM(TRACKS, p.w1, p.a, p.b) && isM(LAPS, p.w2, p.c, p.d);
    case 'shop': return BAR_WEIGHTS.some((x) => isM([x.rate], p.w1, p.a, p.b)) && isM(BAR_FEET, p.w2, p.c, p.d);
  }
}

function mixWork(p: MulMixedParams, ctx: MixCtx): Worked {
  const [x, b] = imp(p.w1, p.a, p.b);
  const [y, d] = imp(p.w2, p.c, p.d);
  const [sn, sd] = simplify(x * y, b * d);
  const lines: TML[] = [];
  if (p.a > 0 && p.w1 > 0) lines.push(`Change ${mixed(p.w1, p.a, p.b)} to an improper fraction: ${m(`${p.w1} \\times ${p.b} + ${p.a} = ${x}`)}, so it's ${m(fr(x, b))}.`);
  if (p.c > 0 && p.w2 > 0) lines.push(`Change ${mixed(p.w2, p.c, p.d)}${lines.length > 0 ? ' the same way' : ' to an improper fraction'}: ${m(`${p.w2} \\times ${p.d} + ${p.c} = ${y}`)}, so it's ${m(fr(y, d))}.`);
  lines.push(`Multiply tops and bottoms: ${m(`${impTex(x, b)} \\times ${impTex(y, d)} = ${fr(x * y, b * d)}`)}.`);
  if (sd !== b * d || sn > sd) lines.push(`Simplify${sn > sd && sd !== 1 ? ' and write it as a mixed number' : ''}: ${m(`${fr(x * y, b * d)} = ${mixTex(sn, sd)}`)}.`);
  const bigger = y > d;
  return {
    lines,
    answer: `${MxS(sn, sd)} ${MIX_UNIT[ctx]}`,
    check: `Sense check: ${mixed(p.w2, p.c, p.d)} is ${bigger ? 'more' : 'less'} than 1, so the answer should be ${bigger ? 'more' : 'less'} than ${mixed(p.w1, p.a, p.b)}, and ${MxS(sn, sd)} is.`,
  };
}

function mixBuild(p: MulMixedParams, ctx: MixCtx): Built {
  const [x, b] = imp(p.w1, p.a, p.b);
  const [y, d] = imp(p.w2, p.c, p.d);
  const [sn, sd] = simplify(x * y, b * d);
  const unit = MIX_UNIT[ctx];
  const answer = lengthAnswer(sn, sd, unit);
  const A = mixed(p.w1, p.a, p.b);
  const B = mixed(p.w2, p.c, p.d);

  const R = new Rules(sn / sd);
  const sepTop = p.w1 * p.w2 * b * d + p.a * p.c;
  R.at('mixed-number', sepTop / (b * d), isFrac(sepTop, b * d),
    `You multiplied the whole numbers together and the fractions together. That misses the cross pieces: each whole number times the other fraction. Change each mixed number to an improper fraction first, then multiply.`);
  // 2 3/4 read as (2 + 3)/4, or as (2 × 3 + 4)/4.
  for (const [w, n, dd, other, od] of [[p.w1, p.a, p.b, y, d], [p.w2, p.c, p.d, x, b]] as const) {
    if (w === 0 || n === 0) continue;
    R.at('mixed-number', ((w + n) * other) / (dd * od), isFrac((w + n) * other, dd * od),
      `Check how ${mixed(w, n, dd)} became an improper fraction. Each whole is ${dd} ${piece(dd, 2)}, so it's ${w} × ${dd} + ${n} on top, not ${w} + ${n}.`);
    R.at('mixed-number', ((w * n + dd) * other) / (dd * od), isFrac((w * n + dd) * other, dd * od),
      `Check how ${mixed(w, n, dd)} became an improper fraction: multiply the whole by the bottom, ${w} × ${dd}, then add the top, ${n}.`);
    R.at('mixed-number', (w * other) / od, isFrac(w * other, od), `It looks like the fraction part of ${mixed(w, n, dd)} got dropped. Use all of it: change it to an improper fraction first.`);
  }
  R.at('added-instead', x / b + y / d, isFrac(x * d + y * b, b * d), `You added the two numbers. ${ctx === 'shop' ? 'Pounds per foot times feet' : ctx === 'kart' ? 'Miles per lap times laps' : 'Scaling by a factor'} means multiplying.`);
  R.add(rule('arithmetic', onePieceOff(sn, sd), `So close: one piece off. Check the multiplication, then the simplifying.`));

  const steps: GuidedStep[] = [];
  for (const [w, n, dd, top] of [[p.w1, p.a, p.b, x], [p.w2, p.c, p.d, y]] as const) {
    if (w === 0 || n === 0) continue;
    steps.push(step(`improper-${w}-${n}-${dd}`, `Change ${mixed(w, n, dd)} to an improper fraction. How many ${piece(dd, 2)} is it?`, stepNum(top, piece(dd, 2)),
      `Each whole is ${dd} ${piece(dd, 2)}: ${m(`${w} \\times ${dd} + ${n} = ${top}`)}, so ${mixed(w, n, dd)} is ${m(fr(top, dd))}.`,
      [
        rule('mixed-number', isNum(w + n), `That's ${w} + ${n}. Each whole is ${dd} ${piece(dd, 2)}, so multiply the whole by ${dd} first, then add ${n}.`),
        rule('mixed-number', isNum(w * dd), `That's just the whole part. Add the ${n} ${piece(dd, n)} too.`),
      ]));
  }
  steps.push(step('multiply', `Now multiply ${m(`${impTex(x, b)} \\times ${impTex(y, d)}`)}: tops times tops, bottoms times bottoms. Simplify and write it as a mixed number. ${MIX_ASK[ctx]}`, answer,
    `${m(`${impTex(x, b)} \\times ${impTex(y, d)} = ${fr(x * y, b * d)} = ${mixTex(sn, sd)}`)}.`));

  const sepOf = (e: [[number, number], [number, number]]): number => Math.floor(e[0][0] / e[0][1]) * Math.floor(e[1][0] / e[1][1]) + ((e[0][0] % e[0][1]) * (e[1][0] % e[1][1])) / (e[0][1] * e[1][1]);
  // No number in the example (factors, product, the wrong answer) may be this problem's answer.
  const ex = MIX_EXAMPLES.find((e) => !sameProduct(e, [x, b], [y, d]) && ![e[0][0] / e[0][1], e[1][0] / e[1][1], (e[0][0] * e[1][0]) / (e[0][1] * e[1][1]), sepOf(e)].some((v) => Math.abs(v - sn / sd) < 1e-9)) ?? MIX_EXAMPLES[0];
  const [[ea, eb], [ec, ed]] = ex;
  const [en, eden] = simplify(ea * ec, eb * ed);
  const sepTex = mixTex(Math.floor(ea / eb) * Math.floor(ec / ed) * eb * ed + (ea % eb) * (ec % ed), eb * ed);
  return {
    answer,
    steps,
    bigIdea: {
      text: `Turn mixed numbers into improper fractions first, then multiply tops and bottoms. Multiplying the wholes and the fractions separately misses the cross pieces: ${m(`${mixTex(ea, eb)} \\times ${mixTex(ec, ed)}`)} is ${m(`${fr(ea, eb)} \\times ${fr(ec, ed)} = ${fr(en, eden)}`)}, not ${m(sepTex)}.`,
      figure: { kind: 'number-line', min: 0, max: Math.ceil(Math.max(ea / eb, ec / ed, en / eden)), step: 1 / 4, den: 4, marks: [{ at: ea / eb, label: mixPlain(ea, eb) }, { at: ec / ed, label: mixPlain(ec, ed) }, { at: en / eden, label: mixPlain(en, eden) }] },
    },
    firstStep: `Change ${p.a > 0 && p.w1 > 0 ? A : B} to an improper fraction: multiply the whole number by the bottom, then add the top.`,
    diagnose: (q: ParsedAnswer) => {
      const im = improperMixed(q);
      if (im && Math.abs((q.value ?? 0) - sn / sd) < 1e-9) {
        return { correct: false, almost: true, tag: 'mixed-number', feedback: `Right amount, but the fraction part ${m(fr(im[0], im[1]))} is a whole or more. Carry it into the whole number.` };
      }
      return judge(q, answer, {
        right: `Right: ${MxS(sn, sd)} ${unit}.`,
        rules: R.list,
        otherwise: `Not quite. Change ${A} and ${B} to improper fractions${p.w1 === 0 || p.a === 0 || p.w2 === 0 || p.c === 0 ? ' where needed' : ''}, multiply, then simplify.`,
      });
    },
  };
}

function randomMix(rng: Rng, ctx: MixCtx): MulMixedParams {
  return attempt(80, () => {
    let p: MulMixedParams;
    const pick = (list: M3[]) => rng.pick(list);
    if (ctx === 'shop') {
      const [w1, a, b] = rng.pick(BAR_WEIGHTS).rate;
      const [w2, c, d] = pick(BAR_FEET);
      p = { w1, a, b, w2, c, d };
    } else if (ctx === 'kart') {
      const [w1, a, b] = pick(TRACKS);
      const [w2, c, d] = pick(LAPS);
      p = { w1, a, b, w2, c, d };
    } else {
      const den = rng.pick([2, 4, 4, 8, 8]);
      const [a, b] = simplify(rng.int(1, den - 1), den);
      const w1 = ctx === 'printer' ? rng.int(1, 5) : rng.int(8, 16);
      const [w2, c, d] = pick(ctx === 'printer' ? SCALE_BY : LONGER);
      p = { w1, a, b, w2, c, d };
    }
    return mixFits(p, ctx) ? p : null;
  }, { w1: 2, a: 3, b: 4, w2: 1, c: 1, d: 2 });
}

export const mulMixed = defineChecked<MulMixedParams, MixCtx>({
  id: 'w2.mul.mixed',
  skillId: 'w2.multiply-fractions',
  contexts: ['printer', 'kart', 'shop', 'robot'],
  targets: ['mixed-number', 'added-instead', 'arithmetic'],
  curated: [
    { context: 'printer', params: { w1: 2, a: 3, b: 4, w2: 1, c: 1, d: 2 } },
    { context: 'kart', params: { w1: 0, a: 3, b: 4, w2: 2, c: 1, d: 2 } },
    { context: 'shop', params: { w1: 1, a: 1, b: 2, w2: 2, c: 1, d: 4 } },
    { context: 'robot', params: { w1: 12, a: 1, b: 2, w2: 1, c: 1, d: 2 } },
    { context: 'printer', params: { w1: 3, a: 1, b: 2, w2: 0, c: 3, d: 4 } },
    { context: 'kart', params: { w1: 0, a: 5, b: 8, w2: 3, c: 1, d: 2 } },
    { context: 'shop', params: { w1: 2, a: 2, b: 3, w2: 1, c: 1, d: 2 } },
    { context: 'robot', params: { w1: 10, a: 3, b: 4, w2: 1, c: 1, d: 4 } },
    { context: 'printer', params: { w1: 4, a: 1, b: 4, w2: 2, c: 1, d: 2 } },
    { context: 'shop', params: { w1: 2, a: 2, b: 3, w2: 3, c: 3, d: 4 } },
  ],
  random: (rng, ctx) => randomMix(rng, ctx),
  fits: mixFits,
  key: (p) => `${p.w1} ${p.a}/${p.b}*${p.w2} ${p.c}/${p.d}`,
  prompt: mixPrompt,
  work: mixWork,
  build: mixBuild,
});
