/* Pl. 06 · Working backward from a target speed: w1.back.teeth-for-ratio, w1.back.input-speed */
import type { ParsedAnswer, TML } from '../../../types';
import { simplify } from '../../../engine/answer';
import {
  F, amountAnswer, amountTex, an, attempt, cap, defineTemplate, fr, isAnyNum, isAnyPlain, isFrac, isNum, judge, m, n,
  numberAnswer, pairFigure, pairFits, pickPair, pickSpeeds, profileFor, rule, said, skinFor, slip, speedFits, step,
  stepNum, t, teethOrLinks, times, type Built, type Ctx, type PairSkin, type Rule, type Worked,
} from './kit';

/* ════════════════════════════════════════════════════════════════════════════
 * w1.back.teeth-for-ratio: the output must turn at a/b of the motor's speed
 * with a d-tooth driver → the driven gear needs d × b ÷ a teeth.
 * ════════════════════════════════════════════════════════════════════════════ */

export interface TeethForRatioParams {
  /** Driver teeth. */
  d: number;
  /** Output speed ÷ input speed = a/b (lowest terms). */
  a: number;
  b: number;
}

const neededTeeth = (p: TeethForRatioParams): number => (p.d * p.b) / p.a;

/** "at 1/4 of the motor's speed", "at half the crankshaft's speed", "1 1/2 times as fast as the motor" */
function speedPhrase(s: PairSkin, a: number, b: number): TML {
  if (a === 1 && b === 2) return `at half the ${s.driverPart}'s speed`;
  if (a < b) return `at ${F(a, b)} of the ${s.driverPart}'s speed`;
  const whole = Math.floor(a / b);
  const rest = a - whole * b;
  const amount = rest === 0 ? (whole === 2 ? 'twice' : `${n(whole)} times`) : `${m(`${t(whole)}${fr(rest, b)}`)} times`;
  return `${amount} as fast as the ${s.driverPart}`;
}

/** "At 1/4 of the speed" or "At 1 1/2 times the speed" (sentence start). */
function atSpeed(a: number, b: number): TML {
  if (a < b) return `At ${F(a, b)} of the speed`;
  const whole = Math.floor(a / b);
  const rest = a - whole * b;
  return rest === 0 ? `At ${n(whole)} times the speed` : `At ${m(`${t(whole)}${fr(rest, b)}`)} times the speed`;
}

function teethForRatioPrompt(p: TeethForRatioParams, ctx: Ctx): TML {
  const N = neededTeeth(p);
  const s = skinFor(ctx, p.d, N);
  return `${s.where}, the ${s.drivenPart} must turn ${speedPhrase(s, p.a, p.b)}. The ${s.driver} has ${n(p.d)} teeth. How many teeth does the ${s.driven} need?`;
}

function teethForRatioWork(p: TeethForRatioParams, ctx: Ctx): Worked {
  const N = neededTeeth(p);
  const s = skinFor(ctx, p.d, N);
  const { d, a, b } = p;
  const total = b * d;
  const lines: TML[] = a === 1
    ? [
      `${atSpeed(1, b)}, the ${s.drivenPart} turns once while the ${s.driverPart} turns ${n(b)} times.`,
      `In ${n(b)} turns, the ${n(d)}T ${s.driver} pushes ${m(`${b} \\times ${t(d)} = ${t(total)}`)} teeth past.`,
      `Those teeth bring the ${s.driven} around exactly once, so it needs ${n(N)} teeth.`,
    ]
    : [
      `${atSpeed(a, b)}, the ${s.drivenPart} makes ${n(a)} turns while the ${s.driverPart} makes ${n(b)}.`,
      `In ${n(b)} ${b === 1 ? 'turn' : 'turns'}, the ${n(d)}T ${s.driver} pushes ${m(`${b} \\times ${t(d)} = ${t(total)}`)} teeth past.`,
      `Those teeth turn the ${s.driven} ${times(a)}, so it has ${m(`${t(total)} \\div ${a} = ${t(N)}`)} teeth.`,
    ];
  return {
    lines,
    answer: `${n(N)} teeth`,
    check: N > d
      ? `Sense check: the output turns at ${m(`${fr(d, N)} = ${fr(a, b)}`)} of the input speed, the target, and the bigger ${s.driven} turns slower, as it should.`
      : `Sense check: the output turns at ${m(`${fr(d, N)} = ${fr(a, b)}`)} of the input speed, the target, and the smaller ${s.driven} turns faster, as it should.`,
  };
}

