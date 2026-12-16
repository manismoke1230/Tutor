/* Pl. 11 · Dividing fractions: w2.div.fit (how many n/d pieces fit in W) and w2.div.turns
 * (a/b ÷ c/d: turns of a thread, shims in a gap, laps on a tank). */
import type { FigureSpec, ParsedAnswer, TML } from '../../../types';
import {
  F, amountAnswer, attempt, fr, isFrac, isNum, judge, m, numberAnswer, rule, simplify, slip, step, t,
  type Built, type Rng, type Worked,
} from '../../shared/kit';
import { Rules, impTex, lowest, mixTex, onePieceOff, piece, pieces, defineChecked } from './util';

/** "8/3" as TeX, or "4" when it's whole. */
const qTex = (n: number, d: number): string => {
  const [a, b] = simplify(n, d);
  return b === 1 ? t(a) : fr(a, b);
};

/* ════════════════════════════════════════════════════════════════════════════
 * w2.div.fit: W ÷ n/d, a whole number of pieces.
 * ════════════════════════════════════════════════════════════════════════════ */

type FitCtx = 'shop' | 'kart' | 'bike' | 'robot';

export interface FitParams {
  W: number;
  n: number;
  d: number;
}

/** Roller chain: the number's first digit(s) give the pitch in eighths of an inch. */
const CHAIN: Record<string, string> = { '1/4': '#25', '3/8': '#35', '1/2': '#40' };
const FIT_PIECES: Record<FitCtx, Array<[number, number]>> = {
  shop: [[1, 4], [3, 8], [1, 2], [5, 8], [3, 4], [7, 8]],
  kart: [[3, 8], [1, 2]],
  bike: [[1, 2]],
  robot: [[1, 4], [3, 8]],
};
const FIT_W: Record<FitCtx, [number, number]> = { shop: [3, 18], kart: [30, 48], bike: [54, 58], robot: [12, 36] };
const FIT_UNIT: Record<FitCtx, string> = { shop: 'pieces', kart: 'links', bike: 'links', robot: 'links' };

function fitPrompt(p: FitParams, ctx: FitCtx): TML {
  const N = `${F(p.n, p.d)} in`;
  const chain = CHAIN[`${p.n}/${p.d}`] ?? '';
  switch (ctx) {
    case 'shop': return `How many ${N} pieces can you cut from a ${p.W} in rod? Ignore the width of the saw cut.`;
    case 'kart': return `Your kart runs ${chain} chain, which has a ${N} pitch: each link is ${N} long. How many links are in ${p.W} in of chain?`;
    case 'bike': return `Bike chain has a ${N} pitch: each link is ${N} long. How many links are in a ${p.W} in chain?`;
    case 'robot': return `Your robot's drive uses ${chain} chain, with a ${N} pitch. How many links are in ${p.W} in of chain?`;
  }
}

function fitFits(p: FitParams, ctx: FitCtx): boolean {
  const [lo, hi] = FIT_W[ctx];
  return FIT_PIECES[ctx].some(([x, y]) => x === p.n && y === p.d) && p.W >= lo && p.W <= hi && p.W % p.n === 0;
}

function fitWork(p: FitParams, ctx: FitCtx): Worked {
  const count = (p.W * p.d) / p.n;
  const lines: TML[] = [
    `“How many ${F(p.n, p.d)} in pieces fit in ${p.W} in?” is a division: ${m(`${t(p.W)} \\div ${fr(p.n, p.d)}`)}.`,
    `Dividing by a fraction is multiplying by its flip: ${m(`${t(p.W)} \\times ${impTex(p.d, p.n)}`)}${p.n > 1 ? `. That's because ${pieces(p.d, p.d)} make an inch and each piece takes ${p.n} of them, so ${m(qTex(p.d, p.n))} pieces fit in each inch` : ''}.`,
    `Multiply: ${m(`${t(p.W)} \\times ${impTex(p.d, p.n)} = ${p.n > 1 ? `${fr(p.W * p.d, p.n)} = ` : ''}${t(count)}`)}.`,
  ];
  return {
    lines,
    answer: `${t(count)} ${FIT_UNIT[ctx]}`,
    check: `Sense check: ${m(`${t(count)} \\times ${fr(p.n, p.d)} = ${t(p.W)}`)} in. Each piece is shorter than an inch, so there should be more pieces than inches, and there are.`,
  };
}

