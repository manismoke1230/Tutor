/* Pl. 13 · Unit rates: w3.rate.per-one (a total shared out over a count: mpg, RPM per volt,
 * mm/s, mph) and w3.rate.unit-price (price for one, to the nearest cent; calculator). */
import type { ParsedAnswer, TML } from '../../../types';
import { attempt, isNum, judge, rule, slip, type Built, type Rng, type Worked } from '../../shared/kit';
import { M, Rules, cents, centsT, choiceStep, cutTo, d, defineChecked, dt, exact, multipleIn, numStep, pickSafe, roundStep, rounded, roundTo, same, table, usd, within } from './util';

/* ════════════════════════════════════════════════════════════════════════════
 * w3.rate.per-one: total ÷ count.
 * ════════════════════════════════════════════════════════════════════════════ */

type RateCtx = 'car' | 'truck' | 'robot' | 'drone' | 'printer' | 'bike';

export interface PerOneParams {
  total: number;
  count: number;
}

interface RateProfile {
  /** Realistic unit rates, and the step they come in. */
  rate: [number, number];
  step: number;
  counts: number[];
  top: string;
  bottom: string;
  bottomOne: string;
  per: string;
  unit: string;
}

const RATE: Record<RateCtx, RateProfile> = {
  // Everyday cars get about 24 to 40 mpg on a trip; pickups about 14 to 24.
  car: { rate: [24, 40], step: 1, counts: [6, 7, 8, 9, 10, 11, 12, 13, 14], top: 'miles', bottom: 'gallons', bottomOne: 'gallon', per: 'miles per gallon', unit: 'mpg' },
  truck: { rate: [14, 24], step: 1, counts: [12, 14, 15, 16, 18, 20, 22, 24, 26], top: 'miles', bottom: 'gallons', bottomOne: 'gallon', per: 'miles per gallon', unit: 'mpg' },
  // Small brushed DC gearmotors: roughly 100 to 500 RPM per volt at the motor shaft.
  robot: { rate: [100, 500], step: 25, counts: [6, 9, 12, 24], top: 'RPM', bottom: 'volts', bottomOne: 'volt', per: 'RPM per volt', unit: 'RPM per volt' },
  // Brushless drone motors on a 12 V bench supply: about 1,500 to 2,600 KV.
  drone: { rate: [1500, 2600], step: 100, counts: [12], top: 'RPM', bottom: 'volts', bottomOne: 'volt', per: 'RPM per volt', unit: 'KV' },
  // Hobby 3D printers print outlines at about 40 to 120 mm/s.
  printer: { rate: [40, 120], step: 5, counts: [4, 5, 6, 8, 10, 12, 15, 20, 24, 30], top: 'millimeters', bottom: 'seconds', bottomOne: 'second', per: 'millimeters per second', unit: 'mm/s' },
  // Steady road rides: about 10 to 20 mph.
  bike: { rate: [10, 20], step: 1, counts: [1.5, 2, 2.5, 3, 3.5, 4], top: 'miles', bottom: 'hours', bottomOne: 'hour', per: 'miles per hour', unit: 'mph' },
};

const rateOf = (p: PerOneParams) => p.total / p.count;

function perOneFits(p: PerOneParams, ctx: RateCtx): boolean {
  const P = RATE[ctx];
  const r = rateOf(p);
  return P.counts.includes(p.count) && r >= P.rate[0] - 1e-9 && r <= P.rate[1] + 1e-9 && same(r / P.step, Math.round(r / P.step)) && same(p.total * 10, Math.round(p.total * 10));
}

function perOnePrompt(p: PerOneParams, ctx: RateCtx): TML {
  const T = d(p.total);
  const C = d(p.count);
  switch (ctx) {
    case 'car': return `You drove ${T} miles on ${C} gallons of gas. What was your car's fuel economy, in miles per gallon?`;
    case 'truck': return `On a road trip, your pickup went ${T} miles on ${C} gallons of gas. How many miles per gallon did it get?`;
    case 'robot': return `With no load, your robot's drive motor spins ${T} RPM on a ${C} V battery. A DC motor's speed is close to proportional to its voltage. How many RPM per volt is that?`;
    case 'drone': return `On a ${C} V bench supply, a drone motor with no propeller spins ${T} RPM. A motor's KV rating is its RPM per volt. What's this motor's KV?`;
    case 'printer': return `Your 3D printer's nozzle traced a ${T} mm outline in ${C} seconds at a steady speed. What was the print speed, in millimeters per second?`;
    case 'bike': return `You rode ${T} miles in ${C} hours. What was your average speed, in miles per hour?`;
  }
}

