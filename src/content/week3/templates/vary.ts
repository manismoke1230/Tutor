/* Pl. 18 · Direct and inverse variation: w3.vary.gears (driven-gear speed varies inversely with
 * its teeth) and w3.vary.which (decide direct or inverse, find k, predict). */
import type { ParsedAnswer, TML } from '../../../types';
import { an, attempt, isNum, judge, rule, slip, type Built, type Rng, type Worked } from '../../shared/kit';
import { M, Rules, choiceStep, d, defineChecked, dt, exact, numStep, pickSafe, roundTo, same, table } from './util';

const isStep = (x: number, s: number) => same(x / s, Math.round(x / s));

/* ════════════════════════════════════════════════════════════════════════════
 * w3.vary.gears: same driver, new driven gear. r2 = r1 · t1 / t2.
 * ════════════════════════════════════════════════════════════════════════════ */

type GearCtx = 'bike' | 'kart' | 'lego' | 'robot';

export interface GearParams {
  t1: number;
  r1: number;
  t2: number;
}

interface GearProfile {
  teeth: readonly number[];
  rpm: [number, number];
  gear: string;
  say: (p: GearParams) => TML;
}

/** Real rear cogs (11T to 34T), LEGO Technic gears and common kart and robot sprockets. */
const COGS = [11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 30, 32, 34];
const LEGO_SIZES = [8, 12, 16, 20, 24, 36, 40];
const KART_SPROCKETS = [54, 55, 56, 57, 58, 59, 60, 61, 62, 64, 65, 66, 68, 70, 72];
const ROBOT_GEARS = [30, 32, 36, 40, 42, 44, 45, 48, 50, 54, 56, 60, 64, 72];

const GEARS: Record<GearCtx, GearProfile> = {
  // A 700c wheel turns about 150 to 350 RPM at road speeds.
  bike: {
    teeth: COGS, rpm: [120, 400], gear: 'rear cog',
    say: (p) => `Pedaling at the same steady cadence, your back wheel turns ${d(p.r1)} RPM with the chain on the ${p.t1}T rear cog. You shift to the ${p.t2}T cog. How fast does the back wheel turn now?`,
  },
  // A 206 kart with an 18T clutch at about 6,000 RPM: axle around 1,500 to 2,000 RPM.
  kart: {
    teeth: KART_SPROCKETS, rpm: [1400, 2200], gear: 'axle sprocket',
    say: (p) => `With ${an(p.t1)} ${p.t1}T sprocket on the axle, your kart's axle turns ${d(p.r1)} RPM at the end of the straight. You swap to ${an(p.t2)} ${p.t2}T axle sprocket. At the same engine speed, how fast does the axle turn now?`,
  },
  lego: {
    teeth: LEGO_SIZES, rpm: [10, 300], gear: 'wheel gear',
    say: (p) => `A LEGO motor drives your car's wheel gear. With ${an(p.t1)} ${p.t1}T wheel gear, the wheels turn ${d(p.r1)} RPM. You swap in ${an(p.t2)} ${p.t2}T wheel gear on the same motor gear. How fast do the wheels turn now?`,
  },
  robot: {
    teeth: ROBOT_GEARS, rpm: [200, 800], gear: 'wheel gear',
    say: (p) => `Your robot's motor drives ${an(p.t1)} ${p.t1}T wheel gear, and the wheels turn ${d(p.r1)} RPM. You swap to ${an(p.t2)} ${p.t2}T wheel gear, same motor. How fast do the wheels turn now?`,
  },
};

const gearR2 = (p: GearParams) => (p.r1 * p.t1) / p.t2;

function gearFits(p: GearParams, ctx: GearCtx): boolean {
  const P = GEARS[ctx];
  const r2 = gearR2(p);
  const inR = (r: number) => r >= P.rpm[0] - 1e-9 && r <= P.rpm[1] + 1e-9;
  return P.teeth.includes(p.t1) && P.teeth.includes(p.t2) && p.t1 !== p.t2 && inR(p.r1) && inR(r2) && isStep(p.r1, 1) && isStep(r2, 1);
}

