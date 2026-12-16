/* Pl. 07 · Comparing fractions: w2.compare.bigger (pick the bigger size), w2.compare.rename
 * (count a size in smaller pieces: 3/4 in is how many sixteenths). */
import type { ParsedAnswer, TML } from '../../../types';
import {
  F, attempt, cap, choiceAnswer, fr, isChoice, isFrac, isNum, judge, m, numberAnswer, rule, simplify, slip, step,
  stepNum, type Built, type Rng, type Worked,
} from '../../shared/kit';
import { Rules, bar, bars, lcm, lowest, piece, pieces, renamePicture, renameTex, defineChecked } from './util';

type Q = [number, number];
const sameQ = (x: Q, y: Q) => x[0] * y[1] === x[1] * y[0];

/** Every k/den in lowest terms with lo ≤ k ≤ hi. */
function grid(den: number, lo: number, hi: number): Q[] {
  const out: Q[] = [];
  for (let k = lo; k <= hi; k++) out.push(simplify(k, den));
  return out;
}

/* ════════════════════════════════════════════════════════════════════════════
 * w2.compare.bigger: which of two sizes is bigger (choice).
 * ════════════════════════════════════════════════════════════════════════════ */

type BigCtx = 'car' | 'truck' | 'drill' | 'shop' | 'kart' | 'bike' | 'race';

export interface BiggerParams {
  a: number;
  b: number;
  c: number;
  d: number;
}

/** Real SAE socket and wrench sizes, in inches. */
const SOCKETS: Q[] = [[1, 4], [5, 16], [11, 32], [3, 8], [7, 16], [1, 2], [9, 16], [5, 8], [11, 16], [3, 4], [13, 16], [7, 8], [15, 16]];
/** A fractional drill index: 1/16 to 1/2 in by 64ths. */
const BITS: Q[] = grid(64, 4, 32);
/** Tape-measure marks to 1/16 in, under an inch. */
const TAPE: Q[] = grid(16, 1, 15);
/** Plywood sold by a round size that is really 1/32 in thinner. */
const PLYWOOD: Array<[Q, Q]> = [[[3, 4], [23, 32]], [[1, 2], [15, 32]]];
/** Bike chains (single-speed 1/8 in, derailleur 3/32 in) and pedal threads (1/2 in, 9/16 in). */
const BIKE_PAIRS: Array<[Q, Q]> = [[[1, 8], [3, 32]], [[1, 2], [9, 16]]];
const FUEL_DENS = [2, 3, 4, 5, 6, 8, 10, 12];

const isIn = (q: Q, list: Q[]) => list.some((x) => x[0] === q[0] && x[1] === q[1]);
const pairIn = (x: Q, y: Q, list: Array<[Q, Q]>) => list.some(([p, r]) => (sameQ(p, x) && sameQ(r, y)) || (sameQ(p, y) && sameQ(r, x)));

function sizeFits(q: Q, ctx: BigCtx): boolean {
  switch (ctx) {
    case 'car': case 'truck': return isIn(q, SOCKETS);
    case 'drill': return isIn(q, BITS);
    case 'kart': return isIn(q, TAPE);
    case 'shop': return isIn(q, TAPE);
    case 'race': return FUEL_DENS.includes(q[1]) && q[0] < q[1];
    case 'bike': return false;
  }
}

function biggerFits(p: BiggerParams, ctx: BigCtx): boolean {
  const x: Q = [p.a, p.b];
  const y: Q = [p.c, p.d];
  if (!lowest(p.a, p.b) || !lowest(p.c, p.d) || p.b === p.d || sameQ(x, y)) return false;
  if (ctx === 'bike') return pairIn(x, y, BIKE_PAIRS);
  if (ctx === 'shop' && pairIn(x, y, PLYWOOD)) return true;
  return sizeFits(x, ctx) && sizeFits(y, ctx);
}

const unitOf = (ctx: BigCtx) => (ctx === 'race' ? 'of a tank' : 'in');
const size = (n: number, d: number, ctx: BigCtx): TML => `${F(n, d)} ${unitOf(ctx)}`;

