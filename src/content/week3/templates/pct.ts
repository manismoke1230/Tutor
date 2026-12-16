/* Pl. 16 · Percents: w3.pct.of (a percent of a whole), w3.pct.whole (the whole from a part and
 * its percent) and w3.pct.what (what percent one number is of another). */
import type { FigureSpec, ParsedAnswer, TML } from '../../../types';
import { attempt, isNum, judge, rule, slip, type Built, type Rng, type Rule, type Worked } from '../../shared/kit';
import { M, Rules, d, defineChecked, dt, exact, numStep, pc, pcT, pickSafe, roundTo, same } from './util';

const isStep = (x: number, s: number) => same(x / s, Math.round(x / s));

/** A worked percent-of example for a hint that never lands on the problem's answer. */
function example(avoid: number[]): { text: TML; fig: FigureSpec } {
  const list: Array<[number, number, number]> = [[25, 80, 20], [40, 35, 14], [30, 90, 27], [75, 16, 12]];
  const [p, w, part] = list.find((e) => !avoid.some((a) => e.some((v) => same(v, a)))) ?? list[0];
  return {
    text: `${p}% of ${w} is ${M(`${dt(p / 100)} \\times ${w} = ${part}`)}`,
    fig: { kind: 'percent-bar', percent: p, wholeLabel: `${w}`, partLabel: `${p}% = ${part}` },
  };
}

/** Rules for writing a percent as a decimal (a guided step). */
function decimalRules(pct: number): Rule[] {
  const out: Rule[] = [rule('percent-as-whole', isNum(pct), `That's still the percent. Percent means per hundred, so ${pc(pct)} is ${pct} hundredths: divide by 100.`)];
  if (!same(pct / 10, pct / 100)) out.push(rule('decimal-place', isNum(pct / 10), `The point is one place off. Dividing by 100 moves it two places to the left, not one.`));
  out.push(rule('decimal-place', isNum(pct / 1000), `The point went one place too far. Dividing by 100 moves it exactly two places to the left.`));
  return out;
}

const decWhy = (pct: number): TML => `Percent means per hundred: ${pc(pct)} is ${M(`${dt(pct)} \\div 100 = ${dt(pct / 100)}`)}. Move the point two places left.`;

/* ════════════════════════════════════════════════════════════════════════════
 * w3.pct.of: pct% of whole.
 * ════════════════════════════════════════════════════════════════════════════ */

type OfCtx = 'car' | 'kart' | 'drone' | 'printer' | 'bike';

export interface OfParams {
  pct: number;
  whole: number;
}

interface OfProfile {
  pcts: number[];
  whole: (w: number) => boolean;
  unit: string;
  partPlaces: number;
  say: (P: string, W: string) => TML;
  whole0: string;
  rest: string;
}

const OF: Record<OfCtx, OfProfile> = {
  // Drivetrain loss: about 10 to 20% between crank and wheels.
  car: {
    pcts: [10, 12, 15, 18, 20], whole: (w) => w >= 150 && w <= 450 && isStep(w, 10), unit: 'hp', partPlaces: 1, whole0: 'crank', rest: 'reaches the wheels',
    say: (P, W) => `Your car's engine makes ${W} hp at the crank. About ${P} of that is lost in the drivetrain before it reaches the wheels. How many horsepower are lost?`,
  },
  // Karts carry about 55 to 60% of their weight on the rear wheels.
  kart: {
    pcts: [55, 56, 57, 58, 60], whole: (w) => w >= 300 && w <= 400 && isStep(w, 5), unit: 'lb', partPlaces: 1, whole0: 'kart and driver', rest: 'sits on the front wheels',
    say: (P, W) => `Your kart weighs ${W} lb with you in the seat, and ${P} of that weight sits on the rear wheels. How many pounds are on the rear wheels?`,
  },
  drone: {
    pcts: [10, 15, 20, 25, 30, 35, 40, 45, 55, 60, 65, 70, 75, 80, 85, 90], whole: (w) => w >= 1500 && w <= 6000 && isStep(w, 100), unit: 'mAh', partPlaces: 0, whole0: 'battery', rest: 'is used up',
    say: (P, W) => `Your drone's battery holds ${W} mAh when full. The app says ${P} is left. How many mAh is that?`,
  },
  printer: {
    pcts: [5, 10, 15, 20, 25, 30, 35, 40, 45, 55, 60, 65, 70, 75, 80, 85, 90, 95], whole: (w) => [250, 500, 750, 1000].includes(w), unit: 'g', partPlaces: 1, whole0: 'spool', rest: 'is used up',
    say: (P, W) => `A ${W} g spool of filament has about ${P} left. How many grams of filament is that?`,
  },
  // E-bike batteries: about 400 to 750 Wh.
  bike: {
    pcts: [10, 15, 20, 25, 30, 35, 40, 45, 55, 60, 65, 70, 75, 80, 85, 90], whole: (w) => [400, 500, 625, 720, 750].includes(w), unit: 'Wh', partPlaces: 1, whole0: 'battery', rest: 'is used up',
    say: (P, W) => `Your e-bike's battery holds ${W} Wh when full. The display shows ${P} left. How many watt-hours are left?`,
  },
};