function fitBuild(p: FitParams, ctx: FitCtx): Built {
  const { W, n, d } = p;
  const count = (W * d) / n;
  const unit = FIT_UNIT[ctx];
  const answer = numberAnswer(count, unit, 'a whole number');
  const N = F(n, d);
  const R = new Rules(count)
    .at('no-flip-divide', (W * n) / d, isFrac(W * n, d),
      `You multiplied ${W} by ${N} instead of dividing. Sense check: lots of ${N} in pieces fit in ${W} in, so the count should be bigger than ${W}, not smaller. Flip ${N}, then multiply.`)
    .at('no-flip-divide', n / (d * W), isFrac(n, d * W),
      `That's ${N} ÷ ${W}, the division the wrong way round. You want how many ${N} in pieces fit in ${W} in: ${W} ÷ ${N}.`)
    .at('numerator-only', W * d, isNum(W * d),
      `That's how many ${piece(d, 2)} of an inch are in ${W} in. Each piece is ${pieces(n, d)} long, so divide by ${n} as well.`)
    .at('unknown', W / n, isFrac(W, n), `You divided by the top, ${n}, but not the whole fraction. Dividing by ${N} means multiplying by its flip.`)
    .at('added-instead', W - n / d, isFrac(W * d - n, d), `That's ${W} minus one piece. The question asks how many pieces fit, which is a division.`);
  R.add(rule('arithmetic', slip(count), `Close. Your method looks right, so check the arithmetic: ${W} × ${d}${n > 1 ? `, then ÷ ${n}` : ''}.`));

  const perInch = amountAnswer(d, n, 'per inch', 'a number');
  const lineMax = Math.min(W, 3);
  const figure: FigureSpec = {
    kind: 'number-line', min: 0, max: lineMax, step: 1 / d, den: d,
    jumps: [{ from: 0, to: n / d, label: `${n}/${d}` }, { from: n / d, to: (2 * n) / d, label: `${n}/${d}` }],
  };
  return {
    figure,
    figureCaption: `The first ${lineMax} in, with ${n}/${d} in pieces laid end to end`,
    answer,
    steps: [
      step('per-inch', `Start with one inch. How many ${N} in pieces fit in 1 in? That's ${m(`1 \\div ${fr(n, d)}`)}.`, perInch,
        n === 1
          ? `An inch holds ${pieces(d, d)}, so ${d} pieces of ${N} in fit in it. That's the flip of ${N}.`
          : `An inch holds ${pieces(d, d)}, and each piece takes ${n} of them, so ${m(qTex(d, n))} pieces fit. That's the flip of ${N}.`,
        [rule('no-flip-divide', isFrac(n, d), `That's the length of one piece. The question is how many fit in an inch: an inch is ${pieces(d, d)}, and each piece uses ${n}.`)]),
      step('count', `${W} in holds ${W} times as many. How many ${unit}?`, answer,
        `${m(`${t(W)} \\times ${impTex(d, n)} = ${t(count)}`)}.`),
    ],
    bigIdea: {
      text: `Dividing asks “how many of these fit in that?” Count how many pieces fit in one inch first: that's the flip of the fraction. Then multiply by the number of inches. Dividing by a fraction less than 1 gives a bigger number.`,
      figure: { kind: 'number-line', min: 0, max: 2, step: 1 / 4, den: 4, jumps: [{ from: 0, to: 0.25, label: '1/4' }, { from: 0.25, to: 0.5, label: '1/4' }, { from: 0.5, to: 0.75, label: '1/4' }, { from: 0.75, to: 1, label: '1/4' }] },
    },
    firstStep: `Work out how many ${N} in pieces fit in just one inch. An inch is ${pieces(d, d)}.`,
    diagnose: (q: ParsedAnswer) => judge(q, answer, {
      right: `Right: ${m(`${t(W)} \\div ${fr(n, d)} = ${t(W)} \\times ${impTex(d, n)} = ${t(count)}`)} ${unit}.`,
      rules: R.list,
      otherwise: `Not quite. Find how many ${N} in pieces fit in one inch, then multiply by ${W}.`,
    }),
  };
}

