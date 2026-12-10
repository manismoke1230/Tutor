/* Pl. 01 · Fractions as parts of a turn: w1.fot.teeth, w1.fot.degrees */
import type { ParsedAnswer, TML } from '../../../types';
import { gcd, simplify } from '../../../engine/answer';
import {
  CHAINRINGS, SLOW_PROFILES, SLOW_SKINS, F, an, attempt, cap, defineTemplate, fr, fractionAnswer, inSet, isFrac,
  isNum, m, n, numberAnswer, pairFits, pickFrom, pickPair, rule, slip, step, stepNum, t, judge,
  type Built, type Ctx, type Rng, type Rule, type Worked,
} from './kit';

const ALL: Ctx[] = ['robot', 'lego', 'bike', 'printer', 'car', 'arm', 'engine', 'drill'];

/* ════════════════════════════════════════════════════════════════════════════
 * w1.fot.teeth: k teeth pass the contact point of a T-tooth gear → k/T of a turn.
 * "mesh" problems: a d-tooth driver makes `turns` turns, pushing d × turns teeth.
 * ════════════════════════════════════════════════════════════════════════════ */

export type FotTeethParams =
  | { mode: 'pass'; T: number; k: number }
  | { mode: 'mesh'; T: number; d: number; turns: number };

/** Realistic tooth counts for the single gear in a "pass" problem. */
export const PASS_T: Record<Ctx, readonly number[]> = {
  robot: [20, 72],
  lego: [12, 16, 20, 24, 36, 40],
  bike: CHAINRINGS,
  printer: [30, 60],
  car: [35, 47],
  arm: [40, 80],
  engine: [36, 38, 40, 42, 44, 46, 48],
  drill: [24, 60],
};

/** The gear's name and a one- or two-sentence setup for a "pass" problem. */
export function passStory(ctx: Ctx, T: number, k: number): { gear: string; setup: TML } {
  switch (ctx) {
    case 'robot':
      return { gear: 'wheel gear', setup: `The robot's wheel gear has ${n(T)} teeth. The motor nudges it forward, and ${n(k)} of those teeth pass the contact point.` };
    case 'lego':
      return { gear: 'gear', setup: `A LEGO Technic gear has ${n(T)} teeth. It turns until ${n(k)} of its teeth have passed the contact point.` };
    case 'bike':
      return { gear: 'chainring', setup: `Your bike's chainring has ${n(T)} teeth. You push the pedals a little, and ${n(k)} of its teeth feed into the chain.` };
    case 'printer':
      return { gear: 'extruder gear', setup: `A 3D printer's extruder gear has ${n(T)} teeth. While it feeds filament, ${n(k)} of its teeth pass the contact point.` };
    case 'car':
      return { gear: 'ring gear', setup: `The ring gear in a car's final drive has ${n(T)} teeth. As the car creeps forward, ${n(k)} of them pass the pinion gear.` };
    case 'arm':
      return { gear: 'joint gear', setup: `A robot arm's joint gear has ${n(T)} teeth. The arm lifts, and ${n(k)} of those teeth pass the contact point.` };
    case 'engine':
      return { gear: 'camshaft gear', setup: `An engine's camshaft gear has ${n(T)} teeth. As the crankshaft turns, ${n(k)} of them pass the contact point.` };
    case 'drill':
      return { gear: 'chuck gear', setup: `The chuck gear inside a drill has ${n(T)} teeth. You tap the trigger, and ${n(k)} of its teeth pass the contact point.` };
  }
}

const teethMoved = (p: FotTeethParams): number => (p.mode === 'pass' ? p.k : p.d * p.turns);

function turnsPhrase(turns: number): string {
  return turns === 1 ? 'one full turn' : `${n(turns)} full turns`;
}

/** "simplifies to ..." note when k/T can be simplified. */
export function simplerNote(k: number, T: number): string {
  const [a, b] = simplify(k, T);
  return a === k ? '' : `, the same as ${F(a, b)}`;
}

