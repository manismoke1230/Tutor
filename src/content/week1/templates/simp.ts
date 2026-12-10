/* Pl. 02 · Simplifying fractions: w1.simp.fraction, w1.simp.teeth */
import type { ParsedAnswer, TML } from '../../../types';
import { gcd, simplify } from '../../../engine/answer';
import {
  SLOW_PROFILES, SLOW_SKINS, F, an, attempt, defineTemplate, divisors, fr, fractionAnswer, inSet, isFrac, isNum,
  isPair, judge, m, n, pairFits, pickFrom, pickPair, rule, said, step, stepNum, typedPair,
  type Built, type Ctx, type Rng, type Rule, type Worked,
} from './kit';
import { PASS_T, passStory } from './fot';

/** "1, 2, 3, 6, 9 and 18" */
function divisorList(x: number): string {
  const d = divisors(x).map((v) => n(v));
  return d.length === 1 ? d[0] : `${d.slice(0, -1).join(', ')} and ${d[d.length - 1]}`;
}

/** TeX for dividing top and bottom by g: \frac{18 \div 6}{24 \div 6} = \frac{3}{4} */
function divideTex(num: number, den: number, g: number): string {
  const [a, b] = [num / g, den / g];
  return `\\frac{${num} \\div ${g}}{${den} \\div ${g}} = ${fr(a, b)}`;
}

/** Mistakes made while simplifying num/den (any problem that asks for lowest terms). */
export function simplifyRules(num: number, den: number): Rule[] {
  const pair = typedPair;
  const equal = (x: number, y: number) => x * den === y * num;
  return [
    rule('not-simplified', isPair(num, den),
      `That's the fraction you started with. It's the right amount, but ${n(num)} and ${n(den)} still share a factor. Find the biggest number that divides both, then divide.`, true),
    rule('partly-simplified', (p) => {
      const q = pair(p);
      return q !== null && equal(q[0], q[1]) && q[0] < num && gcd(q[0], q[1]) > 1;
    }, (p) => {
      const q = pair(p) ?? [num, den];
      return `Good start: ${said(p)} is the same amount. But ${n(q[0])} and ${n(q[1])} can still both be divided by the same number. Keep going until nothing bigger than 1 divides both.`;
    }, true),
    rule('not-simplified', (p) => {
      const q = pair(p);
      return q !== null && equal(q[0], q[1]) && q[0] > num;
    }, (p) => `${said(p)} is the same amount, but the numbers got bigger. Simplifying goes the other way: divide the top and the bottom by the same number.`, true),
    rule('one-part-only', (p) => {
      const q = pair(p);
      if (q === null || equal(q[0], q[1])) return false;
      const [x, y] = q;
      const topOnly = y === den && x < num && num % x === 0 && den % (num / x) === 0;
      const bottomOnly = x === num && y < den && den % y === 0 && num % (den / y) === 0;
      return topOnly || bottomOnly;
    }, (p) => {
      const q = pair(p) ?? [num, den];
      return q[1] === den
        ? `You divided the top by ${n(num / q[0])} but left the bottom at ${n(den)}. That changes the size of the fraction. Divide the top and the bottom by the same number.`
        : `You divided the bottom by ${n(den / q[1])} but left the top at ${n(num)}. That changes the size of the fraction. Divide the top and the bottom by the same number.`;
    }),
    rule('added-instead', (p) => {
      const q = pair(p);
      return q !== null && !equal(q[0], q[1]) && q[0] < num && num - q[0] === den - q[1];
    }, (p) => {
      const q = pair(p) ?? [num, den];
      return `You took ${n(num - q[0])} away from both the top and the bottom. Taking away changes the size of a fraction. Dividing both by the same number keeps it the same.`;
    }),
  ];
}

/** A slip while dividing: one of the two numbers is right. Goes after every other rule. */
export function simplifySlip(num: number, den: number): Rule {
  const [a, b] = simplify(num, den);
  return rule('arithmetic', (p) => {
    const q = typedPair(p);
    return q !== null && q[0] * den !== q[1] * num && (q[0] === a) !== (q[1] === b);
  }, 'One of your numbers is right, but the other slipped. Check that you divided the top and the bottom by the same number.');
}

/** The two worked lines that find the biggest common factor and divide by it. */
function simplifyLines(num: number, den: number): TML[] {
  const g = gcd(num, den);
  return [
    `Numbers that divide ${n(num)}: ${divisorList(num)}. Numbers that divide ${n(den)}: ${divisorList(den)}.`,
    `The biggest number on both lists is ${n(g)}. Divide the top and the bottom by it: ${m(divideTex(num, den, g))}.`,
  ];
}

