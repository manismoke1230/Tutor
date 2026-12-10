/* Pl. 04 · Multiplying by a fraction: w1.mult.rpm, w1.mult.teeth */
import type { FigureSpec, ParsedAnswer, TML } from '../../../types';
import { gcd, simplify } from '../../../engine/answer';
import {
  F, an, attempt, cap, defineTemplate, divisors, inRange, inSet, isAnyPlain, isFrac, isNum, judge, m, n, numberAnswer,
  pairFits, pickFrom, pickPair, pickSpeeds, profileFor, rule, skinFor, slip, step, stepNum, t,
  type Built, type Ctx, type Rule, type Worked,
} from './kit';
import { PASS_T } from './fot';

/** "1\frac{1}{2}" for an improper fraction a/b (TeX). */
function mixedTex(a: number, b: number): string {
  const whole = Math.floor(a / b);
  const rest = a - whole * b;
  return rest === 0 ? t(whole) : `${t(whole)}\\frac{${rest}}{${b}}`;
}

/** Words for "a/b of X" in one setting. */
interface MultWords {
  /** What X measures, e.g. "RPM" or "teeth". */
  unit: string;
  /** "the motor's 200 RPM", "the 36 teeth" */
  whole: string;
  /** Step 2 opener: "The wheel gets 2 of those parts." / "2 of those parts pass the contact point." */
  take(a: number): string;
  /** "the wheel should turn slower than 200 RPM" / "fewer than 36 teeth should pass" */
  below: string;
  /** "the wheel should turn faster than 200 RPM" / "more than 36 teeth should pass" */
  above: string;
  /** How an answer compares: "faster"/"slower", "more"/"fewer". */
  moreWord: string;
  lessWord: string;
}

/** Misconceptions when computing X × a/b (shared by both templates). */
function multRules(X: number, a: number, b: number, w: MultWords): Rule[] {
  const Y = (X * a) / b;
  const frac = F(a, b);
  const small = a < b;
  const rules: Rule[] = [
    rule('multiplied-denominator', isNum(X * b),
      `You multiplied ${n(X)} by ${n(b)}, the bottom of the fraction. The bottom says how many equal parts to split into, so divide by ${n(b)}.${small ? ` Quick check: ${frac} is less than 1, so ${w.below}.` : ''}`),
  ];
  if (a > 1) {
    rules.push(
      rule('numerator-only', isNum(X * a),
        `You multiplied by ${n(a)} but didn't divide by ${n(b)}. ${small ? `${cap(frac)} is less than 1, so ${w.below}.` : `${cap(frac)} is much less than ${n(a)}, so the answer should be much smaller than ${n(X)} × ${n(a)}.`}`),
      rule('flipped-fraction', isNum((X * b) / a),
        `That's ${n(X)} × ${n(b)}/${n(a)}, so the fraction got flipped. ${small ? `${cap(frac)} is less than 1, so ${w.below}, but your answer is ${w.moreWord}.` : `${cap(frac)} is more than 1, so ${w.above}, but your answer is ${w.lessWord}.`}`),
      rule('unknown', isNum(X / b),
        `That's one part: ${n(X)} split into ${n(b)}. ${w.take(a)} How much is that?`),
    );
  }
  if (small) {
    rules.push(rule('unknown', isNum(X - Y),
      `That's what's left after taking ${frac} away. The question wants ${frac} of ${n(X)} ${w.unit} itself.`));
  }
  const added = [X + a, X - a, X + b, X - b, X + a / b, X - a / b].filter((v) => v > 0 && v !== Y);
  rules.push(
    rule('unknown', isNum(X),
      `${cap(n(X))} ${w.unit} is the whole amount you started with. The question wants ${frac} of it: split it into ${n(b)} equal parts and take ${n(a)}.`),
    rule('added-instead', isAnyPlain(added),
      `It looks like you added or took away. Finding ${frac} of ${n(X)} means multiplying: split ${n(X)} into ${n(b)} equal parts and take ${n(a)}.`),
    rule('unknown', isFrac(a, b), `That's the fraction itself. Use it on the ${n(X)} ${w.unit}: what is ${frac} of ${n(X)}?`),
    rule('arithmetic', slip(Y),
      `So close. Your method looks right, so check the arithmetic: ${n(X)} ÷ ${n(b)}${a > 1 ? `, then × ${n(a)}` : ''}.`),
  );
  return rules;
}