function fotTeethPrompt(p: FotTeethParams, ctx: Ctx): TML {
  if (p.mode === 'pass') {
    const s = passStory(ctx, p.T, p.k);
    return `${s.setup} What fraction of a full turn did the ${s.gear} make?`;
  }
  const s = SLOW_SKINS[ctx];
  return `${s.where}, ${an(p.d)} ${n(p.d)}T ${s.driver} drives ${an(p.T)} ${n(p.T)}T ${s.driven}. The ${s.driver} makes ${turnsPhrase(p.turns)}. What fraction of a full turn does the ${s.driven} make?`;
}

function fotTeethWork(p: FotTeethParams, ctx: Ctx): Worked {
  const k = teethMoved(p);
  const [a, b] = simplify(k, p.T);
  const lines: TML[] = [];
  let gear: string;
  if (p.mode === 'pass') {
    gear = passStory(ctx, p.T, p.k).gear;
    lines.push(`A full turn of the ${gear} brings all ${n(p.T)} teeth past the contact point.`);
    lines.push(`It turned ${n(k)} of those ${n(p.T)} teeth, so it made ${F(k, p.T)} of a turn.`);
  } else {
    const s = SLOW_SKINS[ctx];
    gear = s.driven;
    lines.push(p.turns === 1
      ? `One turn of the ${s.driver} pushes all ${n(p.d)} of its teeth past the contact point, and each pushes one tooth of the ${s.driven}.`
      : `Each turn of the ${s.driver} pushes ${n(p.d)} teeth past the contact point, so ${n(p.turns)} turns push ${m(`${p.turns} \\times ${t(p.d)} = ${t(k)}`)} teeth.`);
    lines.push(`The ${s.driven} needs ${n(p.T)} teeth for a full turn, so it makes ${F(k, p.T)} of a turn.`);
  }
  if (a !== k) lines.push(`That simplifies (divide top and bottom by ${n(k / a)}): ${m(`${fr(k, p.T)} = ${fr(a, b)}`)}. Either form is right.`);
  const half = 2 * k < p.T ? `, and less than half, because ${n(k)} is less than half of ${n(p.T)}` : 2 * k === p.T ? `, exactly half, because ${n(k)} is half of ${n(p.T)}` : `, but more than half, because ${n(k)} is more than half of ${n(p.T)}`;
  return {
    lines,
    answer: a === k ? `${F(k, p.T)} of a turn` : `${m(`${fr(k, p.T)} = ${fr(a, b)}`)} of a turn`,
    check: `Sense check: fewer than ${n(p.T)} teeth went past, so the ${gear} made less than one full turn${half}.`,
  };
}

