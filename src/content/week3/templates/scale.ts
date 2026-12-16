/* Pl. 15 · Scale models and drawings: w3.scale.model (1:k models, both ways) and
 * w3.scale.blueprint (a in = b ft drawings, both ways). */
import type { ParsedAnswer, TML } from '../../../types';
import { attempt, isNum, judge, rule, slip, type Built, type Rng, type Worked } from '../../shared/kit';
import { M, Rules, choiceStep, d, defineChecked, dt, exact, numStep, pickSafe, roundTo, same, table } from './util';

const isStep = (x: number, s: number) => same(x / s, Math.round(x / s));

/** A ruler length split into whole inches and a fraction in lowest terms (halves to eighths). */
function ruler(x: number): { w: number; r: number; den: number } | null {
  for (const den of [1, 2, 4, 8]) {
    const n = Math.round(x * den);
    if (same(n / den, x)) return { w: Math.floor(n / den), r: n % den, den };
  }
  return null;
}

/** A length as TeX: 3\frac{1}{2}, \frac{3}{4}, or a decimal when it isn't a ruler length. */
function inchTex(x: number): string {
  const q = ruler(x);
  if (!q || q.r === 0) return dt(x);
  const fr = `\\frac{${q.r}}{${q.den}}`;
  return q.w === 0 ? fr : `${dt(q.w)}${fr}`;
}

/** The same length as plain text: "3 1/2", "3/4". */
function inchPlain(x: number): string {
  const q = ruler(x);
  if (!q || q.r === 0) return d(x);
  return q.w === 0 ? `${q.r}/${q.den}` : `${d(q.w)} ${q.r}/${q.den}`;
}

/* ════════════════════════════════════════════════════════════════════════════
 * w3.scale.model: 1:k, model ↔ real.
 * ════════════════════════════════════════════════════════════════════════════ */

type ModelCtx = 'car' | 'truck' | 'race' | 'lego' | 'robot';

export interface ModelParams {
  k: number;
  len: number;
  /** up: len is the model, find the real thing; down: len is the real thing, find the model. */
  dir: 'up' | 'down';
}

interface ModelProfile {
  scales: number[];
  /** Real length range. */
  real: [number, number];
  /** Model lengths come in steps of this. */
  modelStep: number;
  unit: string;
  unitWord: string;
  one: string;
  thing: string;
  say: (p: ModelParams, L: TML) => TML;
}

const MODEL: Record<ModelCtx, ModelProfile> = {
  // Die-cast scales are 1:18, 1:24, 1:43 and 1:64; cars run about 150 to 200 in long.
  car: {
    scales: [18, 24, 43, 64], real: [150, 200], modelStep: 0.25, unit: 'in', unitWord: 'inches', one: 'inch', thing: 'car',
    say: (p, L) => (p.dir === 'up'
      ? `A 1:${p.k} die-cast model of a sports car is ${L} in long. How long is the real car, in inches?`
      : `A sports car is ${L} in long. How long is its 1:${p.k} die-cast model, in inches?`),
  },
  // Full-size pickups: about 210 to 250 in long.
  truck: {
    scales: [24, 64], real: [210, 250], modelStep: 0.25, unit: 'in', unitWord: 'inches', one: 'inch', thing: 'truck',
    say: (p, L) => (p.dir === 'up'
      ? `A 1:${p.k} model of a full-size pickup is ${L} in long. How long is the real truck, in inches?`
      : `A full-size pickup is ${L} in long. How long is a 1:${p.k} model of it, in inches?`),
  },
  // Stock cars and open-wheel race cars: about 190 to 225 in long.
  race: {
    scales: [18, 24, 43], real: [190, 225], modelStep: 0.25, unit: 'in', unitWord: 'inches', one: 'inch', thing: 'race car',
    say: (p, L) => (p.dir === 'up'
      ? `A 1:${p.k} model of a race car is ${L} in long. How long is the real race car, in inches?`
      : `A race car is ${L} in long. How long is its 1:${p.k} model, in inches?`),
  },
  // LEGO Technic supercars are built at about 1:8.
  lego: {
    scales: [8], real: [160, 190], modelStep: 0.25, unit: 'in', unitWord: 'inches', one: 'inch', thing: 'car',
    say: (p, L) => (p.dir === 'up'
      ? `LEGO Technic builds its big supercars at 1:${p.k} scale. Your model is ${L} in long. How long is the real car, in inches?`
      : `A supercar is ${L} in long. How long would a 1:${p.k} LEGO Technic model of it be, in inches?`),
  },
  // A Mars rover is about 300 cm long; classroom models at 1:4 to 1:20.
  robot: {
    scales: [4, 5, 10, 20], real: [200, 320], modelStep: 0.5, unit: 'cm', unitWord: 'centimeters', one: 'centimeter', thing: 'rover',
    say: (p, L) => (p.dir === 'up'
      ? `Your robotics team built a 1:${p.k} model of a Mars rover. The model is ${L} cm long. How long is the real rover, in centimeters?`
      : `A Mars rover is ${L} cm long. How long is a 1:${p.k} model of it, in centimeters?`),
  },
};

