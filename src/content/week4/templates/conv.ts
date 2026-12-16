/* The Week 4 conversion engine. A problem is a starting amount and a chain of conversion
 * factors (each a fraction equal to one). From that one description the engine writes the
 * prompt, the unit-chain figure, the guided steps (pick the factor, the halfway amount, the
 * result), the misconception checks (a factor upside down, a missed link, a length factor used
 * for an area or volume, the decimal point one place off) and the worked solution.
 *
 * Three template shapes use it: typed conversions (convTemplate), "which factor?" choices
 * (pickTemplate) and "which answer is sensible?" estimates (senseTemplate). */
import type { ContextId, FigureSpec, GuidedStep, MistakeTag, ParsedAnswer, SkillId, TML } from '../../../types';
import { attempt, cap, choiceAnswer, judge, rule, slip, step, type Built, type DefinedTemplate, type Rng, type Worked } from '../../shared/kit';
import {
  M, Rules, arrange, choiceStep, cutTo, d, defineChecked, dt, exact, isClean, optionRules, pickSafe, placeName,
  roundTo, rounded, same, sig3, typed, within, type Option,
} from './util';

/* ── Units ────────────────────────────────────────────────────────────── */

export interface Unit {
  /** Short, plain text: "ft", "in²", "mph". */
  s: string;
  /** TeX: "\text{ft}". */
  tex: string;
  one: string;
  many: string;
  /** Metric: the power of ten of one of these in the base unit (mm is −3). */
  exp?: number;
}

const u = (s: string, tex: string, one: string, many: string, exp?: number): Unit => (exp === undefined ? { s, tex, one, many } : { s, tex, one, many, exp });

export const U = {
  in: u('in', '\\text{in}', 'inch', 'inches'),
  ft: u('ft', '\\text{ft}', 'foot', 'feet'),
  yd: u('yd', '\\text{yd}', 'yard', 'yards'),
  mi: u('mi', '\\text{mi}', 'mile', 'miles'),
  mm: u('mm', '\\text{mm}', 'millimeter', 'millimeters', -3),
  cm: u('cm', '\\text{cm}', 'centimeter', 'centimeters', -2),
  m: u('m', '\\text{m}', 'meter', 'meters', 0),
  km: u('km', '\\text{km}', 'kilometer', 'kilometers', 3),
  g: u('g', '\\text{g}', 'gram', 'grams', 0),
  kg: u('kg', '\\text{kg}', 'kilogram', 'kilograms', 3),
  mL: u('mL', '\\text{mL}', 'milliliter', 'milliliters', -3),
  L: u('L', '\\text{L}', 'liter', 'liters', 0),
  cc: u('cc', '\\text{cc}', 'cubic centimeter', 'cubic centimeters', -3),
  s: u('s', '\\text{s}', 'second', 'seconds'),
  min: u('min', '\\text{min}', 'minute', 'minutes'),
  h: u('h', '\\text{h}', 'hour', 'hours'),
  oz: u('oz', '\\text{oz}', 'ounce', 'ounces'),
  lb: u('lb', '\\text{lb}', 'pound', 'pounds'),
  gal: u('gal', '\\text{gal}', 'gallon', 'gallons'),
  in2: u('in²', '\\text{in}^2', 'square inch', 'square inches'),
  ft2: u('ft²', '\\text{ft}^2', 'square foot', 'square feet'),
  yd2: u('yd²', '\\text{yd}^2', 'square yard', 'square yards'),
  mm2: u('mm²', '\\text{mm}^2', 'square millimeter', 'square millimeters'),
  cm2: u('cm²', '\\text{cm}^2', 'square centimeter', 'square centimeters'),
  m2: u('m²', '\\text{m}^2', 'square meter', 'square meters'),
  in3: u('in³', '\\text{in}^3', 'cubic inch', 'cubic inches'),
  cm3: u('cm³', '\\text{cm}^3', 'cubic centimeter', 'cubic centimeters'),
  mph: u('mph', '\\text{mi/h}', 'mile per hour', 'miles per hour'),
  fth: u('ft/h', '\\text{ft/h}', 'foot per hour', 'feet per hour'),
  fts: u('ft/s', '\\text{ft/s}', 'foot per second', 'feet per second'),
  rpm: u('RPM', '\\text{rev/min}', 'revolution per minute', 'revolutions per minute'),
  revs: u('rev/s', '\\text{rev/s}', 'revolution per second', 'revolutions per second'),
  kmh: u('km/h', '\\text{km/h}', 'kilometer per hour', 'kilometers per hour'),
  Lh: u('L/h', '\\text{L/h}', 'liter per hour', 'liters per hour'),
  Lmin: u('L/min', '\\text{L/min}', 'liter per minute', 'liters per minute'),
  galh: u('gal/h', '\\text{gal/h}', 'gallon per hour', 'gallons per hour'),
} as const;