function randomFit(rng: Rng, ctx: FitCtx): FitParams {
  return attempt(60, () => {
    const [n, d] = rng.pick(FIT_PIECES[ctx]);
    const [lo, hi] = FIT_W[ctx];
    const W = rng.int(lo, hi);
    const p = { W, n, d };
    return fitFits(p, ctx) && (ctx !== 'bike' || W % 2 === 0 || rng.chance(0.5)) ? p : null;
  }, { W: 12, n: 3, d: 4 });
}

export const divFit = defineChecked<FitParams, FitCtx>({
  id: 'w2.div.fit',
  skillId: 'w2.divide-fractions',
  contexts: ['shop', 'kart', 'bike', 'robot'],
  targets: ['no-flip-divide', 'numerator-only', 'added-instead', 'arithmetic'],
  curated: [
    { context: 'shop', params: { W: 9, n: 3, d: 4 } },
    { context: 'robot', params: { W: 20, n: 1, d: 4 } },
    { context: 'kart', params: { W: 36, n: 3, d: 8 } },
    { context: 'bike', params: { W: 57, n: 1, d: 2 } },
    { context: 'shop', params: { W: 6, n: 3, d: 8 } },
    { context: 'kart', params: { W: 42, n: 1, d: 2 } },
    { context: 'robot', params: { W: 24, n: 3, d: 8 } },
    { context: 'shop', params: { W: 15, n: 5, d: 8 } },
    { context: 'bike', params: { W: 56, n: 1, d: 2 } },
    { context: 'shop', params: { W: 14, n: 7, d: 8 } },
  ],
  random: (rng, ctx) => randomFit(rng, ctx),
  fits: fitFits,
  key: (p) => `${p.W}/${p.n}/${p.d}`,
  prompt: fitPrompt,
  work: fitWork,
  build: fitBuild,
});

/* ════════════════════════════════════════════════════════════════════════════
 * w2.div.turns: a/b ÷ c/d.
 * ════════════════════════════════════════════════════════════════════════════ */

type TurnCtx = 'shop' | 'car' | 'race' | 'kart';

export interface TurnParams {
  a: number;
  b: number;
  c: number;
  d: number;
}

/** UNC threads: bolt size and threads per inch. One turn moves the bolt 1/tpi in. */
const THREADS: Array<{ size: [number, number]; tpi: number }> = [
  { size: [1, 4], tpi: 20 }, { size: [5, 16], tpi: 18 }, { size: [3, 8], tpi: 16 }, { size: [1, 2], tpi: 13 },
];
const DEPTHS: Array<[number, number]> = [[1, 4], [3, 8], [1, 2], [5, 8], [3, 4], [7, 8]];
const SHIMS: Array<[number, number]> = [[1, 32], [1, 16], [3, 32], [1, 8], [3, 16]];
const SHIM_GAPS: Array<[number, number]> = [[1, 8], [3, 16], [1, 4], [5, 16], [3, 8], [1, 2], [9, 16], [3, 4]];
const LAP_SHARES: Array<[number, number]> = [[1, 8], [1, 10], [1, 12], [1, 16], [1, 20], [1, 24]];
const TANKS: Array<[number, number]> = [[1, 2], [2, 3], [3, 4], [5, 6], [7, 8], [3, 5], [4, 5]];
const isQ = (list: Array<[number, number]>, n: number, d: number) => list.some(([x, y]) => x === n && y === d);

const TURN_UNIT: Record<TurnCtx, string> = { shop: 'turns', car: 'turns', race: 'laps', kart: 'shims' };
const TURN_ASK: Record<TurnCtx, string> = {
  shop: 'How many turns does it take?',
  car: 'How many turns does it take?',
  race: "How many laps' worth of fuel is that?",
  kart: 'How many shims is that?',
};

function turnPrompt(p: TurnParams, ctx: TurnCtx): TML {
  const A = F(p.a, p.b);
  const C = F(p.c, p.d);
  switch (ctx) {
    case 'shop': {
      const th = THREADS.find((x) => x.tpi === p.d) ?? THREADS[0];
      return `A ${F(th.size[0], th.size[1])}-${th.tpi} bolt has ${th.tpi} threads per inch, so each full turn moves it ${C} in. How many turns does it take to drive the bolt ${A} in deeper?`;
    }
    case 'car': return `Your car's lug studs are ${F(1, 2)}-20 thread: each turn moves a lug nut ${C} in. How many turns does it take to run a nut ${A} in down the stud?`;
    case 'race': return `Each lap burns about ${C} of the race car's tank. The tank is ${A} full. ${TURN_ASK.race}`;
    case 'kart': return `You need ${A} in of shims behind your kart's brake caliper. Each shim is ${C} in thick. ${TURN_ASK.kart}`;
  }
}

