/* Pl. 09 · Mixed numbers: w2.mixed.add (lengths, carrying a whole) and w2.mixed.borrow
 * (taking away, borrowing a whole). Inch fractions only: halves to sixteenths. */
import type { AnswerSpec, Diagnosis, FigureSpec, GuidedStep, ParsedAnswer, TML } from '../../../types';
import {
  F, attempt, cap, checkAnswer, fr, isFrac, isNum, judge, m, rule, simplify, step, stepNum, t,
  type Built, type Rng, type Worked,
} from '../../shared/kit';
import { Rules, Mx, MxS, improperMixed, lcm, lengthAnswer, mixPlain, mixTex, mixedPlaceholder, onePieceOff, piece, pieces, renameTex, defineChecked } from './util';

export interface MixedParams {
  /** First amount: w1 and a/b (a = 0, b = 1 for a whole number). */
  w1: number;
  a: number;
  b: number;
  /** Second amount: w2 and c/d. */
  w2: number;
  c: number;
  d: number;
}

const INCH_DENS = [2, 4, 8, 16];

/** The two amounts over their common bottom L: whole parts, renamed fraction tops, totals in L-ths. */
function parts(p: MixedParams) {
  const L = lcm(p.b, p.d);
  const A = (p.a * L) / p.b;
  const C = (p.c * L) / p.d;
  return { L, A, C, first: p.w1 * L + A, second: p.w2 * L + C };
}

const amount = (w: number, n: number, d: number): TML => (n === 0 ? `${t(w)}` : Mx(w * d + n, d));
const amountTex = (w: number, n: number, d: number): string => (n === 0 ? t(w) : mixTex(w * d + n, d));
const okFrac = (n: number, d: number) => (n === 0 && d === 1) || (INCH_DENS.includes(d) && n > 0 && n < d && simplify(n, d)[1] === d);

/** "Right length, but 11/8 is more than a whole": the value is right, the fraction part isn't finished. */
function improperCheck(q: ParsedAnswer, spec: AnswerSpec, unit: string): Diagnosis | null {
  const imp = improperMixed(q);
  if (!imp || !checkAnswer(q, spec).correct) return null;
  return {
    correct: false,
    almost: true,
    tag: 'mixed-number',
    feedback: `Right amount, but the fraction part ${m(fr(imp[0], imp[1]))} is a whole ${unit === 'in' ? 'inch' : unit} or more. Carry the whole into the whole number so the fraction part is less than 1.`,
  };
}

/** A number line from the nearest whole below lo to the whole above hi, ticked in pieces of 1/den. */
function lineFor(lo: number, hi: number, den: number, marks: { at: number; label: string }[]): FigureSpec {
  const min = Math.floor(lo);
  const max = Math.ceil(hi + 1e-9);
  const span = max - min;
  const tickDen = span * den > 32 ? (span * 4 > 32 ? 1 : 4) : den;
  return { kind: 'number-line', min, max, step: 1 / tickDen, den: tickDen, marks };
}

/* ════════════════════════════════════════════════════════════════════════════
 * w2.mixed.add: w1 a/b + w2 c/d, carrying when the fractions make a whole.
 * ════════════════════════════════════════════════════════════════════════════ */

type AddCtx = 'shop' | 'kart' | 'truck' | 'robot';

const ADD_ASK: Record<AddCtx, string> = {
  shop: 'How long is the welded piece?',
  kart: 'How long is the rod?',
  truck: 'How much higher does the truck sit in all?',
  robot: 'How long is the arm?',
};

function addPrompt(p: MixedParams, ctx: AddCtx): TML {
  const A = `${amount(p.w1, p.a, p.b)} in`;
  const B = `${amount(p.w2, p.c, p.d)} in`;
  switch (ctx) {
    case 'shop': return `You weld a ${A} piece of square tube to a ${B} piece, end to end. ${ADD_ASK.shop}`;
    case 'kart': return `Your kart's brake rod is two pieces joined end to end: one is ${A} long and the other is ${B} long. ${ADD_ASK.kart}`;
    case 'truck': return `A lift kit raises the truck ${A}, and bigger tires raise it another ${B}. ${ADD_ASK.truck}`;
    case 'robot': return `Your robot's arm is two lengths of tube bolted end to end, ${A} and ${B}. ${ADD_ASK.robot}`;
  }
}

