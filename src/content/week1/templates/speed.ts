/* Pl. 05 · Gear ratios: how fast the wheel spins. w1.speed.slow-down, w1.speed.speed-up
 * Output speed = input speed × driver teeth ÷ driven teeth. */
import type { ParsedAnswer, TML } from '../../../types';
import { fmt } from '../../../engine/answer';
import {
  FAST_PROFILES, SLOW_PROFILES, amountAnswer, an, attempt, cap, defineTemplate, fr, fractionAnswer, isAnyPlain,
  isFrac, isNum, isWhole, judge, m, n, numberAnswer, pairFigure, pf, pickPair, pickSpeeds, rule, said, skinFor, slip,
  speedFits, step, t, teethOrLinks, turnsTex, type Built, type Ctx, type PairProfile, type PairSkin, type Rng, type Rule,
  type Worked,
} from './kit';

export interface SpeedParams {
  /** Driver teeth. */
  d: number;
  /** Driven teeth. */
  T: number;
  /** Driver speed, RPM. */
  X: number;
}

const outSpeed = (p: SpeedParams): number => (p.X * p.d) / p.T;

function speedPrompt(p: SpeedParams, ctx: Ctx): TML {
  const s = skinFor(ctx, p.d, p.T);
  if (s.chain) {
    return `On a bike, ${an(p.d)} ${n(p.d)}T chainring drives ${an(p.T)} ${n(p.T)}T rear cog through the chain. You pedal at ${n(p.X)} RPM. How fast does the rear wheel turn?`;
  }
  if (ctx === 'drill' && p.d > p.T) {
    return `On a hand drill, you turn the handle at ${n(p.X)} RPM. Its ${n(p.d)}T crank wheel drives ${an(p.T)} ${n(p.T)}T pinion on the chuck. How fast does the chuck turn?`;
  }
  return `${s.where}, ${an(p.d)} ${n(p.d)}T ${s.driver} spinning at ${n(p.X)} RPM drives ${an(p.T)} ${n(p.T)}T ${s.driven}. How fast does the ${s.driven} turn?`;
}

/** "the wheel" in the promised feedback; on a chain drive, the cog is what needs the links. */
const needer = (s: PairSkin): string => (s.chain ? s.driven : s.drivenPart);

/** "it pushes 10 teeth" or "the chainring pulls 48 links of chain" */
const pushes = (s: PairSkin, d: number): string =>
  s.chain ? `the ${s.driver} pulls ${teethOrLinks(s, d)}` : `it pushes ${teethOrLinks(s, d)}`;

/** "2.5 times" when the tooth ratio is a tidy decimal, else null. */
function tidyTimes(big: number, small: number): string | null {
  const r = big / small;
  return isWhole(r * 100) ? `${fmt(r)} times` : null;
}

function speedWork(p: SpeedParams, ctx: Ctx): Worked {
  const s = skinFor(ctx, p.d, p.T);
  const Y = outSpeed(p);
  const slow = p.d < p.T;
  const lines: TML[] = [
    slow
      ? `One ${s.turn} moves ${teethOrLinks(s, p.d)} past. The ${s.driven} needs ${n(p.T)} for a full turn, so it makes ${m(fr(p.d, p.T))} of a turn.`
      : `One ${s.turn} moves ${teethOrLinks(s, p.d)} past. The ${s.driven} needs only ${n(p.T)} for a full turn, so it makes ${m(turnsTex(p.d, p.T))} turns.`,
    `The ${s.driverPart} ${s.chain ? 'make' : 'makes'} ${n(p.X)} turns a minute: ${m(`${t(p.X)} \\times ${fr(p.d, p.T)} = ${t(Y)}`)}.`,
  ];
  if (s.chain) lines.push('The rear wheel is fixed to the cog, so it turns at the same speed.');
  const ratio = slow ? tidyTimes(p.T, p.d) : tidyTimes(p.d, p.T);
  const why = ratio
    ? slow
      ? ` The ${s.driven} has ${ratio} as many teeth, so it turns ${ratio} slower.`
      : ` The ${s.driver} has ${ratio} as many teeth, so the ${s.driven} turns ${ratio} faster.`
    : '';
  return {
    lines,
    answer: `${n(Y)} RPM`,
    check: slow
      ? `Sense check: a small gear driving a bigger one slows it down, and ${n(Y)} RPM is slower than ${n(p.X)} RPM.${why}`
      : `Sense check: a big gear driving a smaller one speeds it up, and ${n(Y)} RPM is faster than ${n(p.X)} RPM.${why}`,
  };
}