function teethForRatioBuild(p: TeethForRatioParams, ctx: Ctx): Built {
  const { d, a, b } = p;
  const N = neededTeeth(p);
  const s = skinFor(ctx, d, N);
  const total = b * d;
  const slow = N > d;
  const answer = numberAnswer(N, 'teeth', 'in teeth');
  const flipped = rule('flipped-ratio', isNum((d * a) / b), (q) => slow
    ? `A ${said(q)}-tooth gear is smaller than the ${n(d)}T ${s.driver}, so the ${s.drivenPart} would spin faster, not slower. To slow it down, the ${s.driven} needs more teeth than the ${s.driver}. How many teeth pass while the ${s.drivenPart} makes one full turn?`
    : `A ${said(q)}-tooth gear is bigger than the ${n(d)}T ${s.driver}, so the ${s.drivenPart} would spin slower, not faster. To speed it up, the ${s.driven} needs fewer teeth than the ${s.driver}.`);
  const rules: Rule[] = [flipped];
  if (a > 1) {
    rules.push(rule('numerator-only', isNum(total),
      `You multiplied ${n(d)} by ${n(b)}. That's the teeth that pass in ${n(b)} turns of the ${s.driverPart}, but those turn the ${s.drivenPart} ${times(a)}, not once. How many teeth make one turn?`));
  }
  const added = [d + b, d + b - a, d - b, d + a, d - a].filter((v) => v > 0 && v !== N);
  rules.push(
    rule('added-instead', isAnyPlain(added),
      `It looks like you added or took away. Gear sizes scale by multiplying: the ${s.driven} needs a multiple of the ${s.driver}'s ${n(d)} teeth.`),
    rule('unknown', (q) => isNum(b / a)(q) || isFrac(b, a)(q),
      `That compares the two speeds. The question asks for the ${s.driven}'s teeth, so use the ${n(d)}T ${s.driver} too.`),
    rule('arithmetic', slip(N), `So close. Your method looks right, so check the arithmetic: ${n(b)} × ${n(d)}${a > 1 ? `, then ÷ ${n(a)}` : ''}.`),
  );
  const turnsStep = a === 1
    ? step('driver-turns', `For the ${s.drivenPart} to make one full turn, how many turns must the ${s.driverPart} make?`, stepNum(b, 'turns'),
      `${atSpeed(1, b)}, the ${s.drivenPart} turns once while the ${s.driverPart} turns ${n(b)} times.`)
    : step('driver-turns', `While the ${s.drivenPart} makes ${n(a)} full turns, how many turns does the ${s.driverPart} make?`, stepNum(b, 'turns'),
      `${atSpeed(a, b)}, the ${s.drivenPart} makes ${n(a)} turns for every ${n(b)} ${b === 1 ? 'turn' : 'turns'} of the ${s.driverPart}.`);
  const steps = [turnsStep];
  if (a === 1) {
    steps.push(step('teeth', `In those ${n(b)} turns, the ${n(d)}T ${s.driver} pushes how many teeth past? The ${s.driven} needs exactly that many for its one turn.`, answer,
      `${m(`${b} \\times ${t(d)} = ${t(N)}`)} teeth pass, and they must bring the ${s.driven} around exactly once, so it needs ${n(N)} teeth.`,
      [flipped]));
  } else {
    steps.push(
      step('teeth-total', `How many teeth does the ${n(d)}T ${s.driver} push past in ${n(b)} ${b === 1 ? 'turn' : 'turns'}?`, stepNum(total, 'teeth'),
        `Each turn pushes all ${n(d)} teeth past: ${m(`${b} \\times ${t(d)} = ${t(total)}`)}.`),
      step('teeth', `Those ${n(total)} teeth turn the ${s.driven} ${times(a)}. How many teeth does the ${s.driven} have?`, answer,
        `Each of its turns uses all its teeth, so ${m(`${t(total)} \\div ${a} = ${t(N)}`)} teeth.`,
        [rule('numerator-only', isNum(total), `That's the teeth for ${times(a)} around. How many teeth make one turn?`)]),
    );
  }
  return {
    answer,
    steps,
    bigIdea: { text: 'Work backward with teeth. Find how many turns the driver makes while the driven gear turns once. The teeth the driver pushes past in those turns are exactly the teeth the driven gear needs. A slower output needs more teeth; a faster one needs fewer.' },
    firstStep: a === 1
      ? `Start with turns. ${atSpeed(1, b)}, the ${s.drivenPart} turns once while the ${s.driverPart} turns ${n(b)} times.`
      : `Start with turns. ${atSpeed(a, b)}, the ${s.drivenPart} makes ${n(a)} turns while the ${s.driverPart} makes ${n(b)}.`,
    diagnose: (q: ParsedAnswer) => judge(q, answer, {
      right: `Right: ${an(N)} ${n(N)}T ${s.driven} turns ${a === 1 ? 'once' : times(a)} for every ${n(b)} ${b === 1 ? 'turn' : 'turns'} of the ${n(d)}T ${s.driver}, so it runs ${speedPhrase(s, a, b)}.`,
      rules,
      otherwise: `Not quite. Work out how many turns the ${s.driverPart} makes while the ${s.drivenPart} makes ${a === 1 ? 'one' : n(a)}, then count the teeth the ${s.driver} pushes past in those turns.`,
    }),
  };
}

