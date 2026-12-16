/* Pl. 14 · Solving proportions: w3.prop.trip (a known rate scaled to a new amount: fuel for a
 * trip, filament for a batch) and w3.prop.mix (a mixing or gear ratio p:q, one amount known). */
import type { FigureSpec, ParsedAnswer, TML } from '../../../types';
import { attempt, isNum, judge, rule, slip, type Built, type Rng, type Worked } from '../../shared/kit';
import { M, Rules, choiceStep, d, defineChecked, dt, exact, numStep, pickSafe, roundTo, same, table } from './util';

const fracT = (a: string, b: string) => `\\frac{${a}}{${b}}`;

/* ════════════════════════════════════════════════════════════════════════════
 * w3.prop.trip: a for b, so how many for d? x = a·d/b.
 * ════════════════════════════════════════════════════════════════════════════ */

type TripCtx = 'car' | 'truck' | 'kart' | 'drone' | 'printer' | 'robot';

export interface TripParams {
  /** The amount of the asked-for thing in the known pair (4 gallons). */
  a: number;
  /** The other amount in the known pair (120 miles). */
  b: number;
  /** The new amount of b's kind (330 miles). */
  d: number;
}

interface TripProfile {
  /** Unit of a and of the answer, and of b and d. */
  aUnit: string;
  bUnit: string;
  /** Realistic rate a/b. */
  rate: [number, number];
  /** Allowed a, b and d values. */
  ok: (p: TripParams) => boolean;
  say: (A: string, B: string, D: string) => TML;
  unit: string;
}

const isStep = (x: number, s: number) => same(x / s, Math.round(x / s));

const TRIP: Record<TripCtx, TripProfile> = {
  // 24 to 40 mpg: gallons per mile 1/40 to 1/24.
  car: {
    aUnit: 'gallons', bUnit: 'miles', rate: [1 / 40, 1 / 24], unit: 'gallons',
    ok: (p) => isStep(p.a, 0.5) && p.a >= 2 && p.a <= 8 && isStep(p.b, 1) && isStep(p.d, 5) && p.d >= 100 && p.d <= 600,
    say: (A, B, D) => `Your car used ${A} gallons of gas to go ${B} miles. At the same rate, how many gallons will a ${D} mile trip take?`,
  },
  truck: {
    aUnit: 'gallons', bUnit: 'miles', rate: [1 / 24, 1 / 14], unit: 'gallons',
    ok: (p) => isStep(p.a, 0.5) && p.a >= 3 && p.a <= 12 && isStep(p.b, 1) && isStep(p.d, 5) && p.d >= 100 && p.d <= 500,
    say: (A, B, D) => `Your pickup used ${A} gallons of gas on a ${B} mile run. At the same rate, how many gallons does a ${D} mile trip need?`,
  },
  // A 4-stroke rental or club kart burns roughly 0.02 to 0.04 gallons a lap.
  kart: {
    aUnit: 'gallons', bUnit: 'laps', rate: [0.02, 0.04], unit: 'gallons',
    ok: (p) => isStep(p.a, 0.05) && p.a >= 0.3 && p.a <= 1 && isStep(p.b, 1) && p.b >= 10 && p.b <= 40 && isStep(p.d, 1) && p.d >= 10 && p.d <= 60,
    say: (A, B, D) => `In practice, your kart burned ${A} gallons of fuel in ${B} laps. How many gallons should you plan for a ${D} lap race?`,
  },
  // Camera drones fly about 20 to 34 minutes on a full battery.
  drone: {
    aUnit: 'minutes', bUnit: 'percent', rate: [0.2, 0.34], unit: 'minutes',
    ok: (p) => [10, 15, 20, 25, 30, 40].includes(p.b) && [50, 60, 70, 75, 80, 90].includes(p.d) && isStep(p.a, 0.5),
    say: (A, B, D) => `In ${A} minutes of flying, your drone used ${B}% of its battery. At that rate, how many minutes can it fly on ${D}% of the battery?`,
  },
  // Small printed brackets: about 5 to 40 g each.
  printer: {
    aUnit: 'grams', bUnit: 'brackets', rate: [5, 40], unit: 'g',
    ok: (p) => isStep(p.a, 1) && p.b >= 2 && p.b <= 6 && isStep(p.b, 1) && p.d >= 5 && p.d <= 24 && isStep(p.d, 1),
    say: (A, B, D) => `Printing ${B} brackets used ${A} g of filament. How many grams will ${D} of the same bracket use?`,
  },
  // A small wheeled robot: about 20 to 80 cm/s.
  robot: {
    aUnit: 'centimeters', bUnit: 'seconds', rate: [20, 80], unit: 'cm',
    ok: (p) => isStep(p.a, 1) && p.b >= 2 && p.b <= 8 && isStep(p.b, 1) && p.d >= 3 && p.d <= 20 && isStep(p.d, 1),
    say: (A, B, D) => `Your robot drove ${A} cm in ${B} seconds. At the same speed, how far will it go in ${D} seconds?`,
  },
};