function fotTeethBuild(p: FotTeethParams, ctx: Ctx): Built {
  const T = p.T;
  const k = teethMoved(p);
  const answer = fractionAnswer(k, T, { unit: 'of a turn' });
  const flipped = rule('flipped-fraction', isFrac(T, k), p.mode === 'pass'
    ? `That fraction is upside down: it's bigger than 1, which would mean more than a full turn. Only ${n(k)} of the ${n(T)} teeth went past. Which count goes on top: the teeth that passed, or the teeth in a full turn?`
    : `That's more than a full turn, so the fraction got flipped. The ${SLOW_SKINS[ctx].driver} pushes ${n(k)} teeth past, and the ${SLOW_SKINS[ctx].driven} needs ${n(T)} for a full turn. Which number goes on top?`);
  const degrees = rule('unknown', (q) => (360 * k) % T === 0 && isNum((360 * k) / T)(q),
    'That looks like an angle in degrees. This question wants a fraction of a turn, written with a slash.');
  const countOnly = rule('unknown', isNum(k),
    `${cap(n(k))} is how many teeth went past. A fraction of a turn compares that with the teeth in one full turn. What goes on the bottom?`);
  const rest = rule('unknown', isFrac(T - k, T),
    `That's the part of the turn still to go, the ${n(T - k)} teeth that didn't pass. The question asks about the ${n(k)} teeth that did.`);

  if (p.mode === 'pass') {
    const g = passStory(ctx, T, p.k).gear;
    const rules: Rule[] = [flipped, countOnly, rest, degrees,
      rule('unknown', isFrac(1, T), `${F(1, T)} is the turn for just one tooth. How much of a turn do all ${n(k)} teeth make?`)];
    return {
      figure: { kind: 'fraction-turn', teeth: T, count: k, name: g },
      answer,
      steps: [
        step('full-turn', `How many teeth have to pass the contact point for the ${g} to make one full turn?`, stepNum(T, 'teeth'),
          `A full turn brings every tooth past the contact point exactly once, so a full turn is all ${n(T)} teeth.`,
          [rule('unknown', isNum(k), `That's how many teeth passed this time. A full turn brings every tooth past once. How many teeth does the ${g} have?`)]),
        step('fraction', `${cap(n(k))} of those ${n(T)} teeth passed. Write that as a fraction of a full turn.`, answer,
          `The top counts the teeth that passed and the bottom counts the teeth in a full turn: ${F(k, T)} of a turn${simplerNote(k, T)}.`,
          [flipped]),
      ],
      bigIdea: { text: 'A full turn brings every tooth past the contact point once. So the fraction of a turn is the teeth that passed over the teeth on the whole gear.' },
      firstStep: `Start with a full turn: all ${n(T)} teeth of the ${g} pass the contact point once. That count goes on the bottom of your fraction.`,
      diagnose: (q: ParsedAnswer) => judge(q, answer, {
        right: `Right: ${n(k)} of the ${n(T)} teeth is ${F(k, T)} of a turn${simplerNote(k, T)}.`,
        rules,
        otherwise: `Not quite. Count the teeth in one full turn of the ${g}, then write the teeth that passed over that number.`,
      }),
    };
  }

  const s = SLOW_SKINS[ctx];
  const one = rule('used-one-count', isFrac(p.turns, T),
    `Each turn of the ${s.driver} moves ${n(p.d)} teeth, not 1. Count the teeth it pushes past first, then compare with the ${n(T)} teeth in a full turn of the ${s.driven}.`);
  const rules: Rule[] = [flipped, one, countOnly, rest, degrees];
  if (p.turns > 1) {
    rules.push(rule('unknown', isFrac(p.d, T), `That's the fraction for one turn of the ${s.driver}. It makes ${n(p.turns)} turns. How many teeth pass in all?`));
  }
  return {
    figure: { kind: 'gear-pair', driverTeeth: p.d, drivenTeeth: T, labels: true, highlightMesh: true, names: s.names },
    answer,
    steps: [
      step('teeth-moved', p.turns === 1
        ? `In one full turn, how many teeth does the ${n(p.d)}T ${s.driver} push past the contact point?`
        : `In ${n(p.turns)} full turns, how many teeth does the ${n(p.d)}T ${s.driver} push past the contact point?`,
      stepNum(k, 'teeth'),
      p.turns === 1
        ? `In one turn, every one of the ${s.driver}'s ${n(p.d)} teeth goes past the contact point, and each one pushes one tooth of the ${s.driven} along.`
        : `Every turn brings all ${n(p.d)} teeth of the ${s.driver} past the contact point: ${m(`${p.turns} \\times ${t(p.d)} = ${t(k)}`)} teeth.`,
      [rule('used-one-count', isNum(p.turns), `Each turn of the ${s.driver} moves ${n(p.d)} teeth, not 1. How many teeth go past in ${turnsPhrase(p.turns)}?`)]),
      step('fraction', `The ${s.driven} needs all ${n(T)} of its teeth to pass for one full turn. What fraction of a turn is ${n(k)} teeth?`, answer,
        `Meshing gears trade teeth one for one, so the ${s.driven} moves ${n(k)} of its ${n(T)} teeth: ${F(k, T)} of a turn${simplerNote(k, T)}.`,
        [flipped, one]),
    ],
    bigIdea: { text: 'Meshing gears trade teeth one for one: each tooth of the driving gear pushes one tooth of the driven gear. Count the teeth that get pushed past, then compare with the teeth the driven gear needs for a full turn.' },
    firstStep: p.turns === 1
      ? `Start with the teeth: in one turn, the ${n(p.d)}T ${s.driver} pushes each of its ${n(p.d)} teeth past the contact point once.`
      : `Start with the teeth: each turn of the ${n(p.d)}T ${s.driver} pushes ${n(p.d)} teeth past the contact point. How many in ${n(p.turns)} turns?`,
    diagnose: (q: ParsedAnswer) => judge(q, answer, {
      right: `Right: ${n(k)} teeth out of ${n(T)} is ${F(k, T)} of a turn${simplerNote(k, T)}.`,
      rules,
      otherwise: `Not quite. Start with the teeth: how many does the ${s.driver} push past? Then compare that with the ${n(T)} teeth in a full turn of the ${s.driven}.`,
    }),
  };
}