function perOneWork(p: PerOneParams, ctx: RateCtx): Worked {
  const P = RATE[ctx];
  const r = rateOf(p);
  return {
    lines: [
      `${P.per.charAt(0).toUpperCase()}${P.per.slice(1)} means ${P.top} for each ${P.bottomOne}, so divide the ${P.top} by the ${P.bottom}.`,
      M(`${dt(p.total)} \\div ${dt(p.count)} = ${dt(r)}`),
    ],
    answer: `${d(r)} ${P.unit}`,
    check: `Sense check: ${M(`${dt(r)} \\times ${dt(p.count)} = ${dt(p.total)}`)}, the ${P.top} you started with.`,
  };
}

function perOneBuild(p: PerOneParams, ctx: RateCtx): Built {
  const P = RATE[ctx];
  const r = rateOf(p);
  const answer = exact(r, P.unit);
  const T = dt(p.total);
  const C = dt(p.count);
  const flipSay = `That's ${P.bottom} per ${P.top === 'RPM' ? 'RPM' : P.top.replace(/s$/, '')}: the rate upside down. “${P.per.charAt(0).toUpperCase()}${P.per.slice(1)}” puts the ${P.top} on top, so divide the ${P.top} by the ${P.bottom}.`;
  const mulSay = `You multiplied, which gives a number bigger than the total. A rate for one ${P.bottomOne} shares the total out over the ${P.bottom}, so divide.`;
  const R = new Rules(r)
    .at('flipped-fraction', p.count / p.total, isNum(p.count / p.total), flipSay)
    .at('multiplied-denominator', p.total * p.count, isNum(p.total * p.count), mulSay)
    .at('added-instead', p.total - p.count, isNum(p.total - p.count), `You subtracted the ${P.bottom} from the ${P.top}. They're different units, so taking one from the other doesn't mean anything. Share the ${P.top} out: divide.`);
  R.add(rule('arithmetic', slip(r), `Close. You set it up right, so check the division: ${M(`${T} \\div ${C}`)}.`));
  const [ec, et, er] = pickSafe([[3, 24, 8], [4, 30, 7.5], [5, 35, 7]], r);
  return {
    figure: table([P.bottom, P.top], [[d(p.count), d(p.total)], ['1', '?']]),
    figureCaption: `${d(p.count)} ${P.bottom} and ${d(p.total)} ${P.top}: how many for 1?`,
    answer,
    steps: [
      choiceStep('setup', `Which calculation gives ${P.per}?`, [
        { text: M(`${T} \\div ${C}`), right: true },
        { text: M(`${C} \\div ${T}`), tag: 'flipped-fraction', say: flipSay },
        { text: M(`${T} \\times ${C}`), tag: 'multiplied-denominator', say: mulSay },
      ], `“Per ${P.bottomOne}” means for one ${P.bottomOne}. Sharing the ${P.top} out over the ${P.bottom} means dividing ${P.top} by ${P.bottom}.`, `${ctx}|${p.total}|${p.count}`),
      numStep('divide', `Divide. How many ${P.top} for each ${P.bottomOne}?`, r, P.unit,
        `${M(`${T} \\div ${C} = ${dt(r)}`)}. Check it backward: ${M(`${dt(r)} \\times ${C} = ${T}`)}.`, R.list),
    ],
    bigIdea: {
      text: `A unit rate is a ratio with 1 on the bottom: how much for one. If a ${ec}-pack of servos costs ${et} dollars, one servo costs ${M(`${et} \\div ${ec} = ${dt(er)}`)} dollars. The word after “per” is the one you divide by.`,
      figure: table(['servos', 'dollars'], [[String(ec), String(et)], ['1', d(er)]]),
    },
    firstStep: `“Per ${P.bottomOne}” means for one ${P.bottomOne}. Start by dividing the ${P.top} by the ${P.bottom}.`,
    diagnose: (q: ParsedAnswer) => judge(q, answer, {
      right: `Right: ${M(`${T} \\div ${C} = ${dt(r)}`)}, so ${d(r)} ${P.unit}.`,
      rules: R.list,
      otherwise: `Not quite. ${P.per.charAt(0).toUpperCase()}${P.per.slice(1)} means ${P.top} for one ${P.bottomOne}: divide the ${P.top} by the ${P.bottom}.`,
    }),
  };
}