const ofPart = (p: OfParams) => (p.pct * p.whole) / 100;

function ofFits(p: OfParams, ctx: OfCtx): boolean {
  const P = OF[ctx];
  const part = ofPart(p);
  return P.pcts.includes(p.pct) && P.whole(p.whole) && same(roundTo(part, P.partPlaces), part);
}

function ofPrompt(p: OfParams, ctx: OfCtx): TML {
  return OF[ctx].say(pc(p.pct), d(p.whole));
}

function ofWork(p: OfParams, ctx: OfCtx): Worked {
  const P = OF[ctx];
  const part = ofPart(p);
  return {
    lines: [
      `Write ${pc(p.pct)} as a decimal: ${M(`${pcT(p.pct)} = ${dt(p.pct / 100)}`)}.`,
      `Multiply by the whole: ${M(`${dt(p.pct / 100)} \\times ${dt(p.whole)} = ${dt(part)}`)}.`,
    ],
    answer: `${d(part)} ${P.unit}`,
    check: `Sense check: 10% of ${d(p.whole)} is ${d(p.whole / 10)}, so ${pc(p.pct)} should be about ${d(p.pct / 10)} times that.`,
  };
}

function ofBuild(p: OfParams, ctx: OfCtx): Built {
  const P = OF[ctx];
  const part = ofPart(p);
  const answer = exact(part, P.unit);
  const W = dt(p.whole);
  const R = new Rules(part)
    .at('percent-as-whole', p.pct * p.whole, isNum(p.pct * p.whole), `That's way more than the whole ${d(p.whole)} ${P.unit}. You multiplied by ${p.pct}, but ${pc(p.pct)} means ${p.pct} out of 100. Change it to a decimal first.`)
    .at('decimal-place', part * 10, isNum(part * 10), `The decimal point is one place off. ${pc(p.pct)} as a decimal is ${p.pct} hundredths: move the point two places left, not one.`)
    .at('decimal-place', part / 10, isNum(part / 10), `The decimal point is one place off: that's ten times too small. ${pc(p.pct)} as a decimal moves the point exactly two places left.`)
    .at('percent-base', p.whole / (p.pct / 100), isNum(p.whole / (p.pct / 100)), `You divided by ${dt(p.pct / 100)}, which treats ${d(p.whole)} as the part. Here ${d(p.whole)} is the whole, so multiply it by the decimal.`)
    .at('unknown', p.whole - part, isNum(p.whole - part), `That's the other ${pc(100 - p.pct)}, the part that ${P.rest}. The question asks for the ${pc(p.pct)}.`);
  R.add(rule('arithmetic', slip(part), `Close. Your method is right, so check the multiplication: ${M(`${dt(p.pct / 100)} \\times ${W}`)}.`));
  const ex = example([part, p.pct, p.whole]);
  return {
    figure: { kind: 'percent-bar', percent: p.pct, wholeLabel: `${d(p.whole)} ${P.unit}`, partLabel: '?' },
    figureCaption: `${pc(p.pct)} of the ${P.whole0}, ${d(p.whole)} ${P.unit}`,
    answer,
    steps: [
      numStep('decimal', `Write ${pc(p.pct)} as a decimal.`, p.pct / 100, '', decWhy(p.pct), decimalRules(p.pct)),
      numStep('multiply', `Multiply the decimal by ${d(p.whole)}. How many ${P.unit}?`, part, P.unit,
        `“Of” means times: ${M(`${dt(p.pct / 100)} \\times ${W} = ${dt(part)}`)}.`, R.list),
    ],
    bigIdea: {
      text: `Percent means per hundred. To find a percent of something, change the percent to a decimal and multiply: ${ex.text}.`,
      figure: ex.fig,
    },
    firstStep: `Change ${pc(p.pct)} to a decimal by dividing by 100.`,
    diagnose: (q: ParsedAnswer) => judge(q, answer, {
      right: `Right: ${M(`${dt(p.pct / 100)} \\times ${W} = ${dt(part)}`)}, so ${d(part)} ${P.unit}.`,
      rules: R.list,
      otherwise: `Not quite. Change ${pc(p.pct)} to a decimal, then multiply it by ${d(p.whole)}.`,
    }),
  };
}