/* ── Factors ──────────────────────────────────────────────────────────── */

/** The length factor an area or volume factor is built from, and its power. */
export interface Lin {
  top: number;
  tu: Unit;
  bot: number;
  bu: Unit;
  pow: 2 | 3;
}

/** A conversion factor: (top tu) / (bot bu), a fraction equal to one. */
export interface Factor {
  top: number;
  tu: Unit;
  bot: number;
  bu: Unit;
  /** The change happens in the bottom of a rate (per hour to per second): the unit that cancels sits on top. */
  den?: boolean;
  lin?: Lin;
  /** The unit you hold after this factor. */
  to: Unit;
}

/** top tu over bot bu, leaving `to`. */
export const fac = (top: number, tu: Unit, bot: number, bu: Unit, to: Unit = tu, den = false): Factor => (den ? { top, tu, bot, bu, den, to } : { top, tu, bot, bu, to });

/** A metric prefix move, from `from` to `to` (both with exp). */
export function metricFac(from: Unit, to: Unit): Factor {
  const k = from.exp! - to.exp!;
  return k > 0 ? fac(10 ** k, to, 1, from) : fac(1, to, 10 ** -k, from);
}

/** An area or volume factor from a length factor: (top tu / bot bu)^pow, in the units tuP over buP. */
export function powFac(top: number, tu: Unit, bot: number, bu: Unit, pow: 2 | 3, tuP: Unit, buP: Unit): Factor {
  return { top: top ** pow, tu: tuP, bot: bot ** pow, bu: buP, lin: { top, tu, bot, bu, pow }, to: tuP };
}

const mult = (f: Factor): number => f.top / f.bot;
export const killOf = (f: Factor): Unit => (f.den ? f.tu : f.bu);
export const makeOf = (f: Factor): Unit => (f.den ? f.bu : f.tu);
const qty = (n: number, unit: Unit): string => `${dt(n)}\\,${unit.tex}`;
const amount = (n: number, unit: Unit): string => `${d(n)} ${same(n, 1) ? unit.one : unit.many}`;
const sup = (pow: number): string => (pow === 2 ? '²' : '³');

/** The factor in TeX, with units: \frac{12\,\text{in}}{1\,\text{ft}}. */
export function ftex(f: Factor, pow?: number): string {
  if (f.lin) return `\\left(\\frac{${qty(f.lin.top, f.lin.tu)}}{${qty(f.lin.bot, f.lin.bu)}}\\right)^${pow ?? f.lin.pow}`;
  return `\\frac{${qty(f.top, f.tu)}}{${qty(f.bot, f.bu)}}`;
}

/** The factor in TeX, numbers only. */
const ntex = (f: Factor): string => (f.lin ? `\\left(\\frac{${dt(f.lin.top)}}{${dt(f.lin.bot)}}\\right)^${f.lin.pow}` : `\\frac{${dt(f.top)}}{${dt(f.bot)}}`);

/** The figure label: "5,280 ft / 1 mi", "(12 in / 1 ft)²". */
const label = (f: Factor): string => (f.lin ? `(${d(f.lin.top)} ${f.lin.tu.s} / ${d(f.lin.bot)} ${f.lin.bu.s})${sup(f.lin.pow)}` : `${d(f.top)} ${f.tu.s} / ${d(f.bot)} ${f.bu.s}`);

const flip = (f: Factor): Factor => ({
  ...f, top: f.bot, tu: f.bu, bot: f.top, bu: f.tu,
  ...(f.lin ? { lin: { ...f.lin, top: f.lin.bot, tu: f.lin.bu, bot: f.lin.top, bu: f.lin.tu } } : {}),
});

/** The units kept but the numbers swapped: not equal to one. */
const notOne = (f: Factor): Factor => ({ ...f, top: f.bot, bot: f.top });

/** How the two units of a factor compare: "each foot is 12 inches". */
export function eachLine(f: Factor): string {
  if (f.lin) {
    const L = f.lin;
    const r = L.top / L.bot;
    const [big, small, k] = r >= 1 ? [L.bu, L.tu, r] : [L.tu, L.bu, 1 / r];
    const [bigP, smallP] = r >= 1 ? [f.bu, f.tu] : [f.tu, f.bu];
    const kk = k ** L.pow;
    return `one ${big.one} is ${d(k)} ${small.many}, so one ${bigP.one} is ${d(k)}${sup(L.pow)} = ${isClean(kk) ? '' : 'about '}${d(isClean(kk) ? kk : roundTo(kk, 2))} ${smallP.many}`;
  }
  const r = mult(f);
  return r >= 1 ? `each ${f.bu.one} is ${amount(r, f.tu)}` : `each ${f.tu.one} is ${amount(1 / r, f.bu)}`;
}