function gearWork(p: GearParams): Worked {
  const r2 = gearR2(p);
  return {
    lines: [
      `Teeth × RPM stays the same, because the driver pushes the same number of teeth past each minute: ${M(`${p.t1} \\times ${dt(p.r1)} = ${dt(p.t1 * p.r1)}`)}.`,
      `Divide by the new gear's teeth: ${M(`${dt(p.t1 * p.r1)} \\div ${p.t2} = ${dt(r2)}`)}.`,
    ],
    answer: `${d(r2)} RPM`,
    check: `Sense check: the ${p.t2}T gear is ${p.t2 < p.t1 ? 'smaller' : 'bigger'}, so it spins ${p.t2 < p.t1 ? 'faster' : 'slower'}: ${d(r2)} is ${p.t2 < p.t1 ? 'more' : 'less'} than ${d(p.r1)}.`,
  };
}

function gearBuild(p: GearParams, ctx: GearCtx): Built {
  const P = GEARS[ctx];
  const r2 = gearR2(p);
  const answer = exact(r2, 'RPM');
  const faster = p.t2 < p.t1;
  const direct = (p.r1 * p.t2) / p.t1;
  const k = p.t1 * p.r1;
  const wrongSay = `${faster ? 'A smaller' : 'A bigger'} ${P.gear} has ${faster ? 'fewer' : 'more'} teeth to get through for each turn, so it spins ${faster ? 'faster' : 'slower'}. Teeth and speed vary inversely: when one goes up, the other goes down.`;
  const R = new Rules(r2)
    .at('proportion-setup', direct, isNum(direct), `That treats speed as growing with the teeth, a direct proportion. It's the other way: ${wrongSay.charAt(0).toLowerCase()}${wrongSay.slice(1)}`)
    .at('added-instead', p.r1 + (p.t1 - p.t2), isNum(p.r1 + (p.t1 - p.t2)), `You changed the speed by the difference in teeth. Speeds change by a factor, not by adding: keep teeth × RPM the same.`)
    .at('numerator-only', k, isNum(k), `That's teeth × RPM, the number of teeth passing each minute. Divide it by the new gear's ${p.t2} teeth to get the new speed.`);
  R.add(rule('arithmetic', slip(r2), `Close. The method is right, so check the division: ${M(`${dt(k)} \\div ${p.t2}`)}.`));
  const [ga, gr, gb, gs, gk] = pickSafe([[20, 60, 40, 30, 1200], [12, 100, 24, 50, 1200], [16, 75, 48, 25, 1200]], r2);
  return {
    figure: table([P.gear, 'RPM'], [[`${p.t1}T`, d(p.r1)], [`${p.t2}T`, '?']]),
    figureCaption: `Same driver, two ${P.gear}s`,
    answer,
    steps: [
      choiceStep('which-way', `The new ${P.gear} has ${p.t2} teeth instead of ${p.t1}. Will it turn faster or slower?`, [
        { text: 'Faster', right: faster, tag: faster ? undefined : 'proportion-setup', say: faster ? undefined : wrongSay },
        { text: 'Slower', right: !faster, tag: faster ? 'proportion-setup' : undefined, say: faster ? wrongSay : undefined },
        { text: 'The same speed', tag: 'unknown', say: `The driver turns at the same speed, but the ${P.gear} now has ${faster ? 'fewer' : 'more'} teeth to get through each turn, so its speed changes.` },
      ], `The driver pushes the same number of teeth past each minute. A gear with ${faster ? 'fewer' : 'more'} teeth needs ${faster ? 'fewer' : 'more'} of them per turn, so it turns ${faster ? 'faster' : 'slower'}.`, `${ctx}|${p.t1}|${p.r1}|${p.t2}`),
      numStep('product', `Teeth × RPM stays the same. What is ${M(`${p.t1} \\times ${dt(p.r1)}`)}?`, k, 'teeth per minute',
        `${p.t1} teeth a turn, ${d(p.r1)} turns a minute: ${M(`${dt(k)}`)} teeth pass the mesh every minute. That number is set by the driver, so it doesn't change.`),
      numStep('divide', `Divide by the new ${p.t2} teeth. How fast does it turn?`, r2, 'RPM',
        `${M(`${dt(k)} \\div ${p.t2} = ${dt(r2)}`)}: the same teeth per minute, shared out over ${p.t2} teeth a turn.`, R.list),
    ],
    bigIdea: {
      text: `With the same driver, a driven gear's speed varies inversely with its teeth: teeth × RPM stays the same. Halve the teeth and the speed doubles. ${an(ga) === 'an' ? 'An' : 'A'} ${ga}T gear at ${gr} RPM and ${an(gb)} ${gb}T gear at ${gs} RPM both pass ${M(dt(gk))} teeth a minute.`,
      figure: { kind: 'gear-pair', driverTeeth: ga, drivenTeeth: gb, labels: true, animate: false },
    },
    firstStep: `Find teeth × RPM for the old gear: ${M(`${p.t1} \\times ${dt(p.r1)}`)}. That stays the same with the new gear.`,
    diagnose: (q: ParsedAnswer) => judge(q, answer, {
      right: `Right: ${M(`${dt(k)} \\div ${p.t2} = ${dt(r2)}`)}, so ${d(r2)} RPM.`,
      rules: R.list,
      otherwise: `Not quite. Keep teeth × RPM the same: multiply the old teeth by the old RPM, then divide by the new teeth.`,
    }),
  };
}