function randomOf(rng: Rng, ctx: OfCtx, like?: OfParams): OfParams {
  const P = OF[ctx];
  return attempt(120, () => {
    const pct = rng.pick(P.pcts);
    let whole: number;
    switch (ctx) {
      case 'car': whole = rng.int(15, 45) * 10; break;
      case 'kart': whole = rng.int(60, 80) * 5; break;
      case 'drone': whole = rng.int(15, 60) * 100; break;
      case 'printer': whole = rng.pick([250, 500, 750, 1000]); break;
      case 'bike': whole = rng.pick([400, 500, 625, 720, 750]); break;
    }
    const p = { pct, whole };
    if (like && same(ofPart(p), ofPart(like))) return null;
    return ofFits(p, ctx) ? p : null;
  }, { pct: 15, whole: 300 });
}

export const pctOf = defineChecked<OfParams, OfCtx>({
  id: 'w3.pct.of',
  skillId: 'w3.percent-of',
  contexts: ['car', 'kart', 'drone', 'printer', 'bike'],
  targets: ['percent-as-whole', 'decimal-place', 'percent-base', 'arithmetic'],
  curated: [
    { context: 'car', params: { pct: 15, whole: 300 } },
    { context: 'drone', params: { pct: 40, whole: 5000 } },
    { context: 'printer', params: { pct: 35, whole: 1000 } },
    { context: 'bike', params: { pct: 60, whole: 500 } },
    { context: 'kart', params: { pct: 58, whole: 350 } },
    { context: 'car', params: { pct: 12, whole: 250 } },
    { context: 'drone', params: { pct: 15, whole: 3300 } },
    { context: 'printer', params: { pct: 5, whole: 750 } },
    { context: 'kart', params: { pct: 57, whole: 340 } },
    { context: 'bike', params: { pct: 75, whole: 720 } },
  ],
  random: (rng, ctx, like) => randomOf(rng, ctx, like),
  fits: ofFits,
  key: (p) => `${p.pct}|${p.whole}`,
  prompt: ofPrompt,
  work: ofWork,
  build: ofBuild,
});

/* ════════════════════════════════════════════════════════════════════════════
 * w3.pct.whole: part is pct% of what?
 * ════════════════════════════════════════════════════════════════════════════ */

type WholeCtx = 'car' | 'drone' | 'kart' | 'printer' | 'bike';

export interface WholeParams {
  pct: number;
  part: number;
}

interface WholeProfile {
  pcts: number[];
  whole: (w: number) => boolean;
  partPlaces: number;
  unit: string;
  label: string;
  say: (P: string, A: string) => TML;
}

