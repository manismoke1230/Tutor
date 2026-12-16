/* Pl. 08 · Adding and subtracting fractions: w2.add.stack (a/b + c/d), w2.add.trim (a/b − c/d). */
import type { ParsedAnswer, TML } from '../../../types';
import {
  F, attempt, cap, fr, isFrac, isNum, judge, m, rule, simplify, step, stepNum,
  type Built, type Rng, type Worked,
} from '../../shared/kit';
import { Rules, bar, bars, lcm, lengthAnswer, lowest, onePieceOff, piece, pieces, renamePicture, renameTex, defineChecked } from './util';

type Q = [number, number];

export interface AddParams {
  a: number;
  b: number;
  c: number;
  d: number;
}

/** Everyday shares of a tank, spool or battery: these bottoms, a common bottom of 24 or less. */
const SHARE_DENS = [2, 3, 4, 5, 6, 8, 10, 12];
const sixteenths = (lo: number, hi: number): Q[] => {
  const out: Q[] = [];
  for (let k = lo; k <= hi; k++) out.push(simplify(k, 16));
  return out;
};
/** Plate and sheet stock you can buy. */
const PLATE: Q[] = [[1, 16], [1, 8], [3, 16], [1, 4], [5, 16], [3, 8], [1, 2]];
/** Short bolt lengths that are sold. */
const BOLTS: Q[] = [[1, 2], [5, 8], [3, 4], [7, 8]];
const SPACERS: Q[] = sixteenths(1, 12);
const has = (list: Q[], n: number, d: number) => list.some(([x, y]) => x === n && y === d);
const shareOk = (n: number, d: number) => SHARE_DENS.includes(d) && n < d && lowest(n, d);

/** The pieces both fractions are counted in, and the renamed tops. */
function common(p: AddParams): { L: number; A: number; C: number } {
  const L = lcm(p.b, p.d);
  return { L, A: (p.a * L) / p.b, C: (p.c * L) / p.d };
}

interface Words {
  unit: string;
  /** "How thick is the stack?" */
  ask: string;
  /** For the sense check: "a stack", "the total". */
  whole: string;
}

/** Guided steps for a/b ± c/d: the common bottom, the renamed tops, then the final answer. */
function opSteps(p: AddParams, sign: 1 | -1, final: ReturnType<typeof lengthAnswer>, w: Words) {
  const { L, A, C } = common(p);
  const steps = [];
  if (p.b !== p.d) {
    const lcdRules = [rule('across-add', isNum(p.b + p.d), `Adding the bottoms doesn't make a size both fractions can use: ${p.b + p.d} isn't a multiple of ${p.b} and ${p.d}. Look for a number both go into.`)];
    if (p.b * p.d !== L) lcdRules.push(rule('unknown', isNum(p.b * p.d), `${p.b * p.d} works as a common bottom, but there's a smaller one, which keeps the numbers small. Try the multiples of ${Math.max(p.b, p.d)}.`));
    steps.push(step('lcd', `Make the pieces the same size. What's the smallest number both ${p.b} and ${p.d} go into?`, stepNum(L),
      `${cap(piece(L, 2))} are a size both can be cut into: ${L} is a multiple of ${p.b} and of ${p.d}.`, lcdRules));
  }
  for (const [n, d, top] of [[p.a, p.b, A], [p.c, p.d, C]] as const) {
    if (d === L) continue;
    steps.push(step(`rename-${n}-${d}`, `How many ${piece(L, 2)} is ${F(n, d)}?`, stepNum(top, piece(L, 2)),
      `Multiply the top and the bottom by ${L / d}: ${m(renameTex(n, d, L))}. Same amount, smaller pieces.`,
      [rule('one-part-only', isNum(n), `That keeps the top at ${n}, but ${pieces(n, L)} is less than ${pieces(n, d)}. The bottom was multiplied by ${L / d}, so multiply the top by ${L / d} too.`)]));
  }
  const op = sign === 1 ? '+' : '-';
  steps.push(step('combine', `Now ${sign === 1 ? 'add' : 'subtract'}: ${m(`${fr(A, L)} ${op} ${fr(C, L)}`)}. ${sign === 1 ? 'Add' : 'Subtract'} the tops, keep the bottom, and simplify if you can. ${w.ask}`, final,
    `The pieces are all ${piece(L, 2)}, so you just count them: ${A} ${op === '+' ? '+' : '−'} ${C} = ${A + sign * C}. The bottom stays ${L} because the piece size doesn't change.`));
  return steps;
}