const tripX = (p: TripParams) => (p.a * p.d) / p.b;

function tripFits(p: TripParams, ctx: TripCtx): boolean {
  const P = TRIP[ctx];
  const r = p.a / p.b;
  const x = tripX(p);
  return P.ok(p) && r >= P.rate[0] - 1e-9 && r <= P.rate[1] + 1e-9 && !same(p.b, p.d) && same(x * 100, Math.round(x * 100)) && !same(x, p.a);
}

function tripPrompt(p: TripParams, ctx: TripCtx): TML {
  return TRIP[ctx].say(d(p.a), d(p.b), d(p.d));
}

function tripWork(p: TripParams, ctx: TripCtx): Worked {
  const P = TRIP[ctx];
  const x = tripX(p);
  return {
    lines: [
      `Put ${P.aUnit} over ${P.bUnit} on both sides: ${M(`${fracT(dt(p.a), dt(p.b))} = ${fracT('x', dt(p.d))}`)}.`,
      `Cross multiply: ${M(`${dt(p.b)}x = ${dt(p.a)} \\times ${dt(p.d)} = ${dt(p.a * p.d)}`)}.`,
      `Divide both sides by ${d(p.b)}: ${M(`x = ${dt(x)}`)}.`,
    ],
    answer: `${d(x)} ${P.unit}`,
    check: `Sense check: ${d(p.d)} is ${p.d > p.b ? 'more' : 'less'} than ${d(p.b)}, so the answer should be ${p.d > p.b ? 'more' : 'less'} than ${d(p.a)}. It is.`,
  };
}

