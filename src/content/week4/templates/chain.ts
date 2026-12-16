/* Pl. 21 · Chains of conversions: w4.chain.length (two links, exact: miles to inches, hours to
 * seconds) and w4.chain.cross (US to metric through 1 in = 2.54 cm, rounded; calculator). */
import { M } from './util';
import { U, convTemplate, fac, metricFac, type Idea, type Item } from './conv';

const MI_IN = 'Use 1 mi = 5,280 ft and 1 ft = 12 in.';
const H_S = [fac(60, U.min, 1, U.h), fac(60, U.s, 1, U.min)];

type LengthCtx = 'race' | 'kart' | 'bike' | 'printer' | 'robot';

const LENGTH: Record<LengthCtx, Item[]> = {
  // Drag strips: a quarter mile, an eighth mile.
  race: [{ scene: (v) => `A drag strip is ${v} mi long.`, q: 'How many inches is that?', facts: MI_IN, from: U.mi, to: U.in, chain: [fac(5280, U.ft, 1, U.mi), fac(12, U.in, 1, U.ft)], values: [0.25, 0.125, 0.5] }],
  kart: [{ scene: (v) => `An endurance kart race lasts ${v} hours.`, q: 'How many seconds is that?', from: U.h, to: U.s, chain: H_S, values: [2, 1.5, 0.75, 3, 2.5] }],
  bike: [{ scene: (v) => `Your bike computer says you rode for ${v} hours.`, q: 'How many seconds is that?', from: U.h, to: U.s, chain: H_S, values: [5.5, 6.25, 4.75, 3.5] }],
  printer: [{ scene: (v) => `Your spool has ${v} m of filament left.`, q: 'How many millimeters is that?', from: U.m, to: U.mm, chain: [metricFac(U.m, U.cm), metricFac(U.cm, U.mm)], values: [12.5, 4.8, 33, 85] }],
  robot: [{ scene: (v) => `Your robot's test track is ${v} yd long.`, q: 'How many inches is that?', facts: 'Use 1 yd = 3 ft and 1 ft = 12 in.', from: U.yd, to: U.in, chain: [fac(3, U.ft, 1, U.yd), fac(12, U.in, 1, U.ft)], values: [4, 2.5, 6, 10, 5] }],
};

type CrossCtx = 'shop' | 'car' | 'bike' | 'robot' | 'kart' | 'drone' | 'race' | 'printer';

const MM_IN = 'Use 1 cm = 10 mm and 1 in = 2.54 cm.';
const M_FT = 'Use 1 m = 100 cm, 1 in = 2.54 cm and 1 ft = 12 in.';
const mmToIn = [metricFac(U.mm, U.cm), fac(1, U.in, 2.54, U.cm)];
const mToFt = [metricFac(U.m, U.cm), fac(1, U.in, 2.54, U.cm), fac(1, U.ft, 12, U.in)];

const CROSS: Record<CrossCtx, Item[]> = {
  shop: [{ scene: (v) => `An aluminum extrusion is ${v} ft long.`, q: 'How many centimeters is that?', facts: 'Use 1 ft = 12 in and 1 in = 2.54 cm.', from: U.ft, to: U.cm, chain: [fac(12, U.in, 1, U.ft), fac(2.54, U.cm, 1, U.in)], values: [6, 8, 4.5, 10, 5], places: 1 }],
  car: [{ scene: (v) => `Your car rides on ${v} in wheels, measured across the rim.`, q: 'How many millimeters is that?', facts: 'Use 1 in = 2.54 cm and 1 cm = 10 mm.', from: U.in, to: U.mm, chain: [fac(2.54, U.cm, 1, U.in), metricFac(U.cm, U.mm)], values: [15, 17, 18, 19, 16], places: 1 }],
  // ISO bead seat diameters: 622 mm (700c), 584 mm (27.5 in), 559 mm (26 in), 571 mm.
  bike: [{ scene: (v) => `A bike rim measures ${v} mm across where the tire sits.`, q: 'How many inches is that?', facts: MM_IN, from: U.mm, to: U.in, chain: mmToIn, values: [622, 584, 559, 571], places: 1 }],
  robot: [{ scene: (v) => `Your robot arm can reach ${v} m.`, q: 'How many inches is that?', facts: 'Use 1 m = 100 cm and 1 in = 2.54 cm.', from: U.m, to: U.in, chain: [metricFac(U.m, U.cm), fac(1, U.in, 2.54, U.cm)], values: [1.5, 0.6, 0.9, 1.2, 0.75], places: 1 }],
  kart: [{ scene: (v) => `A racing kart's wheelbase is ${v} mm.`, q: 'How many inches is that?', facts: MM_IN, from: U.mm, to: U.in, chain: mmToIn, values: [1040, 1010, 1050, 1070], places: 1 }],
  // US recreational drones must stay under 400 ft (about 122 m).
  drone: [{ scene: (v) => `Your drone is hovering ${v} m above the ground.`, q: 'How high is that in feet?', facts: M_FT, from: U.m, to: U.ft, chain: mToFt, values: [120, 100, 90, 45, 75], places: 1 }],
  race: [{ scene: (v) => `The pit lane at a race track is ${v} m long.`, q: 'How long is that in feet?', facts: M_FT, from: U.m, to: U.ft, chain: mToFt, values: [400, 350, 450, 380], places: 1 }],
  printer: [{ scene: (v) => `Your printer can build parts up to ${v} mm tall.`, q: 'How tall is that in inches?', facts: MM_IN, from: U.mm, to: U.in, chain: mmToIn, values: [250, 180, 300, 220, 235], places: 1 }],
};