function gcfStep(num: number, den: number) {
  const g = gcd(num, den);
  return step('biggest-factor', `What is the biggest number that divides both ${n(num)} and ${n(den)} evenly?`, stepNum(g),
    `List what divides each number. ${n(num)}: ${divisorList(num)}. ${n(den)}: ${divisorList(den)}. The biggest number on both lists is ${n(g)}.`,
    [
      rule('partly-simplified', (p) => {
        const v = p.value ?? 0;
        return p.form === 'integer' && v > 1 && v < g && num % v === 0 && den % v === 0;
      }, (p) => `${said(p)} divides both, but it isn't the biggest. Is there a bigger number that divides both ${n(num)} and ${n(den)}?`),
      rule('unknown', isNum(1), '1 divides every number, so it doesn\'t simplify anything. Look for a bigger number that divides both.'),
      rule('unknown', (p) => {
        const v = p.value ?? 0;
        return p.form === 'integer' && v > 1 && (num % v !== 0) !== (den % v !== 0);
      }, (p) => {
        const v = p.value ?? 1;
        return num % v === 0
          ? `${said(p)} divides ${n(num)}, but ${n(den)} ÷ ${said(p)} doesn't come out whole. You need a number that divides both.`
          : `${said(p)} divides ${n(den)}, but ${n(num)} ÷ ${said(p)} doesn't come out whole. You need a number that divides both.`;
      }),
    ]);
}

/* ════════════════════════════════════════════════════════════════════════════
 * w1.simp.fraction: a gear turned num/den of a turn; write it in lowest terms.
 * ════════════════════════════════════════════════════════════════════════════ */

export interface SimpFractionParams {
  /** Teeth that passed (top). */
  num: number;
  /** Teeth on the gear (bottom). */
  den: number;
}

function simpFractionPrompt(p: SimpFractionParams, ctx: Ctx): TML {
  const s = passStory(ctx, p.den, p.num);
  return `${s.setup} So it turned ${F(p.num, p.den)} of a turn. Write ${F(p.num, p.den)} in lowest terms.`;
}

function simpFractionWork(p: SimpFractionParams): Worked {
  const [a, b] = simplify(p.num, p.den);
  const g = gcd(p.num, p.den);
  return {
    lines: simplifyLines(p.num, p.den),
    answer: `${F(a, b)} of a turn`,
    check: `Sense check: ${n(a)} and ${n(b)} share no factor bigger than 1, and it's still the same share of the gear, because ${m(`${a} \\times ${g} = ${p.num}`)} and ${m(`${b} \\times ${g} = ${p.den}`)}.`,
  };
}

function simpFractionBuild(p: SimpFractionParams, ctx: Ctx): Built {
  const { num, den } = p;
  const [a, b] = simplify(num, den);
  const g = gcd(num, den);
  const answer = fractionAnswer(num, den, { simplest: true, unit: 'of a turn' });
  const flipped = rule('flipped-fraction', isFrac(den, num),
    `That's flipped: it's bigger than 1, but ${F(num, den)} is less than a whole turn. Keep the ${n(den)} teeth of the whole gear on the bottom while you simplify.`);
  const rules = [...simplifyRules(num, den), flipped, simplifySlip(num, den)];
  return {
    figure: { kind: 'fraction-turn', teeth: den, count: num, name: passStory(ctx, den, num).gear },
    answer,
    steps: [
      gcfStep(num, den),
      step('divide', `Divide the top and the bottom by ${n(g)}. What fraction do you get?`, answer,
        `${m(divideTex(num, den, g))}. Dividing the top and the bottom by the same number keeps the fraction the same size, and because ${n(g)} was the biggest common factor, nothing bigger than 1 divides both ${n(a)} and ${n(b)}.`,
        [...simplifyRules(num, den), flipped, simplifySlip(num, den)]),
    ],
    bigIdea: { text: "Dividing the top and the bottom by the same number keeps a fraction the same size: it's the same share of the gear, counted in bigger chunks. Lowest terms means no number bigger than 1 divides both." },
    firstStep: `List the numbers that divide ${n(num)} evenly, then the ones that divide ${n(den)}. Find the biggest number on both lists.`,
    diagnose: (q: ParsedAnswer) => judge(q, answer, {
      right: `Right: ${F(num, den)} is ${F(a, b)} in lowest terms.`,
      rules,
      otherwise: `Not quite. Find the biggest number that divides both ${n(num)} and ${n(den)}, then divide the top and the bottom by it.`,
    }),
  };
}