/** Every number a hint or feedback line may show for a factor (an answer must not be one of them). */
function factorNumbers(f: Factor): number[] {
  const r = mult(f);
  const out = [f.top, f.bot, r, 1 / r];
  if (f.lin) {
    const k = f.lin.top / f.lin.bot;
    const kk = Math.max(k, 1 / k);
    out.push(f.lin.top, f.lin.bot, kk, kk ** f.lin.pow, roundTo(kk ** f.lin.pow, 2), kk ** 2);
  }
  return out;
}

/** "the number should get bigger" for one factor, in words that suit plain amounts and rates. */
function stepEffect(f: Factor): string {
  const dir = mult(f) > 1 ? 'bigger' : 'smaller';
  const K = killOf(f);
  const Mk = makeOf(f);
  return f.den
    ? `so a rate per ${Mk.one} is ${dir} than the same rate per ${K.one}`
    : `so changing ${K.many} to ${Mk.many} should make the number ${dir}`;
}

/* ── Items ────────────────────────────────────────────────────────────── */

export interface Item {
  /** The setup, with the starting amount: "You cut a 7 ft length of steel tube." */
  scene: (v: string) => TML;
  /** The typed question: "How long is it in inches?" */
  q: TML;
  from: Unit;
  to: Unit;
  chain: Factor[];
  /** Realistic starting amounts. */
  values: number[];
  /** Conversion facts given in the prompt: "Use 1 mi = 5,280 ft." */
  facts?: TML;
  /** Round the result to this many decimal places (undefined: the answer is exact). */
  places?: number;
}

export interface ConvParams {
  /** Index into the context's item list. */
  item: number;
  value: number;
}

/** A hint-rung-1 picture: a short idea with a figure (several, so one can avoid the answer). */
export interface Idea {
  text: TML;
  figure: FigureSpec;
}

/** The amounts along the chain: the start, after each factor. */
export function along(it: Item, v: number): number[] {
  const out = [v];
  for (const f of it.chain) {
    const x = (out[out.length - 1] * f.top) / f.bot;
    out.push(isClean(x) ? roundTo(x, 6) : x);
  }
  return out;
}

export const answerOf = (it: Item, v: number): number => along(it, v)[it.chain.length];

/** Near a rounding boundary (where 1.609 vs 1.609344 could change the rounded digit). */
const onEdge = (x: number, places: number): boolean => {
  const t = x * 10 ** places;
  return Math.abs(t - Math.floor(t) - 0.5) < 0.03;
};

/** The item's numbers are clean, realistic, and no hint number gives the answer away. */
export function itemFits(it: Item | undefined, v: number): boolean {
  if (!it || !it.values.some((x) => same(x, v))) return false;
  const a = answerOf(it, v);
  if (!Number.isFinite(a) || a <= 0) return false;
  if (it.places === undefined ? !isClean(a) : onEdge(a, it.places)) return false;
  const shown = it.places === undefined ? a : roundTo(a, it.places);
  const shows = [v, ...it.chain.flatMap(factorNumbers), ...along(it, v).slice(1, -1)];
  return !shows.some((x) => same(x, a) || same(x, shown));
}

/** The prompt for a typed conversion. */
export function convPrompt(it: Item, v: number): TML {
  const tail = [it.facts, it.places !== undefined ? `Round to ${placeName(it.places)}.` : undefined].filter(Boolean).join(' ');
  return `${it.scene(d(v))} ${it.q}${tail ? ` ${tail}` : ''}`;
}

const isMetric = (it: Item): boolean => it.chain.length === 1 && it.from.exp !== undefined && it.to.exp !== undefined;

/* ── Figures ──────────────────────────────────────────────────────────── */

/** The route from start unit to goal. The factors stay hidden ("× ?") unless `reveal` is set:
 *  building the factor is the skill, so the up-front picture never hands it over. */
export function chainFigure(it: Item, v: number, reveal = false): FigureSpec {
  return {
    kind: 'unit-chain',
    start: `${d(v)} ${it.from.s}`,
    steps: it.chain.map((f, i) => ({ factor: reveal ? label(f) : '?', to: i === it.chain.length - 1 ? `? ${f.to.s}` : f.to.s })),
  };
}

function metricFigure(it: Item): FigureSpec {
  return { kind: 'powers-of-ten', from: -3, to: 3, marks: [{ exp: it.from.exp!, label: `${it.from.s} (start)` }, { exp: it.to.exp!, label: `${it.to.s} (goal)` }] };
}

/* ── Choices ──────────────────────────────────────────────────────────── */