function tripBuild(p: TripParams, ctx: TripCtx): Built {
  const P = TRIP[ctx];
  const x = tripX(p);
  const answer = exact(x, P.unit);
  const A = dt(p.a);
  const B = dt(p.b);
  const D = dt(p.d);
  const setupSay = `Check the tops. One side has ${P.aUnit} on top and the other has ${P.bUnit} on top, so the two sides say different things. Put ${P.aUnit} over ${P.bUnit} on both sides.`;
  const R = new Rules(x)
    .at('proportion-setup', (p.b * p.d) / p.a, isNum((p.b * p.d) / p.a), `That came out way too big: ${P.aUnit} and ${P.bUnit} got swapped on one side of the proportion. Write ${P.aUnit} over ${P.bUnit} on both sides, then cross multiply.`)
    .at('proportion-setup', (p.a * p.b) / p.d, isNum((p.a * p.b) / p.d), `${p.d > p.b ? 'More' : 'Fewer'} ${P.bUnit} should take ${p.d > p.b ? 'more' : 'less'}, but your answer went the other way. One side of the proportion is upside down: put ${P.aUnit} over ${P.bUnit} on both sides.`)
    .at('added-instead', p.a + p.d - p.b, isNum(p.a + p.d - p.b), `You added the difference, ${d(Math.abs(p.d - p.b))}, as if both amounts grow by the same number. Rates grow by multiplying: the same ${P.aUnit} for every one of the ${P.bUnit}. Set up the proportion and cross multiply.`)
    .at('numerator-only', p.a * p.d, isNum(p.a * p.d), `That's ${M(`${A} \\times ${D}`)}, the cross product. One more step: divide both sides by ${d(p.b)} to get x on its own.`);
  R.add(rule('arithmetic', slip(x), `Close. The setup is right, so check the arithmetic: ${M(`${A} \\times ${D} \\div ${B}`)}.`));
  const figure: FigureSpec = table([P.aUnit, P.bUnit], [[d(p.a), d(p.b)], ['?', d(p.d)]]);
  const [sa, sb, sc] = pickSafe([[2, 14, 5, 35], [3, 12, 5, 20], [4, 18, 6, 27]], x);
  return {
    figure,
    figureCaption: `${d(p.a)} ${P.aUnit} for ${d(p.b)} ${P.bUnit}; how many for ${d(p.d)}?`,
    answer,
    steps: [
      choiceStep('setup', `Call the answer x. Which proportion matches the problem?`, [
        { text: M(`${fracT(A, B)} = ${fracT('x', D)}`), right: true },
        { text: M(`${fracT(A, B)} = ${fracT(D, 'x')}`), tag: 'proportion-setup', say: setupSay },
        { text: M(`${fracT(B, A)} = ${fracT('x', D)}`), tag: 'proportion-setup', say: setupSay },
      ], `Both sides are ${P.aUnit} over ${P.bUnit}: the known trip on the left, the new one on the right. A proportion says the two rates are the same.`, `${ctx}|${p.a}|${p.b}|${p.d}`),
      numStep('cross', `Cross multiply: ${M(`${B}x = ${A} \\times ${D}`)}. What is ${M(`${A} \\times ${D}`)}?`, p.a * p.d, '',
        `Multiplying both sides by ${d(p.b)} and by ${d(p.d)} clears the fractions. What's left is each top times the other bottom.`),
      numStep('divide', `Now ${M(`${B}x = ${dt(p.a * p.d)}`)}. Divide both sides by ${d(p.b)}. What is x?`, x, P.unit,
        `Dividing both sides by ${d(p.b)} undoes the multiplying and leaves x on its own: ${M(`${dt(p.a * p.d)} \\div ${B} = ${dt(x)}`)}.`, R.list),
    ],
    bigIdea: {
      text: `A proportion says two rates are equal. If ${sa} servos cost ${sb} dollars, then ${sc} servos cost x dollars where ${M(`${fracT(String(sa), String(sb))} = ${fracT(String(sc), 'x')}`)}. The key is to keep the same unit on top on both sides.`,
      figure: table(['servos', 'dollars'], [[String(sa), String(sb)], [String(sc), '?']]),
    },
    firstStep: `Write the rate you know as a fraction, ${P.aUnit} over ${P.bUnit}, and set it equal to x over ${d(p.d)}.`,
    diagnose: (q: ParsedAnswer) => judge(q, answer, {
      right: `Right: ${M(`${fracT(A, B)} = ${fracT('x', D)}`)} gives ${M(`x = ${dt(x)}`)}, so ${d(x)} ${P.unit}.`,
      rules: R.list,
      otherwise: `Not quite. Put ${P.aUnit} over ${P.bUnit} on both sides, cross multiply, then divide.`,
    }),
  };
}

function randomTrip(rng: Rng, ctx: TripCtx, like?: TripParams): TripParams {
  return attempt(120, () => {
    let p: TripParams;
    switch (ctx) {
      case 'car': case 'truck': {
        const mpg = ctx === 'car' ? rng.int(24, 40) : rng.int(14, 24);
        const a = rng.int(ctx === 'car' ? 4 : 6, ctx === 'car' ? 16 : 24) / 2;
        const x = rng.int(ctx === 'car' ? 6 : 8, ctx === 'car' ? 30 : 32) / 2;
        p = { a, b: a * mpg, d: x * mpg };
        break;
      }
      case 'kart': {
        const b = rng.int(10, 30);
        const perLap = rng.pick([0.02, 0.025, 0.03, 0.035, 0.04]);
        p = { a: roundTo(b * perLap, 4), b, d: rng.int(10, 60) };
        break;
      }
      case 'drone': {
        const full = rng.int(20, 34);
        const b = rng.pick([10, 20, 25, 30, 40]);
        p = { a: roundTo((full * b) / 100, 4), b, d: rng.pick([50, 60, 70, 75, 80, 90]) };
        break;
      }
      case 'printer': {
        const each = rng.int(5, 40);
        const b = rng.int(2, 6);
        p = { a: each * b, b, d: rng.int(5, 24) };
        break;
      }
      case 'robot': {
        const speed = rng.int(4, 16) * 5;
        const b = rng.int(2, 8);
        p = { a: speed * b, b, d: rng.int(3, 20) };
        break;
      }
    }
    if (like && same(tripX(p), tripX(like))) return null;
    return tripFits(p, ctx) ? p : null;
  }, { a: 4, b: 120, d: 330 });
}

