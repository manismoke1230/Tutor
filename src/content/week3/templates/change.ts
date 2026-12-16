/* Pl. 17 · Percent increase and decrease: w3.change.percent (the percent change between two
 * values, to the nearest tenth; calculator) and w3.change.new-value (apply a percent change). */
import type { FigureSpec, ParsedAnswer, TML } from '../../../types';
import { attempt, isNum, judge, rule, slip, type Built, type Rng, type Worked } from '../../shared/kit';
import { M, Rules, cutTo, d, defineChecked, dt, exact, numStep, pc, pcT, pickSafe, roundStep, rounded, roundTo, same, table, usd, within, centsT } from './util';

const isStep = (x: number, s: number) => same(x / s, Math.round(x / s));

/* ════════════════════════════════════════════════════════════════════════════
 * w3.change.percent: from → to, percent change to the nearest tenth.
 * ════════════════════════════════════════════════════════════════════════════ */

type PctCtx = 'engine' | 'car' | 'shop' | 'kart' | 'drone' | 'bike';

export interface ChangeParams {
  from: number;
  to: number;
}

interface ChangeProfile {
  /** Allowed direction: up, down or either. */
  dir: 'up' | 'down' | 'any';
  ok: (p: ChangeParams) => boolean;
  /** How the numbers read in prose and in a table cell. */
  show: (x: number) => TML;
  cell: (x: number) => string;
  tex: (x: number) => string;
  unit: string;
  say: (p: ChangeParams, F: TML, T: TML) => TML;
}

const CHANGE: Record<PctCtx, ChangeProfile> = {
  // Bolt-ons and a tune: a few percent to about 25% on a stock engine of 150 to 450 hp.
  engine: {
    dir: 'up', unit: 'hp', show: (x) => d(x), cell: (x) => `${d(x)} hp`, tex: dt,
    ok: (p) => p.from >= 150 && p.from <= 450 && isStep(p.from, 1) && isStep(p.to, 1) && p.to / p.from <= 1.3,
    say: (_p, F, T) => `A cold-air intake and a tune take your engine from ${F} hp to ${T} hp. What's the percent increase, to the nearest tenth of a percent?`,
  },
  // New tires have about 10/32 to 11/32 in of tread; 2/32 in is the legal limit in most states.
  car: {
    dir: 'down', unit: '32nds', show: (x) => M(`\\frac{${x}}{32}`), cell: (x) => `${x}/32 in`, tex: (x) => String(x),
    ok: (p) => [10, 11].includes(p.from) && p.to >= 2 && p.to <= 8 && isStep(p.to, 1),
    say: (_p, F, T) => `New, your tires had ${F} in of tread. Now they have ${T} in. By what percent has the tread depth decreased, to the nearest tenth of a percent?`,
  },
  shop: {
    dir: 'any', unit: 'dollars', show: usd, cell: (x) => `${x.toFixed(2)} dollars`, tex: centsT,
    ok: (p) => p.from >= 20 && p.from <= 400 && isStep(p.from * 100, 1) && isStep(p.to * 100, 1) && Math.abs(p.to - p.from) / p.from <= 0.4,
    say: (p, F, T) => (p.to < p.from
      ? `A floor jack you've been watching drops from ${F} to ${T}. What's the percent decrease in price, to the nearest tenth of a percent?`
      : `The price of a socket set goes up from ${F} to ${T}. What's the percent increase, to the nearest tenth of a percent?`),
  },
  // Kart lap times: about 40 to 60 s, improving a few seconds with practice.
  kart: {
    dir: 'down', unit: 's', show: (x) => d(x), cell: (x) => `${d(x)} s`, tex: dt,
    ok: (p) => p.from >= 40 && p.from <= 60 && isStep(p.from, 0.1) && isStep(p.to, 0.1) && p.from - p.to <= 5,
    say: (_p, F, T) => `After a day of practice, your best kart lap dropped from ${F} s to ${T} s. What's the percent decrease in lap time, to the nearest tenth of a percent?`,
  },
  // Camera drones: 25 to 34 minutes new, losing a few minutes as the battery ages.
  drone: {
    dir: 'down', unit: 'min', show: (x) => d(x), cell: (x) => `${d(x)} min`, tex: dt,
    ok: (p) => p.from >= 25 && p.from <= 34 && isStep(p.from, 1) && isStep(p.to, 1) && p.from - p.to >= 2 && p.from - p.to <= 9,
    say: (_p, F, T) => `When the battery was new, your drone flew ${F} minutes on a charge. Now it flies ${T} minutes. What's the percent decrease in flight time, to the nearest tenth of a percent?`,
  },
  // Bikes: about 18 to 30 lb, losing a pound or more with lighter parts.
  bike: {
    dir: 'down', unit: 'lb', show: (x) => d(x), cell: (x) => `${d(x)} lb`, tex: dt,
    ok: (p) => p.from >= 18 && p.from <= 30 && isStep(p.from, 0.1) && isStep(p.to, 0.1) && p.from - p.to >= 0.5 && p.from - p.to <= 5,
    say: (_p, F, T) => `New wheels and tires take your bike from ${F} lb to ${T} lb. What's the percent decrease in weight, to the nearest tenth of a percent?`,
  },
};