function randomGear(rng: Rng, ctx: GearCtx, like?: GearParams): GearParams {
  const P = GEARS[ctx];
  return attempt(200, () => {
    const t1 = rng.pick(P.teeth);
    const t2 = rng.pick(P.teeth);
    if (t1 === t2) return null;
    // r1 a multiple of t2/gcd so that r2 comes out whole.
    const g = gcdInt(t1, t2);
    const unit = t2 / g;
    const lo = Math.ceil(P.rpm[0] / unit);
    const hi = Math.floor(P.rpm[1] / unit);
    if (hi < lo) return null;
    const p = { t1, r1: rng.int(lo, hi) * unit, t2 };
    if (like && same(gearR2(p), gearR2(like))) return null;
    return gearFits(p, ctx) ? p : null;
  }, { t1: 22, r1: 180, t2: 18 });
}

function gcdInt(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y) [x, y] = [y, x % y];
  return x || 1;
}

export const varyGears = defineChecked<GearParams, GearCtx>({
  id: 'w3.vary.gears',
  skillId: 'w3.inverse-variation',
  contexts: ['bike', 'kart', 'lego', 'robot'],
  targets: ['proportion-setup', 'added-instead', 'numerator-only', 'arithmetic'],
  curated: [
    { context: 'bike', params: { t1: 22, r1: 180, t2: 18 } },
    { context: 'lego', params: { t1: 40, r1: 30, t2: 24 } },
    { context: 'kart', params: { t1: 60, r1: 1800, t2: 54 } },
    { context: 'robot', params: { t1: 48, r1: 500, t2: 60 } },
    { context: 'bike', params: { t1: 14, r1: 270, t2: 21 } },
    { context: 'lego', params: { t1: 24, r1: 50, t2: 40 } },
    { context: 'kart', params: { t1: 58, r1: 1740, t2: 60 } },
    { context: 'robot', params: { t1: 36, r1: 640, t2: 48 } },
    { context: 'bike', params: { t1: 25, r1: 144, t2: 16 } },
    { context: 'kart', params: { t1: 64, r1: 1650, t2: 55 } },
  ],
  random: (rng, ctx, like) => randomGear(rng, ctx, like),
  fits: gearFits,
  key: (p) => `${p.t1}|${p.r1}|${p.t2}`,
  prompt: (p, ctx) => GEARS[ctx].say(p),
  work: (p) => gearWork(p),
  build: gearBuild,
});