const modelAns = (p: ModelParams) => (p.dir === 'up' ? p.len * p.k : p.len / p.k);
const realOf = (p: ModelParams) => (p.dir === 'up' ? p.len * p.k : p.len);
const modelOf = (p: ModelParams) => (p.dir === 'up' ? p.len : p.len / p.k);

function modelFits(p: ModelParams, ctx: ModelCtx): boolean {
  const P = MODEL[ctx];
  const real = realOf(p);
  return P.scales.includes(p.k) && real >= P.real[0] - 1e-9 && real <= P.real[1] + 1e-9 && isStep(modelOf(p), P.modelStep) && (p.dir === 'up' || isStep(p.len, 1));
}

function modelPrompt(p: ModelParams, ctx: ModelCtx): TML {
  return MODEL[ctx].say(p, d(p.len));
}

function modelWork(p: ModelParams, ctx: ModelCtx): Worked {
  const P = MODEL[ctx];
  const x = modelAns(p);
  return {
    lines: [
      `1:${p.k} means 1 ${P.unit} on the model stands for ${p.k} ${P.unit} on the real ${P.thing}.`,
      p.dir === 'up'
        ? `The real ${P.thing} is bigger, so multiply: ${M(`${dt(p.len)} \\times ${p.k} = ${dt(x)}`)}.`
        : `The model is smaller, so divide: ${M(`${dt(p.len)} \\div ${p.k} = ${dt(x)}`)}.`,
    ],
    answer: `${d(x)} ${P.unit}`,
    check: `Sense check: ${M(`${dt(modelOf(p))} \\times ${p.k} = ${dt(realOf(p))}`)}, and the real ${P.thing} is the bigger one.`,
  };
}