function biggerPrompt(p: BiggerParams, ctx: BigCtx): TML {
  const A = size(p.a, p.b, ctx);
  const B = size(p.c, p.d, ctx);
  switch (ctx) {
    case 'car': return `Two sockets from your car's toolbox are marked ${A} and ${B}. Which socket is bigger?`;
    case 'truck': return `You're working on the truck and pull out two wrenches marked ${A} and ${B}. Which wrench is bigger?`;
    case 'drill': return `Two bits from your drill index are marked ${A} and ${B}. Which bit drills the bigger hole?`;
    case 'kart': return `Two spacers for your kart's axle measure ${A} and ${B} thick. Which spacer is thicker?`;
    case 'race': return `After practice, your race car's tank is ${F(p.a, p.b)} full and your teammate's is ${F(p.c, p.d)} full. The tanks are the same size. Which car has more fuel?`;
    case 'shop': {
      const ply = PLYWOOD.find(([nom, real]) => pairIn([p.a, p.b], [p.c, p.d], [[nom, real]]));
      if (ply) {
        return `A sheet of plywood sold as ${size(ply[0][0], ply[0][1], ctx)} measures ${size(ply[1][0], ply[1][1], ctx)} thick with calipers. Which is thicker: ${A} or ${B}?`;
      }
      return `You make two pencil marks on a board, one at ${A} and one at ${B} from the end. Which mark is farther from the end?`;
    }
    case 'bike': {
      const chain = pairIn([p.a, p.b], [p.c, p.d], [BIKE_PAIRS[0]]);
      if (chain) {
        const what = (n: number, d: number) => (n === 1 && d === 8 ? 'a single-speed chain' : 'a chain for a bike with gears');
        return `Bike chains come in two common widths: ${what(p.a, p.b)} is ${A} wide, and ${what(p.c, p.d)} is ${B} wide. Which chain is wider?`;
      }
      const what = (n: number, d: number) => (n === 1 && d === 2 ? "Kids' bikes with one-piece cranks use" : 'Most other bikes use');
      return `${what(p.a, p.b)} pedals with a ${A} thread. ${what(p.c, p.d)} pedals with a ${B} thread. Which thread is bigger?`;
    }
  }
}

/** Index of the bigger one: 0 or 1. */
const biggerIndex = (p: BiggerParams) => (p.a * p.d > p.c * p.b ? 0 : 1);

function biggerChoices(p: BiggerParams, ctx: BigCtx): TML[] {
  return [size(p.a, p.b, ctx), size(p.c, p.d, ctx), ctx === 'race' ? "They're the same amount" : "They're the same size"];
}

/** The renamed tops over the common bottom L. */
function common(p: BiggerParams): { L: number; x: number; y: number } {
  const L = lcm(p.b, p.d);
  return { L, x: (p.a * L) / p.b, y: (p.c * L) / p.d };
}

function biggerWork(p: BiggerParams, ctx: BigCtx): Worked {
  const { L, x, y } = common(p);
  const lines: TML[] = [];
  if (L === p.b || L === p.d) {
    const small = L === p.b ? p.d : p.b;
    lines.push(`${cap(piece(L, 2))} fit both: one ${piece(small)} is ${pieces(L / small, L)}.`);
  } else {
    lines.push(`${cap(piece(L, 2))} fit both: ${L} is the smallest number that ${p.b} and ${p.d} both go into.`);
  }
  if (p.b !== L) lines.push(`Rename: ${m(renameTex(p.a, p.b, L))}.`);
  if (p.d !== L) lines.push(`Rename: ${m(renameTex(p.c, p.d, L))}.`);
  const big = x > y ? [p.a, p.b, x] : [p.c, p.d, y];
  const sm = x > y ? [p.c, p.d, y] : [p.a, p.b, x];
  lines.push(`Same-size pieces now, so compare the tops: ${m(`${fr(big[2], L)} > ${fr(sm[2], L)}`)}.`);
  const [gn, gd] = simplify(Math.abs(x - y), L);
  return {
    lines,
    answer: size(big[0], big[1], ctx),
    check: `Sense check: they differ by only ${F(gn, gd)} ${unitOf(ctx)}, which is why they're easy to mix up by eye.`,
  };
}