/* ════════════════════════════════════════════════════════════════════════════
 * w3.vary.which: direct (y = kx) or inverse (xy = k)?
 * ════════════════════════════════════════════════════════════════════════════ */

type WhichCtx = 'robot' | 'shop' | 'car' | 'printer' | 'drone';

export interface WhichParams {
  /** Index into the setting's relationships. */
  item: number;
  x1: number;
  y1: number;
  x2: number;
}

interface Relation {
  kind: 'direct' | 'inverse';
  xName: string;
  yName: string;
  xUnit: string;
  unit: string;
  /** The story only makes sense when x goes up. */
  rising?: boolean;
  kUnit: string;
  xs: number[];
  /** Realistic k. */
  k: [number, number];
  /** y values come in steps of this. */
  yStep: number;
  say: (X1: string, Y1: string, X2: string) => TML;
  why: string;
}

const WHICH: Record<WhichCtx, Relation[]> = {
  robot: [
    {
      kind: 'direct', xName: 'voltage', yName: 'motor speed', xUnit: 'V', unit: 'RPM', kUnit: 'RPM per volt', xs: [6, 7.2, 9, 12, 14.4], k: [100, 500], yStep: 1,
      say: (X1, Y1, X2) => `With no load, your robot's motor spins ${Y1} RPM at ${X1} V. Its speed is proportional to the voltage. How fast does it spin at ${X2} V?`,
      why: 'More voltage pushes the motor faster, in step: double the volts, double the RPM.',
    },
    {
      kind: 'inverse', xName: 'speed', yName: 'time to cross the field', xUnit: 'ft/s', unit: 's', kUnit: 'ft', xs: [1.5, 2, 2.5, 3, 4, 4.5, 5, 6], k: [24, 54], yStep: 0.5,
      say: (X1, Y1, X2) => `At ${X1} ft/s, your robot crosses the field in ${Y1} seconds. How long does the same trip take at ${X2} ft/s?`,
      why: 'The distance stays the same, so going faster takes less time: speed × time is the distance.',
    },
  ],
  shop: [
    {
      kind: 'direct', xName: 'load', yName: 'stretch', xUnit: 'lb', unit: 'in', kUnit: 'in per lb', xs: [4, 5, 6, 8, 10, 12, 15, 16, 20, 24, 25, 30], k: [0.02, 0.1], yStep: 0.05,
      say: (X1, Y1, X2) => `A spring stretches ${Y1} in under a ${X1} lb load. Springs stretch in proportion to the load. How far does it stretch under ${X2} lb?`,
      why: "Double the load, double the stretch: that is Hooke's law for a spring.",
    },
    {
      kind: 'inverse', xName: 'handle length', yName: 'push needed', xUnit: 'ft', rising: true, unit: 'lb', kUnit: 'ft·lb', xs: [1, 1.25, 1.5, 2, 2.5], k: [80, 150], yStep: 1,
      say: (X1, Y1, X2) => `A stuck lug nut breaks loose when you push ${Y1} lb at the end of a ${X1} ft wrench. With a ${X2} ft breaker bar, how hard do you need to push for the same twist?`,
      why: 'Twist (torque) is push × handle length, and the nut needs the same twist either way: a longer handle needs less push.',
    },
  ],
  car: [
    {
      kind: 'direct', xName: 'distance', yName: 'number of tire turns', xUnit: 'mi', unit: 'turns', kUnit: 'turns per mile', xs: [0.5, 1.5, 2, 2.5, 3, 4, 5, 6], k: [750, 850], yStep: 1,
      say: (X1, Y1, X2) => `Your car's tires turn ${Y1} times in ${X1} miles. How many times do they turn in ${X2} miles?`,
      why: 'Each mile takes the same number of turns, so the turns grow in step with the miles.',
    },
    {
      kind: 'inverse', xName: 'speed', yName: 'trip time', xUnit: 'mph', unit: 'hours', kUnit: 'miles', xs: [40, 45, 50, 55, 60, 65, 70], k: [90, 420], yStep: 0.25,
      say: (X1, Y1, X2) => `At a steady ${X1} mph, a drive takes ${Y1} hours. How long does the same drive take at ${X2} mph?`,
      why: 'The distance stays the same, so a higher speed means less time: speed × time is the distance.',
    },
  ],
  printer: [
    {
      kind: 'inverse', xName: 'print speed', yName: 'print time', xUnit: 'mm/s', unit: 'hours', kUnit: 'speed × hours', xs: [40, 50, 60, 75, 80, 100, 120], k: [150, 600], yStep: 0.25,
      say: (X1, Y1, X2) => `At ${X1} mm/s, a print takes ${Y1} hours. If the whole time is spent printing at that speed, how long does it take at ${X2} mm/s?`,
      why: 'The nozzle has the same path to trace, so a faster speed takes less time.',
    },
  ],
  drone: [
    {
      kind: 'inverse', xName: 'current draw', yName: 'flight time', xUnit: 'A', rising: true, unit: 'min', kUnit: 'amp-minutes', xs: [10, 12, 15, 16, 18, 20, 24, 25, 30], k: [180, 360], yStep: 0.5,
      say: (X1, Y1, X2) => `Hovering, your drone draws ${X1} A and flies ${Y1} minutes. With a heavier camera it draws ${X2} A. About how long can it fly now?`,
      why: 'The battery holds the same charge, so drawing more current drains it faster: amps × minutes is the charge used.',
    },
  ],
};