export const propTrip = defineChecked<TripParams, TripCtx>({
  id: 'w3.prop.trip',
  skillId: 'w3.proportions',
  contexts: ['car', 'truck', 'kart', 'drone', 'printer', 'robot'],
  targets: ['proportion-setup', 'added-instead', 'numerator-only', 'arithmetic'],
  curated: [
    { context: 'car', params: { a: 4, b: 120, d: 330 } },
    { context: 'printer', params: { a: 36, b: 3, d: 10 } },
    { context: 'robot', params: { a: 150, b: 3, d: 8 } },
    { context: 'truck', params: { a: 5, b: 90, d: 270 } },
    { context: 'kart', params: { a: 0.5, b: 20, d: 30 } },
    { context: 'drone', params: { a: 6, b: 25, d: 80 } },
    { context: 'car', params: { a: 3.5, b: 112, d: 400 } },
    { context: 'printer', params: { a: 51, b: 6, d: 14 } },
    { context: 'kart', params: { a: 0.75, b: 25, d: 18 } },
    { context: 'drone', params: { a: 5.5, b: 20, d: 70 } },
  ],
  random: (rng, ctx, like) => randomTrip(rng, ctx, like),
  fits: tripFits,
  key: (p) => `${p.a}|${p.b}|${p.d}`,
  prompt: tripPrompt,
  work: tripWork,
  build: tripBuild,
});

/* ════════════════════════════════════════════════════════════════════════════
 * w3.prop.mix: first:second = p:q, one amount known.
 * ════════════════════════════════════════════════════════════════════════════ */

type MixCtx = 'kart' | 'shop' | 'car' | 'robot' | 'lego';

export interface MixParams {
  p: number;
  q: number;
  known: number;
  /** 0: the known amount is of the first thing; 1: of the second. */
  given: 0 | 1;
}

interface MixProfile {
  first: string;
  second: string;
  unit: string;
  ratios: Array<[number, number]>;
  /** Realistic known amounts for each side. */
  ok: (p: MixParams) => boolean;
  say: (p: MixParams, K: string) => TML;
}

const turns = (q: number) => (q === 1 ? '1 turn' : `${q} turns`);
const turnsOk = (p: MixParams) => isStep(p.known, 1) && p.known >= 6 && p.known <= 120;