/** Truck lift kits and the extra height from bigger tires, in inches. */
const LIFTS: Array<[number, number, number]> = [[1, 1, 2], [1, 3, 4], [2, 0, 1], [2, 1, 4], [2, 1, 2], [3, 0, 1], [3, 1, 4], [3, 1, 2], [4, 0, 1], [4, 1, 2], [6, 0, 1]];
const TIRE_RISE: Array<[number, number, number]> = [[0, 3, 4], [1, 0, 1], [1, 1, 4], [1, 1, 2], [1, 3, 4], [2, 0, 1]];
const inList = (list: Array<[number, number, number]>, w: number, n: number, d: number) => list.some(([x, y, z]) => x === w && y === n && z === d);

function addFits(p: MixedParams, ctx: AddCtx): boolean {
  if (!okFrac(p.a, p.b) || !okFrac(p.c, p.d)) return false;
  const { L, A, C } = parts(p);
  if (A + C === L || (p.a === 0 && p.c === 0)) return false;
  switch (ctx) {
    case 'shop': return p.w1 >= 1 && p.w1 <= 12 && p.w2 >= 1 && p.w2 <= 12;
    case 'kart': return p.w1 >= 2 && p.w1 <= 18 && p.w2 >= 2 && p.w2 <= 18;
    case 'robot': return p.w1 >= 6 && p.w1 <= 18 && p.w2 >= 6 && p.w2 <= 18;
    case 'truck': return inList(LIFTS, p.w1, p.a, p.b) && inList(TIRE_RISE, p.w2, p.c, p.d);
  }
}

function addWork(p: MixedParams): Worked {
  const { L, A, C, first, second } = parts(p);
  const W = p.w1 + p.w2;
  const fs = A + C;
  const lines: TML[] = p.w1 > 0 && p.w2 > 0 ? [`Add the whole inches: ${m(`${t(p.w1)} + ${t(p.w2)} = ${t(W)}`)}.`] : [];
  if (p.b !== p.d && p.a > 0 && p.c > 0) lines.push(`Same-size pieces for the fractions: ${m(`${fr(p.a, p.b)} + ${fr(p.c, p.d)} = ${fr(A, L)} + ${fr(C, L)}`)}.`);
  lines.push(`Add the fractions: ${m(`${fr(A, L)} + ${fr(C, L)} = ${fr(fs, L)}`)}.`);
  if (fs > L) lines.push(`That's more than a whole, so carry: ${m(`${fr(fs, L)} = ${mixTex(fs, L)}`)}, and ${m(`${t(W)} + ${mixTex(fs, L)} = ${mixTex(W * L + fs, L)}`)}.`);
  const [sn, sd] = simplify(first + second, L);
  if (sd !== L) lines.push(`Simplify: ${m(`${mixTex(first + second, L)} = ${mixTex(sn, sd)}`)}.`);
  return {
    lines,
    answer: `${MxS(first + second, L)} in`,
    check: `Sense check: it should be more than the whole inches alone, ${t(W)} in, and less than ${t(p.w1 + 1)} + ${t(p.w2 + 1)} = ${t(W + 2)} in, and it is.`,
  };
}

/** A guided step whose answer must be written as a mixed number (11/8 → 1 3/8). */
function mixedStep(id: string, prompt: TML, num: number, den: number, why: TML): GuidedStep {
  const [sn, sd] = simplify(num, den);
  const spec: AnswerSpec = { kind: 'fraction', value: sn / sd, num: sn, den: sd, placeholder: mixedPlaceholder(sn, sd) };
  return {
    id,
    prompt,
    answer: spec,
    why,
    diagnose: (q) => {
      if (!q.ok || q.value === undefined || !checkAnswer(q, spec).correct) return null;
      if (q.form === 'mixed' && !improperMixed(q)) return null;
      return { correct: false, almost: true, feedback: `Same amount. Write it as a whole and a fraction less than one, ${spec.placeholder}.` };
    },
  };
}