function randomPass(rng: Rng, ctx: Ctx): FotTeethParams {
  const T = pickFrom(rng, PASS_T[ctx]);
  const shared = rng.chance(0.7);
  const k = attempt(40, () => {
    const c = rng.int(2, T - 1);
    return (gcd(c, T) > 1) === shared ? c : null;
  }, Math.max(2, Math.floor(T / 4)));
  return { mode: 'pass', T, k };
}

function randomMesh(rng: Rng, ctx: Ctx, multi?: boolean): FotTeethParams | null {
  const pr = SLOW_PROFILES[ctx];
  if (!pr || ctx === 'bike') return null;
  const pair = pickPair(rng, pr, (d, T) => !multi || 2 * d < T);
  if (!pair) return null;
  const [d, T] = pair;
  const maxTurns = Math.min(3, Math.ceil(T / d) - 1);
  const useMulti = multi ?? !rng.chance(0.6);
  const turns = maxTurns <= 1 || !useMulti ? 1 : rng.int(2, maxTurns);
  return d * turns < T ? { mode: 'mesh', T, d, turns } : null;
}

export const fotTeeth = defineTemplate<FotTeethParams>({
  id: 'w1.fot.teeth',
  skillId: 'w1.fraction-of-turn',
  contexts: ALL,
  targets: ['flipped-fraction', 'used-one-count'],
  curated: [
    { context: 'robot', params: { mode: 'pass', T: 36, k: 9 } },
    { context: 'lego', params: { mode: 'pass', T: 40, k: 30 } },
    { context: 'bike', params: { mode: 'pass', T: 48, k: 16 } },
    { context: 'printer', params: { mode: 'pass', T: 50, k: 15 } },
    { context: 'car', params: { mode: 'pass', T: 41, k: 11 } },
    { context: 'arm', params: { mode: 'pass', T: 72, k: 8 } },
    { context: 'robot', params: { mode: 'mesh', d: 12, T: 30, turns: 1 } },
    { context: 'engine', params: { mode: 'mesh', d: 20, T: 40, turns: 1 } },
    { context: 'lego', params: { mode: 'mesh', d: 8, T: 40, turns: 3 } },
    { context: 'drill', params: { mode: 'mesh', d: 10, T: 45, turns: 3 } },
  ],
  random(rng, ctx, like) {
    const wantMesh = like ? like.mode === 'mesh' : rng.chance(0.45);
    const multi = like && like.mode === 'mesh' ? like.turns > 1 : undefined;
    return (wantMesh ? randomMesh(rng, ctx, multi) ?? randomMesh(rng, ctx, multi) : null) ?? randomPass(rng, ctx);
  },
  fits(p, ctx) {
    if (p.mode === 'pass') return inSet(p.T, PASS_T[ctx]) && p.k < p.T;
    const pr = SLOW_PROFILES[ctx];
    return ctx !== 'bike' && pr !== undefined && pairFits(pr, p.d, p.T) && p.d * p.turns < p.T;
  },
  key: (p) => (p.mode === 'pass' ? `p:${p.T}:${p.k}` : `m:${p.d}:${p.T}:${p.turns}`),
  prompt: fotTeethPrompt,
  work: fotTeethWork,
  build: fotTeethBuild,
});

/* ════════════════════════════════════════════════════════════════════════════
 * w1.fot.degrees: a full turn is 360°. Degrees → fraction of a turn, or a
 * fraction of a turn → degrees.
 * ════════════════════════════════════════════════════════════════════════════ */

export type FotDegreesParams =
  | { mode: 'to-fraction'; deg: number }
  | { mode: 'to-degrees'; a: number; b: number };

/** TeX degrees: 120 → 120^{\circ} */
const dg = (x: number): string => `${t(x)}^{\\circ}`;

/** What turns, in each context. */
const TURNER: Record<Ctx, string> = {
  robot: 'robot', arm: 'arm', engine: 'crankshaft', lego: 'turntable', printer: 'stepper motor', drill: 'chuck',
  car: 'steering wheel', bike: 'pedal',
};