function turnFits(p: TurnParams, ctx: TurnCtx): boolean {
  if (!lowest(p.a, p.b) || !lowest(p.c, p.d)) return false;
  switch (ctx) {
    case 'shop': return p.c === 1 && THREADS.some((x) => x.tpi === p.d) && isQ(DEPTHS, p.a, p.b);
    case 'car': return p.c === 1 && p.d === 20 && isQ(DEPTHS, p.a, p.b);
    case 'race': return isQ(LAP_SHARES, p.c, p.d) && isQ(TANKS, p.a, p.b) && (p.a * p.d) / (p.b * p.c) >= 4;
    case 'kart': return isQ(SHIMS, p.c, p.d) && isQ(SHIM_GAPS, p.a, p.b) && (p.a * p.d) % (p.b * p.c) === 0 && (p.a * p.d) / (p.b * p.c) >= 2;
  }
}

function turnWork(p: TurnParams, ctx: TurnCtx): Worked {
  const { a, b, c, d } = p;
  const [sn, sd] = simplify(a * d, b * c);
  const lines: TML[] = [
    `How many ${F(c, d)} steps fit in ${F(a, b)}? That's ${m(`${fr(a, b)} \\div ${fr(c, d)}`)}.`,
    `Flip the second fraction and multiply: ${m(`${fr(a, b)} \\times ${impTex(d, c)} = ${fr(a * d, b * c)}`)}.`,
  ];
  if (sd !== b * c || sn > sd) lines.push(`Simplify: ${m(`${fr(a * d, b * c)} = ${mixTex(sn, sd)}`)}.`);
  return {
    lines,
    answer: `${sd === 1 ? t(sn) : m(mixTex(sn, sd))} ${TURN_UNIT[ctx]}`,
    check: `Sense check: ${m(`${mixTex(sn, sd)} \\times ${fr(c, d)} = ${fr(a, b)}`)}, ${ctx === 'race' ? 'the fuel in the tank' : ctx === 'kart' ? 'the shim stack you need' : 'the distance you needed'}.`,
  };
}