function modelBuild(p: ModelParams, ctx: ModelCtx): Built {
  const P = MODEL[ctx];
  const x = modelAns(p);
  const answer = exact(x, P.unit);
  const up = p.dir === 'up';
  const wrongWay = up ? p.len / p.k : p.len * p.k;
  const wrongSay = up
    ? `That came out smaller than the model. The real ${P.thing} is ${p.k} times bigger than its 1:${p.k} model, so multiply by ${p.k}.`
    : `That's bigger than the real ${P.thing}. A 1:${p.k} model is ${p.k} times smaller, so divide by ${p.k}.`;
  const addSay = `You ${up ? 'added' : 'took away'} ${p.k}. Scale works by multiplying: every ${P.unit} on the model stands for ${p.k} ${P.unit} on the real ${P.thing}.`;
  const R = new Rules(x)
    .at('proportion-setup', wrongWay, isNum(wrongWay), wrongSay)
    .at('added-instead', up ? p.len + p.k : p.len - p.k, isNum(up ? p.len + p.k : p.len - p.k), addSay);
  R.add(rule('arithmetic', slip(x), `Close. You went the right way, so check the ${up ? 'multiplication' : 'division'}.`));
  const L = d(p.len);
  const [sk] = pickSafe([[10], [12], [16]], x);
  return {
    figure: table(['', 'model', `real ${P.thing}`], [['scale', '1', String(p.k)], ['length', up ? `${L} ${P.unit}` : '?', up ? '?' : `${L} ${P.unit}`]]),
    figureCaption: `A 1:${p.k} scale: model and real ${P.thing}`,
    answer,
    steps: [
      choiceStep('direction', up ? `Will the real ${P.thing}'s length be bigger or smaller than ${L} ${P.unit}, and how do you get it?` : `Will the model be bigger or smaller than ${L} ${P.unit}, and how do you get it?`, [
        { text: `Bigger: multiply by ${p.k}`, right: up, tag: up ? undefined : 'proportion-setup', say: up ? undefined : wrongSay },
        { text: `Smaller: divide by ${p.k}`, right: !up, tag: up ? 'proportion-setup' : undefined, say: up ? wrongSay : undefined },
        { text: up ? `Bigger: add ${p.k}` : `Smaller: take away ${p.k}`, tag: 'added-instead', say: addSay },
      ], `1:${p.k} means 1 ${P.unit} on the model for every ${p.k} ${P.unit} on the real ${P.thing}. So the real one is ${p.k} times as long, and the model is ${p.k} times shorter.`, `${ctx}|${p.k}|${p.len}|${p.dir}`),
      numStep('scale', up ? `Multiply. How long is the real ${P.thing}?` : `Divide. How long is the model?`, x, P.unit,
        up ? `${M(`${dt(p.len)} \\times ${p.k} = ${dt(x)}`)}: each ${P.one} of model stands for ${p.k} ${P.unitWord} of ${P.thing}.` : `${M(`${dt(p.len)} \\div ${p.k} = ${dt(x)}`)}: every ${p.k} ${P.unitWord} of ${P.thing} shrink to 1 ${P.one} of model.`, R.list),
    ],
    bigIdea: {
      text: `A scale like 1:${sk} is a ratio, model to real. Every length on the model is the real length divided by ${sk}, and every real length is the model length times ${sk}. Ask first which one is bigger: the real thing always is.`,
      figure: { kind: 'ratio-bars', a: 1, b: sk, labelA: 'model: 1', labelB: `real: ${sk}` },
    },
    firstStep: up
      ? `The real ${P.thing} is bigger than the model, so you'll multiply by the ${p.k} from 1:${p.k}.`
      : `The model is smaller than the real ${P.thing}, so you'll divide by the ${p.k} from 1:${p.k}.`,
    diagnose: (q: ParsedAnswer) => judge(q, answer, {
      right: `Right: ${up ? M(`${dt(p.len)} \\times ${p.k} = ${dt(x)}`) : M(`${dt(p.len)} \\div ${p.k} = ${dt(x)}`)}, so ${d(x)} ${P.unit}.`,
      rules: R.list,
      otherwise: `Not quite. 1:${p.k} means the real ${P.thing} is ${p.k} times as long as the model. Decide which is bigger, then multiply or divide by ${p.k}.`,
    }),
  };
}

function randomModel(rng: Rng, ctx: ModelCtx, like?: ModelParams): ModelParams {
  const P = MODEL[ctx];
  return attempt(120, () => {
    const k = rng.pick(P.scales);
    const dir: 'up' | 'down' = like ? like.dir : rng.chance(0.5) ? 'up' : 'down';
    const model = roundTo(Math.round((rng.int(P.real[0], P.real[1]) / k) / P.modelStep) * P.modelStep, 4);
    const real = roundTo(model * k, 4);
    const p: ModelParams = { k, len: dir === 'up' ? model : real, dir };
    return modelFits(p, ctx) ? p : null;
  }, { k: 24, len: 7.5, dir: 'up' });
}

export const scaleModel = defineChecked<ModelParams, ModelCtx>({
  id: 'w3.scale.model',
  skillId: 'w3.scale',
  contexts: ['car', 'truck', 'race', 'lego', 'robot'],
  targets: ['proportion-setup', 'added-instead', 'arithmetic'],
  curated: [
    { context: 'car', params: { k: 24, len: 7.5, dir: 'up' } },
    { context: 'car', params: { k: 18, len: 180, dir: 'down' } },
    { context: 'robot', params: { k: 10, len: 30, dir: 'up' } },
    { context: 'truck', params: { k: 64, len: 3.5, dir: 'up' } },
    { context: 'lego', params: { k: 8, len: 22, dir: 'up' } },
    { context: 'race', params: { k: 43, len: 215, dir: 'down' } },
    { context: 'robot', params: { k: 20, len: 290, dir: 'down' } },
    { context: 'car', params: { k: 64, len: 2.75, dir: 'up' } },
    { context: 'truck', params: { k: 24, len: 234, dir: 'down' } },
    { context: 'race', params: { k: 18, len: 11.75, dir: 'up' } },
  ],
  random: (rng, ctx, like) => randomModel(rng, ctx, like),
  fits: modelFits,
  key: (p) => `${p.k}|${p.len}|${p.dir}`,
  prompt: modelPrompt,
  work: modelWork,
  build: modelBuild,
});