const WHOLE: Record<WholeCtx, WholeProfile> = {
  // Car tanks: about 12 to 18.5 gallons.
  car: {
    pcts: [10, 20, 25, 40, 50, 75], whole: (w) => w >= 12 && w <= 18.5 && isStep(w, 0.5), partPlaces: 2, unit: 'gal', label: 'full tank',
    say: (P, A) => `Your fuel gauge reads ${P}, and the trip computer says ${A} gallons are left. How many gallons does the full tank hold?`,
  },
  drone: {
    pcts: [20, 25, 40, 50, 60, 75, 80], whole: (w) => w >= 1500 && w <= 6000 && isStep(w, 100), partPlaces: 0, unit: 'mAh', label: 'full battery',
    say: (P, A) => `Your drone's battery is at ${P}, which the app says is ${A} mAh. How many mAh does the battery hold when full?`,
  },
  kart: {
    pcts: [55, 56, 57, 58, 60], whole: (w) => w >= 300 && w <= 400 && isStep(w, 5), partPlaces: 1, unit: 'lb', label: 'kart and driver',
    say: (P, A) => `The scales show ${A} lb on your kart's rear wheels. That's ${P} of the total weight of the kart and you. What's the total weight?`,
  },
  printer: {
    pcts: [10, 20, 25, 40, 50, 75, 80], whole: (w) => w >= 20 && w <= 400 && isStep(w, 1), partPlaces: 1, unit: 'g', label: 'whole print',
    say: (P, A) => `Your print is ${P} done and has used ${A} g of filament so far. If it keeps using filament at the same rate, how many grams will the whole print use?`,
  },
  bike: {
    pcts: [20, 25, 40, 50, 60, 75, 80], whole: (w) => [400, 500, 625, 720, 750].includes(w), partPlaces: 1, unit: 'Wh', label: 'full battery',
    say: (P, A) => `Your e-bike's display shows ${P}, which the app says is ${A} Wh. How many watt-hours does the battery hold when full?`,
  },
};

const wholeOf = (p: WholeParams) => p.part / (p.pct / 100);

function wholeFits(p: WholeParams, ctx: WholeCtx): boolean {
  const P = WHOLE[ctx];
  const w = roundTo(wholeOf(p), 6);
  return P.pcts.includes(p.pct) && P.whole(w) && same(roundTo(p.part, P.partPlaces), p.part);
}

function wholePrompt(p: WholeParams, ctx: WholeCtx): TML {
  return WHOLE[ctx].say(pc(p.pct), d(p.part));
}

function wholeWork(p: WholeParams, ctx: WholeCtx): Worked {
  const P = WHOLE[ctx];
  const w = roundTo(wholeOf(p), 6);
  const dec = dt(p.pct / 100);
  return {
    lines: [
      `${pc(p.pct)} of the whole is ${d(p.part)}: ${M(`${dec} \\times w = ${dt(p.part)}`)}.`,
      `Divide both sides by ${d(p.pct / 100)}: ${M(`w = ${dt(p.part)} \\div ${dec} = ${dt(w)}`)}.`,
    ],
    answer: `${d(w)} ${P.unit}`,
    check: `Sense check: ${pc(p.pct)} of ${d(w)} is ${M(`${dec} \\times ${dt(w)} = ${dt(p.part)}`)}.`,
  };
}