/** '=' when x is exact at `places`, otherwise '≈'. */
const approx = (x: number, places: number): string => (same(roundTo(x, places), x) ? '=' : '\\approx');

const changePct = (p: ChangeParams) => (100 * Math.abs(p.to - p.from)) / p.from;
const diffOf = (p: ChangeParams) => roundTo(Math.abs(p.to - p.from), 4);

function changeFits(p: ChangeParams, ctx: PctCtx): boolean {
  const P = CHANGE[ctx];
  if (same(p.from, p.to) || p.from <= 0 || p.to <= 0) return false;
  if (P.dir === 'up' && p.to < p.from) return false;
  if (P.dir === 'down' && p.to > p.from) return false;
  return P.ok(p);
}

function changePrompt(p: ChangeParams, ctx: PctCtx): TML {
  const P = CHANGE[ctx];
  return P.say(p, P.show(p.from), P.show(p.to));
}

function changeWork(p: ChangeParams, ctx: PctCtx): Worked {
  const P = CHANGE[ctx];
  const x = changePct(p);
  const diff = diffOf(p);
  const up = p.to > p.from;
  return {
    lines: [
      `The change: ${M(`${P.tex(up ? p.to : p.from)} - ${P.tex(up ? p.from : p.to)} = ${P.tex(diff)}`)}.`,
      `Divide by the starting value: ${M(`${P.tex(diff)} \\div ${P.tex(p.from)} \\approx ${dt(roundTo(diff / p.from, 4))}`)}.`,
      `Times 100 for a percent, then round: ${M(`\\approx ${pcT(roundTo(x, 1))}`)}.`,
    ],
    answer: `${pc(roundTo(x, 1))} ${up ? 'increase' : 'decrease'}`,
    check: `Sense check: ${pc(roundTo(x, 1))} of ${P.show(p.from)} is about ${M(`${dt(roundTo(x / 100, 3))} \\times ${P.tex(p.from)} \\approx ${dt(roundTo((x / 100) * p.from, 2))}`)}, which matches the change of ${P.show(diff)}.`,
  };
}

function changeExample(avoid: number): { text: TML; fig: FigureSpec } {
  const [a, b, x] = pickSafe([[50, 60, 20, 10, 0.2], [80, 100, 25, 20, 0.25], [40, 30, 25, 10, 0.25], [200, 150, 25, 50, 0.25]], avoid);
  const up = b > a;
  return {
    text: `Going from ${a} to ${b} is a change of ${Math.abs(b - a)}, and ${M(`${Math.abs(b - a)} \\div ${a} = ${dt(x / 100)}`)}, a ${x}% ${up ? 'increase' : 'decrease'}.`,
    fig: table(['', 'value'], [['before', String(a)], ['after', String(b)], ['change', `${up ? '+' : '−'}${Math.abs(b - a)} = ${x}%`]]),
  };
}