const MIX: Record<MixCtx, MixProfile> = {
  // Two-stroke premix: commonly 32:1, 40:1 or 50:1 gas to oil (fluid ounces; a gallon is 128 oz).
  kart: {
    first: 'gas', second: 'oil', unit: 'oz', ratios: [[32, 1], [40, 1], [50, 1]],
    ok: (p) => (p.given === 0 ? p.known >= 64 && p.known <= 640 : p.known >= 2 && p.known <= 16 && isStep(p.known, 0.5)),
    say: (p, K) => (p.given === 0
      ? `Your kart's two-stroke engine runs on a ${p.p}:1 mix of gas to oil. How many ounces of oil go with ${K} ounces of gas?`
      : `Your kart's two-stroke engine runs on a ${p.p}:1 mix of gas to oil. You have ${K} ounces of two-stroke oil. How many ounces of gas does it mix with?`),
  },
  // Shop epoxies: 1:1, 2:1, 4:1 and 5:1 resin to hardener by volume are all common.
  shop: {
    first: 'resin', second: 'hardener', unit: 'mL', ratios: [[2, 1], [4, 1], [5, 1], [3, 1]],
    ok: (p) => isStep(p.known, 1) && (p.given === 0 ? p.known >= 10 && p.known <= 200 : p.known >= 3 && p.known <= 60),
    say: (p, K) => (p.given === 0
      ? `This epoxy mixes ${p.p} parts resin to ${p.q} part hardener by volume. You pour ${K} mL of resin. How many mL of hardener do you need?`
      : `This epoxy mixes ${p.p} parts resin to ${p.q} part hardener by volume. You have ${K} mL of hardener left. How many mL of resin go with it?`),
  },
  // Two-part automotive clear coat: 2:1 and 4:1 clear to hardener are typical.
  car: {
    first: 'clear', second: 'hardener', unit: 'oz', ratios: [[2, 1], [4, 1]],
    ok: (p) => isStep(p.known, 1) && (p.given === 0 ? p.known >= 4 && p.known <= 32 : p.known >= 2 && p.known <= 12),
    say: (p, K) => (p.given === 0
      ? `Your two-part clear coat mixes ${p.p}:${p.q}, clear to hardener. How many ounces of hardener go with ${K} ounces of clear?`
      : `Your two-part clear coat mixes ${p.p}:${p.q}, clear to hardener. You have ${K} ounces of hardener. How many ounces of clear go with it?`),
  },
  robot: {
    first: 'motor', second: 'wheel', unit: 'turns', ratios: [[5, 3], [9, 4], [7, 2], [5, 2], [3, 1], [4, 3]],
    ok: turnsOk,
    say: (p, K) => (p.given === 0
      ? `In your robot's gearbox, the motor turns ${p.p} times for every ${turns(p.q)} of the wheel. How many times does the wheel turn while the motor turns ${K} times?`
      : `In your robot's gearbox, the motor turns ${p.p} times for every ${turns(p.q)} of the wheel. How many times does the motor turn while the wheel turns ${K} times?`),
  },
  // LEGO gears 24T driving 40T: the crank turns 5 times for every 3 of the output.
  lego: {
    first: 'crank', second: 'output shaft', unit: 'turns', ratios: [[5, 3], [3, 1], [5, 1], [3, 2], [5, 2]],
    ok: turnsOk,
    say: (p, K) => (p.given === 0
      ? `On your LEGO gearbox, the crank turns ${p.p} times for every ${turns(p.q)} of the output shaft. How many times does the output shaft turn while you crank ${K} times?`
      : `On your LEGO gearbox, the crank turns ${p.p} times for every ${turns(p.q)} of the output shaft. How many cranks make the output shaft turn ${K} times?`),
  },
};

const mixX = (p: MixParams) => (p.given === 0 ? (p.known * p.q) / p.p : (p.known * p.p) / p.q);

function mixFits(p: MixParams, ctx: MixCtx): boolean {
  const P = MIX[ctx];
  const x = mixX(p);
  return P.ratios.some(([a, b]) => a === p.p && b === p.q) && P.ok(p) && same(x * 100, Math.round(x * 100)) && x > 0;
}

function mixPrompt(p: MixParams, ctx: MixCtx): TML {
  return MIX[ctx].say(p, d(p.known));
}

/** The right proportion, first over second on both sides. */
function mixRight(p: MixParams): [string, string] {
  return p.given === 0 ? [dt(p.known), 'x'] : ['x', dt(p.known)];
}

function mixWork(p: MixParams, ctx: MixCtx): Worked {
  const P = MIX[ctx];
  const x = mixX(p);
  const [t, b] = mixRight(p);
  const other = p.given === 0 ? p.q : p.p;
  const by = p.given === 0 ? p.p : p.q;
  return {
    lines: [
      `Put ${P.first} over ${P.second} on both sides: ${M(`${fracT(dt(p.p), dt(p.q))} = ${fracT(t, b)}`)}.`,
      `Cross multiply: ${M(`${dt(by)}x = ${dt(other)} \\times ${dt(p.known)} = ${dt(other * p.known)}`)}.`,
      `Divide by ${d(by)}: ${M(`x = ${dt(x)}`)}.`,
    ],
    answer: `${d(x)} ${P.unit}`,
    check: `Sense check: ${M(`${dt(p.given === 0 ? p.known : x)} : ${dt(p.given === 0 ? x : p.known)}`)} is the same ratio as ${p.p}:${p.q}.`,
  };
}