/** Mixed numbers for the big-idea pictures, in order of preference. */
const PICTURES: { w: number; n: number; d: number }[] = [{ w: 3, n: 1, d: 4 }, { w: 2, n: 1, d: 2 }, { w: 4, n: 3, d: 8 }];

function addBuild(p: MixedParams, ctx: AddCtx): Built {
  const { L, A, C, first, second } = parts(p);
  const W = p.w1 + p.w2;
  const fs = A + C;
  const carry = fs > L;
  const total = first + second;
  const answer = lengthAnswer(total, L, 'in');
  const [sn, sd] = simplify(total, L);
  // The big idea's own mixed number is never this answer.
  const ax = PICTURES.find((e) => Math.abs(e.w + e.n / e.d - total / L) > 1e-9)!;

  const R = new Rules(sn / sd);
  if (carry) {
    R.at('mixed-number', (total - L) / L, isFrac(total - L, L),
      `Close, but a whole inch went missing. The fractions add to more than 1, and that extra whole has to be carried into the whole number, the way you carry a ten when adding 38 + 47.`);
  }
  R.at('mixed-number', W, isNum(W), `That's only the whole inches. Add the fraction parts too: ${F(p.a, p.b)} and ${F(p.c, p.d)}.`);
  if (p.b !== p.d && p.a > 0 && p.c > 0) {
    R.at('across-add', W + (p.a + p.c) / (p.b + p.d), isFrac(W * (p.b + p.d) + p.a + p.c, p.b + p.d),
      `The whole inches are right, but the fractions were added straight across. Rename them so they count the same size pieces, ${piece(L, 2)}, then add only the tops.`);
    R.at('one-part-only', W + (p.a + p.c) / L, isFrac(W * L + p.a + p.c, L),
      `You put the tops over ${L} without renaming them. When a bottom is multiplied to make ${L}, its top has to be multiplied by the same number.`);
  }
  R.at('unknown', Math.abs(first - second) / L, isFrac(Math.abs(first - second), L), `That's the difference between the two lengths. The question puts them together, so add.`);
  R.add(rule('arithmetic', onePieceOff(sn, sd), `So close: one piece off. Check the fraction parts again: ${m(`${fr(A, L)} + ${fr(C, L)}`)}.`));

  const steps: GuidedStep[] = [];
  if (p.w1 > 0 && p.w2 > 0) {
    steps.push(step('wholes', `Start with the whole inches. What's ${p.w1} + ${p.w2}?`, stepNum(W, 'in'), `Whole inches add like ordinary numbers. The fractions come next.`));
  }
  if (p.a > 0 && p.c > 0) {
    const fracSpec: AnswerSpec = { kind: 'fraction', value: fs / L, num: simplify(fs, L)[0], den: simplify(fs, L)[1], placeholder: 'like 5/16' };
    if (Math.abs(fracSpec.value - 5 / 16) < 1e-9) fracSpec.placeholder = 'like 3/16';
    steps.push(step('fractions', `Now the fraction parts. What's ${F(p.a, p.b)} + ${F(p.c, p.d)}?${p.b !== p.d ? ` Rename them in ${piece(L, 2)} first.` : ''}`, fracSpec,
      p.b !== p.d ? `In ${piece(L, 2)}: ${m(`${fr(A, L)} + ${fr(C, L)} = ${fr(fs, L)}`)}.` : `Same pieces already: ${m(`${fr(A, L)} + ${fr(C, L)} = ${fr(fs, L)}`)}.`,
      [
        rule('across-add', isFrac(p.a + p.c, p.b + p.d), `That adds the bottoms too. The bottom names the piece size, so rename both in ${piece(L, 2)} and add only the tops.`),
        rule('one-part-only', isFrac(p.a + p.c, L), `The tops need renaming too: multiply each top by the same number as its bottom.`),
      ]));
  }
  if (carry) {
    steps.push(mixedStep('carry', `${m(fr(fs, L))} is more than a whole inch. Write it as a mixed number: how many whole inches, and what's left over?`, fs, L,
      `${m(fr(L, L))} is one whole inch, so ${m(`${fr(fs, L)} = ${mixTex(fs, L)}`)}.`));
  }
  steps.push(step('total', `${carry ? `Carry that whole inch into the ${W}.` : `Put the whole inches and the fraction together.`} ${ADD_ASK[ctx]}`, answer,
    carry ? `${m(`${t(W)} + ${mixTex(fs, L)} = ${mixTex(total, L)}`)}.` : `${m(`${t(W)} + ${fr(fs, L)} = ${mixTex(total, L)}`)}.`));

  return {
    figure: lineFor(0, Math.max(first, second) / L, L, [
      { at: first / L, label: mixPlain(...simplify(first, L)) },
      { at: second / L, label: mixPlain(...simplify(second, L)) },
    ]),
    figureCaption: `The two lengths, ${mixPlain(p.w1 * p.b + p.a, p.b)} in and ${mixPlain(p.w2 * p.d + p.c, p.d)} in, on a ruler`,
    answer,
    steps,
    bigIdea: {
      text: `A mixed number is whole inches plus a fraction: ${m(`${mixTex(ax.w * ax.d + ax.n, ax.d)} = ${ax.w} + ${fr(ax.n, ax.d)}`)}. Add the wholes, add the fractions, and if the fractions make a whole or more, carry that whole inch over, like carrying a ten.`,
      figure: { kind: 'number-line', min: 0, max: ax.w + 1, step: 1 / ax.d, den: ax.d, marks: [{ at: ax.w + ax.n / ax.d, label: `${ax.w} ${ax.n}/${ax.d}` }], jumps: [{ from: 0, to: ax.w, label: String(ax.w) }, { from: ax.w, to: ax.w + ax.n / ax.d, label: `${ax.n}/${ax.d}` }] },
    },
    firstStep: p.w1 > 0 && p.w2 > 0 ? `Add the whole inches first: ${p.w1} + ${p.w2}. Then deal with the fractions.` : `Add the fraction parts first, in the same size pieces.`,
    diagnose: (q: ParsedAnswer) => improperCheck(q, answer, 'in') ?? judge(q, answer, {
      right: `Right: ${MxS(total, L)} in.${carry ? ' You carried the whole inch.' : ''}`,
      rules: R.list,
      otherwise: `Not quite. Add the whole inches, then the fractions in the same size pieces${carry ? ', and carry any whole inch the fractions make' : ''}.`,
    }),
  };
}