function randomPerOne(rng: Rng, ctx: RateCtx): PerOneParams {
  const P = RATE[ctx];
  return attempt(60, () => {
    const count = rng.pick(P.counts);
    const r = multipleIn(rng.int, P.rate[0], P.rate[1], P.step);
    const p = { total: roundTo(r * count, 4), count };
    return perOneFits(p, ctx) ? p : null;
  }, { total: 240, count: 8 });
}

export const ratePerOne = defineChecked<PerOneParams, RateCtx>({
  id: 'w3.rate.per-one',
  skillId: 'w3.unit-rate',
  contexts: ['car', 'truck', 'robot', 'drone', 'printer', 'bike'],
  targets: ['flipped-fraction', 'multiplied-denominator', 'added-instead', 'arithmetic'],
  curated: [
    { context: 'car', params: { total: 240, count: 8 } },
    { context: 'bike', params: { total: 36, count: 3 } },
    { context: 'robot', params: { total: 3600, count: 12 } },
    { context: 'truck', params: { total: 378, count: 18 } },
    { context: 'printer', params: { total: 600, count: 10 } },
    { context: 'drone', params: { total: 27600, count: 12 } },
    { context: 'car', params: { total: 418, count: 11 } },
    { context: 'bike', params: { total: 37.5, count: 2.5 } },
    { context: 'printer', params: { total: 1140, count: 12 } },
    { context: 'robot', params: { total: 2025, count: 9 } },
  ],
  random: (rng, ctx) => randomPerOne(rng, ctx),
  fits: perOneFits,
  key: (p) => `${p.total}|${p.count}`,
  prompt: perOnePrompt,
  work: perOneWork,
  build: perOneBuild,
});

/* ════════════════════════════════════════════════════════════════════════════
 * w3.rate.unit-price: price ÷ quantity, to the nearest cent (calculator).
 * ════════════════════════════════════════════════════════════════════════════ */

type PriceCtx = 'car' | 'truck' | 'shop' | 'kart' | 'robot' | 'bike' | 'printer';

export interface PriceParams {
  price: number;
  qty: number;
  /** Which item of the setting (index into its list). */
  item: number;
}

interface Item {
  /** The prompt. */
  say: (qty: string, price: TML) => TML;
  /** One unit, for "price per foot". */
  one: string;
  unit: string;
  /** Realistic price for one, in dollars. */
  lo: number;
  hi: number;
  qtys: number[];
  /** Gas pumps charge to the cent; store prices end in .99 or .49. */
  pump?: boolean;
}

const range = (lo: number, hi: number, stepSize: number): number[] => {
  const out: number[] = [];
  for (let x = lo; x <= hi + 1e-9; x += stepSize) out.push(roundTo(x, 2));
  return out;
};

const GALLONS = range(8, 16, 0.1);
const DIESEL_GALLONS = range(18, 30, 0.1);

const ITEMS: Record<PriceCtx, Item[]> = {
  // Regular gas, about $2.79 to $3.89 a gallon; diesel about $3.39 to $4.29.
  car: [{ say: (q, pr) => `You pumped ${q} gallons of gas and paid ${pr}. What was the price per gallon, to the nearest cent?`, one: 'gallon', unit: '$/gal', lo: 2.79, hi: 3.89, qtys: GALLONS, pump: true }],
  truck: [{ say: (q, pr) => `Filling your diesel pickup took ${q} gallons and cost ${pr}. What was the price per gallon, to the nearest cent?`, one: 'gallon', unit: '$/gal', lo: 3.39, hi: 4.29, qtys: DIESEL_GALLONS, pump: true }],
  shop: [
    { say: (q, pr) => `A ${q} ft spool of 14-gauge wire costs ${pr}. What's the price per foot, to the nearest cent?`, one: 'foot', unit: '$/ft', lo: 0.15, hi: 0.9, qtys: [25, 50, 100] },
    { say: (q, pr) => `A ${q} ft roll of rubber fuel line costs ${pr}. What's the price per foot, to the nearest cent?`, one: 'foot', unit: '$/ft', lo: 1.2, hi: 3.5, qtys: [10, 15, 25] },
  ],
  // #35 kart chain comes in 10 ft boxes or by the foot at a kart shop.
  kart: [{ say: (q, pr) => `A ${q} ft length of #35 kart chain costs ${pr}. What's the price per foot, to the nearest cent?`, one: 'foot', unit: '$/ft', lo: 2.5, hi: 6, qtys: [5, 6, 8, 10] }],
  robot: [{ say: (q, pr) => `A pack of ${q} hobby servos costs ${pr}. What's the price per servo, to the nearest cent?`, one: 'servo', unit: '$ each', lo: 3.5, hi: 15, qtys: [2, 4, 5, 6, 8, 10] }],
  bike: [{ say: (q, pr) => `A ${q}-pack of inner tubes costs ${pr}. What's the price per tube, to the nearest cent?`, one: 'tube', unit: '$ each', lo: 4.5, hi: 9.5, qtys: [2, 3, 4, 5] }],
  printer: [{ say: (q, pr) => `A bundle of ${q} spools of PLA filament, 1 kg each, costs ${pr}. What's the price per spool, to the nearest cent?`, one: 'spool', unit: '$ each', lo: 13, hi: 25, qtys: [2, 3, 4, 6] }],
};