function opLines(p: AddParams, sign: 1 | -1): TML[] {
  const { L, A, C } = common(p);
  const lines: TML[] = [];
  if (p.b !== p.d) lines.push(`Same-size pieces first: ${L} is the smallest number both ${p.b} and ${p.d} go into, so count in ${piece(L, 2)}.`);
  if (p.b !== L) lines.push(`Rename: ${m(renameTex(p.a, p.b, L))}.`);
  if (p.d !== L) lines.push(`Rename: ${m(renameTex(p.c, p.d, L))}.`);
  const top = A + sign * C;
  lines.push(`${sign === 1 ? 'Add' : 'Subtract'} the tops and keep the bottom: ${m(`${fr(A, L)} ${sign === 1 ? '+' : '-'} ${fr(C, L)} = ${fr(top, L)}`)}.`);
  const [sn, sd] = simplify(top, L);
  if (sd !== L) lines.push(`Simplify: ${m(`${fr(top, L)} = ${fr(sn, sd)}`)}.`);
  return lines;
}

/** Misconceptions for a/b ± c/d. */
function opRules(p: AddParams, sign: 1 | -1, w: Words): Rules {
  const { L, A, C } = common(p);
  const [sn, sd] = simplify(A + sign * C, L);
  const R = new Rules(sn / sd);
  const verb = sign === 1 ? 'added' : 'subtracted';
  if (p.b !== p.d) {
    const an = Math.abs(p.a + sign * p.c);
    const ad = Math.abs(p.b + sign * p.d);
    if (an > 0) {
      const tail = sign === 1
        ? ` Quick check: ${F(an, ad)} is less than ${p.a * p.d > p.c * p.b ? F(p.a, p.b) : F(p.c, p.d)}, one of the parts, but ${w.whole} should be more than either part.`
        : '';
      R.at('across-add', an / ad, isFrac(an, ad),
        `You ${verb} the tops and the bottoms straight across. The bottom number names the size of the pieces, and ${sign === 1 ? 'putting pieces together' : 'taking pieces away'} doesn't change their size.${tail} Rename both in ${piece(L, 2)}, then ${sign === 1 ? 'add' : 'subtract'} only the tops.`);
    }
    const on = Math.abs(p.a + sign * p.c);
    if (on > 0) {
      R.at('one-part-only', on / L, isFrac(on, L),
        `You put ${p.a} ${sign === 1 ? '+' : '−'} ${p.c} over ${L} without changing the tops. When a bottom number is multiplied to make ${L}, its top has to be multiplied by the same number.`);
    }
  }
  R.at('unknown', (p.a * p.c) / (p.b * p.d), isFrac(p.a * p.c, p.b * p.d),
    `That's what you get by multiplying the fractions. Here the parts ${sign === 1 ? 'go together, so add them' : 'come off, so subtract'}: same-size pieces first, then ${sign === 1 ? 'add' : 'subtract'} the tops.`);
  if (sign === 1) {
    const diff = Math.abs(A - C);
    if (diff > 0) R.at('unknown', diff / L, isFrac(diff, L), `That's the difference between the two parts. ${cap(w.whole)} needs them added together.`);
  } else {
    R.at('unknown', (A + C) / L, isFrac(A + C, L), `That's the two amounts added together. The question asks for what's left when one comes off, so subtract.`);
    R.at('unknown', -(A - C) / L, isFrac(C - A, L), `The answer can't be less than nothing. Take the smaller amount away from the bigger one: ${F(p.a, p.b)} minus ${F(p.c, p.d)}.`);
  }
  R.add(rule('arithmetic', onePieceOff(sn, sd), `So close: one piece off. Your method looks right, so recount the tops: ${A} ${sign === 1 ? '+' : '−'} ${C}.`));
  return R;
}

