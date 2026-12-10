/* Pl. 03 · Gear ratios as ratios: w1.ratio.gear-ratio, w1.ratio.turns */
import type { AnswerSpec, ParsedAnswer, TML } from '../../../types';
import { gcd, simplify } from '../../../engine/answer';
import {
  F, amountAnswer, amountTex, an, cap, defineTemplate, divisors, isAnyPlain, isFrac, isNum, isRatio, judge, m, n, numberAnswer,
  pairFigure, pairFits, pickMultiple, pickPair, profileFor, ratioAnswer, rule, said, sameRatio, skinFor, slip, step,
  stepNum, t, teethOrLinks, times, type Built, type Ctx, type PairSkin, type Rng, type Rule, type Worked,
} from './kit';

/** Pick a realistic driver → driven pair for the context; `fast` = big driver. */
function randomPair(rng: Rng, ctx: Ctx, fast: boolean, ok: (d: number, T: number) => boolean): [number, number] | null {
  const pr = profileFor(ctx, fast) ?? profileFor(ctx, !fast);
  return pr ? pickPair(rng, pr, ok) : null;
}

/** "once", "twice", "5 times" */
const howOften = (k: number): string => (k === 1 ? 'once' : times(k));

/* ════════════════════════════════════════════════════════════════════════════
 * w1.ratio.gear-ratio: gear ratio = driven : driver, in lowest terms.
 * ════════════════════════════════════════════════════════════════════════════ */

export interface GearRatioParams {
  /** Driver teeth. */
  d: number;
  /** Driven teeth. */
  T: number;
}

/** Mistakes made while simplifying a ratio first:second. */
function ratioSimplifyRules(first: number, second: number): Rule[] {
  const [a, b] = simplify(first, second);
  const typed = (p: ParsedAnswer): [number, number] | null =>
    p.form === 'ratio' && p.a !== undefined && p.b !== undefined && Number.isInteger(p.a) && Number.isInteger(p.b) && p.a > 0 && p.b > 0
      ? [p.a, p.b] : null;
  const equal = (x: number, y: number) => x * second === y * first;
  return [
    rule('not-simplified', isRatio(first, second),
      `Right order and the right size, but ${n(first)} and ${n(second)} still share a factor. Divide both by the biggest number that goes into both.`, true),
    rule('partly-simplified', (p) => {
      const q = typed(p);
      return q !== null && equal(q[0], q[1]) && q[0] < first && gcd(q[0], q[1]) > 1;
    }, (p) => {
      const q = typed(p) ?? [first, second];
      return `Good start: ${said(p)} is the same ratio. But ${n(q[0])} and ${n(q[1])} can still both be divided by the same number. Keep going until nothing bigger than 1 divides both.`;
    }, true),
    rule('not-simplified', (p) => {
      const q = typed(p);
      return q !== null && equal(q[0], q[1]) && q[0] > first;
    }, (p) => `${said(p)} is the same ratio, but the numbers got bigger. Simplifying goes the other way: divide both numbers by the same number.`, true),
    rule('one-part-only', (p) => {
      const q = typed(p);
      if (q === null || equal(q[0], q[1])) return false;
      const [x, y] = q;
      const firstOnly = y === second && x < first && first % x === 0 && second % (first / x) === 0;
      const secondOnly = x === first && y < second && second % y === 0 && first % (second / y) === 0;
      return firstOnly || secondOnly;
    }, (p) => {
      const q = typed(p) ?? [first, second];
      return q[1] === second
        ? `You divided the first number by ${n(first / q[0])} but left the second at ${n(second)}. Divide both numbers by the same amount, or the ratio changes.`
        : `You divided the second number by ${n(second / q[1])} but left the first at ${n(first)}. Divide both numbers by the same amount, or the ratio changes.`;
    }),
    rule('arithmetic', (p) => {
      const q = typed(p);
      return q !== null && !equal(q[0], q[1]) && (q[0] === a) !== (q[1] === b);
    }, 'One of your numbers is right, but the other slipped. Check that you divided both numbers by the same amount.'),
  ];
}