/** Options for "which factor?": the right one, upside down, not equal to one, or a length factor for an area. */
export function factorOptions(f: Factor): Option[] {
  const K = killOf(f);
  const opts: Option[] = [
    { text: M(ftex(f)), right: true },
    {
      text: M(ftex(flip(f))),
      tag: 'conversion-flipped',
      say: `With that one the ${K.many} don't cancel: they'd end up ${f.den ? 'on the bottom' : 'on top'} twice. Put the ${K.many} ${f.den ? 'on top' : 'on the bottom'} of the factor, opposite the ${K.many} you have.`,
    },
  ];
  if (f.lin) {
    const L = f.lin;
    opts.push({
      text: M(`\\frac{${qty(L.top, f.tu)}}{${qty(L.bot, f.bu)}}`),
      tag: 'squared-units',
      say: `Those are the numbers for a length. ${cap(eachLine(f))}, so the length factor has to be ${L.pow === 2 ? 'squared' : 'cubed'}.`,
    });
    if (L.pow === 3) {
      opts.push({ text: M(ftex(f, 2)), tag: 'squared-units', say: `Squaring is right for an area, but this is a volume. A cube has three edges, so the length factor is cubed.` });
    }
  } else {
    opts.push({
      text: M(ftex(notOne(f))),
      tag: 'unknown',
      say: `That fraction isn't equal to one: ${amount(f.bot, f.tu)} is not the same as ${amount(f.top, f.bu)}. A conversion factor is one amount written two ways, so its top and bottom must match.`,
    });
  }
  return opts;
}

const placesText = (n: number, dir: string): string => `${n} ${n === 1 ? 'place' : 'places'} to the ${dir}`;

function placesOptions(it: Item): Option[] {
  const f = it.chain[0];
  const k = it.from.exp! - it.to.exp!;
  const n = Math.abs(k);
  const dir = k > 0 ? 'right' : 'left';
  const opp = k > 0 ? 'left' : 'right';
  const wrongN = n === 2 ? 3 : 2;
  return [
    { text: cap(placesText(n, dir)), right: true },
    { text: cap(placesText(n, opp)), tag: 'conversion-flipped', say: `That moves the point the wrong way. ${cap(eachLine(f))}, so the number of ${it.to.many} should be ${k > 0 ? 'bigger' : 'smaller'} than the number of ${it.from.many}.` },
    { text: cap(placesText(wrongN, dir)), tag: 'decimal-place', say: `Right direction, wrong distance. ${cap(eachLine(f))}: one place for each zero in that number.` },
  ];
}

/* ── Typed conversions ────────────────────────────────────────────────── */

/** The misconception checks for a typed conversion's final answer. */
export function convRules(it: Item, v: number): Rules {
  const vals = along(it, v);
  const ans = vals[it.chain.length];
  const P = it.places;
  const R = new Rules(ans, P === undefined ? 1e-9 : 0.5 * 10 ** -P);
  const ms = it.chain.map(mult);
  const prod = (xs: number[]) => xs.reduce((x, y) => x * y, v);
  const many = it.chain.length > 1;
  it.chain.forEach((f, i) => {
    const w = prod(ms.map((x, j) => (j === i ? 1 / x : x)));
    const K = killOf(f);
    const say = many
      ? `The ${K.one}-to-${makeOf(f).one} factor went in upside down, so the ${K.many} didn't cancel. ${cap(eachLine(f))}, ${stepEffect(f)}.`
      : `That factor went in upside down, so the ${K.many} didn't cancel. ${cap(eachLine(f))}, ${stepEffect(f)}. Check which way yours moved.`;
    R.at('conversion-flipped', w, typed(w, P), say);
  });
  if (many) {
    const w = prod(ms.map((x) => 1 / x));
    R.at('conversion-flipped', w, typed(w, P), `Every factor went in upside down, so none of the units cancel. In each factor, put the unit you're getting rid of on the opposite side from where it sits in what you have.`);
    it.chain.forEach((f, i) => {
      const w2 = prod(ms.filter((_, j) => j !== i));
      R.at('missed-conversion', w2, typed(w2, P), `You left out a link: the ${killOf(f).many} never became ${makeOf(f).many}. In a chain every unit except ${it.to.many} has to cancel, so each change of unit needs its own factor.`);
    });
  }
  it.chain.forEach((f, i) => {
    if (!f.lin) return;
    const k = f.lin.top / f.lin.bot;
    for (let p = 1; p < f.lin.pow; p++) {
      const w = prod(ms.map((x, j) => (j === i ? k ** p : x)));
      const say = p === 1
        ? `You used the length factor once, but these are ${f.lin.pow === 2 ? 'square' : 'cubic'} units: ${eachLine(f)}. The length factor has to be ${f.lin.pow === 2 ? 'squared' : 'cubed'}.`
        : `You squared the length factor, but this is a volume, so it has to be cubed: ${eachLine(f)}.`;
      R.at('squared-units', w, typed(w, P), say);
    }
  });
  if (isMetric(it)) {
    const say = `The digits are right, but the decimal point is one place off. ${cap(eachLine(it.chain[0]))}, so count the places again.`;
    R.at('decimal-place', ans * 10, typed(ans * 10, P), say);
    R.at('decimal-place', ans / 10, typed(ans / 10, P), say);
  }
  R.at('missed-conversion', v, typed(v), `That's the number you started with. ${cap(it.from.many)} and ${it.to.many} are different sizes, so the same amount takes a different number of them.`);
  if (P !== undefined) {
    const c = cutTo(ans, P);
    if (!same(c, roundTo(ans, P))) R.add(rule('arithmetic', within(c, 1e-9), `So close. You cut the answer off instead of rounding. Look at the next digit: 5 or more rounds up.`, true));
  }
  R.add(rule('arithmetic', slip(ans), P === undefined ? `Close. Your factors look right, so check the multiplying and dividing.` : `Close. Your factors look right, so check the arithmetic and the rounding to ${placeName(P)}.`));
  return R;
}