function changeBuild(p: ChangeParams, ctx: PctCtx): Built {
  const P = CHANGE[ctx];
  const x = changePct(p);
  const diff = diffOf(p);
  const up = p.to > p.from;
  const word = up ? 'increase' : 'decrease';
  const answer = rounded(x, 1, '%');
  const fromNew = (100 * diff) / p.to;
  const ratio = (100 * p.to) / p.from;
  const R = new Rules(x, 0.05)
    .at('percent-base', fromNew, isNum(fromNew), `You divided the change by the new value, ${P.show(p.to)}. Percent change always compares with where you started, so divide by the starting value, ${P.show(p.from)}.`)
    .at('percent-as-whole', diff / p.from, isNum(diff / p.from), `That's the change as a decimal. One more step: multiply by 100 to make it a percent.`, true)
    .at('unknown', ratio, isNum(ratio), `That's the new value as a percent of the old one. The ${word} is how far that is from 100%. Or find the change first, then divide it by the starting value.`)
    .at('unknown', diff, isNum(diff), `That's the change itself, in ${P.unit}. The question wants it as a percent of the starting value: divide by ${P.show(p.from)}, then multiply by 100.`);
  R.add(rule('sign-error', within(-x, 0.05), `Right size. The question already says “${word}”, so give it as a positive number.`, true));
  const cut = cutTo(x, 1);
  if (Math.abs(cut - roundTo(x, 1)) > 1e-9) R.add(rule('arithmetic', within(cut, 1e-9), `So close. You cut it off after the tenths instead of rounding. The next digit is 5 or more, so round the tenths up.`, true));
  R.add(rule('arithmetic', slip(x), `Close. The method is right, so check the arithmetic and the rounding.`));
  const ex = changeExample(x);
  const big = up ? p.to : p.from;
  const small = up ? p.from : p.to;
  return {
    figure: table(['', P.unit === '32nds' ? 'tread' : P.unit === 'dollars' ? 'price' : P.unit], [['before', P.cell(p.from)], ['after', P.cell(p.to)], ['change', '?']]),
    figureCaption: `Before and after: what percent ${word}?`,
    answer,
    steps: [
      numStep('change', up ? `How much did it go up? Subtract.` : `How much did it go down? Subtract.`, diff, P.unit === '32nds' ? '32nds' : P.unit,
        `${M(`${P.tex(big)} - ${P.tex(small)} = ${P.tex(diff)}`)}. The change is the gap between the two values, so it's always positive here.`,
        [rule('sign-error', isNum(-diff), `Right size. Give the size of the change as a positive number; the question already tells you which way it went.`, true)]),
      roundStep('divide', `Divide the change by the starting value, ${P.show(p.from)}. Round to the nearest thousandth.`, diff / p.from, 3, '',
        `The starting value is the base: ${M(`${P.tex(diff)} \\div ${P.tex(p.from)} ${approx(diff / p.from, 3)} ${dt(roundTo(diff / p.from, 3))}`)}.`,
        [rule('percent-base', within(diff / p.to, 0.0005), `That's the change divided by the new value. Percent change measures from where you started: divide by ${P.show(p.from)}.`)]),
      roundStep('percent', `Multiply by 100 to write it as a percent, to the nearest tenth.`, x, 1, '%',
        `Per hundred: ${M(`${dt(roundTo(diff / p.from, 4))} \\times 100 ${approx(x, 1)} ${dt(roundTo(x, 1))}`)}.`, R.list),
    ],
    bigIdea: {
      text: `Percent change compares the change with where you started: change divided by the starting value, times 100. ${ex.text} The base is always the before value, whichever way it went.`,
      figure: ex.fig,
    },
    firstStep: `Find the change first: the bigger value minus the smaller one.`,
    diagnose: (q: ParsedAnswer) => judge(q, answer, {
      right: `Right: the change is ${P.show(diff)}, and ${M(`${P.tex(diff)} \\div ${P.tex(p.from)} \\approx ${dt(roundTo(diff / p.from, 4))}`)}, a ${pc(roundTo(x, 1))} ${word}.`,
      rules: R.list,
      otherwise: `Not quite. Find the change, divide it by the starting value ${P.show(p.from)}, then multiply by 100.`,
    }),
  };
}

