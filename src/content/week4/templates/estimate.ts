/* Pl. 24 · Estimating and sense checks: w4.estimate.round (round each number to one significant
 * figure, then work it out) and w4.estimate.sense (which converted value is the sensible one?). */
import type { ParsedAnswer, TML } from '../../../types';
import { attempt, judge, rule, slip, step, type Built, type Rng, type Worked } from '../../shared/kit';
import { M, Rules, d, defineChecked, dt, exact, isClean, pickSafe, roundTo, same, sig1, typed, within } from './util';
import { MPH_FTS } from './rate';
import { U, fac, metricFac, powFac, senseTemplate, type Idea, type Item } from './conv';

/* ════════════════════════════════════════════════════════════════════════════
 * w4.estimate.round: round to one significant figure, then multiply or divide.
 * ════════════════════════════════════════════════════════════════════════════ */

type RoundCtx = 'car' | 'kart' | 'printer' | 'engine' | 'drone' | 'truck' | 'shop' | 'robot';

export interface RoundParams {
  a: number;
  b: number;
}

interface EstItem {
  scene: (a: string, b: string) => TML;
  /** What to estimate: "how far you go, in miles". */
  q: string;
  div?: boolean;
  as: number[];
  bs: number[];
  unit: string;
  aName: string;
  bName: string;
}

const EST: Record<RoundCtx, EstItem> = {
  car: { scene: (a, b) => `On a road trip you drive for ${a} hours at an average of ${b} mph.`, q: 'how far you go, in miles', as: [4.8, 3.2, 6.7, 2.9, 5.3], bs: [62, 58, 67, 71, 48], unit: 'mi', aName: 'hours', bName: 'speed' },
  kart: { scene: (a, b) => `A lap of your local kart track is ${a} mi, and you run ${b} laps.`, q: 'the total distance, in miles', as: [0.38, 0.62, 0.43, 0.71], bs: [23, 18, 27, 32], unit: 'mi', aName: 'lap length', bName: 'laps' },
  printer: { scene: (a, b) => `A print uses ${a} m of filament that weighs ${b} g per meter.`, q: 'the weight of plastic, in grams', as: [18.6, 23.4, 41.5, 7.8, 12.3], bs: [2.98, 2.48], unit: 'g', aName: 'meters', bName: 'grams per meter' },
  engine: { scene: (a, b) => `Your engine idles at ${a} RPM for ${b} minutes while it warms up.`, q: 'how many revolutions the crankshaft makes', as: [780, 820, 740, 860], bs: [6.2, 4.8, 7.3, 3.9], unit: 'revolutions', aName: 'RPM', bName: 'minutes' },
  drone: { scene: (a, b) => `Your drone flies at ${a} m/s for ${b} seconds.`, q: 'how far it goes, in meters', as: [14.6, 8.3, 11.8, 6.7], bs: [52, 38, 47, 63], unit: 'm', aName: 'speed', bName: 'seconds' },
  truck: { scene: (a, b) => `Your pickup gets ${a} mpg, and its tank holds ${b} gallons.`, q: 'the range on a full tank, in miles', as: [18.4, 16.2, 21.5, 14.7], bs: [23.7, 26, 19.5, 34], unit: 'mi', aName: 'fuel economy', bName: 'tank size' },
  shop: { scene: (a, b) => `You're cutting a ${a} in steel rod into pieces ${b} in long.`, q: 'how many pieces you get', div: true, as: [238, 187, 312, 412, 146], bs: [7.9, 4.1, 5.2, 7.8, 4.9], unit: 'pieces', aName: 'rod length', bName: 'piece length' },
  robot: { scene: (a, b) => `Your robot's battery holds ${a} mAh, and its motors draw about ${b} mA.`, q: 'how many hours it can run', div: true, as: [4850, 2950, 5200, 1850], bs: [980, 1150, 520, 2100, 410], unit: 'h', aName: 'capacity', bName: 'current' },
};

const opOf = (it: EstItem) => (it.div ? (x: number, y: number) => x / y : (x: number, y: number) => x * y);
const estOf = (it: EstItem, p: RoundParams): number => roundTo(opOf(it)(sig1(p.a), sig1(p.b)), 6);
const exactOf = (it: EstItem, p: RoundParams): number => opOf(it)(p.a, p.b);
const opTex = (it: EstItem) => (it.div ? '\\div' : '\\times');
const verb = (it: EstItem) => (it.div ? 'divide' : 'multiply');