function speedBuild(p: SpeedParams, ctx: Ctx): Built {
  const s = skinFor(ctx, p.d, p.T);
  const { d, T, X } = p;
  const Y = outSpeed(p);
  const slow = d < T;
  const answer = numberAnswer(Y, 'RPM', 'in RPM');
  const ask = slow ? 'how much of a turn' : 'how many turns';

  // The two messages promised in docs/SPEC.md §4, generalized to these numbers.
  const flippedSay = (q: ParsedAnswer): TML => {
    const check = s.chain
      ? `a big chainring driving a smaller cog should make the wheel spin faster, but ${said(q)} is slower than the pedals`
      : slow
        ? `a small gear driving a bigger one should make it slower, but ${said(q)} is faster than the ${s.driverPart}`
        : `a big gear driving a smaller one should make it faster, but ${said(q)} is slower than the ${s.driverPart}`;
    return `You did ${n(X)} × ${pf(T, d)}, so the fraction got flipped. Quick check: ${check}. Think about one ${s.turn}: ${pushes(s, d)}, and the ${needer(s)} needs ${n(T)} for a full turn. So ${ask} does the ${s.drivenPart} make? Try again.`;
  };
  const flipped = rule('flipped-ratio', isNum((X * T) / d), flippedSay);
  const oneCount = rule('used-one-count', isNum(X / T), `Each ${s.turn} moves ${teethOrLinks(s, d)}, not 1. Go back to step 1 of the example.`);
  const driverOnly = rule('used-one-count', isNum(X / d),
    `You divided ${n(X)} by ${n(d)}, the ${s.driver}'s teeth, and left out the ${s.driven}'s ${n(T)}. The speed depends on both gears. Go back to step 1 of the example.`);
  const topOnly = rule('numerator-only', isNum(X * d),
    `${cap(n(X * d))} is how many ${s.chain ? 'links' : 'teeth'} pass each minute, not turns. The ${s.driven} needs ${n(T)} for each of its turns, so how many turns is that?`);
  const timesBottom = rule('multiplied-denominator', isNum(X * T),
    `You multiplied ${n(X)} by ${n(T)}, the ${s.driven}'s teeth. Those belong on the bottom of the fraction: you divide by them.`);
  const added = [X - T, X - d, X + d, X + T, X - (T - d), X + (T - d), Math.abs(T - d)].filter((v) => v > 0 && v !== Y);
  const addRule = rule('added-instead', isAnyPlain(added),
    slow
      ? `It looks like you added or took away teeth. Gears change speed by a fraction: each ${s.turn} moves the ${s.driven} ${n(d)} teeth out of the ${n(T)} it needs for a full turn.`
      : `It looks like you added or took away ${s.chain ? 'links' : 'teeth'}. Gears change speed by a fraction: each ${s.turn} moves ${teethOrLinks(s, d)} past the ${s.driven}, which needs only ${n(T)} for a full turn.`);
  const perTurn = rule('unknown', isFrac(d, T),
    `That's how much the ${s.driven} turns for one ${s.turn}. The ${s.driverPart} ${s.chain ? 'make' : 'makes'} ${n(X)} turns a minute, so multiply.`);
  const slipRule = rule('arithmetic', slip(Y),
    `So close. Your setup looks right, so check the arithmetic: ${n(X)} × ${n(d)} ÷ ${n(T)}.`);
  const rules: Rule[] = [flipped, oneCount, driverOnly, topOnly, timesBottom, addRule, perTurn, slipRule];

  const perAnswer = slow ? fractionAnswer(d, T, { unit: 'of a turn' }) : amountAnswer(d, T, 'turns', 'in turns');
  const stepFlip = rule('flipped-ratio', isFrac(T, d), slow
    ? `That's more than a full turn. A small gear can't push a bigger one all the way around in one turn: it only moves ${n(d)} of the ${n(T)} teeth. Which number goes on top?`
    : `That's less than one turn. The big ${s.driver} moves ${n(d)} ${s.chain ? 'links' : 'teeth'} per turn, more than the ${n(T)} the ${s.driven} needs for a full turn. Which number goes on top?`);
  const stepOne = rule('used-one-count', isFrac(1, T), `Each ${s.turn} moves ${teethOrLinks(s, d)}, not 1.`);

  return {
    figure: pairFigure(s, d, T, X),
    answer,
    steps: [
      step('per-turn', `In one ${s.turn}, ${ask} does the ${s.driven} make?`, perAnswer,
        slow
          ? `One ${s.turn} pushes ${n(d)} teeth past the contact point, and the ${s.driven} needs ${n(T)} for a full turn, so it makes ${m(fr(d, T))} of a turn.`
          : `One ${s.turn} moves ${teethOrLinks(s, d)}, and the ${s.driven} needs only ${n(T)} for a full turn, so it makes ${m(turnsTex(d, T))} turns.`,
        [stepFlip, stepOne]),
      step('speed', `The ${s.driverPart} ${s.chain ? 'make' : 'makes'} ${n(X)} turns every minute. How many turns does the ${s.chain ? 'rear wheel' : s.driven} make per minute?`, answer,
        `Each ${s.turn} gives the ${s.driven} ${m(fr(d, T))} ${slow ? 'of a turn' : 'turns'}, so ${m(`${t(X)} \\times ${fr(d, T)} = ${t(Y)}`)} turns a minute.${s.chain ? ' The rear wheel is fixed to the cog, so it turns just as fast.' : ''}`,
        [flipped, oneCount, driverOnly, topOnly, timesBottom]),
    ],
    bigIdea: {
      text: slow
        ? 'Meshing gears trade teeth one for one, so one turn of the driver moves the driven gear (driver teeth ÷ driven teeth) of a turn. Multiply that by the driver\'s speed. A small gear driving a bigger one always slows it down.'
        : 'Gears trade teeth one for one (a chain carries them across), so one turn of the driver moves the driven gear (driver teeth ÷ driven teeth) turns. Multiply that by the driver\'s speed. A big gear driving a smaller one always speeds it up.',
    },
    firstStep: `Start with one ${s.turn}: the ${n(d)}T ${s.driver} moves ${teethOrLinks(s, d)}, and the ${s.driven} needs ${n(T)} for a full turn.`,
    diagnose: (q: ParsedAnswer) => judge(q, answer, {
      right: slow
        ? `Right: ${m(`${t(X)} \\times ${fr(d, T)} = ${t(Y)}`)} RPM, slower than the ${s.driverPart}, as a small gear driving a bigger one should be.`
        : `Right: ${m(`${t(X)} \\times ${fr(d, T)} = ${t(Y)}`)} RPM, faster than the ${s.driverPart}, as a big gear driving a smaller one should be.`,
      rules,
      otherwise: `Not quite. Start with one ${s.turn}: ${ask} does the ${s.driven} make? Then use the ${n(X)} RPM.`,
    }),
  };
}