function wholeBuild(p: WholeParams, ctx: WholeCtx): Built {
  const P = WHOLE[ctx];
  const w = roundTo(wholeOf(p), 6);
  const answer = exact(w, P.unit);
  const dec = dt(p.pct / 100);
  const A = dt(p.part);
  const R = new Rules(w)
    .at('percent-base', (p.part * p.pct) / 100, isNum((p.part * p.pct) / 100), `You took ${pc(p.pct)} of ${d(p.part)}, which treats ${d(p.part)} as the whole. But ${d(p.part)} is the part: it's what ${pc(p.pct)} of the whole comes to. The whole is bigger, so divide.`)
    .at('percent-as-whole', p.part / p.pct, isNum(p.part / p.pct), `You divided by ${p.pct}, but ${pc(p.pct)} is ${p.pct} hundredths. Divide by the decimal, ${d(p.pct / 100)}, instead.`)
    .at('percent-as-whole', p.part * p.pct, isNum(p.part * p.pct), `You multiplied by ${p.pct}. ${pc(p.pct)} is ${p.pct} hundredths, and here the whole is what you're after: divide the part by the decimal.`)
    .at('decimal-place', w * 10, isNum(w * 10), `The decimal point is one place off. Check how you wrote ${pc(p.pct)} as a decimal: two places left.`)
    .at('decimal-place', w / 10, isNum(w / 10), `The decimal point is one place off. Check how you wrote ${pc(p.pct)} as a decimal: two places left.`);
  R.add(rule('arithmetic', slip(w), `Close. Your method is right, so check the division: ${M(`${A} \\div ${dec}`)}.`));
  const ex = example([w, p.part, p.pct]);
  return {
    figure: { kind: 'percent-bar', percent: p.pct, wholeLabel: '?', partLabel: `${d(p.part)} ${P.unit}` },
    figureCaption: `${d(p.part)} ${P.unit} is ${pc(p.pct)} of the ${P.label}`,
    answer,
    steps: [
      numStep('decimal', `Write ${pc(p.pct)} as a decimal.`, p.pct / 100, '', decWhy(p.pct), decimalRules(p.pct)),
      numStep('divide', `So ${M(`${dec} \\times w = ${A}`)}, where w is the whole. Divide ${d(p.part)} by ${d(p.pct / 100)}. What's the whole?`, w, P.unit,
        `Dividing both sides by ${d(p.pct / 100)} undoes the times: ${M(`${A} \\div ${dec} = ${dt(w)}`)}.`, R.list),
    ],
    bigIdea: {
      text: `Part = percent × whole. Usually you know the whole and find the part: ${ex.text}. Here you know the part and the percent, so the whole is the unknown. Write the equation and divide. The whole is always bigger than a part under 100%.`,
      figure: ex.fig,
    },
    firstStep: `Write the equation: ${pc(p.pct)} as a decimal, times the whole, equals ${d(p.part)}. Start with the decimal.`,
    diagnose: (q: ParsedAnswer) => judge(q, answer, {
      right: `Right: ${M(`${A} \\div ${dec} = ${dt(w)}`)}, so ${d(w)} ${P.unit}.`,
      rules: R.list,
      otherwise: `Not quite. ${d(p.part)} is the part, ${pc(p.pct)} of the whole. Divide the part by the decimal to find the whole.`,
    }),
  };
}

function randomWhole(rng: Rng, ctx: WholeCtx, like?: WholeParams): WholeParams {
  const P = WHOLE[ctx];
  return attempt(160, () => {
    const pct = rng.pick(P.pcts);
    let w: number;
    switch (ctx) {
      case 'car': w = rng.int(24, 37) / 2; break;
      case 'drone': w = rng.int(15, 60) * 100; break;
      case 'kart': w = rng.int(60, 80) * 5; break;
      case 'printer': w = rng.int(20, 400); break;
      case 'bike': w = rng.pick([400, 500, 625, 720, 750]); break;
    }
    const p = { pct, part: roundTo((w * pct) / 100, 6) };
    if (like && same(wholeOf(p), wholeOf(like))) return null;
    return wholeFits(p, ctx) ? p : null;
  }, { pct: 25, part: 3.5 });
}

export const pctWhole = defineChecked<WholeParams, WholeCtx>({
  id: 'w3.pct.whole',
  skillId: 'w3.percent-of',
  contexts: ['car', 'drone', 'kart', 'printer', 'bike'],
  targets: ['percent-base', 'percent-as-whole', 'decimal-place', 'arithmetic'],
  curated: [
    { context: 'car', params: { pct: 25, part: 3.5 } },
    { context: 'drone', params: { pct: 50, part: 2200 } },
    { context: 'printer', params: { pct: 20, part: 18 } },
    { context: 'bike', params: { pct: 40, part: 200 } },
    { context: 'kart', params: { pct: 60, part: 204 } },
    { context: 'car', params: { pct: 40, part: 6 } },
    { context: 'drone', params: { pct: 75, part: 3000 } },
    { context: 'printer', params: { pct: 80, part: 96 } },
    { context: 'kart', params: { pct: 58, part: 203 } },
    { context: 'bike', params: { pct: 25, part: 180 } },
  ],
  random: (rng, ctx, like) => randomWhole(rng, ctx, like),
  fits: wholeFits,
  key: (p) => `${p.pct}|${p.part}`,
  prompt: wholePrompt,
  work: wholeWork,
  build: wholeBuild,
});

/* ════════════════════════════════════════════════════════════════════════════
 * w3.pct.what: part is what percent of whole?
 * ════════════════════════════════════════════════════════════════════════════ */

type WhatCtx = 'car' | 'robot' | 'printer' | 'bike' | 'race';

export interface WhatParams {
  part: number;
  whole: number;
}