function degreesPrompt(p: FotDegreesParams, ctx: Ctx): TML {
  if (p.mode === 'to-fraction') {
    const d = `${n(p.deg)}°`;
    const q = 'What fraction of a full turn is that?';
    switch (ctx) {
      case 'robot': return `The robot spins on the spot through ${d}. ${q}`;
      case 'arm': return `A robot arm's base swivels through ${d}. ${q}`;
      case 'engine':
        return p.deg >= 200 && p.deg <= 300
          ? `An engine's intake valve stays open while the crankshaft turns ${d}. What fraction of a crankshaft turn is that?`
          : `An engine's crankshaft turns through ${d}. ${q}`;
      case 'lego': return `A LEGO Technic turntable rotates ${d}. ${q}`;
      case 'printer': return `A 3D printer's stepper motor turns ${d}. ${q}`;
      case 'drill': return `A drill's chuck turns ${d}. ${q}`;
      case 'car': return `You turn a car's steering wheel ${d}. ${q}`;
      case 'bike': return `From the top of its circle, your bike pedal swings through ${d}. ${q}`;
    }
  }
  const f = F(p.a, p.b);
  const q = 'How many degrees is that?';
  switch (ctx) {
    case 'robot': return `The robot spins on the spot through ${f} of a full turn. ${q}`;
    case 'arm': return `A robot arm's wrist joint turns ${f} of a full turn. ${q}`;
    case 'engine':
      return p.a === 1 && p.b === 2
        ? `In a four-cylinder engine, a cylinder fires every ${F(1, 2)} turn of the crankshaft. How many degrees of crankshaft rotation is that?`
        : `An engine's crankshaft turns ${f} of a full turn. ${q}`;
    case 'lego': return `A LEGO Technic turntable turns ${f} of a full turn. ${q}`;
    case 'printer': return `A 3D printer's stepper motor turns ${f} of a full turn. ${q}`;
    case 'drill': return `You twist a drill's chuck ${f} of a full turn. ${q}`;
    case 'car': return `You turn a car's steering wheel ${f} of a full turn. ${q}`;
    case 'bike': return `Your bike pedal swings through ${f} of a full turn. ${q}`;
  }
}

function halfCompare(a: number, b: number): 'less than' | 'more than' | 'exactly' {
  return 2 * a < b ? 'less than' : 2 * a > b ? 'more than' : 'exactly';
}

function degreesWork(p: FotDegreesParams, ctx: Ctx): Worked {
  const who = TURNER[ctx];
  if (p.mode === 'to-fraction') {
    const [a, b] = simplify(p.deg, 360);
    const lines: TML[] = ['A full turn is 360°.', `The ${who} turned ${n(p.deg)}°, so that's ${F(p.deg, 360)} of a turn.`];
    lines.push(`Simplify (divide top and bottom by ${n(p.deg / a)}): ${m(`${fr(p.deg, 360)} = ${fr(a, b)}`)}.`);
    const c = halfCompare(a, b);
    return {
      lines,
      answer: `${F(a, b)} of a turn`,
      check: c === 'exactly'
        ? 'Sense check: 180° is exactly half of 360°.'
        : `Sense check: ${n(p.deg)}° is ${c} 180°, which is half a turn, and ${F(a, b)} is ${c} ${F(1, 2)}.`,
    };
  }
  const part = 360 / p.b;
  const D = part * p.a;
  const lines: TML[] = ['A full turn is 360°.', `Split it into ${n(p.b)} equal parts: ${m(`${dg(360)} \\div ${p.b} = ${dg(part)}`)}.`];
  if (p.a > 1) lines.push(`Take ${n(p.a)} of those parts: ${m(`${p.a} \\times ${dg(part)} = ${dg(D)}`)}.`);
  const c = halfCompare(p.a, p.b);
  return {
    lines,
    answer: `${n(D)}°`,
    check: c === 'exactly'
      ? 'Sense check: half a turn is half of 360°.'
      : `Sense check: ${F(p.a, p.b)} is ${c} ${F(1, 2)}, and ${n(D)}° is ${c} 180°.`,
  };
}