export const backTeethForRatio = defineTemplate<TeethForRatioParams>({
  id: 'w1.back.teeth-for-ratio',
  skillId: 'w1.work-backward',
  contexts: ['arm', 'engine', 'lego', 'printer', 'robot', 'car', 'drill'],
  targets: ['flipped-ratio', 'numerator-only', 'added-instead', 'arithmetic'],
  curated: [
    { context: 'arm', params: { d: 12, a: 1, b: 4 } },
    { context: 'arm', params: { d: 16, a: 1, b: 4 } },
    { context: 'engine', params: { d: 21, a: 1, b: 2 } },
    { context: 'lego', params: { d: 8, a: 1, b: 3 } },
    { context: 'printer', params: { d: 10, a: 1, b: 5 } },
    { context: 'robot', params: { d: 10, a: 2, b: 5 } },
    { context: 'car', params: { d: 12, a: 2, b: 7 } },
    { context: 'lego', params: { d: 24, a: 3, b: 5 } },
    { context: 'drill', params: { d: 15, a: 3, b: 8 } },
    { context: 'robot', params: { d: 36, a: 3, b: 2 } },
  ],
  random(rng, ctx, like) {
    return attempt(60, () => {
      const fast = ctx === 'robot' && (like ? neededTeeth(like) < like.d : rng.chance(0.15));
      const pr = profileFor(ctx, fast) ?? profileFor(ctx, false);
      if (!pr) return null;
      const pair = pickPair(rng, pr);
      if (!pair) return null;
      const [d, N] = pair;
      const [a, b] = simplify(d, N);
      if (b === 1 || [d, a, b].includes(N)) return null;
      return { d, a, b };
    }, { d: 12, a: 1, b: 4 });
  },
  fits(p, ctx) {
    const N = neededTeeth(p);
    const pr = profileFor(ctx, N < p.d);
    return Number.isInteger(N) && pr !== undefined && pairFits(pr, p.d, N);
  },
  key: (p) => `${p.d}:${p.a}/${p.b}`,
  prompt: teethForRatioPrompt,
  work: teethForRatioWork,
  build: teethForRatioBuild,
});

/* ════════════════════════════════════════════════════════════════════════════
 * w1.back.input-speed: the driven part must turn at Y RPM through d → T.
 * Driver speed = Y × T ÷ d.
 * ════════════════════════════════════════════════════════════════════════════ */

export interface InputSpeedParams {
  d: number;
  T: number;
  /** Target output speed, RPM. */
  Y: number;
}

const inputSpeed = (p: InputSpeedParams): number => (p.Y * p.T) / p.d;