/** Guided steps for X × a/b: split into b parts, then take a. `last` is the final answer spec. */
function multSteps(X: number, a: number, b: number, w: MultWords, last: ReturnType<typeof numberAnswer>, partWord: string) {
  const part = X / b;
  const Y = part * a;
  const steps = [
    step('one-part', `Split ${w.whole} into ${n(b)} equal parts. How ${partWord} is one part?`, a === 1 ? last : stepNum(part, w.unit),
      `The bottom of ${F(a, b)} says how many equal parts to split into: ${m(`${t(X)} \\div ${t(b)} = ${t(part)}`)}.`,
      [rule('multiplied-denominator', isNum(X * b), `You multiplied by ${n(b)}. Splitting into equal parts makes each part smaller, so divide.`)]),
  ];
  if (a > 1) {
    steps.push(step('take-parts', `${w.take(a)} How ${partWord} is that?`, last,
      `The top of ${F(a, b)} says how many parts to take: ${m(`${t(a)} \\times ${t(part)} = ${t(Y)}`)}.`,
      [rule('unknown', isNum(part), `That's one part. ${w.take(a)}`)]));
  }
  return steps;
}

function multLines(X: number, a: number, b: number): TML[] {
  const part = X / b;
  const lines: TML[] = [`Split ${n(X)} into ${n(b)} equal parts: ${m(`${t(X)} \\div ${t(b)} = ${t(part)}`)}.`];
  if (a > 1) lines.push(`Take ${n(a)} of those parts: ${m(`${t(a)} \\times ${t(part)} = ${t(part * a)}`)}.`);
  return lines;
}

const splitBar = (X: number, a: number, b: number, unit: string): FigureSpec | undefined =>
  a <= b ? { kind: 'split-bar', total: X, parts: b, take: a, unit } : undefined;

/* ════════════════════════════════════════════════════════════════════════════
 * w1.mult.rpm: the driven part turns a/b as fast as the driver at X RPM.
 * ════════════════════════════════════════════════════════════════════════════ */

export interface MultRpmParams {
  /** Driver speed, RPM. */
  X: number;
  /** The driven part turns a/b as fast (a/b in lowest terms, b ≥ 2). */
  a: number;
  b: number;
}

/** True if a/b is a realistic speed share for the context (some real gear pair gives it). */
function shareFits(ctx: Ctx, a: number, b: number): boolean {
  const pr = profileFor(ctx, a > b);
  if (!pr) return false;
  for (let k = 1; a * k <= 80 && b * k <= 80; k++) if (pairFits(pr, a * k, b * k)) return true;
  return false;
}

function rpmPrompt(p: MultRpmParams, ctx: Ctx): TML {
  const s = skinFor(ctx, p.a, p.b);
  const share = p.a < p.b ? `${F(p.a, p.b)} as fast as` : `${F(p.a, p.b)} times as fast as`;
  if (ctx === 'bike') return `On a bike in this gear, the rear wheel turns ${share} the pedals. You pedal at ${n(p.X)} RPM. How fast does the rear wheel turn?`;
  return `${s.where}, the ${s.drivenPart} turns ${share} the ${s.driverPart}. The ${s.driverPart} spins at ${n(p.X)} RPM. How fast does the ${s.drivenPart} turn?`;
}