function mixBuild(p: MixParams, ctx: MixCtx): Built {
  const P = MIX[ctx];
  const x = mixX(p);
  const answer = exact(x, P.unit);
  const [t, b] = mixRight(p);
  const K = dt(p.known);
  const by = p.given === 0 ? p.p : p.q;
  const other = p.given === 0 ? p.q : p.p;
  const flipped = p.given === 0 ? (p.known * p.p) / p.q : (p.known * p.q) / p.p;
  const setupSay = `The ratio ${p.p}:${p.q} is ${P.first} to ${P.second}, so ${P.first} goes on top. On the other side, ${P.first} has to go on top too. Line up the units.`;
  const R = new Rules(x)
    .at('proportion-setup', flipped, isNum(flipped), `The ratio got used upside down. ${cap(P.first)} to ${P.second} is ${p.p}:${p.q}, so there's ${p.p > p.q ? 'more' : 'less'} ${P.first} than ${P.second}. Your answer has it the other way. Write ${P.first} over ${P.second} on both sides.`)
    .at('added-instead', p.given === 0 ? p.known - (p.p - p.q) : p.known + (p.p - p.q), isNum(p.given === 0 ? p.known - (p.p - p.q) : p.known + (p.p - p.q)), `You kept the same difference, ${p.p - p.q}, between the two amounts. A ratio stays the same by multiplying, not by adding. Set up the proportion and cross multiply.`);
  if (other !== 1) R.at('numerator-only', other * p.known, isNum(other * p.known), `That's the cross product, ${M(`${dt(other)} \\times ${K}`)}. Now divide both sides by ${d(by)} to get x on its own.`);
  R.add(rule('arithmetic', slip(x), `Close. The setup is right, so check the arithmetic.`));
  const figure: FigureSpec = { kind: 'ratio-bars', a: p.p, b: p.q, labelA: `${P.first}: ${p.p} ${p.p === 1 ? 'part' : 'parts'}`, labelB: `${P.second}: ${p.q} ${p.q === 1 ? 'part' : 'parts'}` };
  const [ra, rb, rc, rd, re, rf] = pickSafe([[3, 2, 6, 4, 30, 20], [4, 3, 8, 6, 40, 30], [3, 2, 9, 6, 30, 20], [5, 2, 10, 4, 50, 20]], x);
  const steps = [
    choiceStep('setup', `Call the missing amount x. Which proportion matches?`, [
      { text: M(`${fracT(dt(p.p), dt(p.q))} = ${fracT(t, b)}`), right: true },
      { text: M(`${fracT(dt(p.p), dt(p.q))} = ${fracT(b, t)}`), tag: 'proportion-setup', say: setupSay },
      { text: M(`${fracT(dt(p.q), dt(p.p))} = ${fracT(t, b)}`), tag: 'proportion-setup', say: setupSay },
    ], `The ratio says ${P.first} to ${P.second}, so both sides are ${P.first} over ${P.second}.`, `${ctx}|${p.p}|${p.q}|${p.known}|${p.given}`),
  ];
  if (by === 1) {
    steps.push(numStep('cross', `Cross multiply: ${M(`x = ${dt(other)} \\times ${K}`)}. What is x?`, x, P.unit,
      `Each top times the other bottom: x times 1 is just x, so there's nothing left to divide.`, R.list));
  } else {
    if (other !== 1) {
      steps.push(numStep('cross', `Cross multiply: ${M(`${dt(by)}x = ${dt(other)} \\times ${K}`)}. What is ${M(`${dt(other)} \\times ${K}`)}?`, other * p.known, '',
        `Each top times the other bottom. That clears both fractions at once.`));
    }
    steps.push(numStep('divide', other !== 1
      ? `Now divide both sides by ${d(by)}. What is x?`
      : `Cross multiply: ${M(`${dt(by)}x = ${K}`)}. Divide both sides by ${d(by)}. What is x?`, x, P.unit,
    `Dividing by ${d(by)} leaves x on its own: ${M(`x = ${dt(other * p.known)} \\div ${dt(by)} = ${dt(x)}`)}.`, R.list));
  }
  return {
    figure,
    figureCaption: `${p.p} parts ${P.first} to ${p.q} ${p.q === 1 ? 'part' : 'parts'} ${P.second}`,
    answer,
    steps,
    bigIdea: {
      text: `A ratio like ${ra}:${rb} keeps its shape when you scale it: multiply both parts by the same number. ${rc}:${rd} and ${re}:${rf} are the same mix as ${ra}:${rb}. So write the ratio as a fraction, set it equal to the amounts you have, with x for the missing one, and the same thing on top on both sides.`,
      figure: { kind: 'ratio-bars', a: ra, b: rb, labelA: `A: ${ra} parts`, labelB: `B: ${rb} parts` },
    },
    firstStep: `Write the ratio as ${P.first} over ${P.second}, ${M(fracT(dt(p.p), dt(p.q)))}, and set it equal to the amounts you have, ${P.first} over ${P.second}, with x for the missing one.`,
    diagnose: (q: ParsedAnswer) => judge(q, answer, {
      right: `Right: ${M(`${fracT(dt(p.p), dt(p.q))} = ${fracT(t, b)}`)} gives ${M(`x = ${dt(x)}`)}.`,
      rules: R.list,
      otherwise: `Not quite. Write ${P.first} over ${P.second} on both sides, cross multiply, then divide.`,
    }),
  };
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function randomMix(rng: Rng, ctx: MixCtx, like?: MixParams): MixParams {
  const P = MIX[ctx];
  return attempt(120, () => {
    const [pp, qq] = rng.pick(P.ratios);
    const given: 0 | 1 = like ? like.given : rng.chance(0.5) ? 0 : 1;
    const k = rng.int(1, 40);
    let known: number;
    if (ctx === 'kart') known = given === 0 ? pp * rng.pick([2, 2.5, 3, 4, 5, 6, 8, 10]) : rng.int(4, 24) / 2;
    else known = given === 0 ? pp * k : qq * k;
    const p: MixParams = { p: pp, q: qq, known: roundTo(known, 4), given };
    return mixFits(p, ctx) ? p : null;
  }, { p: 5, q: 1, known: 45, given: 0 });
}

export const propMix = defineChecked<MixParams, MixCtx>({
  id: 'w3.prop.mix',
  skillId: 'w3.proportions',
  contexts: ['kart', 'shop', 'car', 'robot', 'lego'],
  targets: ['proportion-setup', 'added-instead', 'numerator-only', 'arithmetic'],
  curated: [
    { context: 'shop', params: { p: 5, q: 1, known: 45, given: 0 } },
    { context: 'kart', params: { p: 32, q: 1, known: 128, given: 0 } },
    { context: 'car', params: { p: 4, q: 1, known: 3, given: 1 } },
    { context: 'robot', params: { p: 5, q: 3, known: 40, given: 0 } },
    { context: 'kart', params: { p: 40, q: 1, known: 4, given: 1 } },
    { context: 'lego', params: { p: 3, q: 2, known: 18, given: 1 } },
    { context: 'shop', params: { p: 2, q: 1, known: 24, given: 1 } },
    { context: 'robot', params: { p: 9, q: 4, known: 36, given: 1 } },
    { context: 'kart', params: { p: 50, q: 1, known: 320, given: 0 } },
    { context: 'lego', params: { p: 5, q: 2, known: 35, given: 0 } },
  ],
  random: (rng, ctx, like) => randomMix(rng, ctx, like),
  fits: mixFits,
  key: (p) => `${p.p}:${p.q}|${p.known}|${p.given}`,
  prompt: mixPrompt,
  work: mixWork,
  build: mixBuild,
});