function gearRatioPrompt(p: GearRatioParams, ctx: Ctx): TML {
  const s = skinFor(ctx, p.d, p.T);
  return `${s.where}, ${an(p.d)} ${n(p.d)}T ${s.driver} drives ${an(p.T)} ${n(p.T)}T ${s.driven}. What is the gear ratio, driven : driver, in lowest terms?`;
}

/** "every 5 turns of the motor gear turn the wheel gear twice" */
function ratioMeaning(s: PairSkin, a: number, b: number): string {
  return `every ${a === 1 ? 'turn' : `${n(a)} turns`} of the ${s.driver} ${a === 1 ? 'turns' : 'turn'} the ${s.driven} ${howOften(b)}`;
}

function gearRatioWork(p: GearRatioParams, ctx: Ctx): Worked {
  const s = skinFor(ctx, p.d, p.T);
  const [a, b] = simplify(p.T, p.d);
  const g = gcd(p.T, p.d);
  return {
    lines: [
      `The ${s.driven} is driven and the ${s.driver} is the driver, so the ratio is ${m(`${t(p.T)}:${t(p.d)}`)}.`,
      `The biggest number that divides both ${n(p.T)} and ${n(p.d)} is ${n(g)}.`,
      `Divide both by ${n(g)}: ${m(`${t(p.T)} \\div ${g} = ${t(a)}`)} and ${m(`${t(p.d)} \\div ${g} = ${t(b)}`)}.`,
    ],
    answer: m(`${t(a)}:${t(b)}`),
    check: p.d < p.T
      ? `Sense check: it means ${ratioMeaning(s, a, b)}. The smaller gear has to turn more often, which fits.`
      : `Sense check: it means ${ratioMeaning(s, a, b)}. The bigger gear turns less often, which fits.`,
  };
}

function gearRatioBuild(p: GearRatioParams, ctx: Ctx): Built {
  const s = skinFor(ctx, p.d, p.T);
  const { d, T } = p;
  const [a, b] = simplify(T, d);
  const g = gcd(T, d);
  const answer = ratioAnswer(T, d);
  const loose: AnswerSpec = { kind: 'ratio', value: a / b, a, b, placeholder: answer.placeholder };
  const order = rule('ratio-order', (q) => sameRatio(d, T)(q) && !sameRatio(T, d)(q),
    `Check the order. A gear ratio is driven : driver, so the ${s.driven} comes first. Which number belongs to the ${s.driven}?`);
  return {
    figure: pairFigure(s, d, T),
    answer,
    steps: [
      step('write-ratio', `Write the ratio driven : driver with the tooth counts. The ${s.driven} is the driven gear.`, loose,
        `The gear ratio puts the driven gear first: ${n(T)} teeth on the ${s.driven} to ${n(d)} on the ${s.driver}, so ${m(`${t(T)}:${t(d)}`)}.`,
        [order]),
      step('biggest-factor', `What is the biggest number that divides both ${n(T)} and ${n(d)}?`, stepNum(g),
        `${n(T)} is divided evenly by ${divisors(T).map((x) => n(x)).join(', ')}. ${n(d)} is divided evenly by ${divisors(d).map((x) => n(x)).join(', ')}. The biggest number on both lists is ${n(g)}.`,
        [rule('partly-simplified', (q) => {
          const v = q.value ?? 0;
          return q.form === 'integer' && v > 1 && v < g && T % v === 0 && d % v === 0;
        }, (q) => `${said(q)} divides both, but it isn't the biggest. Is there a bigger number that divides both ${n(T)} and ${n(d)}?`)]),
      step('simplify', `Divide both numbers by ${n(g)}. What is the gear ratio in lowest terms?`, answer,
        `${m(`${t(T)} \\div ${g} = ${t(a)}`)} and ${m(`${t(d)} \\div ${g} = ${t(b)}`)}, so the ratio is ${m(`${t(a)}:${t(b)}`)}: ${ratioMeaning(s, a, b)}.`,
        [order, ...ratioSimplifyRules(T, d)]),
    ],
    bigIdea: { text: 'A gear ratio compares the teeth, driven : driver (output : input). Simplify it like a fraction, dividing both numbers by the same number. In words: the driver turns the first number of times while the driven gear turns the second number of times.' },
    firstStep: `Write the two tooth counts as driven : driver. The ${s.driven} is the one being pushed, so its ${n(T)} teeth come first.`,
    diagnose: (q: ParsedAnswer) => judge(q, answer, {
      right: `Right: ${m(`${t(T)}:${t(d)}`)} simplifies to ${m(`${t(a)}:${t(b)}`)}, so ${ratioMeaning(s, a, b)}.`,
      rules: [order, ...ratioSimplifyRules(T, d)],
      otherwise: 'Not quite. Write the teeth as driven : driver, then divide both numbers by the biggest number that goes into both.',
    }),
  };
}