function randomSimpFraction(rng: Rng, ctx: Ctx): SimpFractionParams {
  const wantComposite = rng.chance(0.6);
  return attempt(80, () => {
    const den = pickFrom(rng, PASS_T[ctx]);
    const gs = divisors(den).filter((g) => g >= 2 && den / g >= 2 && (!wantComposite || divisors(g).length > 2));
    if (gs.length === 0) return null;
    const g = rng.pick(gs);
    const b = den / g;
    const a = rng.int(1, b - 1);
    if (gcd(a, b) !== 1) return null;
    return { num: a * g, den };
  }, { num: 18, den: 24 });
}

export const simpFraction = defineTemplate<SimpFractionParams>({
  id: 'w1.simp.fraction',
  skillId: 'w1.simplify',
  contexts: ['lego', 'robot', 'printer', 'arm', 'engine', 'car', 'bike', 'drill'],
  targets: ['not-simplified', 'partly-simplified', 'one-part-only', 'added-instead', 'arithmetic', 'flipped-fraction'],
  curated: [
    { context: 'lego', params: { num: 18, den: 24 } },
    { context: 'robot', params: { num: 5, den: 20 } },
    { context: 'printer', params: { num: 30, den: 45 } },
    { context: 'arm', params: { num: 16, den: 64 } },
    { context: 'engine', params: { num: 14, den: 42 } },
    { context: 'car', params: { num: 9, den: 39 } },
    { context: 'bike', params: { num: 20, den: 48 } },
    { context: 'lego', params: { num: 24, den: 36 } },
    { context: 'drill', params: { num: 21, den: 56 } },
    { context: 'robot', params: { num: 36, den: 60 } },
  ],
  random: (rng, ctx) => randomSimpFraction(rng, ctx),
  fits: (p, ctx) => inSet(p.den, PASS_T[ctx]) && p.num < p.den,
  key: (p) => `${p.num}/${p.den}`,
  prompt: simpFractionPrompt,
  work: (p) => simpFractionWork(p),
  build: simpFractionBuild,
});

/* ════════════════════════════════════════════════════════════════════════════
 * w1.simp.teeth: a d-tooth driver turns a T-tooth gear d/T of a turn per turn.
 * Lowest terms required.
 * ════════════════════════════════════════════════════════════════════════════ */

export interface SimpTeethParams {
  /** Driver teeth. */
  d: number;
  /** Driven teeth (more than d). */
  T: number;
}

function simpTeethPrompt(p: SimpTeethParams, ctx: Ctx): TML {
  const s = SLOW_SKINS[ctx];
  return `${s.where}, ${an(p.d)} ${n(p.d)}T ${s.driver} drives ${an(p.T)} ${n(p.T)}T ${s.driven}. What fraction of a turn does the ${s.driven} make for each full turn of the ${s.driver}? Give it in lowest terms.`;
}

function simpTeethWork(p: SimpTeethParams, ctx: Ctx): Worked {
  const s = SLOW_SKINS[ctx];
  const [a, b] = simplify(p.d, p.T);
  const g = gcd(p.d, p.T);
  return {
    lines: [
      `One turn of the ${s.driver} pushes its ${n(p.d)} teeth past the contact point, and each one pushes one tooth of the ${s.driven}.`,
      `The ${s.driven} needs ${n(p.T)} teeth for a full turn, so it turns ${F(p.d, p.T)} of a turn.`,
      `The biggest number that divides both ${n(p.d)} and ${n(p.T)} is ${n(g)}: ${m(divideTex(p.d, p.T, g))}.`,
    ],
    answer: `${F(a, b)} of a turn`,
    check: `Sense check: a small gear driving a bigger one turns it less than a full turn, and ${F(a, b)} is less than 1.`,
  };
}