function frac16(rng: Rng, allowWhole: boolean): [number, number] {
  if (allowWhole && rng.chance(0.15)) return [0, 1];
  const d = rng.pick([2, 4, 8, 8, 16, 16]);
  const [n, dd] = simplify(rng.int(1, d - 1), d);
  return [n, dd];
}

function randomAdd(rng: Rng, ctx: AddCtx): MixedParams {
  return attempt(80, () => {
    let p: MixedParams;
    if (ctx === 'truck') {
      const [w1, a, b] = rng.pick(LIFTS);
      const [w2, c, d] = rng.pick(TIRE_RISE);
      p = { w1, a, b, w2, c, d };
    } else {
      const [lo, hi] = ctx === 'shop' ? [1, 12] : ctx === 'kart' ? [2, 18] : [6, 18];
      const [a, b] = frac16(rng, false);
      const [c, d] = frac16(rng, false);
      p = { w1: rng.int(lo, hi), a, b, w2: rng.int(lo, hi), c, d };
      const { L, A, C } = parts(p);
      if (A + C < L && rng.chance(0.7)) return null;
    }
    return addFits(p, ctx) ? p : null;
  }, { w1: 2, a: 3, b: 4, w2: 1, c: 1, d: 2 });
}

export const mixedAdd = defineChecked<MixedParams, AddCtx>({
  id: 'w2.mixed.add',
  skillId: 'w2.mixed-numbers',
  contexts: ['shop', 'kart', 'truck', 'robot'],
  targets: ['mixed-number', 'across-add', 'one-part-only', 'arithmetic'],
  curated: [
    { context: 'shop', params: { w1: 2, a: 3, b: 4, w2: 1, c: 1, d: 2 } },
    { context: 'kart', params: { w1: 3, a: 1, b: 4, w2: 2, c: 1, d: 2 } },
    { context: 'truck', params: { w1: 3, a: 1, b: 2, w2: 0, c: 3, d: 4 } },
    { context: 'robot', params: { w1: 12, a: 3, b: 8, w2: 8, c: 1, d: 2 } },
    { context: 'shop', params: { w1: 5, a: 5, b: 8, w2: 3, c: 3, d: 4 } },
    { context: 'kart', params: { w1: 14, a: 7, b: 8, w2: 6, c: 3, d: 16 } },
    { context: 'truck', params: { w1: 2, a: 1, b: 2, w2: 1, c: 1, d: 4 } },
    { context: 'robot', params: { w1: 10, a: 5, b: 16, w2: 9, c: 7, d: 8 } },
    { context: 'shop', params: { w1: 1, a: 7, b: 8, w2: 2, c: 7, d: 8 } },
    { context: 'kart', params: { w1: 6, a: 11, b: 16, w2: 7, c: 3, d: 4 } },
  ],
  random: (rng, ctx) => randomAdd(rng, ctx),
  fits: addFits,
  key: (p) => `${p.w1} ${p.a}/${p.b}+${p.w2} ${p.c}/${p.d}`,
  prompt: addPrompt,
  work: (p) => addWork(p),
  build: addBuild,
});