// No 'engine': a crank always drives its cam 2:1, so every engine version has the same answer.
const RATIO_CONTEXTS: Ctx[] = ['robot', 'lego', 'printer', 'arm', 'car', 'drill'];

export const gearRatio = defineTemplate<GearRatioParams>({
  id: 'w1.ratio.gear-ratio',
  skillId: 'w1.ratio',
  contexts: RATIO_CONTEXTS,
  targets: ['ratio-order', 'not-simplified', 'partly-simplified', 'one-part-only', 'arithmetic'],
  curated: [
    { context: 'robot', params: { d: 10, T: 25 } },
    { context: 'lego', params: { d: 8, T: 24 } },
    { context: 'printer', params: { d: 16, T: 40 } },
    { context: 'printer', params: { d: 11, T: 44 } },
    { context: 'arm', params: { d: 12, T: 60 } },
    { context: 'car', params: { d: 12, T: 39 } },
    { context: 'lego', params: { d: 12, T: 20 } },
    { context: 'drill', params: { d: 16, T: 36 } },
    { context: 'robot', params: { d: 15, T: 36 } },
    { context: 'car', params: { d: 40, T: 32 } },
  ],
  random(rng, ctx, like) {
    const both = profileFor(ctx, true) !== undefined && profileFor(ctx, false) !== undefined;
    const fast = both ? (like ? like.d > like.T : rng.chance(0.25)) : profileFor(ctx, true) !== undefined;
    const pair = randomPair(rng, ctx, fast, (d, T) => gcd(d, T) > 1) ?? randomPair(rng, ctx, !fast, (d, T) => gcd(d, T) > 1);
    return pair ? { d: pair[0], T: pair[1] } : { d: 12, T: 36 };
  },
  fits(p, ctx) {
    const pr = profileFor(ctx, p.d > p.T);
    return pr !== undefined && pairFits(pr, p.d, p.T) && gcd(p.d, p.T) > 1;
  },
  key: (p) => `${p.d}:${p.T}`,
  prompt: gearRatioPrompt,
  work: gearRatioWork,
  build: gearRatioBuild,
});

/* ════════════════════════════════════════════════════════════════════════════
 * w1.ratio.turns: how many driver turns for 1 (or `turns`) driven turns.
 * Driver turns = driven turns × driven teeth ÷ driver teeth.
 * ════════════════════════════════════════════════════════════════════════════ */

export interface TurnsParams {
  d: number;
  T: number;
  /** Turns of the driven gear (1 = "for one full turn"). */
  turns: number;
}

