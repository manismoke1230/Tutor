/* Pl. 19 · Conversion factors: w4.factor.single (one factor, typed) and w4.factor.pick (which
 * factor makes the units cancel?). Both use the same single-factor conversions. */
import { M } from './util';
import { U, convTemplate, fac, metricFac, pickTemplate, type Idea, type Item } from './conv';

type FactorCtx = 'shop' | 'kart' | 'bike' | 'robot' | 'printer' | 'drone' | 'race';

const FT = 'Use 1 mi = 5,280 ft.';
const OZ = 'There are 16 oz in 1 lb.';

export const SINGLE: Record<FactorCtx, Item[]> = {
  shop: [
    { scene: (v) => `You cut a ${v} ft length of square steel tube for a kart frame.`, q: 'How long is it in inches?', from: U.ft, to: U.in, chain: [fac(12, U.in, 1, U.ft)], values: [7, 4.5, 9, 2.5, 6, 3.25] },
    { scene: (v) => `A shelf in the shop is ${v} in long.`, q: 'How long is that in feet?', from: U.in, to: U.ft, chain: [fac(1, U.ft, 12, U.in)], values: [30, 54, 18, 66, 42] },
  ],
  kart: [
    // Fun-kart rear axles run about 36 to 48 in.
    { scene: (v) => `Your kart's rear axle is ${v} in long.`, q: 'How long is it in feet?', from: U.in, to: U.ft, chain: [fac(1, U.ft, 12, U.in)], values: [36, 39, 42, 45, 48] },
    // Outdoor kart tracks are about half a mile to a mile around.
    { scene: (v) => `Your local kart track is ${v} mi around.`, q: 'How many feet is one lap?', facts: FT, from: U.mi, to: U.ft, chain: [fac(5280, U.ft, 1, U.mi)], values: [0.5, 0.75, 0.6, 0.8] },
  ],
  bike: [
    // 1 in = 2.54 cm exactly (the international inch, 1959).
    { scene: (v) => `A mountain bike is sold with ${v} in wheels.`, q: 'How many centimeters is that?', facts: 'Use 1 in = 2.54 cm.', from: U.in, to: U.cm, chain: [fac(2.54, U.cm, 1, U.in)], values: [26, 29, 20, 24, 16] },
    { scene: (v) => `Your Saturday ride took ${v} hours.`, q: 'How many minutes is that?', from: U.h, to: U.min, chain: [fac(60, U.min, 1, U.h)], values: [1.5, 2.25, 0.75, 3.5, 1.25] },
  ],
  robot: [
    // Robot combat classes: 1 lb antweight, 3 lb beetleweight.
    { scene: (v) => `Your combat robot weighs ${v} lb with its battery.`, q: 'How many ounces is that?', facts: OZ, from: U.lb, to: U.oz, chain: [fac(16, U.oz, 1, U.lb)], values: [2.5, 2.75, 1.5, 0.75, 1.25] },
    { scene: (v) => `Your robot's two drive motors weigh ${v} oz together.`, q: 'How many pounds is that?', facts: OZ, from: U.oz, to: U.lb, chain: [fac(1, U.lb, 16, U.oz)], values: [24, 40, 12, 20, 36] },
  ],
  printer: [
    { scene: (v) => `Your slicer says a print will take ${v} minutes.`, q: 'How many hours is that?', from: U.min, to: U.h, chain: [fac(1, U.h, 60, U.min)], values: [150, 45, 270, 90, 105, 330] },
    { scene: (v) => `Your 3D print is ${v} mm tall.`, q: 'How tall is it in centimeters?', from: U.mm, to: U.cm, chain: [metricFac(U.mm, U.cm)], values: [85, 120, 42, 215] },
  ],
  drone: [
    // Camera drones with a battery: about 0.75 to 2.75 lb.
    { scene: (v) => `With its battery, your camera drone weighs ${v} oz.`, q: 'How many pounds is that?', facts: OZ, from: U.oz, to: U.lb, chain: [fac(1, U.lb, 16, U.oz)], values: [28, 20, 36, 12, 44] },
    // Camera drones fly about 25 to 34 minutes on a battery.
    { scene: (v) => `Your drone's battery is rated for ${v} minutes of flight.`, q: 'How many seconds is that?', from: U.min, to: U.s, chain: [fac(60, U.s, 1, U.min)], values: [25, 31, 34, 27] },
  ],
  race: [
    // Short tracks 0.25 to 0.5 mi; intermediate ovals 1.5 mi; Daytona 2.5 mi.
    { scene: (v) => `The race track is ${v} mi around.`, q: 'How many feet is one lap?', facts: FT, from: U.mi, to: U.ft, chain: [fac(5280, U.ft, 1, U.mi)], values: [0.25, 0.5, 2.5, 1.5] },
    // A quarter-mile drag strip is 1,320 ft; an eighth mile is 660 ft.
    { scene: (v) => `A drag race runs ${v} ft from the start line to the finish.`, q: 'How many yards is that?', facts: 'There are 3 ft in 1 yd.', from: U.ft, to: U.yd, chain: [fac(1, U.yd, 3, U.ft)], values: [1320, 660] },
  ],
};

const IDEAS: Idea[] = [
  {
    text: `A conversion factor is a fraction equal to one, like ${M('\\frac{3\\,\\text{ft}}{1\\,\\text{yd}}')}: 3 feet and 1 yard are the same length. Multiplying by it changes the units, not the amount. Use the version with the unit you're getting rid of on the bottom, so it cancels.`,
    figure: { kind: 'unit-chain', start: '5 yd', steps: [{ factor: '3 ft / 1 yd', to: '15 ft' }] },
  },
  {
    text: `One gallon is 4 quarts, so ${M('\\frac{4\\,\\text{qt}}{1\\,\\text{gal}}')} and ${M('\\frac{1\\,\\text{gal}}{4\\,\\text{qt}}')} both equal one. To turn 8 quarts into gallons, use the one with quarts on the bottom: ${M('8 \\times \\frac{1}{4} = 2')} gallons.`,
    figure: { kind: 'unit-chain', start: '8 qt', steps: [{ factor: '1 gal / 4 qt', to: '2 gal' }] },
  },
];

const CONTEXTS: FactorCtx[] = ['shop', 'kart', 'bike', 'robot', 'printer', 'drone', 'race'];

export const factorSingle = convTemplate<FactorCtx>({
  id: 'w4.factor.single',
  skillId: 'w4.conversion-factors',
  contexts: CONTEXTS,
  targets: ['conversion-flipped', 'missed-conversion', 'decimal-place', 'arithmetic'],
  items: SINGLE,
  curated: [
    ['shop', 0, 7], ['kart', 0, 42], ['printer', 0, 150], ['robot', 0, 2.5], ['race', 0, 0.25],
    ['bike', 0, 26], ['drone', 0, 28], ['bike', 1, 2.25], ['kart', 1, 0.75], ['shop', 1, 66],
  ],
  ideas: IDEAS,
});

export const factorPick = pickTemplate<FactorCtx>({
  id: 'w4.factor.pick',
  skillId: 'w4.conversion-factors',
  contexts: CONTEXTS,
  targets: ['conversion-flipped'],
  items: SINGLE,
  curated: [
    ['shop', 1, 30], ['robot', 0, 1.5], ['printer', 0, 45], ['bike', 0, 29], ['race', 0, 2.5],
    ['kart', 0, 45], ['drone', 1, 25], ['shop', 0, 4.5], ['robot', 1, 40], ['printer', 1, 120],
  ],
  ideas: IDEAS,
});