interface WhatProfile {
  pct: [number, number];
  whole: (w: number) => boolean;
  partLabel: string;
  wholeLabel: string;
  say: (A: string, W: string) => TML;
  other: string;
}

const WHAT: Record<WhatCtx, WhatProfile> = {
  // 80 to 90% of crank power reaches the wheels.
  car: {
    pct: [80, 90], whole: (w) => w >= 200 && w <= 400 && isStep(w, 10), partLabel: 'at the wheels', wholeLabel: 'at the crank', other: 'the power lost in the drivetrain',
    say: (A, W) => `Your engine makes ${W} hp at the crank. On the dyno, ${A} hp reaches the wheels. What percent of the engine's power reaches the wheels?`,
  },
  robot: {
    pct: [30, 95], whole: (w) => [20, 24, 25, 30, 40, 50].includes(w), partLabel: 'scored', wholeLabel: 'shots', other: 'the shots it missed',
    say: (A, W) => `In practice, your robot scored ${A} of its ${W} shots. What percent of its shots did it score?`,
  },
  printer: {
    pct: [5, 30], whole: (w) => [20, 25, 40, 50, 60, 80].includes(w), partLabel: 'failed', wholeLabel: 'prints', other: 'the prints that worked',
    say: (A, W) => `Of the ${W} prints you ran this month, ${A} failed. What percent of the prints failed?`,
  },
  bike: {
    pct: [10, 60], whole: (w) => [10, 20, 25, 30, 40, 50].includes(w), partLabel: 'uphill', wholeLabel: 'ride', other: 'the flat and downhill miles',
    say: (A, W) => `On a ${W} mile ride, ${A} miles were uphill. What percent of the ride was uphill?`,
  },
  race: {
    pct: [10, 90], whole: (w) => [10, 12, 16, 20, 24, 25].includes(w), partLabel: 'top five', wholeLabel: 'races', other: 'the races outside the top five',
    say: (A, W) => `Your team finished in the top five in ${A} of the season's ${W} races. In what percent of the races did you finish in the top five?`,
  },
};

const whatPct = (p: WhatParams) => (100 * p.part) / p.whole;

function whatFits(p: WhatParams, ctx: WhatCtx): boolean {
  const P = WHAT[ctx];
  const x = whatPct(p);
  return P.whole(p.whole) && isStep(p.part, 1) && x >= P.pct[0] - 1e-9 && x <= P.pct[1] + 1e-9 && isStep(x, 0.5);
}

function whatPrompt(p: WhatParams, ctx: WhatCtx): TML {
  return WHAT[ctx].say(d(p.part), d(p.whole));
}

function whatWork(p: WhatParams): Worked {
  const x = whatPct(p);
  return {
    lines: [
      `Part over whole: ${M(`${dt(p.part)} \\div ${dt(p.whole)} = ${dt(p.part / p.whole)}`)}.`,
      `As a percent, multiply by 100: ${M(`${dt(p.part / p.whole)} \\times 100 = ${pcT(x)}`)}.`,
    ],
    answer: pc(x),
    check: `Sense check: ${d(p.part)} is ${p.part * 2 > p.whole ? 'more' : 'less'} than half of ${d(p.whole)}, and ${pc(x)} is ${x > 50 ? 'more' : 'less'} than 50%.`,
  };
}