function roundFits(p: RoundParams, ctx: RoundCtx): boolean {
  const it = EST[ctx];
  if (!it || !it.as.some((x) => same(x, p.a)) || !it.bs.some((x) => same(x, p.b))) return false;
  const ra = sig1(p.a);
  const rb = sig1(p.b);
  const e = estOf(it, p);
  return !same(ra, p.a) && !same(rb, p.b) && isClean(e) && ![p.a, p.b, ra, rb].some((x) => same(x, e)) && !same(e, exactOf(it, p));
}

function roundPrompt(p: RoundParams, ctx: RoundCtx): TML {
  const it = EST[ctx];
  return `${it.scene(d(p.a), d(p.b))} Estimate ${it.q}: round each number to one significant figure (its first nonzero digit), then ${verb(it)}.`;
}

function roundWork(p: RoundParams, ctx: RoundCtx): Worked {
  const it = EST[ctx];
  const ra = sig1(p.a);
  const rb = sig1(p.b);
  const e = estOf(it, p);
  const ex = exactOf(it, p);
  return {
    lines: [
      `Round each number to its first nonzero digit: ${d(p.a)} becomes ${d(ra)}, and ${d(p.b)} becomes ${d(rb)}.`,
      `Now ${verb(it)}: ${M(`${dt(ra)} ${opTex(it)} ${dt(rb)} = ${dt(e)}`)}.`,
    ],
    answer: `about ${d(e)} ${it.unit}`,
    check: `Sense check: the exact value is ${M(`${dt(p.a)} ${opTex(it)} ${dt(p.b)} \\approx ${dt(roundTo(ex, 1))}`)}, the same size as the estimate.`,
  };
}

const ROUND_IDEAS: Idea[] = [
  {
    text: `To estimate, round each number to one significant figure (its first nonzero digit) and work with those: 47 and 0.31 become 50 and 0.3. The result won't be exact, but it tells you the size of the right answer, which catches a slipped decimal point or an upside-down factor.`,
    figure: { kind: 'table', head: ['given', 'rounded'], rows: [['47', '50'], ['0.31', '0.3']] },
  },
  {
    text: `Rounding to one significant figure keeps only the first nonzero digit: 2,860 becomes 3,000 and 0.068 becomes 0.07. Then the arithmetic is simple enough to do in your head.`,
    figure: { kind: 'table', head: ['given', 'rounded'], rows: [['2,860', '3,000'], ['0.068', '0.07']] },
  },
];

function roundStepFor(id: string, x: number, name: string): ReturnType<typeof step> {
  const r = sig1(x);
  const lower = Math.trunc(x / 10 ** Math.floor(Math.log10(x))) * 10 ** Math.floor(Math.log10(x));
  const R = new Rules(r);
  if (!same(lower, r)) R.at('arithmetic', roundTo(lower, 6), typed(roundTo(lower, 6)), `That rounds down, but look at the second digit: 5 or more rounds the first digit up.`);
  R.at('decimal-place', r * 10, typed(r * 10), `Right digit, wrong size: the rounded number should be close to ${d(x)}. Check the place value.`);
  R.at('decimal-place', r / 10, typed(r / 10), `Right digit, wrong size: the rounded number should be close to ${d(x)}. Check the place value.`);
  return step(id, `Round the ${name}, ${d(x)}, to one significant figure.`, { kind: 'number', value: r }, `The first nonzero digit of ${d(x)} sets the place. Look at the digit after it to round up or down.`, R.list);
}