function randomSpeed(pr: PairProfile | undefined, fallback: SpeedParams) {
  return (rng: Rng): SpeedParams => attempt(60, () => {
    if (!pr) return null;
    const pair = pickPair(rng, pr);
    if (!pair) return null;
    const sp = pickSpeeds(rng, pr, pair[0], pair[1]);
    return sp ? { d: pair[0], T: pair[1], X: sp[0] } : null;
  }, fallback);
}

export const speedSlowDown = defineTemplate<SpeedParams>({
  id: 'w1.speed.slow-down',
  skillId: 'w1.gear-speed',
  contexts: ['robot', 'lego', 'engine', 'printer', 'arm', 'car', 'drill'],
  targets: ['flipped-ratio', 'used-one-count', 'numerator-only', 'multiplied-denominator', 'added-instead', 'arithmetic'],
  curated: [
    { context: 'robot', params: { d: 10, T: 25, X: 200 } },
    { context: 'lego', params: { d: 8, T: 24, X: 270 } },
    { context: 'engine', params: { d: 20, T: 40, X: 3000 } },
    { context: 'printer', params: { d: 10, T: 40, X: 400 } },
    { context: 'arm', params: { d: 12, T: 60, X: 150 } },
    { context: 'car', params: { d: 12, T: 42, X: 2100 } },
    { context: 'drill', params: { d: 16, T: 36, X: 2700 } },
    { context: 'robot', params: { d: 14, T: 35, X: 300 } },
    { context: 'lego', params: { d: 24, T: 40, X: 250 } },
    { context: 'printer', params: { d: 15, T: 36, X: 480 } },
  ],
  random: (rng, ctx) => randomSpeed(SLOW_PROFILES[ctx], { d: 10, T: 25, X: 200 })(rng),
  fits: (p, ctx) => p.d < p.T && speedFits(ctx, p.d, p.T, p.X, outSpeed(p)),
  key: (p) => `${p.d}:${p.T}:${p.X}`,
  prompt: speedPrompt,
  work: speedWork,
  build: speedBuild,
});

export const speedSpeedUp = defineTemplate<SpeedParams>({
  id: 'w1.speed.speed-up',
  skillId: 'w1.gear-speed',
  contexts: ['bike', 'lego', 'engine', 'drill', 'car', 'robot'],
  targets: ['flipped-ratio', 'used-one-count', 'numerator-only', 'multiplied-denominator', 'added-instead', 'arithmetic'],
  curated: [
    { context: 'bike', params: { d: 48, T: 16, X: 80 } },
    { context: 'lego', params: { d: 24, T: 8, X: 150 } },
    { context: 'engine', params: { d: 40, T: 20, X: 3000 } },
    { context: 'drill', params: { d: 48, T: 12, X: 60 } },
    { context: 'car', params: { d: 40, T: 32, X: 2400 } },
    { context: 'bike', params: { d: 50, T: 20, X: 90 } },
    { context: 'robot', params: { d: 36, T: 24, X: 3000 } },
    { context: 'lego', params: { d: 36, T: 20, X: 200 } },
    { context: 'bike', params: { d: 42, T: 28, X: 70 } },
    { context: 'car', params: { d: 36, T: 27, X: 2700 } },
  ],
  random: (rng, ctx) => randomSpeed(FAST_PROFILES[ctx], { d: 48, T: 16, X: 80 })(rng),
  fits: (p, ctx) => p.d > p.T && speedFits(ctx, p.d, p.T, p.X, outSpeed(p)),
  key: (p) => `${p.d}:${p.T}:${p.X}`,
  prompt: speedPrompt,
  work: speedWork,
  build: speedBuild,
});