const eqTex = (x: number): string => (isClean(x) ? `= ${dt(x)}` : `\\approx ${dt(x)}`);

export function convWork(it: Item, v: number): Worked {
  const vals = along(it, v);
  const ans = vals[it.chain.length];
  const P = it.places;
  const shown = P === undefined ? ans : roundTo(ans, P);
  const lines: TML[] = [`Set up the chain so every unit except ${it.to.many} cancels.${it.facts ? ` ${it.facts}` : ''}`];
  if (isMetric(it)) {
    const k = it.from.exp! - it.to.exp!;
    lines.push(`${cap(eachLine(it.chain[0]))}, so the decimal point moves ${placesText(Math.abs(k), k > 0 ? 'right' : 'left')}.`);
  }
  it.chain.forEach((f, i) => {
    lines.push(`Multiply by ${M(ftex(f))} so the ${killOf(f).many} cancel: ${M(`${dt(vals[i])} \\times ${ntex(f)} ${eqTex(vals[i + 1])}`)} ${f.to.s}.`);
  });
  if (P !== undefined && !same(shown, ans)) lines.push(`Round to ${placeName(P)}: ${d(shown)} ${it.to.s}.`);
  return {
    lines,
    answer: `${d(shown)} ${it.to.s}`,
    check: `Sense check: only ${it.to.s} is left after the units cancel, and the number got ${ans > v ? 'bigger' : 'smaller'}, which fits a ${ans > v ? 'smaller' : 'bigger'} unit.`,
  };
}

export function convBuild(it: Item, v: number, ctx: string, ideas: Idea[]): Built {
  const vals = along(it, v);
  const ans = vals[it.chain.length];
  const P = it.places;
  const shown = P === undefined ? ans : roundTo(ans, P);
  const answer = P === undefined ? exact(ans, it.to.s) : rounded(ans, P, it.to.s);
  const R = convRules(it, v);
  const f0 = it.chain[0];
  const spin = `${ctx}|${it.from.s}|${it.to.s}|${v}`;
  const metric = isMetric(it);
  const cancelWhy = `A unit cancels when it shows up once on top and once on the bottom. You start with ${it.from.many}, so the ${it.chain.length > 1 ? 'first ' : ''}factor needs ${killOf(f0).many} ${f0.den ? 'on top' : 'on the bottom'}.`;

  const steps: GuidedStep[] = [
    metric
      ? choiceStep('places', `${cap(it.from.many)} to ${it.to.many}: which way does the decimal point move, and how far?`, placesOptions(it), `${cap(eachLine(f0))}. Going to a smaller unit makes the number bigger (point moves right); going to a bigger unit makes it smaller (point moves left).`, spin)
      : choiceStep('factor', it.chain.length > 1 ? `Which factor do you multiply by first?` : `Which conversion factor do you multiply by?`, factorOptions(f0), cancelWhy, spin),
  ];
  if (it.chain.length > 1) {
    const v1 = vals[1];
    const R1 = new Rules(v1, isClean(v1) ? 1e-9 : 0.005).at('conversion-flipped', (v * f0.bot) / f0.top, typed((v * f0.bot) / f0.top, isClean(v1) ? undefined : 2), `That factor went in upside down. ${cap(eachLine(f0))}, ${stepEffect(f0)}.`);
    R1.add(rule('arithmetic', slip(v1), `Close. Check the multiplication.`));
    const spec1 = isClean(v1) ? { kind: 'number' as const, value: v1, unit: f0.to.s } : rounded(v1, 2, f0.to.s);
    steps.push(step('first', `Multiply ${d(v)} ${it.from.s} by that factor. How many ${f0.to.many} is that?${isClean(v1) ? '' : ' Round to the nearest hundredth.'}`, spec1,
      `${M(`${dt(v)} \\times ${ntex(f0)} ${eqTex(v1)}`)}. The ${killOf(f0).many} cancel and ${f0.to.s} is left.`, R1.list));
  }
  const rest = it.chain.length > 1 ? (it.chain.length === 2 ? 'Now multiply by the second factor.' : 'Now multiply by the rest of the chain.') : metric ? 'Move the point.' : 'Multiply.';
  steps.push(step('result', `${rest} How many ${it.to.many}?${P !== undefined ? ` Round to ${placeName(P)}.` : ''}`, answer,
    `Each factor equals one, so the amount stays the same and only the units change: ${it.from.s} becomes ${it.to.s}.`, R.list));

  return {
    figure: metric ? metricFigure(it) : chainFigure(it, v),
    figureCaption: metric ? `Where ${it.from.s} and ${it.to.s} sit on the powers-of-ten ruler` : `From ${it.from.s} to ${it.to.s}: one factor for each change of unit`,
    answer,
    steps,
    bigIdea: pickSafe(ideas, ans, P),
    firstStep: metric
      ? `Find ${it.from.many} and ${it.to.many} on the powers-of-ten ruler and count the steps between them. A smaller unit means a bigger number.`
      : `Start with ${d(v)} ${it.from.s} and pick a factor with ${killOf(f0).many} ${f0.den ? 'on top' : 'on the bottom'}, so they cancel.`,
    diagnose: (q: ParsedAnswer) => judge(q, answer, {
      right: `Right: ${d(v)} ${it.from.s} is ${P !== undefined && !same(shown, ans) ? 'about ' : ''}${d(shown)} ${it.to.s}.`,
      rules: R.list,
      otherwise: `Not quite. Line up a factor for each change of unit, with the unit you want gone on the opposite side, then multiply across.`,
    }),
  };
}