const relOf = (p: WhichParams, ctx: WhichCtx): Relation | undefined => WHICH[ctx][p.item];
const kOf = (p: WhichParams, r: Relation) => roundTo(r.kind === 'direct' ? p.y1 / p.x1 : p.x1 * p.y1, 6);
const y2Of = (p: WhichParams, r: Relation) => roundTo(r.kind === 'direct' ? (p.y1 * p.x2) / p.x1 : (p.x1 * p.y1) / p.x2, 6);

function whichFits(p: WhichParams, ctx: WhichCtx): boolean {
  const r = relOf(p, ctx);
  if (!r) return false;
  const k = kOf(p, r);
  const y2 = y2Of(p, r);
  return r.xs.includes(p.x1) && r.xs.includes(p.x2) && p.x1 !== p.x2 && (!r.rising || p.x2 > p.x1) && k >= r.k[0] - 1e-9 && k <= r.k[1] + 1e-9
    && isStep(p.y1, r.yStep) && isStep(y2, r.yStep >= 1 ? 1 : 0.05) && same(roundTo(y2, 2), y2) && y2 > 0;
}

function whichPrompt(p: WhichParams, ctx: WhichCtx): TML {
  return relOf(p, ctx)!.say(d(p.x1), d(p.y1), d(p.x2));
}