const fullTurnStep = () => step('full-turn', 'How many degrees make one full turn?', stepNum(360, 'degrees'),
  'A full turn goes all the way around a circle, and a circle is split into 360 degrees.',
  [
    rule('full-turn-size', isNum(180), '180° is only half a turn. How many degrees take you all the way around?'),
    rule('full-turn-size', isNum(100), 'Degrees are not percent. How many degrees go all the way around a circle?'),
  ]);

function degreesBuild(p: FotDegreesParams, ctx: Ctx): Built {
  const who = TURNER[ctx];
  if (p.mode === 'to-fraction') {
    const answer = fractionAnswer(p.deg, 360, { unit: 'of a turn' });
    const flipped = rule('flipped-fraction', isFrac(360, p.deg),
      `That fraction is upside down: it's bigger than 1, which would be more than a full turn. The ${who} turned ${n(p.deg)}° out of the 360° in a full turn. Which number goes on top?`);
    return {
      answer,
      steps: [
        fullTurnStep(),
        step('fraction', `The ${who} turned ${n(p.deg)}° out of 360°. Write that as a fraction of a full turn.`, answer,
          `Degrees turned over degrees in a full turn: ${F(p.deg, 360)}${simplerNote(p.deg, 360)}. Any equal fraction is right.`,
          [flipped]),
      ],
      bigIdea: { text: 'A full turn is 360°. So an angle is a fraction of a turn: the degrees turned over the 360 degrees in a full turn.' },
      firstStep: 'Write down how many degrees make one full turn. That number goes on the bottom of your fraction.',
      diagnose: (q: ParsedAnswer) => judge(q, answer, {
        right: `Right: ${n(p.deg)}° out of 360° is ${F(p.deg, 360)} of a turn${simplerNote(p.deg, 360)}.`,
        rules: [
          flipped,
          rule('unknown', isNum(p.deg), `${n(p.deg)} is the angle in degrees. To make it a fraction of a turn, compare it with the degrees in one full turn.`),
          rule('full-turn-size', isFrac(p.deg, 180), 'A full turn is 360°, not 180°. 180° is only half a turn. Try again with a full turn on the bottom.'),
          rule('full-turn-size', isFrac(p.deg, 100), 'Degrees are not out of 100. A full turn is 360°. Try again with that on the bottom.'),
        ],
        otherwise: 'Not quite. A full turn is 360°. Write the degrees turned over 360, then simplify if you like.',
      }),
    };
  }

  const { a, b } = p;
  const part = 360 / b;
  const D = part * a;
  const answer = numberAnswer(D, 'degrees', 'in degrees');
  const timesBottom = rule('multiplied-denominator', isNum(360 * b),
    `You multiplied 360 by ${n(b)}. A fraction of a turn should come out smaller than 360°, not bigger. The ${n(b)} on the bottom means split the turn into ${n(b)} equal parts.`);
  const rules: Rule[] = [timesBottom];
  if (a > 1) {
    rules.push(
      rule('numerator-only', isNum(360 * a),
        `You multiplied 360 by ${n(a)}, but didn't split it into ${n(b)} parts. ${cap(F(a, b))} is less than a whole turn, so the answer must be less than 360°.`),
      rule('flipped-fraction', isNum((360 * b) / a),
        `That's 360 × ${n(b)}/${n(a)}, so the fraction got flipped. ${cap(F(a, b))} of a turn is less than a full turn, so the answer must be less than 360°. Split 360° into ${n(b)} equal parts, then take ${n(a)} of them.`),
      rule('unknown', isNum(part),
        `That's one part: 360° split into ${n(b)}. The ${who} turns ${n(a)} of those parts. How many degrees is that?`),
    );
  }
  rules.push(
    rule('unknown', isFrac(a, b), `That's the fraction you started with. The question wants degrees: how many degrees is ${F(a, b)} of a 360° turn?`),
    rule('full-turn-size', isNum((100 * a) / b), 'A full turn is 360°, not 100. Try the same steps starting from 360°.'),
    rule('arithmetic', slip(D),
      `So close. Your method looks right, so check the arithmetic: work out ${m(`360 \\div ${b}`)} again${a > 1 ? `, then multiply by ${n(a)}` : ''}.`),
  );
  const steps = [
    fullTurnStep(),
    step('one-part', `Split the 360° into ${n(b)} equal parts. How many degrees is one part?`, a === 1 ? answer : stepNum(part, 'degrees'),
      `The bottom of ${F(a, b)} says how many equal parts to cut the full turn into: ${m(`${dg(360)} \\div ${b} = ${dg(part)}`)}.`,
      [rule('multiplied-denominator', isNum(360 * b), `You multiplied by ${n(b)}. Splitting a turn into parts makes each part smaller than 360°, so divide.`)]),
  ];
  if (a > 1) {
    steps.push(step('take-parts', `The ${who} turns ${n(a)} of those parts. How many degrees is that?`, answer,
      `The top of ${F(a, b)} says how many parts to take: ${m(`${a} \\times ${dg(part)} = ${dg(D)}`)}.`,
      [rule('unknown', isNum(part), `That's one part. The ${who} turns ${n(a)} of them.`)]));
  }
  const teeth = [24, 30, 36].find((x) => x % b === 0) ?? 12 * b;
  return {
    figure: { kind: 'fraction-turn', teeth, count: (teeth * a) / b },
    answer,
    steps,
    bigIdea: { text: 'A full turn is 360°. To turn a fraction of a turn into degrees, split the 360° into equal parts (the bottom of the fraction) and take that many parts (the top).' },
    firstStep: `Start by splitting the 360° of a full turn into ${n(b)} equal parts.`,
    diagnose: (q: ParsedAnswer) => judge(q, answer, {
      right: `Right: ${F(a, b)} of a 360° turn is ${n(D)}°.`,
      rules,
      otherwise: a === 1
        ? `Not quite. Split the 360° of a full turn into ${n(b)} equal parts. How big is one part?`
        : `Not quite. Split the 360° of a full turn into ${n(b)} equal parts, then take ${n(a)} of them.`,
    }),
  };
}