/* ── Template makers ──────────────────────────────────────────────────── */

export interface ConvConfig<C extends ContextId> {
  id: string;
  skillId: SkillId;
  contexts: C[];
  targets: MistakeTag[];
  calculator?: boolean;
  items: Record<C, Item[]>;
  /** Seeds 0–9: [context, item index, value]. */
  curated: [C, number, number][];
  ideas: Idea[];
}

function firstFit<C extends ContextId>(items: Record<C, Item[]>, ctx: C, ok: (p: ConvParams) => boolean): ConvParams {
  for (let i = 0; i < items[ctx].length; i++) for (const v of items[ctx][i].values) if (ok({ item: i, value: v })) return { item: i, value: v };
  return { item: 0, value: items[ctx][0].values[0] };
}

function randomParams<C extends ContextId>(items: Record<C, Item[]>, rng: Rng, ctx: C, ok: (p: ConvParams) => boolean, like?: ConvParams, otherItem = false): ConvParams {
  const list = items[ctx];
  return attempt(60, () => {
    let item = rng.int(0, list.length - 1);
    if (like && list[like.item]) {
      if (otherItem && list.length > 1) item = (like.item + rng.int(1, list.length - 1)) % list.length;
      else if (!otherItem) item = like.item;
    }
    const p = { item, value: rng.pick(list[item].values) };
    return ok(p) ? p : null;
  }, firstFit(items, ctx, ok));
}

const curatedOf = <C extends ContextId>(c: [C, number, number][]) => c.map(([context, item, value]) => ({ context, params: { item, value } }));

/** A typed conversion: start amount in, converted amount out. */
export function convTemplate<C extends ContextId>(cfg: ConvConfig<C>): DefinedTemplate<ConvParams, C> {
  const fits = (p: ConvParams, ctx: C) => itemFits(cfg.items[ctx]?.[p.item], p.value);
  const it = (p: ConvParams, ctx: C) => cfg.items[ctx][p.item];
  return defineChecked<ConvParams, C>({
    id: cfg.id,
    skillId: cfg.skillId,
    contexts: cfg.contexts,
    targets: cfg.targets,
    ...(cfg.calculator ? { calculator: true } : {}),
    curated: curatedOf(cfg.curated),
    random: (rng, ctx, like) => randomParams(cfg.items, rng, ctx, (p) => fits(p, ctx), like),
    fits,
    key: (p) => `${p.item}|${p.value}`,
    prompt: (p, ctx) => convPrompt(it(p, ctx), p.value),
    work: (p, ctx) => convWork(it(p, ctx), p.value),
    build: (p, ctx) => convBuild(it(p, ctx), p.value, ctx, cfg.ideas),
  });
}