const itemOf = (p: PriceParams, ctx: PriceCtx): Item | undefined => ITEMS[ctx][p.item];
const unitPrice = (p: PriceParams) => p.price / p.qty;

function priceFits(p: PriceParams, ctx: PriceCtx): boolean {
  const it = itemOf(p, ctx);
  if (!it) return false;
  const u = unitPrice(p);
  return it.qtys.some((q) => same(q, p.qty)) && u >= it.lo - 0.01 && u <= it.hi + 0.01 && same(p.price * 100, Math.round(p.price * 100));
}

function pricePrompt(p: PriceParams, ctx: PriceCtx): TML {
  return itemOf(p, ctx)!.say(d(p.qty), usd(p.price));
}

function priceWork(p: PriceParams, ctx: PriceCtx): Worked {
  const it = itemOf(p, ctx)!;
  const u = unitPrice(p);
  const r = roundTo(u, 2);
  const shown = same(u, r) ? dt(u) : `${dt(roundTo(u, 4))}\\ldots`;
  return {
    lines: [
      `Price per ${it.one} means dollars for one ${it.one}, so divide the price by the number of ${it.one === 'foot' ? 'feet' : `${it.one}s`}.`,
      M(`${centsT(p.price)} \\div ${dt(p.qty)} = ${shown}`),
      ...(same(u, r) ? [] : [`Round to the nearest cent, two decimal places: ${usd(r)}.`]),
    ],
    answer: `${usd(r)} per ${it.one}`,
    check: `Sense check: ${M(`${centsT(r)} \\times ${dt(p.qty)} ${same(r * p.qty, p.price) ? '=' : '\\approx'} ${centsT(p.price)}`)}.`,
  };
}