function turnsPrompt(p: TurnsParams, ctx: Ctx): TML {
  const s = skinFor(ctx, p.d, p.T);
  const setup = `${s.where}, ${an(p.d)} ${n(p.d)}T ${s.driver} drives ${an(p.T)} ${n(p.T)}T ${s.driven}.`;
  return p.turns === 1
    ? `${setup} How many turns does the ${s.driver} make for one full turn of the ${s.driven}?`
    : `${setup} How many turns does the ${s.driver} make while the ${s.driven} turns ${n(p.turns)} times?`;
}

/** The answer as prose with TeX: "$\frac{5}{2} = 2\frac{1}{2}$ turns", "3 turns", "$\frac{1}{3}$ of a turn". */
function turnsText(num: number, den: number): TML {
  const [a, b] = simplify(num, den);
  if (b === 1) return `${n(a)} ${a === 1 ? 'turn' : 'turns'}`;
  return a < b ? `${F(a, b)} of a turn` : `${m(amountTex(a, b))} turns`;
}

function turnsWork(p: TurnsParams, ctx: Ctx): Worked {
  const s = skinFor(ctx, p.d, p.T);
  const fast = p.d > p.T;
  if (p.turns === 1) {
    const [a, b] = simplify(p.T, p.d);
    return {
      lines: [
        `One full turn of the ${s.driven} needs ${teethOrLinks(s, p.T)} to pass it.`,
        `Each turn of the ${s.driver} moves ${teethOrLinks(s, p.d)}, so it takes ${m(`${t(p.T)} \\div ${t(p.d)} = ${amountTex(p.T, p.d)}`)} turns.`,
      ],
      answer: turnsText(p.T, p.d),
      check: fast
        ? `Sense check: the ${s.driver} is the bigger gear, so it needs less than one turn for each turn of the ${s.driven}, and ${b === 1 ? n(a) : F(a, b)} is less than 1.`
        : `Sense check: the ${s.driver} is the smaller gear, so it needs more than one turn for each turn of the ${s.driven}, and ${b === 1 ? n(a) : F(a, b)} is more than 1.`,
    };
  }
  const total = p.turns * p.T;
  const A = total / p.d;
  return {
    lines: [
      `${cap(n(p.turns))} turns of the ${s.driven} need ${m(`${p.turns} \\times ${t(p.T)} = ${t(total)}`)} ${s.chain ? 'links of chain' : 'teeth'} to pass.`,
      `Each turn of the ${s.driver} moves ${teethOrLinks(s, p.d)}: ${m(`${t(total)} \\div ${t(p.d)} = ${t(A)}`)}.`,
    ],
    answer: `${n(A)} turns`,
    check: fast
      ? `Sense check: the bigger ${s.driver} turns fewer times than the ${s.driven}, and ${n(A)} is less than ${n(p.turns)}.`
      : `Sense check: the smaller ${s.driver} turns more times than the ${s.driven}, and ${n(A)} is more than ${n(p.turns)}.`,
  };
}