function randomChange(rng: Rng, ctx: PctCtx, like?: ChangeParams): ChangeParams {
  return attempt(160, () => {
    let p: ChangeParams;
    switch (ctx) {
      case 'engine': {
        const from = rng.int(150, 450);
        p = { from, to: Math.round(from * (1 + rng.int(3, 25) / 100)) + rng.int(-2, 2) };
        break;
      }
      case 'car': p = { from: rng.pick([10, 11]), to: rng.int(2, 8) }; break;
      case 'shop': {
        const from = rng.int(20, 300) + 0.99;
        const to = Math.round(from * (1 + (rng.chance(0.6) ? -1 : 1) * rng.int(5, 35) / 100)) + 0.99;
        p = { from: roundTo(from, 2), to: roundTo(to, 2) };
        break;
      }
      case 'kart': {
        const from = rng.int(400, 600) / 10;
        p = { from, to: roundTo(from - rng.int(5, 50) / 10, 1) };
        break;
      }
      case 'drone': {
        const from = rng.int(25, 34);
        p = { from, to: from - rng.int(2, 9) };
        break;
      }
      case 'bike': {
        const from = rng.int(180, 300) / 10;
        p = { from, to: roundTo(from - rng.int(5, 50) / 10, 1) };
        break;
      }
    }
    if (like && Math.abs(changePct(p) - changePct(like)) < 0.1) return null;
    return changeFits(p, ctx) ? p : null;
  }, { from: 240, to: 276 });
}

export const changePercent = defineChecked<ChangeParams, PctCtx>({
  id: 'w3.change.percent',
  skillId: 'w3.percent-change',
  contexts: ['engine', 'car', 'shop', 'kart', 'drone', 'bike'],
  targets: ['percent-base', 'percent-as-whole', 'sign-error', 'arithmetic'],
  calculator: true,
  curated: [
    { context: 'engine', params: { from: 240, to: 276 } },
    { context: 'car', params: { from: 10, to: 4 } },
    { context: 'shop', params: { from: 89.99, to: 69.99 } },
    { context: 'drone', params: { from: 30, to: 26 } },
    { context: 'engine', params: { from: 310, to: 347 } },
    { context: 'kart', params: { from: 52.4, to: 49.8 } },
    { context: 'shop', params: { from: 129.99, to: 99.99 } },
    { context: 'bike', params: { from: 24.5, to: 21.8 } },
    { context: 'car', params: { from: 11, to: 3 } },
    { context: 'shop', params: { from: 64.99, to: 74.99 } },
  ],
  random: (rng, ctx, like) => randomChange(rng, ctx, like),
  fits: changeFits,
  key: (p) => `${p.from}|${p.to}`,
  prompt: changePrompt,
  work: changeWork,
  build: changeBuild,
});

/* ════════════════════════════════════════════════════════════════════════════
 * w3.change.new-value: from, up or down by pct%.
 * ════════════════════════════════════════════════════════════════════════════ */

type NewCtx = 'engine' | 'bike' | 'shop' | 'drone' | 'printer' | 'robot';

export interface NewParams {
  from: number;
  pct: number;
  up: boolean;
}

interface NewProfile {
  dir: 'up' | 'down' | 'any';
  pcts: number[];
  from: (x: number) => boolean;
  places: number;
  unit: string;
  money?: boolean;
  label: string;
  say: (p: NewParams, F: TML) => TML;
}