/* ════════════════════════════════════════════════════════════════════════════
 * w2.mixed.borrow: w1 a/b − w2 c/d, borrowing a whole when the top fraction is smaller.
 * ════════════════════════════════════════════════════════════════════════════ */

type BorrowCtx = 'shop' | 'car' | 'kart' | 'robot';

const BORROW_ASK: Record<BorrowCtx, string> = {
  shop: "How long is the piece that's left?",
  car: 'How much ground clearance is left?',
  kart: 'How much do you cut off?',
  robot: 'How much room is left above it?',
};

function borrowPrompt(p: MixedParams, ctx: BorrowCtx): TML {
  const A = `${amount(p.w1, p.a, p.b)} in`;
  const B = `${amount(p.w2, p.c, p.d)} in`;
  switch (ctx) {
    case 'shop': return `You cut ${B} off a ${A} piece of steel rod. Ignoring the width of the saw cut, how long is the piece that's left?`;
    case 'car': return `Your car sits ${A} off the ground. Lowering springs drop it ${B}. ${BORROW_ASK.car}`;
    case 'kart': return `Your kart's tie rod is ${A} long, and the new steering setup needs it ${B} long. ${BORROW_ASK.kart}`;
    case 'robot': return `A VEX robot has to fit inside an ${A} tall sizing box. Yours measures ${B} tall. ${BORROW_ASK.robot}`;
  }
}

/** Lowering springs: common drops. */
const DROPS: Array<[number, number, number]> = [[1, 0, 1], [1, 1, 4], [1, 1, 2], [1, 3, 4], [2, 0, 1]];

function borrowFits(p: MixedParams, ctx: BorrowCtx): boolean {
  if (!okFrac(p.a, p.b) || !okFrac(p.c, p.d)) return false;
  const { L, first, second } = parts(p);
  // The piece left must not equal the piece cut off: that answer would already sit in the prompt.
  if (first <= second || first === 2 * second || (p.a === 0 && p.c === 0)) return false;
  const left = (first - second) / L;
  switch (ctx) {
    case 'shop': return p.a > 0 && p.w1 >= 3 && p.w1 <= 12 && p.w2 >= 1 && left >= 1;
    case 'car': return p.a > 0 && first / L >= 4.5 && first / L <= 6.5 && inList(DROPS, p.w2, p.c, p.d);
    case 'kart': return p.a > 0 && p.w1 >= 10 && p.w1 <= 16 && left >= 1 / 2 && left <= 2.5;
    case 'robot': return p.w1 === 18 && p.a === 0 && p.c > 0 && p.w2 >= 14;
  }
}