/* ════════════════════════════════════════════════════════════════════════════
 * w3.scale.blueprint: a in on the drawing = b ft for real.
 * ════════════════════════════════════════════════════════════════════════════ */

type PlanCtx = 'shop' | 'robot' | 'kart' | 'car';

export interface PlanParams {
  /** Drawing inches in the scale (1/4 in). */
  a: number;
  /** Real feet in the scale (1 ft). */
  b: number;
  len: number;
  /** up: len is on the drawing (in), find the real length (ft); down: len is real (ft), find the drawing (in). */
  dir: 'up' | 'down';
}

interface PlanProfile {
  scales: Array<[number, number]>;
  real: [number, number];
  /** Real lengths come in steps of this (ft); drawing lengths in eighths of an inch. */
  realStep: number;
  say: (p: PlanParams, S: TML, L: TML) => TML;
}

const PLAN: Record<PlanCtx, PlanProfile> = {
  // Floor plans: 1/8, 1/4 and 1/2 in = 1 ft are standard architect scales.
  shop: {
    scales: [[0.25, 1], [0.5, 1], [0.125, 1]], real: [4, 32], realStep: 1,
    say: (p, S, L) => (p.dir === 'up'
      ? `On your garage floor plan, ${S}. The workbench is drawn ${L} in long. How long is the real bench, in feet?`
      : `On your garage floor plan, ${S}. The garage is ${L} ft deep. How long should you draw it, in inches?`),
  },
  // An FRC field is about 54 ft long and 27 ft wide.
  robot: {
    scales: [[1, 2], [1, 3], [1, 4], [1, 6]], real: [6, 54], realStep: 1,
    say: (p, S, L) => (p.dir === 'up'
      ? `On your team's drawing of the competition field, ${S}. A wall is drawn ${L} in long. How long is the real wall, in feet?`
      : `On your team's drawing of the competition field, ${S}. The field is ${L} ft long. How long is it on the drawing, in inches?`),
  },
  // Kart tracks: straights of about 100 to 600 ft.
  kart: {
    scales: [[1, 25], [1, 40], [1, 50], [1, 100]], real: [100, 600], realStep: 5,
    say: (p, S, L) => (p.dir === 'up'
      ? `On the kart track map, ${S}. The front straight is drawn ${L} in long. How long is the real straight, in feet?`
      : `On the kart track map, ${S}. The back straight is ${L} ft long. How long is it on the map, in inches?`),
  },
  // A car's side view: about 14 to 17 ft long, wheelbase about 8 to 10 ft.
  car: {
    scales: [[0.5, 1], [0.75, 1], [1, 2]], real: [8, 18], realStep: 0.5,
    say: (p, S, L) => (p.dir === 'up'
      ? `In a side-view drawing of a car, ${S}. The wheelbase is drawn ${L} in long. How long is the real wheelbase, in feet?`
      : `In a side-view drawing of a car, ${S}. The real car is ${L} ft long. How long is it on the drawing, in inches?`),
  },
};

const planAns = (p: PlanParams) => (p.dir === 'up' ? (p.len * p.b) / p.a : (p.len * p.a) / p.b);
const planReal = (p: PlanParams) => (p.dir === 'up' ? planAns(p) : p.len);
const planDraw = (p: PlanParams) => (p.dir === 'up' ? p.len : planAns(p));

function planFits(p: PlanParams, ctx: PlanCtx): boolean {
  const P = PLAN[ctx];
  const real = planReal(p);
  return P.scales.some(([a, b]) => same(a, p.a) && b === p.b) && real >= P.real[0] - 1e-9 && real <= P.real[1] + 1e-9
    && isStep(real, P.realStep) && isStep(planDraw(p), 0.125) && planDraw(p) >= 0.5 && planDraw(p) <= 24;
}

const scaleText = (p: PlanParams): TML => `${M(inchTex(p.a))} in on the drawing stands for ${d(p.b)} ft`;