function biggerBuild(p: BiggerParams, ctx: BigCtx): Built {
  const { L, x, y } = common(p);
  const right = biggerIndex(p);
  const wrong = 1 - right;
  const answer = choiceAnswer(biggerChoices(p, ctx), right);
  const sizes: Array<[number, number, number]> = [[p.a, p.b, x], [p.c, p.d, y]];
  const [wn, wd] = sizes[wrong];
  const [rn, rd] = sizes[right];
  const both = `Rename both in ${piece(L, 2)}, multiplying each top and bottom by the same number, then compare the tops.`;

  const R = new Rules(right);
  if (wn > rn && wd > rd) {
    R.add(rule('one-part-only', isChoice(wrong),
      `${cap(F(wn, wd))} has the bigger numbers, but a ${piece(wd)} is a smaller piece than a ${piece(rd)}. Bigger numbers don't always mean a bigger size. ${both}`));
  } else {
    R.add(rule('unknown', isChoice(wrong), `Not that one. The two sizes are counted in different pieces, ${piece(p.b, 2)} and ${piece(p.d, 2)}, so you can't compare the tops yet. ${both}`));
  }
  const gapA = p.b - p.a;
  const gapB = p.d - p.c;
  R.add(rule('unknown', isChoice(2), gapA === gapB
    ? `Both are ${gapA === 1 ? 'one piece' : `${gapA} pieces`} short of a whole, but the pieces aren't the same size, so the amounts aren't equal either. ${both}`
    : `They'd only be equal if they matched after renaming. ${both}`));

  const steps = [];
  for (const [n, d] of [[p.a, p.b], [p.c, p.d]] as const) {
    if (d === L) continue;
    const k = L / d;
    steps.push(step(`rename-${n}-${d}`,
      `One ${piece(d)} is the same as ${pieces(k, L)}. So how many ${piece(L, 2)} is ${F(n, d)}?`,
      stepNum((n * L) / d, piece(L, 2)),
      `Cutting each ${piece(d)} into ${k} pieces makes ${k} times as many pieces, each ${k} times smaller, so the amount stays the same: ${m(renameTex(n, d, L))}.`,
      [
        rule('one-part-only', isNum(n), `That keeps the top at ${n}. But ${pieces(n, L)} is less than ${pieces(n, d)}: the pieces got smaller, so you need more of them. Multiply the top by ${k} too.`),
        rule('added-instead', isNum(n + L - d), `You added to the top. Renaming multiplies: the bottom went from ${d} to ${L} by multiplying by ${k}, so the top gets multiplied by ${k} as well.`),
      ]));
  }
  steps.push(step('compare', `Now both are counted in ${piece(L, 2)}. Same-size pieces, so the one with more pieces is bigger. Which is it?`, answer,
    `${m(fr(x, L))} and ${m(fr(y, L))} count the same size pieces, so the bigger top means the bigger amount.`));

  const pic = renamePicture([p.b, p.d, L]);
  return {
    figure: bars(bar(1, p.b, `1/${p.b}`), bar(1, p.d, `1/${p.d}`)),
    figureCaption: `One ${piece(p.b)} and one ${piece(p.d)} of the same whole`,
    answer,
    steps,
    bigIdea: {
      text: `The bottom number says how big the pieces are: the bigger the bottom, the smaller each piece. To compare, cut both into the same size pieces first. ${pic.text}`,
      figure: pic.fig,
    },
    firstStep: p.b === L
      ? `Count both in ${piece(L, 2)}. Start by renaming ${F(p.c, p.d)}: multiply its top and bottom by ${L / p.d}.`
      : `Count both in ${piece(L, 2)}. Start by renaming ${F(p.a, p.b)}: multiply its top and bottom by ${L / p.b}.`,
    diagnose: (q: ParsedAnswer) => judge(q, answer, {
      right: `Right: in ${piece(L, 2)} that's ${m(fr(x, L))} against ${m(fr(y, L))}, so ${size(rn, rd, ctx)} is bigger.`,
      rules: R.list,
      otherwise: `Not quite. ${both}`,
    }),
  };
}