function turnsBuild(p: TurnsParams, ctx: Ctx): Built {
  const s = skinFor(ctx, p.d, p.T);
  const { d, T, turns } = p;
  const fast = d > T;
  const unit = s.chain ? 'links' : 'teeth';
  const figure = pairFigure(s, d, T);
  const bigIdea = { text: 'Every tooth that passes on one gear passes on the other. So count teeth: the driven gear needs all its teeth to pass for each of its turns, and each turn of the driver moves the driver\'s teeth. Driver turns = teeth that must pass ÷ teeth per driver turn.' };

  if (turns === 1) {
    const answer = amountAnswer(T, d, 'turns', 'in turns');
    const flipped = rule('flipped-ratio', isFrac(d, T), fast
      ? `That's more than one turn, so the ratio got flipped. The ${s.driver} is the bigger gear: one of its turns moves ${teethOrLinks(s, d)}, more than the ${n(T)} the ${s.driven} needs. How much of a turn does it need?`
      : `That's less than one turn, so the ratio got flipped. The ${s.driver} is the smaller gear, so it has to turn more than once to bring all ${n(T)} teeth of the ${s.driven} around. How many turns of ${n(d)} teeth make ${n(T)}?`);
    const topOnly = rule('numerator-only', isNum(T),
      `${cap(n(T))} is the number of ${unit} that have to pass, not turns. Each turn of the ${s.driver} moves ${n(d)} of them, so how many turns is that?`);
    const rules: Rule[] = [flipped, topOnly];
    if (Math.abs(T - d) > 0) {
      rules.push(rule('added-instead', isAnyPlain([Math.abs(T - d)]),
        fast
          ? `You found the difference in teeth. A ratio compares by dividing, not subtracting: what is ${n(T)} ÷ ${n(d)}?`
          : `You found the difference in teeth. A ratio compares by dividing, not subtracting: how many times does ${n(d)} go into ${n(T)}?`));
    }
    return {
      figure,
      answer,
      steps: [
        step('teeth-needed', s.chain
          ? `For one full turn of the ${s.driven}, how many links of chain must pass over it?`
          : `For one full turn of the ${s.driven}, how many of its teeth must pass the contact point?`,
        stepNum(T, unit),
        `A full turn brings every one of the ${s.driven}'s ${n(T)} teeth around once${s.chain ? ', and each tooth takes one link of chain' : ''}.`),
        step('driver-turns', `Each turn of the ${s.driver} moves ${teethOrLinks(s, d)}. How many turns does it take to move ${n(T)}?`, answer,
          `Divide the ${unit} needed by the ${unit} per turn: ${m(`${t(T)} \\div ${t(d)} = ${amountTex(T, d)}`)}.`,
          [flipped, topOnly]),
      ],
      bigIdea,
      firstStep: `Start with the ${s.driven}: one full turn needs all ${n(T)} of its teeth to come around.`,
      diagnose: (q: ParsedAnswer) => judge(q, answer, {
        right: `Right: ${m(`${t(T)} \\div ${t(d)} = ${amountTex(T, d)}`)}, so the ${s.driver} makes ${turnsText(T, d)} for each turn of the ${s.driven}.`,
        rules,
        otherwise: `Not quite. Count teeth: the ${s.driven} needs ${n(T)} for a full turn, and each turn of the ${s.driver} moves ${n(d)}. How many turns is that?`,
      }),
    };
  }

  const total = turns * T;
  const A = total / d;
  const answer = numberAnswer(A, 'turns', 'in turns');
  const flipped = rule('flipped-ratio', isNum((turns * d) / T), fast
    ? `That's more turns than the ${s.driven} makes, so the ratio got flipped. The ${s.driver} is the bigger gear, so it turns fewer times than the ${s.driven}. Count teeth: ${n(turns)} turns of the ${s.driven} need ${n(turns)} × ${n(T)} teeth.`
    : `That's fewer turns than the ${s.driven} makes, so the ratio got flipped. The ${s.driver} is the smaller gear, so it turns more times than the ${s.driven}. Count teeth: ${n(turns)} turns of the ${s.driven} need ${n(turns)} × ${n(T)} teeth.`);
  const topOnly = rule('numerator-only', isNum(total),
    `${cap(n(total))} is the number of ${unit} that pass, not turns. Each turn of the ${s.driver} moves ${n(d)} of them, so how many turns is that?`);
  const rules: Rule[] = [
    flipped,
    topOnly,
    rule('unknown', isFrac(T, d), `That's the number of turns for one turn of the ${s.driven}. It turns ${n(turns)} times.`),
    rule('arithmetic', slip(A), `So close. Your method looks right, so check the arithmetic: ${n(turns)} × ${n(T)}, then divide by ${n(d)}.`),
  ];
  return {
    figure,
    answer,
    steps: [
      step('teeth-total', s.chain
        ? `How many links of chain pass over the ${s.driven} in ${n(turns)} full turns?`
        : `How many teeth of the ${s.driven} pass the contact point in ${n(turns)} full turns?`,
      stepNum(total, unit),
      `Each turn brings all ${n(T)} teeth around: ${m(`${turns} \\times ${t(T)} = ${t(total)}`)}.`,
      [rule('unknown', isNum(T), `That's one turn's worth. The ${s.driven} turns ${n(turns)} times.`)]),
      step('driver-turns', `Each turn of the ${s.driver} moves ${teethOrLinks(s, d)}. How many turns does it take to move ${n(total)}?`, answer,
        `Divide the ${unit} by the ${unit} per turn: ${m(`${t(total)} \\div ${t(d)} = ${t(A)}`)}.`,
        [flipped, topOnly]),
    ],
    bigIdea,
    firstStep: `Start with the ${s.driven}: how many teeth come around in ${n(turns)} full turns?`,
    diagnose: (q: ParsedAnswer) => judge(q, answer, {
      right: `Right: ${n(turns)} turns of the ${s.driven} move ${n(total)} ${unit}, and ${m(`${t(total)} \\div ${t(d)} = ${t(A)}`)} turns of the ${s.driver}.`,
      rules,
      otherwise: `Not quite. Count teeth: how many pass in ${n(turns)} turns of the ${s.driven}? Then divide by the ${n(d)} each turn of the ${s.driver} moves.`,
    }),
  };
}