function priceBuild(p: PriceParams, ctx: PriceCtx): Built {
  const it = itemOf(p, ctx)!;
  const u = unitPrice(p);
  const r = roundTo(u, 2);
  const answer = rounded(u, 2, it.unit);
  const many = it.one === 'foot' ? 'feet' : `${it.one}s`;
  const P = centsT(p.price);
  const Q = dt(p.qty);
  const flipSay = `That's ${many} per dollar, the rate upside down. “Price per ${it.one}” puts the dollars on top: divide the price by the number of ${many}.`;
  const mulSay = `You multiplied, which makes the price for one more than the price for all of them. Share the price out over the ${many}: divide.`;
  const R = new Rules(u, 0.005)
    .at('flipped-fraction', p.qty / p.price, isNum(p.qty / p.price), flipSay)
    .at('decimal-place', u * 10, isNum(u * 10), `The digits look right, but the decimal point is one place off. One ${it.one} should cost a lot less than all ${d(p.qty)}. Check where the point goes.`)
    .at('decimal-place', u / 10, isNum(u / 10), `The digits look right, but the decimal point is one place off: that's ten times too cheap. Check where the point goes.`)
    .at('multiplied-denominator', p.price * p.qty, isNum(p.price * p.qty), mulSay);
  const cut = cutTo(u, 2);
  if (!same(cut, r)) {
    R.add(rule('arithmetic', within(cut, 1e-9), `So close. You cut the answer off after the cents instead of rounding. The next digit is 5 or more, so the cents round up.`, true));
  }
  R.add(rule('arithmetic', slip(u), `Close. Your setup looks right, so check the division and the rounding: ${M(`${P} \\div ${Q}`)}.`));
  const [bn, bp, bu] = pickSafe([[12, 3, 0.25], [20, 4, 0.2], [16, 2, 0.125]], roundTo(u, 2));
  return {
    figure: table([many, 'dollars'], [[d(p.qty), cents(p.price)], ['1', '?']]),
    figureCaption: `${d(p.qty)} ${many} for ${cents(p.price)} dollars: what does 1 cost?`,
    answer,
    steps: [
      choiceStep('setup', `Which calculation gives the price per ${it.one}?`, [
        { text: M(`${P} \\div ${Q}`), right: true },
        { text: M(`${Q} \\div ${P}`), tag: 'flipped-fraction', say: flipSay },
        { text: M(`${P} \\times ${Q}`), tag: 'multiplied-denominator', say: mulSay },
      ], `“Per ${it.one}” means for one ${it.one}. Share the dollars out over the ${many}: price divided by how many.`, `${ctx}|${p.price}|${p.qty}`),
      roundStep('divide', `Divide, then round to the nearest cent.`, u, 2, it.unit,
        `${M(`${P} \\div ${Q}`)} on the calculator, then keep two decimal places. Look at the third place to decide whether the cents round up.`, R.list),
    ],
    bigIdea: {
      text: `A unit price is dollars for one. Divide the price by how many you get. Store shelves do this for you: a ${bn}-pack of bolts for ${bp} dollars shows a unit price of ${M(`${bp} \\div ${bn} = ${dt(bu)}`)} dollars per bolt. The cheaper unit price is the better deal, whatever the sticker says.`,
      figure: table(['bolts', 'dollars'], [[String(bn), cents(bp)], ['1', d(bu)]]),
    },
    firstStep: `Put the dollars on top: divide the price by the number of ${many}.`,
    diagnose: (q: ParsedAnswer) => judge(q, answer, {
      right: `Right: ${M(`${P} \\div ${Q} ${same(u, r) ? '=' : '\\approx'} ${centsT(r)}`)}, so ${usd(r)} per ${it.one}.`,
      rules: R.list,
      otherwise: `Not quite. Divide the price by the number of ${many}, then round to two decimal places.`,
    }),
  };
}

/** A shelf price near `target` ending in .99 or .49. */
function storePrice(rng: Rng, target: number): number {
  return roundTo(Math.floor(target) + rng.pick([0.99, 0.49, 0.99]), 2);
}

function randomPrice(rng: Rng, ctx: PriceCtx): PriceParams {
  return attempt(80, () => {
    const item = rng.int(0, ITEMS[ctx].length - 1);
    const it = ITEMS[ctx][item];
    const qty = rng.pick(it.qtys);
    const u = (rng.int(Math.round(it.lo * 100), Math.round(it.hi * 100))) / 100;
    const price = it.pump ? roundTo(qty * (Math.floor(u * 10) / 10 + 0.09), 2) : storePrice(rng, u * qty);
    if (price <= 0) return null;
    const p = { price, qty, item };
    return priceFits(p, ctx) ? p : null;
  }, { price: 11.25, qty: 25, item: 0 });
}

export const rateUnitPrice = defineChecked<PriceParams, PriceCtx>({
  id: 'w3.rate.unit-price',
  skillId: 'w3.unit-rate',
  contexts: ['car', 'truck', 'shop', 'kart', 'robot', 'bike', 'printer'],
  targets: ['flipped-fraction', 'decimal-place', 'multiplied-denominator', 'arithmetic'],
  calculator: true,
  curated: [
    { context: 'shop', params: { price: 11.25, qty: 25, item: 0 } },
    { context: 'car', params: { price: 35.88, qty: 12, item: 0 } },
    { context: 'robot', params: { price: 41.94, qty: 6, item: 0 } },
    { context: 'bike', params: { price: 22.47, qty: 3, item: 0 } },
    { context: 'kart', params: { price: 38.99, qty: 10, item: 0 } },
    { context: 'car', params: { price: 41.58, qty: 12.6, item: 0 } },
    { context: 'shop', params: { price: 54.99, qty: 25, item: 1 } },
    { context: 'printer', params: { price: 53.97, qty: 3, item: 0 } },
    { context: 'truck', params: { price: 97.17, qty: 23.4, item: 0 } },
    { context: 'shop', params: { price: 18.99, qty: 50, item: 0 } },
  ],
  random: (rng, ctx) => randomPrice(rng, ctx),
  fits: priceFits,
  key: (p) => `${p.price}|${p.qty}|${p.item}`,
  prompt: pricePrompt,
  work: priceWork,
  build: priceBuild,
});