function whichWork(p: WhichParams, ctx: WhichCtx): Worked {
  const r = relOf(p, ctx)!;
  const k = kOf(p, r);
  const y2 = y2Of(p, r);
  const direct = r.kind === 'direct';
  return {
    lines: [
      direct ? `The ${r.yName} grows in step with the ${r.xName}: direct variation, ${M('y = kx')}.` : `The ${r.yName} shrinks as the ${r.xName} grows: inverse variation, ${M('xy = k')}.`,
      direct ? `Find k: ${M(`k = ${dt(p.y1)} \\div ${dt(p.x1)} = ${dt(k)}`)} ${r.kUnit}.` : `Find k: ${M(`k = ${dt(p.x1)} \\times ${dt(p.y1)} = ${dt(k)}`)}.`,
      direct ? `Predict: ${M(`y = ${dt(k)} \\times ${dt(p.x2)} = ${dt(y2)}`)}.` : `Predict: ${M(`y = ${dt(k)} \\div ${dt(p.x2)} = ${dt(y2)}`)}.`,
    ],
    answer: `${d(y2)} ${r.unit}`,
    check: `Sense check: the ${r.xName} went ${p.x2 > p.x1 ? 'up' : 'down'}, so the ${r.yName} should go ${(p.x2 > p.x1) === direct ? 'up' : 'down'}. It did.`,
  };
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function whichBuild(p: WhichParams, ctx: WhichCtx): Built {
  const r = relOf(p, ctx)!;
  const direct = r.kind === 'direct';
  const k = kOf(p, r);
  const y2 = y2Of(p, r);
  const answer = exact(y2, r.unit);
  const otherY = roundTo(direct ? (p.x1 * p.y1) / p.x2 : (p.y1 * p.x2) / p.x1, 6);
  const wrongKind = direct
    ? `Not this time. ${r.why} So it's direct variation: y = kx.`
    : `Not this time. ${r.why} So it's inverse variation: xy = k.`;
  const R = new Rules(y2)
    .at('proportion-setup', otherY, isNum(otherY), direct
      ? `That went the wrong way: the ${r.yName} should grow with the ${r.xName} here. ${r.why} Use y = kx.`
      : `That treats it as a direct proportion, so the ${r.yName} moved the same way as the ${r.xName}. ${r.why} Use xy = k.`)
    .at('added-instead', p.y1 + (p.x2 - p.x1), isNum(p.y1 + (p.x2 - p.x1)), `You changed the ${r.yName} by the same amount the ${r.xName} changed. Variation works by multiplying: find k first.`);
  R.add(rule('arithmetic', slip(y2), `Close. The setup is right, so check the arithmetic.`));
  return {
    figure: table([r.xName, r.yName], [[`${d(p.x1)} ${r.xUnit}`, `${d(p.y1)} ${r.unit}`], [`${d(p.x2)} ${r.xUnit}`, '?']]),
    figureCaption: `${cap(r.xName)} and ${r.yName}: one known pair`,
    answer,
    steps: [
      choiceStep('kind', `As the ${r.xName} goes up, what happens to the ${r.yName}?`, [
        { text: `Goes up in step: ${M('y = kx')}`, right: direct, tag: direct ? undefined : 'proportion-setup', say: direct ? undefined : wrongKind },
        { text: `Goes down: ${M('xy = k')}`, right: !direct, tag: direct ? 'proportion-setup' : undefined, say: direct ? wrongKind : undefined },
        { text: 'Stays the same', tag: 'unknown', say: `It does change. ${r.why}` },
      ], r.why, `${ctx}|${p.item}|${p.x1}|${p.y1}|${p.x2}`),
      numStep('k', direct ? `Find k for ${M('y = kx')}: divide ${d(p.y1)} by ${d(p.x1)}.` : `Find k for ${M('xy = k')}: multiply ${d(p.x1)} by ${d(p.y1)}.`, k, '',
        direct ? `In y = kx, k is y for each 1 of x: ${M(`${dt(p.y1)} \\div ${dt(p.x1)} = ${dt(k)}`)} ${r.kUnit}.` : `In xy = k, the product never changes: ${M(`${dt(p.x1)} \\times ${dt(p.y1)} = ${dt(k)}`)}.`,
        [rule('proportion-setup', isNum(direct ? p.x1 * p.y1 : p.y1 / p.x1), direct ? `That's x times y, the constant for inverse variation. For y = kx, k is y divided by x.` : `That's y divided by x, the constant for direct variation. For xy = k, multiply.`)]),
      numStep('predict', direct ? `Now ${M(`y = ${dt(k)} \\times ${dt(p.x2)}`)}. What is it?` : `Now ${M(`y = ${dt(k)} \\div ${dt(p.x2)}`)}. What is it?`, y2, r.unit,
        direct ? `${M(`${dt(k)} \\times ${dt(p.x2)} = ${dt(y2)}`)}.` : `${M(`${dt(k)} \\div ${dt(p.x2)} = ${dt(y2)}`)}.`, R.list),
    ],
    bigIdea: {
      text: `Two amounts vary directly when they grow together in step, ${M('y = kx')}: double one, the other doubles. They vary inversely when one shrinks as the other grows, ${M('xy = k')}: double one, the other halves. Decide which first, find k from the pair you know, then predict.`,
      figure: { kind: 'coord-plane', x: [0, 8], y: [0, 8], axisLabels: ['x', 'y'], plots: [{ kind: 'line', m: 1, b: 0, label: 'y = kx' }, { kind: 'polyline', pts: [[1, 8], [2, 4], [4, 2], [8, 1]], label: 'xy = k' }] },
    },
    firstStep: `Decide whether the ${r.yName} goes up or down when the ${r.xName} goes up. That tells you whether to use ${M('y = kx')} or ${M('xy = k')}.`,
    diagnose: (q: ParsedAnswer) => judge(q, answer, {
      right: `Right: ${direct ? 'direct' : 'inverse'} variation with k = ${d(k)}, so ${d(y2)} ${r.unit}.`,
      rules: R.list,
      otherwise: `Not quite. Decide direct or inverse, find k from the pair you know, then use it for ${d(p.x2)}.`,
    }),
  };
}

function randomWhich(rng: Rng, ctx: WhichCtx, like?: WhichParams): WhichParams {
  return attempt(240, () => {
    const item = like && like.item < WHICH[ctx].length ? like.item : rng.int(0, WHICH[ctx].length - 1);
    const r = WHICH[ctx][item];
    const x1 = rng.pick(r.xs);
    const x2 = rng.pick(r.xs);
    const [lo, hi] = r.kind === 'direct' ? [r.k[0] * x1, r.k[1] * x1] : [r.k[0] / x1, r.k[1] / x1];
    const n0 = Math.ceil(lo / r.yStep - 1e-9);
    const n1 = Math.floor(hi / r.yStep + 1e-9);
    if (n1 < n0) return null;
    const yq = roundTo(rng.int(n0, n1) * r.yStep, 6);
    const p = { item, x1, y1: yq, x2 };
    if (like && same(y2Of(p, r), like.item === item ? y2Of(like, r) : -1)) return null;
    return whichFits(p, ctx) ? p : null;
  }, { item: 0, x1: 12, y1: 0.6, x2: 20 });
}

export const varyWhich = defineChecked<WhichParams, WhichCtx>({
  id: 'w3.vary.which',
  skillId: 'w3.inverse-variation',
  contexts: ['robot', 'shop', 'car', 'printer', 'drone'],
  targets: ['proportion-setup', 'added-instead', 'arithmetic'],
  curated: [
    { context: 'shop', params: { item: 0, x1: 12, y1: 0.6, x2: 20 } },
    { context: 'car', params: { item: 1, x1: 50, y1: 3, x2: 60 } },
    { context: 'robot', params: { item: 0, x1: 6, y1: 1500, x2: 9 } },
    { context: 'shop', params: { item: 1, x1: 1, y1: 120, x2: 1.5 } },
    { context: 'drone', params: { item: 0, x1: 20, y1: 12, x2: 24 } },
    { context: 'robot', params: { item: 1, x1: 2, y1: 27, x2: 3 } },
    { context: 'car', params: { item: 0, x1: 2, y1: 1600, x2: 5 } },
    { context: 'printer', params: { item: 0, x1: 50, y1: 6, x2: 75 } },
    { context: 'shop', params: { item: 0, x1: 8, y1: 0.4, x2: 30 } },
    { context: 'car', params: { item: 1, x1: 65, y1: 2, x2: 50 } },
  ],
  random: (rng, ctx, like) => randomWhich(rng, ctx, like),
  fits: whichFits,
  key: (p) => `${p.item}|${p.x1}|${p.y1}|${p.x2}`,
  prompt: whichPrompt,
  work: whichWork,
  build: whichBuild,
});