function inputSpeedPrompt(p: InputSpeedParams, ctx: Ctx): TML {
  const s = skinFor(ctx, p.d, p.T);
  if (s.chain) {
    return `On a bike, a ${n(p.d)}T chainring drives a ${n(p.T)}T rear cog. To hold your target speed, the rear wheel must turn at ${n(p.Y)} RPM. How fast must you pedal?`;
  }
  return `${s.where}, ${an(p.d)} ${n(p.d)}T ${s.driver} drives ${an(p.T)} ${n(p.T)}T ${s.driven}. The ${s.drivenPart} must turn at ${n(p.Y)} RPM. How fast must the ${s.driverPart} spin?`;
}

function inputSpeedWork(p: InputSpeedParams, ctx: Ctx): Worked {
  const s = skinFor(ctx, p.d, p.T);
  const X = inputSpeed(p);
  return {
    lines: [
      `One turn of the ${s.driven} needs ${teethOrLinks(s, p.T)}. Each ${s.turn} moves ${n(p.d)}, so it takes ${m(`${t(p.T)} \\div ${t(p.d)} = ${amountTex(p.T, p.d)}`)} turns of the ${s.driver}.`,
      `The ${s.drivenPart} makes ${n(p.Y)} turns a minute: ${m(`${t(p.Y)} \\times ${fr(p.T, p.d)} = ${t(X)}`)}.`,
    ],
    answer: `${n(X)} RPM`,
    check: `Sense check: run it forward. ${m(`${t(X)} \\times ${fr(p.d, p.T)} = ${t(p.Y)}`)} RPM, the speed we needed.`,
  };
}

function inputSpeedBuild(p: InputSpeedParams, ctx: Ctx): Built {
  const s = skinFor(ctx, p.d, p.T);
  const { d, T, Y } = p;
  const X = inputSpeed(p);
  const slow = d < T;
  const unit = s.chain ? 'links' : 'teeth';
  const who = s.chain ? 'you' : `the ${s.driverPart}`;
  const answer = numberAnswer(X, 'RPM', 'in RPM');
  const flipped = rule('flipped-ratio', isNum((Y * d) / T), slow
    ? `That's slower than the ${s.drivenPart}, so the ratio got flipped. The ${s.driver} is the smaller gear, so the ${s.driverPart} has to spin faster than the ${s.drivenPart}, not slower. For each turn of the ${s.driven}, how many turns does the ${s.driver} make?`
    : `That's faster than the ${s.drivenPart}, so the ratio got flipped. The ${s.driver} is the bigger gear, so ${who} turn${s.chain ? '' : 's'} slower than the ${s.drivenPart}, not faster. For each turn of the ${s.driven}, how much of a turn does the ${s.driver} make?`);
  const topOnly = rule('numerator-only', isNum(Y * T),
    `${cap(n(Y * T))} is how many ${unit} of the ${s.driven} pass each minute, not turns. Each ${s.turn} moves ${n(d)}, so how many turns is that?`);
  const timesBottom = rule('multiplied-denominator', isNum(Y * d),
    `You multiplied ${n(Y)} by ${n(d)}, the ${s.driver}'s teeth. Those belong on the bottom of the fraction: you divide by them.`);
  const oneCount = rule('used-one-count', isAnyNum([Y / T, Y / d]),
    `You divided by one tooth count. Both gears matter: first work out how many turns the ${s.driver} makes for each turn of the ${s.driven}.`);
  const added = [Y + T - d, Y - T + d, Y + T, Y + d, Y - d, Y - T].filter((v) => v > 0 && v !== X);
  const rules: Rule[] = [
    flipped, topOnly, timesBottom, oneCount,
    rule('added-instead', isAnyPlain(added),
      `It looks like you added or took away teeth. Gears change speed by a fraction: work out how many turns the ${s.driver} makes for each turn of the ${s.driven}, then multiply.`),
    rule('unknown', isFrac(T, d),
      `That's how many turns the ${s.driver} makes for one turn of the ${s.driven}. The ${s.drivenPart} makes ${n(Y)} turns a minute, so multiply.`),
    rule('arithmetic', slip(X), `So close. Your setup looks right, so check the arithmetic: ${n(Y)} × ${n(T)} ÷ ${n(d)}.`),
  ];
  return {
    figure: pairFigure(s, d, T),
    answer,
    steps: [
      step('per-turn', `For one full turn of the ${s.driven}, how many turns does the ${s.driver} make?`, amountAnswer(T, d, 'turns', 'in turns'),
        `The ${s.driven} needs ${teethOrLinks(s, T)} for a full turn, and each ${s.turn} moves ${n(d)}, so ${m(`${t(T)} \\div ${t(d)} = ${amountTex(T, d)}`)} turns.`,
        [
          rule('flipped-ratio', isFrac(d, T), slow
            ? `The ${s.driver} is the smaller gear, so it has to turn more than once to bring all ${n(T)} teeth of the ${s.driven} around.`
            : `The ${s.driver} is the bigger gear, so less than one of its turns brings all ${n(T)} teeth of the ${s.driven} around.`),
          rule('numerator-only', isNum(T), `${cap(n(T))} is the number of ${unit} that pass, not turns. Each ${s.turn} moves ${n(d)} of them.`),
        ]),
      step('speed', `The ${s.drivenPart} must make ${n(Y)} turns a minute. How many turns a minute must ${who} make?`, answer,
        `Each turn of the ${s.driven} takes ${m(fr(T, d))} turns of the ${s.driver}, so ${m(`${t(Y)} \\times ${fr(T, d)} = ${t(X)}`)} turns a minute.`,
        [flipped, topOnly, timesBottom]),
    ],
    bigIdea: { text: 'Work backward: the driver turns (driven teeth ÷ driver teeth) times for every turn of the driven gear. So input speed = output speed × driven teeth ÷ driver teeth. Then check by running it forward.' },
    firstStep: `Start with one turn of the ${s.driven}: it needs all ${n(T)} of its teeth to come around, and each ${s.turn} moves ${n(d)}.`,
    diagnose: (q: ParsedAnswer) => judge(q, answer, {
      right: `Right: ${m(`${t(Y)} \\times ${fr(T, d)} = ${t(X)}`)} RPM. Check it forward: ${m(`${t(X)} \\times ${fr(d, T)} = ${t(Y)}`)} RPM.`,
      rules,
      otherwise: `Not quite. Start with one turn of the ${s.driven}: how many turns does the ${s.driver} make? Then use the ${n(Y)} RPM.`,
    }),
  };
}