function simpTeethBuild(p: SimpTeethParams, ctx: Ctx): Built {
  const s = SLOW_SKINS[ctx];
  const { d, T } = p;
  const [a, b] = simplify(d, T);
  const g = gcd(d, T);
  const answer = fractionAnswer(d, T, { simplest: true, unit: 'of a turn' });
  const loose = fractionAnswer(d, T, { unit: 'of a turn' });
  const flipped = rule('flipped-fraction', isFrac(T, d),
    `That's flipped: it says the ${s.driven} turns more than once, but a small gear driving a bigger one turns it less than a full turn. One turn of the ${s.driver} pushes ${n(d)} teeth, and the ${s.driven} needs ${n(T)}. Which number goes on top?`);
  const oneCount = rule('used-one-count', isFrac(1, T),
    `Each turn of the ${s.driver} moves ${n(d)} teeth, not 1. What fraction of the ${s.driven}'s ${n(T)} teeth is that?`);
  const rest = rule('unknown', isFrac(T - d, T),
    `That's the part of the ${s.driven}'s turn still to go. One turn of the ${s.driver} pushes ${n(d)} teeth past, so start from those.`);
  return {
    figure: { kind: 'gear-pair', driverTeeth: d, drivenTeeth: T, labels: true, highlightMesh: true, names: s.names },
    answer,
    steps: [
      step('teeth-per-turn', `In one full turn, how many teeth does the ${n(d)}T ${s.driver} push past the contact point?`, stepNum(d, 'teeth'),
        `Every tooth of the ${s.driver} goes past the contact point once per turn, and each one pushes one tooth of the ${s.driven} along.`,
        [rule('used-one-count', isNum(1), `Each turn of the ${s.driver} brings every one of its ${n(d)} teeth past the contact point, not just 1.`)]),
      step('fraction', `The ${s.driven} needs ${n(T)} teeth for a full turn. What fraction of a turn is ${n(d)} teeth?`, loose,
        `${n(d)} of its ${n(T)} teeth have passed, so the ${s.driven} turns ${F(d, T)} of a turn.`,
        [flipped, oneCount]),
      step('simplify', `Now write ${F(d, T)} in lowest terms.`, answer,
        `The biggest number that divides both ${n(d)} and ${n(T)} is ${n(g)}: ${m(divideTex(d, T, g))}.`,
        [flipped, ...simplifyRules(d, T), simplifySlip(d, T)]),
    ],
    bigIdea: { text: 'Meshing gears trade teeth one for one. One turn of the driving gear pushes all its teeth past, so the driven gear turns (driver teeth) over (driven teeth) of a turn. Then simplify it like any fraction.' },
    firstStep: `Start with one turn of the ${s.driver}: it pushes each of its ${n(d)} teeth past the contact point once.`,
    diagnose: (q: ParsedAnswer) => judge(q, answer, {
      right: `Right: one turn of the ${s.driver} moves the ${s.driven} ${F(d, T)} of a turn, which is ${F(a, b)} in lowest terms.`,
      rules: [flipped, oneCount, ...simplifyRules(d, T), rest, simplifySlip(d, T)],
      otherwise: `Not quite. Start with one turn of the ${s.driver}: how many teeth does it push past? Put that over the ${s.driven}'s ${n(T)} teeth, then simplify.`,
    }),
  };
}

// No 'engine': a crank always drives its cam 2:1, so every engine version has the same answer.
const SIMP_TEETH_CONTEXTS: Ctx[] = ['lego', 'robot', 'printer', 'car', 'arm', 'drill'];

export const simpTeeth = defineTemplate<SimpTeethParams>({
  id: 'w1.simp.teeth',
  skillId: 'w1.simplify',
  contexts: SIMP_TEETH_CONTEXTS,
  targets: ['flipped-fraction', 'used-one-count', 'not-simplified', 'partly-simplified', 'one-part-only', 'added-instead', 'arithmetic'],
  curated: [
    { context: 'lego', params: { d: 8, T: 24 } },
    { context: 'robot', params: { d: 12, T: 30 } },
    { context: 'printer', params: { d: 16, T: 40 } },
    { context: 'printer', params: { d: 10, T: 40 } },
    { context: 'car', params: { d: 12, T: 42 } },
    { context: 'arm', params: { d: 16, T: 72 } },
    { context: 'lego', params: { d: 24, T: 40 } },
    { context: 'drill', params: { d: 15, T: 50 } },
    { context: 'robot', params: { d: 18, T: 48 } },
    { context: 'car', params: { d: 14, T: 35 } },
  ],
  random(rng, ctx) {
    const pr = SLOW_PROFILES[ctx] ?? SLOW_PROFILES.robot;
    const pair = pr ? pickPair(rng, pr, (d, T) => gcd(d, T) > 1 && d < T) : null;
    return pair ? { d: pair[0], T: pair[1] } : { d: 12, T: 30 };
  },
  fits(p, ctx) {
    const pr = SLOW_PROFILES[ctx];
    return pr !== undefined && pairFits(pr, p.d, p.T) && p.d < p.T && gcd(p.d, p.T) > 1;
  },
  key: (p) => `${p.d}:${p.T}`,
  prompt: simpTeethPrompt,
  work: simpTeethWork,
  build: simpTeethBuild,
});