function roundBuild(p: RoundParams, ctx: RoundCtx): Built {
  const it = EST[ctx];
  const ra = sig1(p.a);
  const rb = sig1(p.b);
  const e = estOf(it, p);
  const ex = exactOf(it, p);
  const op = opOf(it);
  const answer = exact(e, it.unit);
  const R = new Rules(e)
    .at('unknown', ex, within(ex, Math.max(0.02 * ex, 0.05)), `That's the exact value, or very close to it. This one asks for the quick estimate: round each number first, then ${verb(it)}.`, true)
    .at('unknown', op(ra, p.b), typed(op(ra, p.b), 1), `You rounded the ${it.aName} but not the ${it.bName}. Round both numbers first, then ${verb(it)}.`)
    .at('unknown', op(p.a, rb), typed(op(p.a, rb), 1), `You rounded the ${it.bName} but not the ${it.aName}. Round both numbers first, then ${verb(it)}.`)
    .at('decimal-place', e * 10, typed(e * 10), `The digits are right, but the decimal point is one place off. Check the size of each rounded number before you ${verb(it)}.`)
    .at('decimal-place', e / 10, typed(e / 10), `The digits are right, but the decimal point is one place off. Check the size of each rounded number before you ${verb(it)}.`);
  if (it.div) R.at('unknown', rb / ra, typed(rb / ra), `That's the ${it.bName} divided by the ${it.aName}, upside down. Divide the ${it.aName} by the ${it.bName}.`);
  R.add(rule('arithmetic', slip(e), `Close. Check the rounding of each number, then the ${it.div ? 'division' : 'multiplication'}.`));
  return {
    figure: { kind: 'table', head: ['number', 'given', 'rounded'], rows: [[it.aName, d(p.a), '?'], [it.bName, d(p.b), '?']] },
    figureCaption: `Round each number first, then ${verb(it)}`,
    answer,
    steps: [
      roundStepFor('round-a', p.a, it.aName),
      roundStepFor('round-b', p.b, it.bName),
      step('estimate', `Now ${verb(it)} the rounded numbers. What's your estimate?`, answer, `${M(`${dt(ra)} ${opTex(it)} ${dt(rb)}`)}. Easy numbers make easy arithmetic.`, R.list),
    ],
    bigIdea: pickSafe(ROUND_IDEAS, e),
    firstStep: `Round ${d(p.a)} to its first nonzero digit.`,
    diagnose: (q: ParsedAnswer) => judge(q, answer, {
      right: `Right: ${M(`${dt(ra)} ${opTex(it)} ${dt(rb)} = ${dt(e)}`)}, so about ${d(e)} ${it.unit}.`,
      rules: R.list,
      otherwise: `Not quite. Round each number to its first nonzero digit, then ${verb(it)} the rounded numbers.`,
    }),
  };
}

function randomRound(rng: Rng, ctx: RoundCtx, like?: RoundParams): RoundParams {
  const it = EST[ctx];
  return attempt(80, () => {
    const p = { a: rng.pick(it.as), b: rng.pick(it.bs) };
    if (like && same(p.a, like.a) && same(p.b, like.b)) return null;
    return roundFits(p, ctx) ? p : null;
  }, { a: it.as[0], b: it.bs[0] });
}

export const estimateRound = defineChecked<RoundParams, RoundCtx>({
  id: 'w4.estimate.round',
  skillId: 'w4.estimation',
  contexts: ['car', 'kart', 'printer', 'engine', 'drone', 'truck', 'shop', 'robot'],
  targets: ['decimal-place', 'arithmetic'],
  curated: [
    { context: 'car', params: { a: 4.8, b: 62 } },
    { context: 'kart', params: { a: 0.38, b: 23 } },
    { context: 'printer', params: { a: 18.6, b: 2.98 } },
    { context: 'engine', params: { a: 780, b: 6.2 } },
    { context: 'drone', params: { a: 8.3, b: 52 } },
    { context: 'truck', params: { a: 18.4, b: 23.7 } },
    { context: 'shop', params: { a: 238, b: 7.9 } },
    { context: 'robot', params: { a: 4850, b: 980 } },
    { context: 'car', params: { a: 6.7, b: 48 } },
    { context: 'kart', params: { a: 0.71, b: 27 } },
  ],
  random: randomRound,
  fits: roundFits,
  key: (p) => `${p.a}|${p.b}`,
  prompt: roundPrompt,
  work: roundWork,
  build: roundBuild,
});

/* ════════════════════════════════════════════════════════════════════════════
 * w4.estimate.sense: which converted value is the sensible one?
 * ════════════════════════════════════════════════════════════════════════════ */

type SenseCtx = 'engine' | 'car' | 'shop' | 'kart' | 'printer' | 'drone' | 'bike' | 'race';