function planPrompt(p: PlanParams, ctx: PlanCtx): TML {
  return PLAN[ctx].say(p, scaleText(p), p.dir === 'up' ? M(inchTex(p.len)) : d(p.len));
}

function planWork(p: PlanParams): Worked {
  const x = planAns(p);
  const ftPerIn = p.b / p.a;
  const inPerFt = p.a / p.b;
  return {
    lines: p.dir === 'up'
      ? [
        `1 in of drawing stands for ${M(`${dt(p.b)} \\div ${inchTex(p.a)} = ${dt(ftPerIn)}`)} ft.`,
        `Multiply by the drawing length: ${M(`${inchTex(p.len)} \\times ${dt(ftPerIn)} = ${dt(x)}`)}.`,
      ]
      : [
        `1 ft for real gets ${M(`${inchTex(p.a)} \\div ${dt(p.b)} = ${dt(inPerFt)}`)} in of drawing.`,
        `Multiply by the real length: ${M(`${dt(p.len)} \\times ${dt(inPerFt)} = ${dt(x)}`)}.`,
      ],
    answer: p.dir === 'up' ? `${d(x)} ft` : `${d(x)} in`,
    check: p.dir === 'up' ? `Sense check: the real thing is in feet and much bigger than the drawing, so the number of feet is bigger than the number of drawing inches.` : `Sense check: the drawing has to fit on paper, so the number of inches is much smaller than the number of feet.`,
  };
}

function planBuild(p: PlanParams): Built {
  const x = planAns(p);
  const up = p.dir === 'up';
  const answer = exact(x, up ? 'ft' : 'in');
  const ftPerIn = p.b / p.a;
  const inPerFt = p.a / p.b;
  const wrong = up ? p.len * inPerFt : p.len * ftPerIn;
  const wrongSay = up
    ? `The scale got used upside down: that shrank the drawing even more. The real thing is bigger, so each drawing inch has to turn into ${d(ftPerIn)} ft. Multiply the drawing length by ${d(ftPerIn)}.`
    : `The scale got used upside down: that drawing would be bigger than the real thing in number. Each real foot gets only ${M(inchTex(inPerFt))} in of drawing, so multiply the feet by that.`;
  const R = new Rules(x)
    .at('proportion-setup', wrong, isNum(wrong), wrongSay)
    .at('unknown', p.len, isNum(p.len), up ? `That's the length on the drawing. Use the scale to turn drawing inches into real feet.` : `That's the real length. Use the scale to turn real feet into drawing inches.`);
  R.add(rule('arithmetic', slip(x), `Close. The method is right, so check the multiplication.`));
  const S = `${inchPlain(p.a)} in`;
  const Bft = `${d(p.b)} ft`;
  const [ea, eb] = pickSafe([[0.5, 2], [0.25, 4], [0.125, 8]], x);
  const firstRule = up
    ? [rule('proportion-setup', isNum(inPerFt), `That's how many drawing inches make 1 ft, the scale upside down. How many feet does a whole inch of drawing stand for?`)]
    : [rule('proportion-setup', isNum(ftPerIn), `That's how many feet 1 in of drawing stands for. Here you need the other way: how many drawing inches for 1 ft?`)];
  return {
    figure: table(['drawing', 'real'], [[S, Bft], up ? [`${inchPlain(p.len)} in`, '?'] : ['?', `${d(p.len)} ft`]]),
    figureCaption: `The drawing scale: ${S} stands for ${Bft}`,
    answer,
    steps: [
      up
        ? numStep('per-inch', `How many real feet does 1 whole inch of drawing stand for?`, ftPerIn, 'ft',
          same(p.a, 1) ? `The scale already says what 1 in stands for: ${d(p.b)} ft.` : `${M(inchTex(p.a))} in stands for ${d(p.b)} ft, and 1 in holds ${d(1 / p.a)} of those, so ${M(`${dt(p.b)} \\div ${inchTex(p.a)} = ${dt(ftPerIn)}`)}.`, firstRule)
        : numStep('per-foot', `How many inches of drawing does 1 real foot get? Give a decimal or a fraction.`, inPerFt, 'in',
          p.b === 1 ? `The scale says 1 ft gets ${M(inchTex(p.a))} in, which is ${d(inPerFt)} in as a decimal.` : `${d(p.b)} ft gets ${M(inchTex(p.a))} in, so 1 ft gets ${M(`${inchTex(p.a)} \\div ${dt(p.b)} = ${dt(inPerFt)}`)} in.`, firstRule),
      numStep('scale', up ? `Now multiply by the drawing length. How long is it for real?` : `Now multiply by the real length. How long is it on the drawing?`, x, up ? 'ft' : 'in',
        up ? `${M(`${inchTex(p.len)} \\times ${dt(ftPerIn)} = ${dt(x)}`)}: every drawing inch is ${d(ftPerIn)} real feet.` : `${M(`${dt(p.len)} \\times ${dt(inPerFt)} = ${dt(x)}`)}: every real foot is ${M(inchTex(inPerFt))} in of drawing.`, R.list),
    ],
    bigIdea: {
      text: `A drawing scale is a unit rate in disguise. If ${M(inchTex(ea))} in stands for 1 ft, then 1 in stands for ${eb} ft. Find what 1 inch of drawing is worth (or what 1 real foot gets), then multiply.`,
      figure: table(['drawing', 'real'], [[`${inchPlain(ea)} in`, '1 ft'], ['1 in', `${eb} ft`]]),
    },
    firstStep: up
      ? `Work out what 1 whole inch of drawing stands for: divide ${d(p.b)} ft by ${M(inchTex(p.a))}.`
      : `Work out how much drawing 1 real foot gets: divide ${M(inchTex(p.a))} in by ${d(p.b)}.`,
    diagnose: (q: ParsedAnswer) => judge(q, answer, {
      right: `Right: that's ${d(x)} ${up ? 'ft' : 'in'}.`,
      rules: R.list,
      otherwise: up ? `Not quite. Find how many feet 1 in of drawing stands for, then multiply by the drawing length.` : `Not quite. Find how many drawing inches 1 ft gets, then multiply by the real length.`,
    }),
  };
}