function borrowWork(p: MixedParams): Worked {
  const { L, A, C, first, second } = parts(p);
  const lines: TML[] = [];
  if (p.a > 0 && p.b !== L) lines.push(`Same-size pieces: ${m(renameTex(p.a, p.b, L))}, so the start is ${m(mixTex(first, L))}.`);
  if (p.d !== L) lines.push(`Same-size pieces: ${m(renameTex(p.c, p.d, L))}.`);
  let w = p.w1;
  let top = A;
  if (A < C) {
    w -= 1;
    top += L;
    lines.push(`${cap(m(fr(A, L)))} is less than ${m(fr(C, L))}, so borrow one whole inch as ${m(fr(L, L))}: ${m(`${amountTex(p.w1, A, L)} = ${t(w)}${fr(top, L)}`)}.`);
  }
  lines.push(`Subtract the wholes and the fractions: ${m(`${t(w)} - ${t(p.w2)} = ${t(w - p.w2)}`)} and ${m(`${fr(top, L)} - ${fr(C, L)} = ${fr(top - C, L)}`)}.`);
  const diff = first - second;
  const [sn, sd] = simplify(diff, L);
  if (sd !== L) lines.push(`Simplify: ${m(`${mixTex(diff, L)} = ${mixTex(sn, sd)}`)}.`);
  return {
    lines,
    answer: `${MxS(diff, L)} in`,
    check: `Sense check: add it back, ${m(`${mixTex(sn, sd)} + ${amountTex(p.w2, p.c, p.d)}`)} should give the ${m(amountTex(p.w1, p.a, p.b))} in you started with.`,
  };
}