const TURNS_CONTEXTS: Ctx[] = ['lego', 'robot', 'engine', 'bike', 'printer', 'car', 'arm', 'drill'];

export const ratioTurns = defineTemplate<TurnsParams>({
  id: 'w1.ratio.turns',
  skillId: 'w1.ratio',
  contexts: TURNS_CONTEXTS,
  targets: ['flipped-ratio', 'numerator-only', 'added-instead', 'arithmetic'],
  curated: [
    { context: 'lego', params: { d: 8, T: 24, turns: 1 } },
    { context: 'robot', params: { d: 10, T: 25, turns: 1 } },
    { context: 'engine', params: { d: 20, T: 40, turns: 50 } },
    { context: 'bike', params: { d: 48, T: 16, turns: 1 } },
    { context: 'printer', params: { d: 10, T: 40, turns: 5 } },
    { context: 'car', params: { d: 12, T: 42, turns: 1 } },
    { context: 'arm', params: { d: 12, T: 60, turns: 3 } },
    { context: 'lego', params: { d: 24, T: 40, turns: 1 } },
    { context: 'drill', params: { d: 15, T: 45, turns: 20 } },
    { context: 'bike', params: { d: 50, T: 20, turns: 10 } },
  ],
  random(rng, ctx, like) {
    const single = like ? like.turns === 1 : rng.chance(0.5);
    const hasSlow = profileFor(ctx, false) !== undefined;
    const hasFast = profileFor(ctx, true) !== undefined;
    for (let i = 0; i < 40; i++) {
      const fast = hasSlow && hasFast ? (like ? like.d > like.T : rng.chance(0.3)) : hasFast;
      const pair = randomPair(rng, ctx, fast, (d, T) => d !== T);
      if (!pair) continue;
      const [d, T] = pair;
      if (single) {
        const A = T / d;
        if (A === d || A === T) continue;
        return { d, T, turns: 1 };
      }
      const step = d / gcd(d, T);
      const k = pickMultiple(rng, 2, 60, step);
      if (k === null) continue;
      const A = (k * T) / d;
      if ([d, T, k].includes(A)) continue;
      return { d, T, turns: k };
    }
    return single ? { d: 10, T: 25, turns: 1 } : { d: 10, T: 40, turns: 5 };
  },
  fits(p, ctx) {
    const pr = profileFor(ctx, p.d > p.T);
    return pr !== undefined && pairFits(pr, p.d, p.T);
  },
  key: (p) => `${p.d}:${p.T}:${p.turns}`,
  prompt: turnsPrompt,
  work: turnsWork,
  build: turnsBuild,
});