function opBuild(p: AddParams, sign: 1 | -1, w: Words, picture: Q[]): Built {
  const { L, A, C } = common(p);
  const [sn, sd] = simplify(A + sign * C, L);
  const answer = lengthAnswer(sn, sd, w.unit);
  const R = opRules(p, sign, w);
  const pic = renamePicture([p.b, p.d, L], sn / sd);
  const verb = sign === 1 ? 'add' : 'subtract';
  return {
    figure: bars(...picture.map(([n, d]) => bar(n, d))),
    figureCaption: picture.map(([n, d]) => `${n}/${d}`).join(' and ') + (w.unit === 'in' ? ', each bar one inch' : ', each bar one whole'),
    answer,
    steps: opSteps(p, sign, answer, w),
    bigIdea: {
      text: `You can only ${verb} pieces of the same size. Rename both fractions so they count the same pieces, then ${verb} the tops and keep the bottom: the piece size doesn't change. ${pic.text}`,
      figure: pic.fig,
    },
    firstStep: p.b === p.d
      ? `Both are already counted in ${piece(p.b, 2)}, so the pieces match. ${cap(verb)} the tops.`
      : `Find the smallest number both ${p.b} and ${p.d} go into, so both fractions count the same size pieces.`,
    diagnose: (q: ParsedAnswer) => judge(q, answer, {
      right: `Right: in ${piece(L, 2)} it's ${A} ${sign === 1 ? '+' : '−'} ${C} = ${A + sign * C}, which is ${F(sn, sd)} ${w.unit}.`,
      rules: R.list,
      otherwise: `Not quite. Rename both fractions in ${piece(L, 2)} first, then ${verb} only the tops.`,
    }),
  };
}

/* ════════════════════════════════════════════════════════════════════════════
 * w2.add.stack: a/b + c/d.
 * ════════════════════════════════════════════════════════════════════════════ */

type StackCtx = 'shop' | 'robot' | 'kart' | 'race' | 'printer';

const STACK_WORDS: Record<StackCtx, Words> = {
  shop: { unit: 'in', ask: 'How thick is the stack?', whole: 'a stack' },
  robot: { unit: 'in', ask: 'How much of the axle do they cover?', whole: 'the total' },
  kart: { unit: 'in', ask: 'How thick is the stack?', whole: 'a stack' },
  race: { unit: 'of a tank', ask: 'How full is the tank now?', whole: 'the total' },
  printer: { unit: 'of the spool', ask: 'How much of the spool did they use?', whole: 'the total' },
};

function stackPrompt(p: AddParams, ctx: StackCtx): TML {
  const A = F(p.a, p.b);
  const B = F(p.c, p.d);
  switch (ctx) {
    case 'shop': return `You bolt a ${A} in aluminum plate to a ${B} in plate. How thick is the stack?`;
    case 'robot': return `On your robot's drivetrain, a ${A} in spacer and a ${B} in spacer sit side by side on the axle. How much of the axle do they cover?`;
    case 'kart': return `You stack a ${A} in spacer and a ${B} in spacer between your kart's wheel hub and the frame. How thick is the stack?`;
    case 'race': return `Before the race, the fuel tank is ${A} full. The crew adds ${B} of a tank. How full is the tank now?`;
    case 'printer': return `One 3D print uses ${A} of a spool of filament, and a second print uses ${B} of the spool. How much of the spool did the two prints use?`;
  }
}

function stackFits(p: AddParams, ctx: StackCtx): boolean {
  const sum = p.a / p.b + p.c / p.d;
  if (!lowest(p.a, p.b) || !lowest(p.c, p.d) || sum >= 1) return false;
  switch (ctx) {
    case 'shop': return has(PLATE, p.a, p.b) && has(PLATE, p.c, p.d);
    case 'robot': case 'kart': return has(SPACERS, p.a, p.b) && has(SPACERS, p.c, p.d);
    case 'race': case 'printer': return shareOk(p.a, p.b) && shareOk(p.c, p.d) && lcm(p.b, p.d) <= 24;
  }
}

function stackWork(p: AddParams, ctx: StackCtx): Worked {
  const { L, A, C } = common(p);
  const [sn, sd] = simplify(A + C, L);
  const big = p.a * p.d > p.c * p.b ? F(p.a, p.b) : F(p.c, p.d);
  return {
    lines: opLines(p, 1),
    answer: `${F(sn, sd)} ${STACK_WORDS[ctx].unit}`,
    check: `Sense check: ${F(sn, sd)} is more than ${big}, the bigger part, and less than a whole, which fits.`,
  };
}