function borrowBuild(p: MixedParams, ctx: BorrowCtx): Built {
  const { L, A, C, first, second } = parts(p);
  const diff = first - second;
  const answer = lengthAnswer(diff, L, 'in');
  const [sn, sd] = simplify(diff, L);
  // The big idea borrows from a number that is neither this problem's start nor its answer.
  const bx = PICTURES.find((e) => [first / L, diff / L].every((v) => Math.abs(e.w + e.n / e.d - v) > 1e-9))!;
  const borrow = A < C;
  const W = p.w1 - p.w2;

  const R = new Rules(sn / sd);
  if (borrow && A > 0) {
    R.at('mixed-number', W + (C - A) / L, isFrac(W * L + C - A, L),
      `You took ${m(fr(A, L))} from ${m(fr(C, L))}, the wrong way round, because the top fraction was the smaller one. Borrow one whole inch as ${m(fr(L, L))} first, then subtract.`);
  }
  if (borrow && A === 0) {
    R.at('mixed-number', W + C / L, isFrac(W * L + C, L),
      `It looks like the ${F(p.c, p.d)} came down instead of being taken away. ${p.w1} has no fraction part to take it from, so borrow one whole inch as ${m(fr(p.d, p.d))}.`);
  }
  if (borrow) {
    R.at('mixed-number', (diff + L) / L, isFrac(diff + L, L),
      `You borrowed an inch for the fraction, but the whole number has to go down by one too: ${p.w1} becomes ${p.w1 - 1}.`);
    if (L !== 10 && A + 10 - C > 0) {
      R.at('mixed-number', W - 1 + (A + 10 - C) / L, isFrac((W - 1) * L + A + 10 - C, L),
        `It looks like you borrowed 10, the way you would with whole numbers. One inch is ${pieces(L, L)}, so borrowing an inch adds ${L} to the top.`);
    }
  }
  if (p.b !== p.d && p.a > 0) {
    const an = Math.abs(p.a - p.c);
    const ad = Math.abs(p.b - p.d);
    if (an > 0) R.at('across-add', W + an / ad, isFrac(W * ad + an, ad), `The fractions were subtracted straight across. Rename them so they count the same size pieces, ${piece(L, 2)}, then subtract only the tops.`);
  }
  R.at('unknown', (first + second) / L, isFrac(first + second, L), `That's the two lengths added together. Taking one off means subtracting.`);
  R.add(rule('arithmetic', onePieceOff(sn, sd), `So close: one piece off. Check the fraction subtraction again.`));

  const steps: GuidedStep[] = [];
  for (const [n, d, top] of [[p.a, p.b, A], [p.c, p.d, C]] as const) {
    if (n === 0 || d === L) continue;
    steps.push(step(`rename-${n}-${d}`, `Count both fraction parts in ${piece(L, 2)}. How many ${piece(L, 2)} is ${F(n, d)}?`, stepNum(top, piece(L, 2)),
      `Multiply the top and bottom by ${L / d}: ${m(renameTex(n, d, L))}.`,
      [rule('one-part-only', isNum(n), `That keeps the top at ${n}. The bottom was multiplied by ${L / d}, so multiply the top by ${L / d} too.`)]));
  }
  if (borrow) {
    const have = A === 0 ? `${p.w1} has no fraction part` : `${cap(m(fr(A, L)))} is less than ${m(fr(C, L))}`;
    steps.push(step('borrow', `${have}, so borrow one whole inch and turn it into ${pieces(L, L)}. ${p.w1} becomes ${p.w1 - 1} and how many ${piece(L, 2)}?`,
      stepNum(A + L, piece(L, 2)),
      A === 0
        ? `One inch is ${m(fr(L, L))}, so ${m(`${t(p.w1)} = ${t(p.w1 - 1)}${fr(L, L)}`)}.`
        : `One inch is ${m(fr(L, L))}. Add it to the ${m(fr(A, L))} you had: ${m(`${A} + ${L} = ${A + L}`)}.`,
      [
        ...(L !== 10 ? [rule('mixed-number', isNum(A + 10), `One inch isn't 10 pieces here. It's ${pieces(L, L)}, because the bottom number is ${L}.`)] : []),
        ...(A > 0 ? [rule('unknown', isNum(L), `That's the borrowed inch on its own. Add the ${m(fr(A, L))} you already had.`)] : []),
        ...(A > 0 ? [rule('unknown', isNum(A), `That's what you had before borrowing. Add the borrowed inch, ${pieces(L, L)}.`)] : []),
      ]));
  }
  steps.push(step('subtract', `Now subtract the whole inches and the fractions${sd !== L ? ', and simplify' : ''}. ${BORROW_ASK[ctx]}`, answer,
    borrow
      ? `After borrowing: ${m(`${t(p.w1 - 1)}${fr(A + L, L)} - ${mixTex(second, L)} = ${mixTex(diff, L)}`)}.`
      : `${m(`${mixTex(first, L)} - ${mixTex(second, L)} = ${mixTex(diff, L)}`)}.`));

  return {
    figure: lineFor(0, first / L, L, [
      { at: first / L, label: mixPlain(...simplify(first, L)) },
      { at: second / L, label: mixPlain(...simplify(second, L)) },
    ]),
    figureCaption: `${mixPlain(p.w1 * p.b + p.a, p.b)} in and ${mixPlain(p.w2 * p.d + p.c, p.d)} in on a ruler`,
    answer,
    steps,
    bigIdea: {
      text: `Subtract the wholes and the fractions. When the fraction on top is too small to take from, borrow one whole inch and turn it into pieces: ${m(`${mixTex(bx.w * bx.d + bx.n, bx.d)} = ${bx.w - 1}${fr(bx.d + bx.n, bx.d)}`)}, because one inch is ${m(fr(bx.d, bx.d))}.`,
      figure: { kind: 'number-line', min: 0, max: bx.w + 1, step: 1 / bx.d, den: bx.d, marks: [{ at: bx.w + bx.n / bx.d, label: `${bx.w} ${bx.n}/${bx.d}` }], jumps: [{ from: bx.w - 1, to: bx.w + bx.n / bx.d, label: `${bx.d + bx.n}/${bx.d}` }] },
    },
    firstStep: borrow
      ? `Compare the fraction parts first. If the first is smaller than the one you take away, borrow one whole inch from ${p.w1}.`
      : `Count both fraction parts in the same size pieces, then subtract the wholes and the fractions.`,
    diagnose: (q: ParsedAnswer) => improperCheck(q, answer, 'in') ?? judge(q, answer, {
      right: `Right: ${MxS(diff, L)} in.${borrow ? ' Borrowing the inch was the key step.' : ''}`,
      rules: R.list,
      otherwise: `Not quite. Count both fractions in ${piece(L, 2)}, borrow a whole inch if the top fraction is too small, then subtract the wholes and the fractions.`,
    }),
  };
}