function randomBigger(rng: Rng, ctx: BigCtx): BiggerParams {
  const mk = (x: Q, y: Q): BiggerParams => (rng.chance(0.5) ? { a: x[0], b: x[1], c: y[0], d: y[1] } : { a: y[0], b: y[1], c: x[0], d: x[1] });
  if (ctx === 'bike') {
    const [x, y] = rng.pick(BIKE_PAIRS);
    return mk(x, y);
  }
  if (ctx === 'shop' && rng.chance(0.2)) {
    const [x, y] = rng.pick(PLYWOOD);
    return mk(x, y);
  }
  const list: Q[] = ctx === 'car' || ctx === 'truck' ? SOCKETS : ctx === 'drill' ? BITS : TAPE;
  const maxGap = ctx === 'drill' ? 1 / 8 : 3 / 16;
  return attempt(80, () => {
    let x: Q;
    let y: Q;
    if (ctx === 'race') {
      const b = rng.pick(FUEL_DENS);
      const d = rng.pick(FUEL_DENS);
      x = simplify(rng.int(1, b - 1), b);
      y = simplify(rng.int(1, d - 1), d);
      if (lcm(x[1], y[1]) > 60 || Math.abs(x[0] / x[1] - y[0] / y[1]) > 1 / 4) return null;
    } else {
      x = rng.pick(list);
      y = rng.pick(list);
      if (Math.abs(x[0] / x[1] - y[0] / y[1]) > maxGap) return null;
    }
    if (x[1] === y[1] || sameQ(x, y)) return null;
    return mk(x, y);
  }, { a: 3, b: 8, c: 5, d: 16 });
}

export const compareBigger = defineChecked<BiggerParams, BigCtx>({
  id: 'w2.compare.bigger',
  skillId: 'w2.compare-fractions',
  contexts: ['car', 'truck', 'drill', 'shop', 'kart', 'bike', 'race'],
  targets: ['one-part-only'],
  curated: [
    { context: 'car', params: { a: 3, b: 8, c: 5, d: 16 } },
    { context: 'drill', params: { a: 1, b: 4, c: 3, d: 16 } },
    { context: 'shop', params: { a: 23, b: 32, c: 3, d: 4 } },
    { context: 'truck', params: { a: 11, b: 16, c: 3, d: 4 } },
    { context: 'kart', params: { a: 7, b: 16, c: 1, d: 2 } },
    { context: 'race', params: { a: 2, b: 3, c: 3, d: 4 } },
    { context: 'bike', params: { a: 3, b: 32, c: 1, d: 8 } },
    { context: 'drill', params: { a: 5, b: 32, c: 9, d: 64 } },
    { context: 'car', params: { a: 13, b: 16, c: 3, d: 4 } },
    { context: 'race', params: { a: 5, b: 6, c: 4, d: 5 } },
  ],
  random: (rng, ctx) => randomBigger(rng, ctx),
  fits: biggerFits,
  key: (p) => `${p.a}/${p.b}|${p.c}/${p.d}`,
  prompt: biggerPrompt,
  work: biggerWork,
  build: biggerBuild,
});

/* ════════════════════════════════════════════════════════════════════════════
 * w2.compare.rename: n/d counted in smaller pieces 1/L (3/4 in = 12 sixteenths).
 * ════════════════════════════════════════════════════════════════════════════ */

type RenCtx = 'shop' | 'car' | 'drill' | 'robot';

export interface RenameParams {
  n: number;
  d: number;
  L: number;
}