function rpmWords(p: MultRpmParams, ctx: Ctx): MultWords {
  const s = skinFor(ctx, p.a, p.b);
  return {
    unit: 'RPM',
    whole: `the ${s.driverPart}'s ${n(p.X)} RPM`,
    take: (a) => `The ${s.drivenPart} gets ${n(a)} of those parts.`,
    below: `the ${s.drivenPart} should turn slower than ${n(p.X)} RPM`,
    above: `the ${s.drivenPart} should turn faster than ${n(p.X)} RPM`,
    moreWord: 'faster',
    lessWord: 'slower',
  };
}

function rpmWork(p: MultRpmParams, ctx: Ctx): Worked {
  const s = skinFor(ctx, p.a, p.b);
  const Y = (p.X * p.a) / p.b;
  const small = p.a < p.b;
  return {
    lines: [
      `Turning ${F(p.a, p.b)}${small ? '' : ' times'} as fast means the ${s.drivenPart}'s speed is ${F(p.a, p.b)} of ${n(p.X)} RPM.`,
      ...multLines(p.X, p.a, p.b),
    ],
    answer: `${n(Y)} RPM`,
    check: small
      ? `Sense check: ${F(p.a, p.b)} is less than 1, so the ${s.drivenPart} should turn slower than ${n(p.X)} RPM, and ${n(Y)} RPM is slower.`
      : `Sense check: ${F(p.a, p.b)} is more than 1, so the ${s.drivenPart} should turn faster than ${n(p.X)} RPM, and ${n(Y)} RPM is faster.`,
  };
}

function rpmBuild(p: MultRpmParams, ctx: Ctx): Built {
  const { X, a, b } = p;
  const s = skinFor(ctx, a, b);
  const Y = (X * a) / b;
  const w = rpmWords(p, ctx);
  const answer = numberAnswer(Y, 'RPM', 'in RPM');
  const bigFig = splitBar(X, a, b, 'RPM');
  return {
    answer,
    steps: multSteps(X, a, b, w, answer, 'fast'),
    bigIdea: bigFig
      ? { text: 'Multiplying by a fraction means splitting into equal parts and taking some of them. The bottom number says how many equal parts; the top says how many parts to take.', figure: bigFig }
      : { text: 'Multiplying by a fraction means splitting into equal parts and taking some of them. The bottom number says how many equal parts; the top says how many parts to take, even when that is more parts than make a whole.' },
    firstStep: `Start by splitting the ${s.driverPart}'s ${n(X)} RPM into ${n(b)} equal parts.`,
    diagnose: (q: ParsedAnswer) => judge(q, answer, {
      right: `Right: ${F(a, b)} of ${n(X)} RPM is ${n(Y)} RPM, ${a < b ? 'slower' : 'faster'} than the ${s.driverPart}, as it should be.`,
      rules: multRules(X, a, b, w),
      otherwise: `Not quite. Split the ${n(X)} RPM into ${n(b)} equal parts${a > 1 ? `, then take ${n(a)} of them` : ', and take one part'}.`,
    }),
  };
}