function randomAdd(rng: Rng, ctx: StackCtx | TrimCtx, sign: 1 | -1, fits: (p: AddParams) => boolean, sets: { first: Q[]; second: Q[] } | null): AddParams {
  return attempt(80, () => {
    let x: Q;
    let y: Q;
    if (sets) {
      x = rng.pick(sets.first);
      y = rng.pick(sets.second);
    } else {
      const b = rng.pick(SHARE_DENS);
      const d = rng.pick(SHARE_DENS);
      x = simplify(rng.int(1, b - 1), b);
      y = simplify(rng.int(1, d - 1), d);
    }
    if (x[1] === y[1] && rng.chance(0.85)) return null;
    const p = { a: x[0], b: x[1], c: y[0], d: y[1] };
    const v = x[0] / x[1] + sign * (y[0] / y[1]);
    if (v <= 0 || Math.abs(v - 1) < 1e-9) return null;
    return fits(p) ? p : null;
  }, ctx === 'race' || ctx === 'printer' || ctx === 'drone' ? { a: 1, b: 2, c: 1, d: 3 } : { a: 1, b: 2, c: 1, d: 4 });
}

export const addStack = defineChecked<AddParams, StackCtx>({
  id: 'w2.add.stack',
  skillId: 'w2.add-fractions',
  contexts: ['shop', 'robot', 'kart', 'race', 'printer'],
  targets: ['across-add', 'one-part-only', 'arithmetic'],
  curated: [
    { context: 'shop', params: { a: 1, b: 4, c: 3, d: 8 } },
    { context: 'robot', params: { a: 1, b: 2, c: 1, d: 4 } },
    { context: 'race', params: { a: 1, b: 4, c: 1, d: 3 } },
    { context: 'kart', params: { a: 5, b: 16, c: 1, d: 4 } },
    { context: 'printer', params: { a: 1, b: 6, c: 3, d: 8 } },
    { context: 'shop', params: { a: 1, b: 8, c: 3, d: 16 } },
    { context: 'robot', params: { a: 3, b: 8, c: 5, d: 16 } },
    { context: 'race', params: { a: 2, b: 5, c: 1, d: 4 } },
    { context: 'kart', params: { a: 3, b: 8, c: 3, d: 8 } },
    { context: 'printer', params: { a: 5, b: 12, c: 1, d: 4 } },
  ],
  random(rng, ctx) {
    const sets = ctx === 'shop' ? { first: PLATE, second: PLATE } : ctx === 'robot' || ctx === 'kart' ? { first: SPACERS, second: SPACERS } : null;
    return randomAdd(rng, ctx, 1, (p) => stackFits(p, ctx), sets);
  },
  fits: stackFits,
  key: (p) => `${p.a}/${p.b}+${p.c}/${p.d}`,
  prompt: stackPrompt,
  work: stackWork,
  build: (p, ctx) => opBuild(p, 1, STACK_WORDS[ctx], [[p.a, p.b], [p.c, p.d]]),
});

/* ════════════════════════════════════════════════════════════════════════════
 * w2.add.trim: a/b − c/d.
 * ════════════════════════════════════════════════════════════════════════════ */

type TrimCtx = 'shop' | 'car' | 'kart' | 'race' | 'drone';

const TRIM_WORDS: Record<TrimCtx, Words> = {
  shop: { unit: 'in', ask: 'How much sticks out?', whole: 'what sticks out' },
  car: { unit: 'in', ask: 'How much has worn away?', whole: 'the wear' },
  kart: { unit: 'in', ask: 'How thick a shim do you need?', whole: 'the shim' },
  race: { unit: 'of a tank', ask: 'What fraction of a tank did practice use?', whole: 'the fuel used' },
  drone: { unit: 'of a full charge', ask: 'What fraction of a full charge did the flight use?', whole: 'the charge used' },
};

/** New brake pads and worn ones, in inches (pads are usually replaced near 1/8 in). */
const PAD_NEW: Q[] = [[3, 8], [7, 16], [1, 2]];
const PAD_WORN: Q[] = [[1, 8], [3, 16], [1, 4], [5, 16]];
const GAPS: Q[] = sixteenths(4, 15);
const KART_SPACERS: Q[] = [[1, 8], [1, 4], [3, 8], [1, 2], [5, 8]];