const NEW: Record<NewCtx, NewProfile> = {
  // Turbo kits on small engines: about 20 to 50% more power.
  engine: {
    dir: 'up', pcts: [20, 25, 30, 35, 40, 50], from: (x) => x >= 120 && x <= 400 && isStep(x, 10), places: 0, unit: 'hp', label: 'hp',
    say: (p, F) => `A turbo kit adds about ${pc(p.pct)} to your engine's ${F} hp. About how much horsepower will it make?`,
  },
  // Road tires run about 70 to 110 psi and lose a few percent a day.
  bike: {
    dir: 'down', pcts: [5, 10, 15, 20, 25], from: (x) => x >= 60 && x <= 110 && isStep(x, 5), places: 1, unit: 'psi', label: 'psi',
    say: (p, F) => `You pumped your road bike's tires to ${F} psi. A week later they've lost ${pc(p.pct)} of that pressure. What's the pressure now?`,
  },
  shop: {
    dir: 'any', pcts: [10, 15, 20, 25, 30, 40], from: (x) => x >= 20 && x <= 250 && isStep(x, 1), places: 2, unit: 'dollars', money: true, label: 'price',
    say: (p, F) => (p.up
      ? `A torque wrench costs ${F} before tax. With ${pc(p.pct)} sales tax added, what do you pay?`
      : `A torque wrench that costs ${F} goes on sale for ${pc(p.pct)} off. What's the sale price?`),
  },
  // Hobby LiPo packs lose roughly 10 to 25% of their capacity over a few hundred charges.
  drone: {
    dir: 'down', pcts: [10, 15, 20, 25], from: (x) => x >= 2000 && x <= 6000 && isStep(x, 100), places: 0, unit: 'mAh', label: 'mAh',
    say: (p, F) => `Your drone battery held ${F} mAh when it was new. After a few hundred charges it has lost ${pc(p.pct)} of its capacity. How many mAh does it hold now?`,
  },
  printer: {
    dir: 'any', pcts: [10, 20, 25, 50], from: (x) => x >= 40 && x <= 120 && isStep(x, 10), places: 1, unit: 'mm/s', label: 'mm/s',
    say: (p, F) => (p.up
      ? `Your 3D printer prints at ${F} mm/s. You raise the speed by ${pc(p.pct)}. What's the new speed?`
      : `Your 3D printer prints at ${F} mm/s, but the corners look rough. You slow it down by ${pc(p.pct)}. What's the new speed?`),
  },
  // Competition robots: about 8 to 18 ft/s top speed.
  robot: {
    dir: 'up', pcts: [10, 20, 25, 50], from: (x) => x >= 8 && x <= 14 && isStep(x, 0.5), places: 2, unit: 'ft/s', label: 'ft/s',
    say: (p, F) => `A gear swap makes your robot ${pc(p.pct)} faster than its old top speed of ${F} ft/s. What's the new top speed?`,
  },
};

const newOf = (p: NewParams) => roundTo(p.from * (1 + (p.up ? 1 : -1) * (p.pct / 100)), 6);
const amountOf = (p: NewParams) => roundTo((p.from * p.pct) / 100, 6);

function newFits(p: NewParams, ctx: NewCtx): boolean {
  const P = NEW[ctx];
  if (P.dir === 'up' && !p.up) return false;
  if (P.dir === 'down' && p.up) return false;
  if (ctx === 'shop' && p.up && p.pct > 10) return false;
  const x = newOf(p);
  return (P.pcts.includes(p.pct) || (ctx === 'shop' && p.up && [6, 7, 8].includes(p.pct))) && P.from(p.from) && same(roundTo(x, P.places), x);
}

const showOf = (P: NewProfile, x: number): TML => (P.money ? usd(x) : d(x));
const texOf = (P: NewProfile, x: number): string => (P.money ? centsT(x) : dt(x));

function newPrompt(p: NewParams, ctx: NewCtx): TML {
  const P = NEW[ctx];
  return P.say(p, P.money ? usd(p.from) : d(p.from));
}