export const multRpm = defineTemplate<MultRpmParams>({
  id: 'w1.mult.rpm',
  skillId: 'w1.multiply-fraction',
  contexts: ['robot', 'lego', 'printer', 'engine', 'arm', 'car', 'drill', 'bike'],
  targets: ['multiplied-denominator', 'numerator-only', 'flipped-fraction', 'added-instead', 'arithmetic'],
  curated: [
    { context: 'robot', params: { X: 200, a: 2, b: 5 } },
    { context: 'lego', params: { X: 270, a: 1, b: 3 } },
    { context: 'printer', params: { X: 400, a: 1, b: 4 } },
    { context: 'engine', params: { X: 3000, a: 1, b: 2 } },
    { context: 'arm', params: { X: 150, a: 1, b: 5 } },
    { context: 'car', params: { X: 2100, a: 2, b: 7 } },
    { context: 'drill', params: { X: 2400, a: 3, b: 8 } },
    { context: 'robot', params: { X: 350, a: 3, b: 5 } },
    { context: 'bike', params: { X: 80, a: 11, b: 4 } },
    { context: 'lego', params: { X: 210, a: 5, b: 3 } },
  ],
  random(rng, ctx, like) {
    const hasSlow = profileFor(ctx, false) !== undefined;
    const hasFast = profileFor(ctx, true) !== undefined;
    return attempt(60, () => {
      const fast = like && hasSlow && hasFast ? like.a > like.b : hasSlow && hasFast ? rng.chance(0.2) : hasFast;
      const pr = profileFor(ctx, fast);
      if (!pr) return null;
      const pair = pickPair(rng, pr, (d, T) => T / gcd(d, T) >= 2);
      if (!pair) return null;
      const [a, b] = simplify(pair[0], pair[1]);
      const sp = pickSpeeds(rng, pr, pair[0], pair[1]);
      if (!sp || sp[1] === a || sp[1] === b) return null;
      return { X: sp[0], a, b };
    }, { X: 200, a: 2, b: 5 });
  },
  fits(p, ctx) {
    const pr = profileFor(ctx, p.a > p.b);
    const Y = (p.X * p.a) / p.b;
    return pr !== undefined && shareFits(ctx, p.a, p.b) && inRange(p.X, pr.rpm) && inRange(Y, pr.out);
  },
  key: (p) => `${p.X}:${p.a}/${p.b}`,
  prompt: rpmPrompt,
  work: rpmWork,
  build: rpmBuild,
});

/* ════════════════════════════════════════════════════════════════════════════
 * w1.mult.teeth: a T-tooth gear turns a/b of a turn → T × a/b teeth pass.
 * ════════════════════════════════════════════════════════════════════════════ */

export interface MultTeethParams {
  T: number;
  a: number;
  b: number;
}

/** "2/3 of a turn" or "1 1/2 turns" */
function turnAmount(a: number, b: number): TML {
  return a < b ? `${F(a, b)} of a turn` : `${m(mixedTex(a, b))} turns`;
}

function teethPrompt(p: MultTeethParams, ctx: Ctx): TML {
  const T = n(p.T);
  const amt = turnAmount(p.a, p.b);
  switch (ctx) {
    case 'lego': return `${cap(an(p.T))} ${T}-tooth LEGO Technic gear turns ${amt}. How many of its teeth pass the contact point?`;
    case 'robot': return `The robot's wheel gear has ${T} teeth. It turns ${amt}. How many teeth pass the contact point?`;
    case 'engine': return `An engine's camshaft gear has ${T} teeth. It turns ${amt}. How many teeth pass the contact point?`;
    case 'printer': return `A 3D printer's extruder gear has ${T} teeth. It turns ${amt} while feeding filament. How many teeth pass the contact point?`;
    case 'arm': return `A robot arm's joint gear has ${T} teeth. The joint turns ${amt}. How many teeth pass the contact point?`;
    case 'car': return `The ring gear in a car's final drive has ${T} teeth. It turns ${amt}. How many of its teeth pass the pinion gear?`;
    case 'bike': return `Your bike's chainring has ${T} teeth. You pedal ${amt}. How many of its teeth feed into the chain?`;
    case 'drill': return `The chuck gear inside a drill has ${T} teeth. It turns ${amt}. How many teeth pass the contact point?`;
  }
}

function teethWords(p: MultTeethParams, ctx: Ctx): MultWords {
  const pass = ctx === 'bike' ? 'feed into the chain' : 'pass the contact point';
  return {
    unit: 'teeth',
    whole: `the ${n(p.T)} teeth`,
    take: (a) => `${cap(n(a))} of those parts ${pass}.`,
    below: `fewer than ${n(p.T)} teeth should ${pass}`,
    above: `more than ${n(p.T)} teeth should ${pass}`,
    moreWord: 'more',
    lessWord: 'fewer',
  };
}