function turnBuild(p: TurnParams, ctx: TurnCtx): Built {
  const { a, b, c, d } = p;
  const [sn, sd] = simplify(a * d, b * c);
  const unit = TURN_UNIT[ctx];
  const answer = amountAnswer(sn, sd, unit, 'a number');
  const A = F(a, b);
  const C = F(c, d);
  const R = new Rules(sn / sd)
    .at('no-flip-divide', (a * c) / (b * d), isFrac(a * c, b * d),
      `You multiplied ${A} by ${C} without flipping. Sense check: each ${unit === 'laps' ? 'lap' : unit === 'shims' ? 'shim' : 'turn'} is only ${C}, so it takes many of them, and the answer should be bigger than ${A}. Flip ${C}, then multiply.`)
    .at('no-flip-divide', (b * c) / (a * d), isFrac(b * c, a * d),
      `That's the flip of the answer: the first fraction got flipped, or the division went the wrong way round. Keep ${A} as it is and flip only ${C}, the one you divide by.`)
    .at('numerator-only', (a * d) / b, isFrac(a * d, b),
      `You multiplied by ${d} but didn't divide by ${c}. The flip of ${C} is ${m(impTex(d, c))}, so both parts count.`)
    .at('unknown', a / b - c / d, isFrac(a * d - c * b, b * d), `That's ${A} minus one step. The question asks how many steps fit, which is a division.`);
  R.add(rule('arithmetic', (q) => onePieceOff(sn, sd)(q) || slip(sn / sd)(q), `Close. Your method looks right, so check the multiplying and simplifying.`));

  const flip = amountAnswer(d, c, '', 'a number');
  delete flip.unit;
  return {
    figure: { kind: 'fraction-bars', rows: [{ parts: b, take: a, label: `${a}/${b}` }, { parts: d, take: c, label: `${c}/${d}` }] },
    figureCaption: ctx === 'race' ? `The fuel in the tank, and one lap's worth` : ctx === 'kart' ? `The shim stack you need, and one shim` : `The distance to go, and one turn's worth`,
    answer,
    steps: [
      step('flip', `Dividing by ${C} is the same as multiplying by its flip. What's the flip of ${C}?`, flip,
        `Turn it upside down: ${m(`${fr(c, d)} \\to ${impTex(d, c)}`)}. ${c === 1 ? `It says ${d} steps of ${C} fit in one whole.` : `It says how many steps of ${C} fit in one whole.`}`,
        [
          rule('no-flip-divide', isFrac(c, d), `That's the same fraction. Flip it upside down: the bottom goes on top.`),
          rule('no-flip-divide', isFrac(b, a), `That's the first fraction flipped. Flip only the one you divide by, ${C}.`),
        ]),
      step('multiply', `Now multiply: ${m(`${fr(a, b)} \\times ${impTex(d, c)}`)}. ${TURN_ASK[ctx]}`, answer,
        `${m(`${fr(a, b)} \\times ${impTex(d, c)} = ${fr(a * d, b * c)}${sd !== b * c || sn > sd ? ` = ${mixTex(sn, sd)}` : ''}`)}.`),
    ],
    bigIdea: {
      text: `Dividing by a fraction asks how many of those steps fit. Flip the fraction you divide by, then multiply: the flip counts how many steps fit in one whole. Keep the first fraction as it is.`,
      figure: { kind: 'number-line', min: 0, max: 1, step: 1 / 8, den: 8, jumps: [{ from: 0, to: 0.375, label: '3/8' }, { from: 0.375, to: 0.75, label: '3/8' }] },
    },
    firstStep: `Flip ${C}, the fraction you're dividing by. Leave ${A} alone.`,
    diagnose: (q: ParsedAnswer) => judge(q, answer, {
      right: `Right: ${m(`${fr(a, b)} \\div ${fr(c, d)} = ${mixTex(sn, sd)}`)} ${unit}.`,
      rules: R.list,
      otherwise: `Not quite. Keep ${A}, flip ${C}, then multiply.`,
    }),
  };
}

function randomTurn(rng: Rng, ctx: TurnCtx): TurnParams {
  return attempt(80, () => {
    let p: TurnParams;
    if (ctx === 'shop' || ctx === 'car') {
      const tpi = ctx === 'car' ? 20 : rng.pick(THREADS).tpi;
      const [a, b] = rng.pick(DEPTHS);
      p = { a, b, c: 1, d: tpi };
    } else if (ctx === 'race') {
      const [a, b] = rng.pick(TANKS);
      const [c, d] = rng.pick(LAP_SHARES);
      p = { a, b, c, d };
    } else {
      const [a, b] = rng.pick(SHIM_GAPS);
      const [c, d] = rng.pick(SHIMS);
      p = { a, b, c, d };
    }
    return turnFits(p, ctx) ? p : null;
  }, { a: 3, b: 4, c: 1, d: 20 });
}

export const divTurns = defineChecked<TurnParams, TurnCtx>({
  id: 'w2.div.turns',
  skillId: 'w2.divide-fractions',
  contexts: ['shop', 'car', 'race', 'kart'],
  targets: ['no-flip-divide', 'numerator-only', 'arithmetic'],
  curated: [
    { context: 'shop', params: { a: 3, b: 4, c: 1, d: 20 } },
    { context: 'kart', params: { a: 3, b: 16, c: 1, d: 16 } },
    { context: 'race', params: { a: 3, b: 4, c: 1, d: 16 } },
    { context: 'car', params: { a: 1, b: 2, c: 1, d: 20 } },
    { context: 'shop', params: { a: 5, b: 8, c: 1, d: 16 } },
    { context: 'kart', params: { a: 3, b: 4, c: 3, d: 16 } },
    { context: 'race', params: { a: 2, b: 3, c: 1, d: 12 } },
    { context: 'shop', params: { a: 1, b: 2, c: 1, d: 18 } },
    { context: 'car', params: { a: 5, b: 8, c: 1, d: 20 } },
    { context: 'race', params: { a: 5, b: 6, c: 1, d: 16 } },
  ],
  random: (rng, ctx) => randomTurn(rng, ctx),
  fits: turnFits,
  key: (p) => `${p.a}/${p.b}÷${p.c}/${p.d}`,
  prompt: turnPrompt,
  work: turnWork,
  build: turnBuild,
});