const SENSE: Record<SenseCtx, Item[]> = {
  engine: [{ scene: (v) => `A classic V8 displaces ${v} in³.`, q: '', facts: 'Use 1 L = 61.02 in³.', from: U.in3, to: U.L, chain: [fac(1, U.L, 61.02, U.in3)], values: [350, 302, 427, 400] }],
  car: [{ scene: (v) => `You're cruising at ${v} mph.`, q: '', facts: 'Use 1 mi = 5,280 ft and 1 h = 3,600 s.', from: U.mph, to: U.fts, chain: MPH_FTS, values: [50, 65, 70, 55, 40] }],
  shop: [{ scene: (v) => `A sheet of plywood covers ${v} ft².`, q: '', from: U.ft2, to: U.in2, chain: [powFac(12, U.in, 1, U.ft, 2, U.in2, U.ft2)], values: [32, 18, 24, 16] }],
  kart: [{ scene: (v) => `Your local kart track is ${v} mi around.`, q: '', facts: 'Use 1 mi = 5,280 ft and 1 ft = 12 in.', from: U.mi, to: U.in, chain: [fac(5280, U.ft, 1, U.mi), fac(12, U.in, 1, U.ft)], values: [0.6, 0.75, 0.8, 0.9] }],
  printer: [{ scene: (v) => `A printed part uses ${v} cm³ of plastic.`, q: '', facts: 'Use 1 in = 2.54 cm.', from: U.cm3, to: U.in3, chain: [powFac(1, U.in, 2.54, U.cm, 3, U.in3, U.cm3)], values: [45, 60, 150, 90] }],
  drone: [{ scene: (v) => `Your drone is ${v} m up.`, q: '', facts: 'Use 1 m = 100 cm, 1 in = 2.54 cm and 1 ft = 12 in.', from: U.m, to: U.ft, chain: [metricFac(U.m, U.cm), fac(1, U.in, 2.54, U.cm), fac(1, U.ft, 12, U.in)], values: [120, 90, 75, 100] }],
  bike: [{ scene: (v) => `You're riding at ${v} km/h.`, q: '', facts: 'Use 1 mi = 1.609 km.', from: U.kmh, to: U.mph, chain: [fac(1, U.mi, 1.609, U.km, U.mph)], values: [40, 32, 48, 36] }],
  race: [{ scene: (v) => `A race car is doing ${v} mph.`, q: '', facts: 'Use 1 mi = 1.609 km.', from: U.mph, to: U.kmh, chain: [fac(1.609, U.km, 1, U.mi, U.kmh)], values: [200, 180, 220, 160] }],
};

const SENSE_IDEAS: Idea[] = [
  {
    text: `Before you calculate, estimate. First decide which way the number should move: a smaller unit means a bigger number. Then round each factor to an easy number and work it in your head. An answer that's 10 or 1,000 times off stands out at once.`,
    figure: { kind: 'table', head: ['handy fact', 'about'], rows: [['1 mph', '1.5 ft/s'], ['1 L', '60 in³'], ['1 in', '2.5 cm'], ['1 mi', '1.6 km']] },
  },
  {
    text: `Estimate first: decide whether the number should get bigger or smaller, then round each factor to one easy digit. Only one choice will be the right size.`,
    figure: { kind: 'table', head: ['step', 'question'], rows: [['direction', 'is the new unit smaller or bigger?'], ['size', 'roughly how many times?']] },
  },
];

export const estimateSense = senseTemplate<SenseCtx>({
  id: 'w4.estimate.sense',
  skillId: 'w4.estimation',
  contexts: ['engine', 'car', 'shop', 'kart', 'printer', 'drone', 'bike', 'race'],
  targets: ['conversion-flipped', 'missed-conversion', 'squared-units', 'decimal-place'],
  items: SENSE,
  curated: [
    ['engine', 0, 350], ['car', 0, 50], ['shop', 0, 32], ['kart', 0, 0.6], ['printer', 0, 45],
    ['drone', 0, 120], ['bike', 0, 40], ['race', 0, 200], ['car', 0, 70], ['engine', 0, 427],
  ],
  ideas: SENSE_IDEAS,
});