function newWork(p: NewParams, ctx: NewCtx): Worked {
  const P = NEW[ctx];
  const amt = amountOf(p);
  const x = newOf(p);
  return {
    lines: [
      `${pc(p.pct)} of ${showOf(P, p.from)}: ${M(`${dt(p.pct / 100)} \\times ${texOf(P, p.from)} = ${texOf(P, amt)}`)}.`,
      `${p.up ? 'Add it on' : 'Take it off'}: ${M(`${texOf(P, p.from)} ${p.up ? '+' : '-'} ${texOf(P, amt)} = ${texOf(P, x)}`)}.`,
    ],
    answer: P.money ? usd(x) : `${d(x)} ${P.unit}`,
    check: `Sense check: one step does it too: ${M(`${texOf(P, p.from)} \\times ${dt(1 + (p.up ? 1 : -1) * (p.pct / 100))} = ${texOf(P, x)}`)}.`,
  };
}

function newBuild(p: NewParams, ctx: NewCtx): Built {
  const P = NEW[ctx];
  const amt = amountOf(p);
  const x = newOf(p);
  const answer = exact(x, P.unit);
  const other = roundTo(p.from * (1 + (p.up ? -1 : 1) * (p.pct / 100)), 6);
  const R = new Rules(x)
    .at('unknown', amt, isNum(amt), `That's the ${p.up ? 'increase' : 'decrease'} itself, ${pc(p.pct)} of ${showOf(P, p.from)}. One more step: ${p.up ? 'add it to' : 'take it away from'} the starting value.`)
    .at('sign-error', other, isNum(other), `You went the wrong way: that's ${p.up ? 'less' : 'more'} than where you started. ${p.up ? 'An increase adds' : 'A decrease takes away'} the ${pc(p.pct)}.`)
    .at('percent-as-whole', p.from + (p.up ? 1 : -1) * p.pct, isNum(p.from + (p.up ? 1 : -1) * p.pct), `You ${p.up ? 'added' : 'took away'} ${p.pct}, the percent itself. ${pc(p.pct)} means ${p.pct} out of every 100, so first find ${pc(p.pct)} of ${showOf(P, p.from)}.`)
    .at('percent-as-whole', p.from * p.pct, isNum(p.from * p.pct), `You multiplied by ${p.pct}. ${pc(p.pct)} is ${p.pct} hundredths, ${d(p.pct / 100)} as a decimal.`)
    .at('percent-as-whole', p.from * (1 + p.pct), isNum(p.from * (1 + p.pct)), `You multiplied by ${1 + p.pct}. The multiplier for a ${pc(p.pct)} increase is ${M(`1 + ${dt(p.pct / 100)}`)}: the percent goes in as a decimal.`);
  R.add(rule('arithmetic', slip(x), `Close. The method is right, so check the arithmetic.`));
  const [np, nw, nc, nn] = pickSafe([[10, 60, 6, 66], [20, 50, 10, 60], [25, 40, 10, 50]], x);
  const figure: FigureSpec = p.up
    ? table(['', P.label], [['before', P.money ? `${p.from.toFixed(2)} dollars` : `${d(p.from)} ${P.unit}`], ['change', `+${pc(p.pct)}`], ['after', '?']])
    : { kind: 'percent-bar', percent: 100 - p.pct, wholeLabel: `before: ${P.money ? `${p.from.toFixed(2)} dollars` : `${d(p.from)} ${P.unit}`}`, partLabel: 'after: ?' };
  return {
    figure,
    figureCaption: p.up ? `Start at ${P.money ? `${p.from.toFixed(2)} dollars` : `${d(p.from)} ${P.unit}`}, up ${pc(p.pct)}` : `Start at 100%, take away ${pc(p.pct)}`,
    answer,
    steps: [
      numStep('amount', `How much is ${pc(p.pct)} of ${showOf(P, p.from)}?`, amt, P.unit,
        `${M(`${dt(p.pct / 100)} \\times ${texOf(P, p.from)} = ${texOf(P, amt)}`)}: change the percent to a decimal and multiply.`,
        [rule('percent-as-whole', isNum(p.from * p.pct), `You multiplied by ${p.pct}. Write ${pc(p.pct)} as a decimal, ${d(p.pct / 100)}, first.`)]),
      numStep('apply', p.up ? `Add that to ${showOf(P, p.from)}. What's the new value?` : `Take that away from ${showOf(P, p.from)}. What's the new value?`, x, P.unit,
        `${p.up ? 'An increase adds the change on' : 'A decrease takes the change off'}: ${M(`${texOf(P, p.from)} ${p.up ? '+' : '-'} ${texOf(P, amt)} = ${texOf(P, x)}`)}.`, R.list),
    ],
    bigIdea: {
      text: `A percent change is a percent of the starting value, added on or taken off. A ${np}% increase on ${nw} adds ${M(`${dt(np / 100)} \\times ${nw} = ${nc}`)}, giving ${nn}. The shortcut: multiply by 1 plus the decimal for an increase, or 1 minus it for a decrease.`,
      figure: table(['', 'value'], [['before', String(nw)], ['change', `+${np}% = +${nc}`], ['after', String(nn)]]),
    },
    firstStep: `Find ${pc(p.pct)} of ${showOf(P, p.from)} first: change ${pc(p.pct)} to a decimal and multiply.`,
    diagnose: (q: ParsedAnswer) => judge(q, answer, {
      right: `Right: ${pc(p.pct)} of ${showOf(P, p.from)} is ${showOf(P, amt)}, so the new value is ${P.money ? usd(x) : `${d(x)} ${P.unit}`}.`,
      rules: R.list,
      otherwise: `Not quite. Find ${pc(p.pct)} of ${showOf(P, p.from)}, then ${p.up ? 'add it on' : 'take it off'}.`,
    }),
  };
}