export const backInputSpeed = defineTemplate<InputSpeedParams>({
  id: 'w1.back.input-speed',
  skillId: 'w1.work-backward',
  contexts: ['robot', 'lego', 'engine', 'printer', 'arm', 'car', 'drill', 'bike'],
  targets: ['flipped-ratio', 'numerator-only', 'multiplied-denominator', 'used-one-count', 'added-instead', 'arithmetic'],
  curated: [
    { context: 'robot', params: { d: 10, T: 30, Y: 70 } },
    { context: 'lego', params: { d: 8, T: 24, Y: 60 } },
    { context: 'engine', params: { d: 20, T: 40, Y: 1200 } },
    { context: 'printer', params: { d: 12, T: 48, Y: 75 } },
    { context: 'arm', params: { d: 10, T: 50, Y: 20 } },
    { context: 'car', params: { d: 12, T: 40, Y: 750 } },
    { context: 'drill', params: { d: 16, T: 48, Y: 500 } },
    { context: 'bike', params: { d: 42, T: 14, Y: 210 } },
    { context: 'lego', params: { d: 24, T: 40, Y: 150 } },
    { context: 'robot', params: { d: 15, T: 36, Y: 100 } },
  ],
  random(rng, ctx, like) {
    const hasSlow = profileFor(ctx, false) !== undefined;
    const hasFast = profileFor(ctx, true) !== undefined;
    return attempt(60, () => {
      const fast = hasSlow && hasFast ? (like ? like.d > like.T : rng.chance(0.2)) : hasFast;
      const pr = profileFor(ctx, fast);
      if (!pr) return null;
      const pair = pickPair(rng, pr);
      if (!pair) return null;
      const sp = pickSpeeds(rng, pr, pair[0], pair[1]);
      return sp ? { d: pair[0], T: pair[1], Y: sp[1] } : null;
    }, { d: 10, T: 30, Y: 70 });
  },
  fits: (p, ctx) => speedFits(ctx, p.d, p.T, inputSpeed(p), p.Y),
  key: (p) => `${p.d}:${p.T}:${p.Y}`,
  prompt: inputSpeedPrompt,
  work: inputSpeedWork,
  build: inputSpeedBuild,
});