/** "Which conversion factor?": the answer is the factor itself (single-factor items only). */
export function pickTemplate<C extends ContextId>(cfg: ConvConfig<C>): DefinedTemplate<ConvParams, C> {
  const fits = (p: ConvParams, ctx: C) => {
    const x = cfg.items[ctx]?.[p.item];
    return !!x && x.chain.length === 1 && x.values.some((y) => same(y, p.value));
  };
  const it = (p: ConvParams, ctx: C) => cfg.items[ctx][p.item];
  const spinOf = (p: ConvParams, ctx: C) => `${ctx}|${p.item}|${p.value}|pick`;
  return defineChecked<ConvParams, C>({
    id: cfg.id,
    skillId: cfg.skillId,
    contexts: cfg.contexts,
    targets: cfg.targets,
    curated: curatedOf(cfg.curated),
    random: (rng, ctx, like) => randomParams(cfg.items, rng, ctx, (p) => fits(p, ctx), like, true),
    fits,
    key: (p) => `${p.item}|${p.value}`,
    prompt: (p, ctx) => {
      const x = it(p, ctx);
      return `${x.scene(d(p.value))} To change it to ${x.to.many}, which conversion factor should you multiply by?`;
    },
    work: (p, ctx) => {
      const x = it(p, ctx);
      const f = x.chain[0];
      return {
        lines: [
          `You have ${x.from.many} and want ${x.to.many}, so the ${x.from.many} must cancel: they go on the bottom of the factor, with ${x.to.many} on top.`,
          `${cap(eachLine(f))}, so the factor is ${M(ftex(f))}. Its top and bottom are the same amount, so it equals one.`,
          `Using it: ${M(`${dt(p.value)} \\times ${ntex(f)} ${eqTex(answerOf(x, p.value))}`)} ${x.to.s}.`,
        ],
        answer: M(ftex(f)),
        check: `Sense check: the ${x.from.many} cancel top against bottom, and ${x.to.many} is the only unit left.`,
      };
    },
    build: (p, ctx) => {
      const x = it(p, ctx);
      const f = x.chain[0];
      const { order, right } = arrange(factorOptions(f), spinOf(p, ctx));
      const answer = choiceAnswer(order.map((o) => o.text), right);
      const rules = optionRules(order);
      const where: Option[] = [
        { text: `On the bottom, opposite the ${x.from.many} you have`, right: true },
        { text: `On top, next to the ${x.from.many} you have`, tag: 'conversion-flipped', say: `If ${x.from.many} sit on top of the factor and on top of what you have, they multiply instead of cancelling. Cancelling needs one on top and one on the bottom.` },
        { text: `Either place: every conversion factor equals one`, tag: 'conversion-flipped', say: `Both versions equal one, so both are honest, but only one makes the ${x.from.many} cancel. The other leaves you with ${x.from.many} times ${x.from.many}.` },
      ];
      return {
        figure: { kind: 'unit-chain', start: `${d(p.value)} ${x.from.s}`, steps: [{ factor: '?', to: x.to.s }] },
        figureCaption: `From ${x.from.s} to ${x.to.s}: which factor goes in the gap?`,
        answer,
        steps: [
          choiceStep('where', `You start with ${x.from.many}. Where do ${x.from.many} go in the factor so they cancel?`, where, `A unit cancels when it shows up once on top and once on the bottom, like a number divided by itself.`, spinOf(p, ctx)),
          step('factor', `So which factor do you multiply by?`, answer, `${cap(eachLine(f))}, and the ${x.from.many} have to be on the bottom.`, rules),
        ],
        bigIdea: pickSafe(cfg.ideas, NaN),
        firstStep: `Decide where the ${x.from.many} have to sit in the factor so they cancel.`,
        diagnose: (q: ParsedAnswer) => judge(q, answer, {
          right: `Right: ${M(ftex(f))} has ${x.from.many} on the bottom, so they cancel and leave ${x.to.many}.`,
          rules,
          otherwise: `Not that one. Pick the factor with ${x.from.many} on the bottom and the same amount on top.`,
        }),
      };
    },
  });
}

/* ── Sense checks ─────────────────────────────────────────────────────── */

interface Candidate {
  value: number;
  tag: MistakeTag;
  say: TML;
}

/** The right value and up to three wrong ones that are far enough apart to tell by estimating. */
export function senseOptions(it: Item, v: number): { right: number; wrong: Candidate[] } {
  const ans = answerOf(it, v);
  const ms = it.chain.map(mult);
  const prod = (xs: number[]) => xs.reduce((x, y) => x * y, v);
  const cands: Candidate[] = [];
  const dirSay = `That's what an upside-down factor gives. Think about the sizes: ${it.chain.map(eachLine).join(', and ')}. Which way should the number go?`;
  cands.push({ value: prod(ms.map((x) => 1 / x)), tag: 'conversion-flipped', say: dirSay });
  it.chain.forEach((f, i) => {
    if (it.chain.length > 1) cands.push({ value: prod(ms.filter((_, j) => j !== i)), tag: 'missed-conversion', say: `That's what you get if the ${killOf(f).many} never turn into ${makeOf(f).many}: a link of the chain is missing. Check that every unit except ${it.to.many} cancels.` });
    if (f.lin) {
      const k = f.lin.top / f.lin.bot;
      cands.push({ value: prod(ms.map((x, j) => (j === i ? k : x))), tag: 'squared-units', say: `That's the length factor used once. ${cap(eachLine(f))}, so the factor has to be ${f.lin.pow === 2 ? 'squared' : 'cubed'}.` });
    }
  });
  cands.push({ value: v, tag: 'missed-conversion', say: `That's the number you started with. ${cap(it.from.many)} and ${it.to.many} are different sizes, so the number has to change.` });
  cands.push({ value: ans * 10, tag: 'decimal-place', say: `That's ten times too big: the decimal point is one place off. Estimate with rounded numbers and compare.` });
  cands.push({ value: ans / 10, tag: 'decimal-place', say: `That's ten times too small: the decimal point is one place off. Estimate with rounded numbers and compare.` });
  const kept: number[] = [ans];
  const wrong: Candidate[] = [];
  for (const c of cands) {
    if (wrong.length >= 3) break;
    if (!(c.value >= 0.001 && c.value < 1e7)) continue;
    if (kept.some((x) => Math.max(x, c.value) / Math.min(x, c.value) < 1.6)) continue;
    kept.push(c.value);
    wrong.push(c);
  }
  return { right: ans, wrong };
}