function trimPrompt(p: AddParams, ctx: TrimCtx): TML {
  const A = F(p.a, p.b);
  const B = F(p.c, p.d);
  switch (ctx) {
    case 'shop': return `A ${A} in bolt goes through a ${B} in thick bracket. How much of the bolt sticks out past the bracket?`;
    case 'car': return `A new brake pad on your car was ${A} in thick. It now measures ${B} in. How much has worn away?`;
    case 'kart': return `The gap between your kart's sprocket hub and the bearing is ${A} in. You slide in a ${B} in spacer. How thick a shim do you need to fill the rest?`;
    case 'race': return `The fuel tank is ${A} full before practice and ${B} full after. What fraction of a tank did practice use?`;
    case 'drone': return `Your drone's battery shows ${A} of a full charge at takeoff and ${B} when it lands. What fraction of a full charge did the flight use?`;
  }
}

function trimFits(p: AddParams, ctx: TrimCtx): boolean {
  // What's left must be smaller than the start and must not equal the part taken off (that would sit in the prompt).
  if (!lowest(p.a, p.b) || !lowest(p.c, p.d) || p.a * p.d <= p.c * p.b || p.a * p.d === 2 * p.c * p.b) return false;
  switch (ctx) {
    case 'shop': return has(BOLTS, p.a, p.b) && has(PLATE, p.c, p.d);
    case 'car': return has(PAD_NEW, p.a, p.b) && has(PAD_WORN, p.c, p.d);
    case 'kart': return has(GAPS, p.a, p.b) && has(KART_SPACERS, p.c, p.d);
    case 'race': case 'drone': return shareOk(p.a, p.b) && shareOk(p.c, p.d) && lcm(p.b, p.d) <= 24;
  }
}

function trimWork(p: AddParams, ctx: TrimCtx): Worked {
  const { L, A, C } = common(p);
  const [sn, sd] = simplify(A - C, L);
  return {
    lines: opLines(p, -1),
    answer: `${F(sn, sd)} ${TRIM_WORDS[ctx].unit}`,
    check: `Sense check: add it back and you get the start, ${m(`${fr(sn, sd)} + ${fr(p.c, p.d)} = ${fr(p.a, p.b)}`)}.`,
  };
}

export const addTrim = defineChecked<AddParams, TrimCtx>({
  id: 'w2.add.trim',
  skillId: 'w2.add-fractions',
  contexts: ['shop', 'car', 'kart', 'race', 'drone'],
  targets: ['across-add', 'one-part-only', 'arithmetic'],
  curated: [
    { context: 'shop', params: { a: 3, b: 4, c: 5, d: 16 } },
    { context: 'car', params: { a: 7, b: 16, c: 1, d: 8 } },
    { context: 'kart', params: { a: 7, b: 8, c: 1, d: 2 } },
    { context: 'race', params: { a: 3, b: 4, c: 1, d: 6 } },
    { context: 'drone', params: { a: 7, b: 8, c: 1, d: 3 } },
    { context: 'shop', params: { a: 5, b: 8, c: 1, d: 4 } },
    { context: 'car', params: { a: 1, b: 2, c: 1, d: 8 } },
    { context: 'kart', params: { a: 13, b: 16, c: 1, d: 2 } },
    { context: 'race', params: { a: 5, b: 6, c: 1, d: 2 } },
    { context: 'drone', params: { a: 9, b: 10, c: 1, d: 4 } },
  ],
  random(rng, ctx) {
    const sets = ctx === 'shop' ? { first: BOLTS, second: PLATE }
      : ctx === 'car' ? { first: PAD_NEW, second: PAD_WORN }
        : ctx === 'kart' ? { first: GAPS, second: KART_SPACERS } : null;
    return randomAdd(rng, ctx, -1, (p) => trimFits(p, ctx), sets);
  },
  fits: trimFits,
  key: (p) => `${p.a}/${p.b}-${p.c}/${p.d}`,
  prompt: trimPrompt,
  work: trimWork,
  build: (p, ctx) => opBuild(p, -1, TRIM_WORDS[ctx], [[p.a, p.b], [p.c, p.d]]),
});