const DEG_DENS: readonly number[] = [2, 3, 4, 4, 5, 6, 6, 8, 8, 9, 10, 12, 12];

function randomTurnFraction(rng: Rng): [number, number] {
  const b = rng.pick(DEG_DENS);
  const a = attempt(30, () => {
    const x = rng.int(1, b - 1);
    return gcd(x, b) === 1 ? x : null;
  }, 1);
  return [a, b];
}

export const fotDegrees = defineTemplate<FotDegreesParams>({
  id: 'w1.fot.degrees',
  skillId: 'w1.fraction-of-turn',
  contexts: ['robot', 'arm', 'engine', 'lego', 'printer', 'drill', 'car', 'bike'],
  targets: ['flipped-fraction', 'multiplied-denominator', 'numerator-only', 'full-turn-size', 'arithmetic'],
  curated: [
    { context: 'robot', params: { mode: 'to-fraction', deg: 90 } },
    { context: 'arm', params: { mode: 'to-degrees', a: 1, b: 3 } },
    { context: 'engine', params: { mode: 'to-degrees', a: 1, b: 2 } },
    { context: 'lego', params: { mode: 'to-fraction', deg: 270 } },
    { context: 'printer', params: { mode: 'to-fraction', deg: 45 } },
    { context: 'drill', params: { mode: 'to-degrees', a: 3, b: 8 } },
    { context: 'bike', params: { mode: 'to-fraction', deg: 240 } },
    { context: 'arm', params: { mode: 'to-fraction', deg: 300 } },
    { context: 'car', params: { mode: 'to-degrees', a: 5, b: 8 } },
    { context: 'engine', params: { mode: 'to-fraction', deg: 252 } },
  ],
  random(rng, _ctx, like) {
    const toFraction = like ? like.mode === 'to-fraction' : rng.chance(0.5);
    const [a, b] = randomTurnFraction(rng);
    return toFraction ? { mode: 'to-fraction', deg: (360 * a) / b } : { mode: 'to-degrees', a, b };
  },
  fits: () => true,
  key: (p) => (p.mode === 'to-fraction' ? `f:${p.deg}` : `d:${p.a}/${p.b}`),
  prompt: degreesPrompt,
  work: degreesWork,
  build: degreesBuild,
});