const about = (x: number, unit: Unit): TML => `about ${d(sig3(x))} ${unit.s}`;

/** "Which answer is sensible?": estimate the size of a conversion before working it. */
export function senseTemplate<C extends ContextId>(cfg: ConvConfig<C>): DefinedTemplate<ConvParams, C> {
  const fits = (p: ConvParams, ctx: C) => {
    const x = cfg.items[ctx]?.[p.item];
    if (!x || !x.values.some((y) => same(y, p.value))) return false;
    const { right, wrong } = senseOptions(x, p.value);
    const shown = [right, ...wrong.map((w) => w.value)].map((y) => d(sig3(y)));
    return wrong.length >= 2 && new Set(shown).size === shown.length && !same(right, p.value);
  };
  const it = (p: ConvParams, ctx: C) => cfg.items[ctx][p.item];
  const spinOf = (p: ConvParams, ctx: C) => `${ctx}|${p.item}|${p.value}|sense`;
  return defineChecked<ConvParams, C>({
    id: cfg.id,
    skillId: cfg.skillId,
    contexts: cfg.contexts,
    targets: cfg.targets,
    curated: curatedOf(cfg.curated),
    random: (rng, ctx, like) => randomParams(cfg.items, rng, ctx, (p) => fits(p, ctx), like),
    fits,
    key: (p) => `${p.item}|${p.value}`,
    prompt: (p, ctx) => {
      const x = it(p, ctx);
      return `${x.scene(d(p.value))} Without working it out exactly, which of these is the only sensible value in ${x.to.many}?${x.facts ? ` ${x.facts}` : ''}`;
    },
    work: (p, ctx) => {
      const x = it(p, ctx);
      const w = convWork(x, p.value);
      return { lines: w.lines, answer: about(answerOf(x, p.value), x.to), check: `Sense check: ${x.chain.map(eachLine).join(', and ')}, so the number should get ${answerOf(x, p.value) > p.value ? 'bigger' : 'smaller'}, and it did.` };
    },
    build: (p, ctx) => {
      const x = it(p, ctx);
      const v = p.value;
      const { right, wrong } = senseOptions(x, v);
      const opts: Option[] = [{ text: about(right, x.to), right: true }, ...wrong.map((w) => ({ text: about(w.value, x.to), tag: w.tag, say: w.say }))];
      const { order, right: at } = arrange(opts, spinOf(p, ctx));
      const answer = choiceAnswer(order.map((o) => o.text), at);
      const rules = optionRules(order);
      const up = right > v;
      const dirWhy = `Check the sizes: ${x.chain.map(eachLine).join(', and ')}. A smaller unit takes more of them to cover the same amount.`;
      return {
        figure: chainFigure(x, v),
        figureCaption: `From ${x.from.s} to ${x.to.s}: estimate before you calculate`,
        answer,
        steps: [
          choiceStep('direction', `Should the number of ${x.to.many} be bigger or smaller than ${d(v)}?`, [
            { text: `Bigger than ${d(v)}`, right: up, ...(up ? {} : { tag: 'conversion-flipped' as const, say: dirWhy }) },
            { text: `Smaller than ${d(v)}`, right: !up, ...(!up ? {} : { tag: 'conversion-flipped' as const, say: dirWhy }) },
            { text: `About ${d(v)}, since it's the same amount`, tag: 'missed-conversion', say: `It is the same amount, but in a different unit, so the number changes. A smaller unit takes more of them.` },
          ], dirWhy, spinOf(p, ctx)),
          step('pick', `Round the numbers to easy ones and estimate. Which value is sensible?`, answer, `Round each number in the chain to one easy digit and work it in your head. Only one option comes close.`, rules),
        ],
        bigIdea: pickSafe(cfg.ideas, right),
        firstStep: `Before any arithmetic, decide whether the number of ${x.to.many} should be bigger or smaller than ${d(v)}.`,
        diagnose: (q: ParsedAnswer) => judge(q, answer, {
          right: `Right: it's ${about(right, x.to)}. Rounding the factors gets you close enough to rule the others out.`,
          rules,
          otherwise: `Not that one. Decide which way the number should move, then estimate with rounded factors.`,
        }),
      };
    },
  });
}