const REN_L: Record<RenCtx, number> = { shop: 16, car: 32, drill: 64, robot: 32 };
/** Sizes that make sense in each setting (tread depth up to 3/8 in, drill bits 1/16 to 1/2 in). */
const REN_RANGE: Record<RenCtx, [number, number]> = { shop: [1 / 16, 15 / 16], car: [1 / 16, 3 / 8], drill: [1 / 16, 1 / 2], robot: [1 / 16, 15 / 16] };
const REN_UNIT: Record<RenCtx, string> = { shop: 'sixteenths', car: '32nds', drill: '64ths', robot: 'grid steps' };

function renameFits(p: RenameParams, ctx: RenCtx): boolean {
  const v = p.n / p.d;
  return p.L === REN_L[ctx] && p.L % p.d === 0 && p.d < p.L && p.d >= 2 && lowest(p.n, p.d) && v >= REN_RANGE[ctx][0] - 1e-9 && v <= REN_RANGE[ctx][1] + 1e-9;
}

function renamePrompt(p: RenameParams, ctx: RenCtx): TML {
  const A = `${F(p.n, p.d)} in`;
  switch (ctx) {
    case 'shop': return `Your tape measure is marked in sixteenths of an inch. Counting from the end of the tape, how many sixteenths is the ${A} mark?`;
    case 'car': return `Tread depth gauges read in 32nds of an inch. Your tire's tread measures ${A} deep. How many 32nds is that?`;
    case 'drill': return `Your drill index holds bits in steps of ${F(1, 64)} in. How many 64ths is the ${A} bit?`;
    case 'robot': return `Your robot's CAD sketch snaps to a grid of ${F(1, 32)} in. How many grid steps long is a ${A} slot?`;
  }
}

function renameWork(p: RenameParams, ctx: RenCtx): Worked {
  const k = p.L / p.d;
  const ans = p.n * k;
  return {
    lines: [
      `One ${piece(p.d)} is ${pieces(k, p.L)}, because ${m(`${p.d} \\times ${k} = ${p.L}`)}.`,
      `So multiply the top by ${k} too: ${m(renameTex(p.n, p.d, p.L))}.`,
    ],
    answer: `${ans} ${REN_UNIT[ctx]}`,
    check: `Sense check: ${piece(p.L, 2)} are smaller pieces, so it takes more of them, ${ans} instead of ${p.n}.`,
  };
}