function randomPlan(rng: Rng, ctx: PlanCtx, like?: PlanParams): PlanParams {
  const P = PLAN[ctx];
  return attempt(120, () => {
    const [a, b] = rng.pick(P.scales);
    const dir: 'up' | 'down' = like ? like.dir : rng.chance(0.5) ? 'up' : 'down';
    const steps = Math.floor((P.real[1] - P.real[0]) / P.realStep);
    const real = P.real[0] + rng.int(0, steps) * P.realStep;
    const draw = (real * a) / b;
    const p: PlanParams = { a, b, len: dir === 'up' ? roundTo(draw, 4) : real, dir };
    return planFits(p, ctx) ? p : null;
  }, { a: 0.25, b: 1, len: 2, dir: 'up' });
}

export const scaleBlueprint = defineChecked<PlanParams, PlanCtx>({
  id: 'w3.scale.blueprint',
  skillId: 'w3.scale',
  contexts: ['shop', 'robot', 'kart', 'car'],
  targets: ['proportion-setup', 'arithmetic'],
  curated: [
    { context: 'shop', params: { a: 0.25, b: 1, len: 2, dir: 'up' } },
    { context: 'shop', params: { a: 0.25, b: 1, len: 24, dir: 'down' } },
    { context: 'robot', params: { a: 1, b: 4, len: 13.5, dir: 'up' } },
    { context: 'kart', params: { a: 1, b: 50, len: 3.5, dir: 'up' } },
    { context: 'car', params: { a: 0.5, b: 1, len: 4.5, dir: 'up' } },
    { context: 'robot', params: { a: 1, b: 6, len: 27, dir: 'down' } },
    { context: 'kart', params: { a: 1, b: 40, len: 300, dir: 'down' } },
    { context: 'shop', params: { a: 0.125, b: 1, len: 1.75, dir: 'up' } },
    { context: 'car', params: { a: 0.75, b: 1, len: 16, dir: 'down' } },
    { context: 'kart', params: { a: 1, b: 100, len: 4.25, dir: 'up' } },
  ],
  random: (rng, ctx, like) => randomPlan(rng, ctx, like),
  fits: planFits,
  key: (p) => `${p.a}=${p.b}|${p.len}|${p.dir}`,
  prompt: planPrompt,
  work: (p) => planWork(p),
  build: (p) => planBuild(p),
});