function teethWork(p: MultTeethParams): Worked {
  const Y = (p.T * p.a) / p.b;
  const small = p.a < p.b;
  return {
    lines: [
      `A full turn brings all ${n(p.T)} teeth past, so ${turnAmount(p.a, p.b)} brings ${F(p.a, p.b)} of ${n(p.T)} teeth past.`,
      ...multLines(p.T, p.a, p.b),
    ],
    answer: `${n(Y)} teeth`,
    check: small
      ? `Sense check: less than a full turn should move fewer than ${n(p.T)} teeth, and ${n(Y)} is fewer.`
      : `Sense check: more than a full turn should move more than ${n(p.T)} teeth, and ${n(Y)} is more.`,
  };
}

function teethBuild(p: MultTeethParams, ctx: Ctx): Built {
  const { T, a, b } = p;
  const Y = (T * a) / b;
  const w = teethWords(p, ctx);
  const answer = numberAnswer(Y, 'teeth', 'in teeth');
  const rules = multRules(T, a, b, w);
  const bigFig = splitBar(T, a, b, 'teeth');
  const text = 'A full turn moves every tooth past once. To find a fraction of the teeth, split them into equal parts (the bottom number) and take that many parts (the top number).';
  return {
    answer,
    steps: multSteps(T, a, b, w, answer, 'many teeth'),
    bigIdea: bigFig ? { text, figure: bigFig } : { text },
    firstStep: `Start by splitting the ${n(T)} teeth into ${n(b)} equal parts.`,
    diagnose: (q: ParsedAnswer) => judge(q, answer, {
      right: `Right: ${F(a, b)} of ${n(T)} teeth is ${n(Y)} teeth.`,
      rules,
      otherwise: `Not quite. Split the ${n(T)} teeth into ${n(b)} equal parts${a > 1 ? `, then take ${n(a)} of them` : ', and take one part'}.`,
    }),
  };
}

export const multTeeth = defineTemplate<MultTeethParams>({
  id: 'w1.mult.teeth',
  skillId: 'w1.multiply-fraction',
  contexts: ['lego', 'robot', 'engine', 'printer', 'arm', 'car', 'bike', 'drill'],
  targets: ['multiplied-denominator', 'numerator-only', 'flipped-fraction', 'added-instead', 'arithmetic'],
  curated: [
    { context: 'lego', params: { T: 40, a: 1, b: 4 } },
    { context: 'robot', params: { T: 36, a: 2, b: 3 } },
    { context: 'engine', params: { T: 40, a: 3, b: 4 } },
    { context: 'printer', params: { T: 50, a: 2, b: 5 } },
    { context: 'arm', params: { T: 72, a: 5, b: 6 } },
    { context: 'car', params: { T: 42, a: 3, b: 7 } },
    { context: 'bike', params: { T: 48, a: 5, b: 8 } },
    { context: 'drill', params: { T: 45, a: 7, b: 9 } },
    { context: 'lego', params: { T: 24, a: 3, b: 2 } },
    { context: 'robot', params: { T: 60, a: 11, b: 12 } },
  ],
  random(rng, ctx, like) {
    const improper = like ? like.a > like.b : rng.chance(0.15);
    return attempt(60, () => {
      const T = pickFrom(rng, PASS_T[ctx]);
      const bs = divisors(T).filter((x) => x >= 2 && x <= 12 && x < T);
      if (bs.length === 0) return null;
      const b = rng.pick(bs);
      const a = improper ? rng.int(b + 1, 2 * b - 1) : rng.int(1, b - 1);
      if (a < 1 || gcd(a, b) !== 1) return null;
      const Y = (T * a) / b;
      if ([T, a, b].includes(Y)) return null;
      return { T, a, b };
    }, { T: 36, a: 2, b: 3 });
  },
  fits: (p, ctx) => inSet(p.T, PASS_T[ctx]),
  key: (p) => `${p.T}:${p.a}/${p.b}`,
  prompt: teethPrompt,
  work: (p) => teethWork(p),
  build: teethBuild,
});