function renameBuild(p: RenameParams, ctx: RenCtx): Built {
  const { n, d, L } = p;
  const k = L / d;
  const ans = n * k;
  const answer = numberAnswer(ans, REN_UNIT[ctx], 'a whole number');
  const R = new Rules(ans)
    .at('one-part-only', n, isNum(n), `You kept the top at ${n} and changed only the bottom. But ${pieces(n, L)} is a smaller amount than ${pieces(n, d)}: each ${piece(d)} is ${pieces(k, L)}, so the top has to grow by the same factor as the bottom.`)
    .at('added-instead', n + L - d, isNum(n + L - d), `You added ${L - d} to the top because the bottom went up by ${L - d}. Renaming works by multiplying: the bottom was multiplied by ${k} to get ${L}, so multiply the top by ${k} too.`)
    .at('unknown', n * L, isNum(n * L), `That's ${n} × ${L}. The top only needs the same factor the bottom got: ${d} times what makes ${L}?`)
    .at('unknown', k, isNum(k), `That's how many ${piece(L, 2)} make one ${piece(d)}. You have ${pieces(n, d)}, so how many is that?`);
  R.add(rule('unknown', (q) => q.form === 'fraction' && q.den === L && isFrac(n, d)(q),
    `Right size: that's the same amount. The question asks how many ${piece(L, 2)}, so give just the top number.`, true));
  R.add(rule('unknown', (q) => q.form === 'fraction' && isFrac(n, d)(q),
    `That's the size you started with. How many ${piece(L, 2)} make it? Give the count as a whole number.`));
  R.add(rule('arithmetic', slip(ans), `Close. Your method looks right, so check the multiplication: ${n} × ${k}.`));
  const pic = renamePicture([d, L]);
  return {
    figure: bars(bar(n, d), bar(1, L, `1/${L}`)),
    figureCaption: `${n}/${d} of an inch, and one ${piece(L)} of an inch`,
    answer,
    steps: [
      ...(n > 1 ? [step('per-piece', `How many ${piece(L, 2)} make one ${piece(d)}?`, stepNum(k, piece(L, 2)),
        `${m(`${d} \\times ${k} = ${L}`)}: cutting each ${piece(d)} into ${k} equal pieces gives ${piece(L, 2)}.`,
        [rule('unknown', isNum(L), `That's how many ${piece(L, 2)} make a whole inch. How many make just one ${piece(d)}?`)])] : []),
      step('count', n > 1 ? `So how many ${piece(L, 2)} make ${F(n, d)} in?` : `How many ${piece(L, 2)} make one ${piece(d)}, ${F(n, d)} in?`, answer,
        n > 1
          ? `Each of the ${pieces(n, d)} is ${pieces(k, L)}, so multiply the top by ${k}: ${m(renameTex(n, d, L))}.`
          : `${m(`${d} \\times ${k} = ${L}`)}, so one ${piece(d)} is ${pieces(k, L)}: ${m(renameTex(n, d, L))}.`),
    ],
    bigIdea: { text: `Renaming a fraction cuts the same amount into smaller pieces. Whatever you multiply the bottom by, multiply the top by the same number. ${pic.text}`, figure: pic.fig },
    firstStep: `Work out how many ${piece(L, 2)} make one ${piece(d)}: what times ${d} gives ${L}?`,
    diagnose: (q: ParsedAnswer) => judge(q, answer, {
      right: `Right: ${m(renameTex(n, d, L))}, so it's ${ans} ${REN_UNIT[ctx]}.`,
      rules: R.list,
      otherwise: `Not quite. Find what ${d} is multiplied by to make ${L}, then multiply the top by the same number.`,
    }),
  };
}

function randomRename(rng: Rng, ctx: RenCtx): RenameParams {
  const L = REN_L[ctx];
  const [lo, hi] = REN_RANGE[ctx];
  return attempt(60, () => {
    const dens = [2, 4, 8, 16, 32].filter((x) => x < L && L % x === 0);
    const d = rng.pick(dens);
    const n = rng.int(1, d - 1);
    const v = n / d;
    const p = { n, d, L };
    return lowest(n, d) && v >= lo - 1e-9 && v <= hi + 1e-9 && renameFits(p, ctx) ? p : null;
  }, { n: 3, d: 8, L });
}

export const compareRename = defineChecked<RenameParams, RenCtx>({
  id: 'w2.compare.rename',
  skillId: 'w2.compare-fractions',
  contexts: ['shop', 'car', 'drill', 'robot'],
  targets: ['one-part-only', 'added-instead', 'arithmetic'],
  curated: [
    { context: 'shop', params: { n: 3, d: 4, L: 16 } },
    { context: 'car', params: { n: 1, d: 4, L: 32 } },
    { context: 'drill', params: { n: 5, d: 32, L: 64 } },
    { context: 'robot', params: { n: 3, d: 8, L: 32 } },
    { context: 'shop', params: { n: 5, d: 8, L: 16 } },
    { context: 'car', params: { n: 3, d: 16, L: 32 } },
    { context: 'drill', params: { n: 7, d: 16, L: 64 } },
    { context: 'robot', params: { n: 11, d: 16, L: 32 } },
    { context: 'shop', params: { n: 7, d: 8, L: 16 } },
    { context: 'drill', params: { n: 3, d: 8, L: 64 } },
  ],
  random: (rng, ctx) => randomRename(rng, ctx),
  fits: renameFits,
  key: (p) => `${p.n}/${p.d}→${p.L}`,
  prompt: renamePrompt,
  work: renameWork,
  build: renameBuild,
});