function randomNew(rng: Rng, ctx: NewCtx, like?: NewParams): NewParams {
  const P = NEW[ctx];
  return attempt(160, () => {
    const up = P.dir === 'up' ? true : P.dir === 'down' ? false : rng.chance(0.5);
    let from: number;
    switch (ctx) {
      case 'engine': from = rng.int(12, 40) * 10; break;
      case 'bike': from = rng.int(12, 22) * 5; break;
      case 'shop': from = rng.int(20, 250); break;
      case 'drone': from = rng.int(20, 60) * 100; break;
      case 'printer': from = rng.int(4, 12) * 10; break;
      case 'robot': from = rng.int(16, 28) / 2; break;
    }
    const pct = ctx === 'shop' && up ? rng.pick([6, 7, 8]) : rng.pick(P.pcts);
    const p = { from, pct, up };
    if (like && same(newOf(p), newOf(like))) return null;
    return newFits(p, ctx) ? p : null;
  }, { from: 80, pct: 15, up: false });
}

export const changeNewValue = defineChecked<NewParams, NewCtx>({
  id: 'w3.change.new-value',
  skillId: 'w3.percent-change',
  contexts: ['engine', 'bike', 'shop', 'drone', 'printer', 'robot'],
  targets: ['sign-error', 'percent-as-whole', 'arithmetic'],
  curated: [
    { context: 'bike', params: { from: 80, pct: 15, up: false } },
    { context: 'engine', params: { from: 180, pct: 35, up: true } },
    { context: 'shop', params: { from: 60, pct: 25, up: false } },
    { context: 'drone', params: { from: 5000, pct: 20, up: false } },
    { context: 'printer', params: { from: 60, pct: 25, up: true } },
    { context: 'robot', params: { from: 12, pct: 25, up: true } },
    { context: 'shop', params: { from: 85, pct: 8, up: true } },
    { context: 'bike', params: { from: 95, pct: 10, up: false } },
    { context: 'engine', params: { from: 260, pct: 40, up: true } },
    { context: 'printer', params: { from: 90, pct: 20, up: false } },
  ],
  random: (rng, ctx, like) => randomNew(rng, ctx, like),
  fits: newFits,
  key: (p) => `${p.from}|${p.pct}|${p.up}`,
  prompt: newPrompt,
  work: newWork,
  build: newBuild,
});