function randomBorrow(rng: Rng, ctx: BorrowCtx): MixedParams {
  return attempt(100, () => {
    let p: MixedParams;
    if (ctx === 'robot') {
      const [c, d] = frac16(rng, false);
      p = { w1: 18, a: 0, b: 1, w2: rng.int(14, 17), c, d };
    } else if (ctx === 'car') {
      const start = rng.int(36, 52);
      const [a, b] = simplify(start % 8, 8);
      const [w2, c, d] = rng.pick(DROPS);
      p = { w1: Math.floor(start / 8), a, b, w2, c, d };
    } else {
      const [a, b] = frac16(rng, false);
      const [c, d] = frac16(rng, false);
      const w1 = ctx === 'shop' ? rng.int(3, 12) : rng.int(10, 16);
      const w2 = ctx === 'shop' ? rng.int(1, w1 - 1) : w1 - rng.int(0, 2);
      p = { w1, a, b, w2, c, d };
    }
    const { A, C } = parts(p);
    if (A >= C && rng.chance(0.75)) return null;
    return borrowFits(p, ctx) ? p : null;
  }, { w1: 4, a: 1, b: 4, w2: 1, c: 3, d: 4 });
}

export const mixedBorrow = defineChecked<MixedParams, BorrowCtx>({
  id: 'w2.mixed.borrow',
  skillId: 'w2.mixed-numbers',
  contexts: ['shop', 'car', 'kart', 'robot'],
  targets: ['mixed-number', 'across-add', 'arithmetic'],
  curated: [
    { context: 'shop', params: { w1: 4, a: 1, b: 4, w2: 1, c: 3, d: 4 } },
    { context: 'car', params: { w1: 5, a: 3, b: 4, w2: 1, c: 1, d: 2 } },
    { context: 'robot', params: { w1: 18, a: 0, b: 1, w2: 16, c: 5, d: 8 } },
    { context: 'kart', params: { w1: 12, a: 1, b: 8, w2: 10, c: 1, d: 2 } },
    { context: 'shop', params: { w1: 6, a: 3, b: 16, w2: 2, c: 5, d: 8 } },
    { context: 'car', params: { w1: 5, a: 1, b: 4, w2: 1, c: 3, d: 4 } },
    { context: 'robot', params: { w1: 18, a: 0, b: 1, w2: 15, c: 3, d: 4 } },
    { context: 'kart', params: { w1: 15, a: 3, b: 8, w2: 13, c: 7, d: 8 } },
    { context: 'shop', params: { w1: 9, a: 1, b: 16, w2: 4, c: 1, d: 4 } },
    { context: 'car', params: { w1: 6, a: 1, b: 8, w2: 1, c: 3, d: 4 } },
  ],
  random: (rng, ctx) => randomBorrow(rng, ctx),
  fits: borrowFits,
  key: (p) => `${p.w1} ${p.a}/${p.b}-${p.w2} ${p.c}/${p.d}`,
  prompt: borrowPrompt,
  work: (p) => borrowWork(p),
  build: borrowBuild,
});