function whatBuild(p: WhatParams, ctx: WhatCtx): Built {
  const P = WHAT[ctx];
  const x = whatPct(p);
  const answer = exact(x, '%');
  const dec = p.part / p.whole;
  const R = new Rules(x)
    .at('percent-base', (100 * p.whole) / p.part, isNum((100 * p.whole) / p.part), `That's over 100%, so the base got swapped: you divided ${d(p.whole)} by ${d(p.part)}. The whole, ${d(p.whole)}, goes on the bottom: part over whole.`)
    .at('percent-as-whole', dec, isNum(dec), `Right fraction, written as a decimal. Percent means per hundred, so multiply by 100 to say it as a percent.`, true)
    .at('unknown', 100 - x, isNum(100 - x), `That's the percent for ${P.other}. The question asks about the other part.`)
    .at('unknown', p.whole - p.part, isNum(p.whole - p.part), `That's the difference between the two numbers. A percent compares them by dividing: part over whole, times 100.`);
  R.add(rule('arithmetic', slip(x), `Close. The method is right, so check the division.`));
  const [ea, eb] = pickSafe([[9, 12, 75, 0.75], [3, 20, 15, 0.15], [7, 25, 28, 0.28]], x);
  const ex = { a: ea, b: eb };
  return {
    figure: { kind: 'ratio-bars', a: p.part, b: p.whole, labelA: P.partLabel, labelB: P.wholeLabel },
    figureCaption: `${d(p.part)} ${P.partLabel} out of ${d(p.whole)}`,
    answer,
    steps: [
      numStep('fraction', `What fraction of ${d(p.whole)} is ${d(p.part)}? Divide, and give it as a decimal.`, dec, '',
        `Part over whole: ${M(`${dt(p.part)} \\div ${dt(p.whole)} = ${dt(dec)}`)}.`,
        [rule('percent-base', isNum(p.whole / p.part), `That's the whole over the part, the fraction upside down. Put the part, ${d(p.part)}, on top.`)]),
      numStep('percent', `Now write that decimal as a percent.`, x, '%',
        `Percent means per hundred, so multiply by 100: ${M(`${dt(dec)} \\times 100 = ${dt(x)}`)}.`, R.list),
    ],
    bigIdea: {
      text: `A percent is a fraction out of 100. To say what percent one number is of another, divide the part by the whole, then multiply by 100. For example, ${ex.a} out of ${ex.b} is ${M(`${ex.a} \\div ${ex.b} = ${dt(ex.a / ex.b)}`)}, which is ${pc((100 * ex.a) / ex.b)}.`,
      figure: { kind: 'ratio-bars', a: ex.a, b: ex.b, labelA: `part: ${ex.a}`, labelB: `whole: ${ex.b}` },
    },
    firstStep: `Divide the part by the whole: ${d(p.part)} over ${d(p.whole)}.`,
    diagnose: (q: ParsedAnswer) => judge(q, answer, {
      right: `Right: ${M(`${dt(p.part)} \\div ${dt(p.whole)} = ${dt(dec)}`)}, which is ${pc(x)}.`,
      rules: R.list,
      otherwise: `Not quite. Divide the part by the whole, then multiply by 100.`,
    }),
  };
}

function randomWhat(rng: Rng, ctx: WhatCtx, like?: WhatParams): WhatParams {
  return attempt(160, () => {
    let whole: number;
    switch (ctx) {
      case 'car': whole = rng.int(20, 40) * 10; break;
      case 'robot': whole = rng.pick([20, 24, 25, 30, 40, 50]); break;
      case 'printer': whole = rng.pick([20, 25, 40, 50, 60, 80]); break;
      case 'bike': whole = rng.pick([10, 20, 25, 30, 40, 50]); break;
      case 'race': whole = rng.pick([10, 12, 16, 20, 24, 25]); break;
    }
    const p = { part: rng.int(1, whole - 1), whole };
    if (like && same(whatPct(p), whatPct(like))) return null;
    return whatFits(p, ctx) ? p : null;
  }, { part: 18, whole: 24 });
}

export const pctWhat = defineChecked<WhatParams, WhatCtx>({
  id: 'w3.pct.what',
  skillId: 'w3.percent-of',
  contexts: ['car', 'robot', 'printer', 'bike', 'race'],
  targets: ['percent-base', 'percent-as-whole', 'arithmetic'],
  curated: [
    { context: 'robot', params: { part: 18, whole: 24 } },
    { context: 'printer', params: { part: 6, whole: 40 } },
    { context: 'car', params: { part: 255, whole: 300 } },
    { context: 'bike', params: { part: 7, whole: 20 } },
    { context: 'race', params: { part: 10, whole: 16 } },
    { context: 'robot', params: { part: 33, whole: 40 } },
    { context: 'printer', params: { part: 3, whole: 25 } },
    { context: 'car', params: { part: 344, whole: 400 } },
    { context: 'bike', params: { part: 13, whole: 40 } },
    { context: 'race', params: { part: 6, whole: 24 } },
  ],
  random: (rng, ctx, like) => randomWhat(rng, ctx, like),
  fits: whatFits,
  key: (p) => `${p.part}|${p.whole}`,
  prompt: whatPrompt,
  work: (p) => whatWork(p),
  build: whatBuild,
});