const LENGTH_IDEAS: Idea[] = [
  {
    text: `In a chain, each factor cancels one unit and brings in the next. To get yards into inches you pass through feet: ${M('\\text{yd} \\to \\text{ft} \\to \\text{in}')}. Write every factor before you multiply, and check that each unit shows up once on top and once on the bottom.`,
    figure: { kind: 'unit-chain', start: '2 yd', steps: [{ factor: '3 ft / 1 yd', to: '6 ft' }, { factor: '12 in / 1 ft', to: '72 in' }] },
  },
  {
    text: `Hours to seconds takes two links, because there's a stop at minutes: ${M('\\text{h} \\to \\text{min} \\to \\text{s}')}. Skip a link and the answer is still in minutes, 60 times too small.`,
    figure: { kind: 'unit-chain', start: '4 h', steps: [{ factor: '60 min / 1 h', to: '240 min' }, { factor: '60 s / 1 min', to: '14,400 s' }] },
  },
];

const CROSS_IDEAS: Idea[] = [
  {
    text: `Between US and metric lengths, 1 in = 2.54 cm is the bridge. It's exact, by definition. Get to inches or centimeters first, cross the bridge, then finish in the unit you want.`,
    figure: { kind: 'unit-chain', start: '3 ft', steps: [{ factor: '12 in / 1 ft', to: '36 in' }, { factor: '2.54 cm / 1 in', to: '91.44 cm' }] },
  },
  {
    text: `Crossing from metric to US, divide by 2.54 at the bridge: put centimeters on the bottom. Two meters is 200 cm, and ${M('200 \\div 2.54')} is about 78.7 inches.`,
    figure: { kind: 'unit-chain', start: '2 m', steps: [{ factor: '100 cm / 1 m', to: '200 cm' }, { factor: '1 in / 2.54 cm', to: 'in' }] },
  },
];

export const chainLength = convTemplate<LengthCtx>({
  id: 'w4.chain.length',
  skillId: 'w4.chain-conversion',
  contexts: ['race', 'kart', 'bike', 'printer', 'robot'],
  targets: ['missed-conversion', 'conversion-flipped', 'arithmetic'],
  items: LENGTH,
  curated: [
    ['race', 0, 0.25], ['kart', 0, 2], ['robot', 0, 4], ['printer', 0, 12.5], ['bike', 0, 5.5],
    ['race', 0, 0.125], ['kart', 0, 0.75], ['robot', 0, 2.5], ['printer', 0, 4.8], ['bike', 0, 6.25],
  ],
  ideas: LENGTH_IDEAS,
});

export const chainCross = convTemplate<CrossCtx>({
  id: 'w4.chain.cross',
  skillId: 'w4.chain-conversion',
  contexts: ['shop', 'car', 'bike', 'robot', 'kart', 'drone', 'race', 'printer'],
  targets: ['missed-conversion', 'conversion-flipped', 'arithmetic'],
  calculator: true,
  items: CROSS,
  curated: [
    ['shop', 0, 6], ['car', 0, 17], ['robot', 0, 1.5], ['bike', 0, 622], ['kart', 0, 1040],
    ['drone', 0, 120], ['printer', 0, 250], ['race', 0, 400], ['shop', 0, 4.5], ['robot', 0, 0.9],
  ],
  ideas: CROSS_IDEAS,
});
