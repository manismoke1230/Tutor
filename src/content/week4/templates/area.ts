/* Pl. 23 · Squared and cubed units: w4.area.square (in², ft², yd², mm², cm², m²; exact) and
 * w4.volume.cubic (engine displacement in liters, cc and cubic inches; rounded, calculator).
 * An area factor is the length factor squared; a volume factor is the length factor cubed. */
import { M } from './util';
import { U, convTemplate, fac, powFac, type Idea, type Item } from './conv';

type AreaCtx = 'car' | 'shop' | 'robot' | 'printer' | 'drone' | 'kart';

const YD = 'There are 3 ft in 1 yd.';
const IN2_FT2 = powFac(1, U.ft, 12, U.in, 2, U.ft2, U.in2);

const AREA: Record<AreaCtx, Item[]> = {
  // Car radiator cores are roughly 16 by 24 in to 20 by 28 in.
  car: [{ scene: (v) => `The front of your car's radiator core measures ${v} in².`, q: 'What is that area in square feet?', from: U.in2, to: U.ft2, chain: [IN2_FT2], values: [432, 360, 504, 576] }],
  shop: [
    { scene: (v) => `A sheet of aluminum covers ${v} ft².`, q: 'How many square inches is that?', from: U.ft2, to: U.in2, chain: [powFac(12, U.in, 1, U.ft, 2, U.in2, U.ft2)], values: [8, 4.5, 6, 2.5, 32] },
    { scene: (v) => `The rubber floor mats in your shop cover ${v} yd².`, q: 'How many square feet is that?', facts: YD, from: U.yd2, to: U.ft2, chain: [powFac(3, U.ft, 1, U.yd, 2, U.ft2, U.yd2)], values: [6, 12, 20, 15] },
  ],
  robot: [{ scene: (v) => `Your robot's practice arena covers ${v} ft² of floor.`, q: 'How many square yards is that?', facts: YD, from: U.ft2, to: U.yd2, chain: [powFac(1, U.yd, 3, U.ft, 2, U.yd2, U.ft2)], values: [144, 108, 72, 180] }],
  // Build plates: 220 × 220, 250 × 250, 256 × 256, 300 × 300 mm.
  printer: [{ scene: (v) => `Your printer's build plate has an area of ${v} mm².`, q: 'How many square centimeters is that?', from: U.mm2, to: U.cm2, chain: [powFac(1, U.cm, 10, U.mm, 2, U.cm2, U.mm2)], values: [48400, 62500, 90000, 65536] }],
  drone: [{ scene: (v) => `Your drone's folding landing pad covers ${v} m².`, q: 'How many square centimeters is that?', from: U.m2, to: U.cm2, chain: [powFac(100, U.cm, 1, U.m, 2, U.cm2, U.m2)], values: [0.36, 0.25, 0.64, 0.5] }],
  kart: [{ scene: (v) => `The floor pan of your kart is ${v} in².`, q: 'What is that area in square feet?', from: U.in2, to: U.ft2, chain: [IN2_FT2], values: [864, 720, 1008, 936] }],
};

type VolumeCtx = 'engine' | 'car' | 'kart' | 'bike' | 'printer' | 'truck';

const L_IN3 = 'Use 1 L = 61.02 in³.';
const CC = 'Use 1 in = 2.54 cm. (1 cc is 1 cm³.)';

const VOLUME: Record<VolumeCtx, Item[]> = {
  // 5.7 L (about 350 in³), 6.2 L, 5.0 L, 7.0 L V8s.
  engine: [{ scene: (v) => `A V8 engine is rated at ${v} L.`, q: 'What is its displacement in cubic inches?', facts: L_IN3, from: U.L, to: U.in3, chain: [fac(61.02, U.in3, 1, U.L)], values: [5.7, 6.2, 5, 7], places: 0 }],
  // Small-block and big-block V8s: 302, 350, 400, 427, 454 in³.
  car: [{ scene: (v) => `A classic V8 displaces ${v} in³.`, q: 'How many liters is that?', facts: L_IN3, from: U.in3, to: U.L, chain: [fac(1, U.L, 61.02, U.in3)], values: [350, 302, 454, 427, 400], places: 1 }],
  // Kart engines: 196 cc (GX200 class), 212 cc, 224 cc, 420 cc.
  kart: [{ scene: (v) => `Your kart has a ${v} cc engine.`, q: 'What is that in cubic inches?', facts: CC, from: U.cc, to: U.in3, chain: [powFac(1, U.in, 2.54, U.cm, 3, U.in3, U.cc)], values: [212, 196, 224, 420], places: 1 }],
  bike: [{ scene: (v) => `Your dirt bike has a ${v} cc engine.`, q: 'What is that in cubic inches?', facts: CC, from: U.cc, to: U.in3, chain: [powFac(1, U.in, 2.54, U.cm, 3, U.in3, U.cc)], values: [125, 250, 450, 300], places: 1 }],
  printer: [{ scene: (v) => `Your slicer says a part will use ${v} cm³ of plastic.`, q: 'How many cubic inches is that?', facts: 'Use 1 in = 2.54 cm.', from: U.cm3, to: U.in3, chain: [powFac(1, U.in, 2.54, U.cm, 3, U.in3, U.cm3)], values: [45, 30, 120, 75], places: 1 }],
  // Diesel pickups: 6.7 L, 6.6 L, 5.9 L, 3.0 L.
  truck: [{ scene: (v) => `Your diesel pickup's engine is ${v} L.`, q: 'What is that in cubic inches?', facts: L_IN3, from: U.L, to: U.in3, chain: [fac(61.02, U.in3, 1, U.L)], values: [6.7, 6.6, 5.9, 3], places: 0 }],
};

const AREA_IDEAS: Idea[] = [
  {
    text: `A square foot is a square 12 inches on each side, so it holds ${M('12 \\times 12 = 144')} square inches, not 12. For an area, use the length factor twice: square it.`,
    figure: { kind: 'table', head: ['', 'length', 'area', 'volume'], rows: [['1 ft', '12 in', '144 in²', '1,728 in³']] },
  },
  {
    text: `A square yard is 3 ft by 3 ft, so it holds ${M('3 \\times 3 = 9')} square feet. Converting an area means squaring the length factor.`,
    figure: { kind: 'table', head: ['', 'length', 'area', 'volume'], rows: [['1 yd', '3 ft', '9 ft²', '27 ft³']] },
  },
];

const VOLUME_IDEAS: Idea[] = [
  {
    text: `An inch is 2.54 cm along each edge, so a cubic inch is ${M('2.54^3 \\approx 16.39')} cubic centimeters. Cubic units need the length factor cubed: once for each edge of the cube.`,
    figure: { kind: 'table', head: ['', 'length', 'area', 'volume'], rows: [['1 in', '2.54 cm', '6.45 cm²', '16.39 cm³']] },
  },
  {
    text: `A liter is a cube 10 cm on each edge, so it holds ${M('10 \\times 10 \\times 10 = 1{,}000')} cubic centimeters. That's why 1 L is 1,000 cc, not 10.`,
    figure: { kind: 'table', head: ['cube', 'edge', 'face', 'holds'], rows: [['1 L', '10 cm', '100 cm²', '1,000 cm³']] },
  },
];

export const areaSquare = convTemplate<AreaCtx>({
  id: 'w4.area.square',
  skillId: 'w4.area-volume-units',
  contexts: ['car', 'shop', 'robot', 'printer', 'drone', 'kart'],
  targets: ['squared-units', 'conversion-flipped', 'missed-conversion', 'arithmetic'],
  items: AREA,
  curated: [
    ['car', 0, 432], ['shop', 0, 8], ['robot', 0, 144], ['printer', 0, 48400], ['drone', 0, 0.36],
    ['shop', 1, 6], ['kart', 0, 864], ['car', 0, 360], ['robot', 0, 108], ['shop', 0, 4.5],
  ],
  ideas: AREA_IDEAS,
});

export const volumeCubic = convTemplate<VolumeCtx>({
  id: 'w4.volume.cubic',
  skillId: 'w4.area-volume-units',
  contexts: ['engine', 'car', 'kart', 'bike', 'printer', 'truck'],
  targets: ['squared-units', 'conversion-flipped', 'missed-conversion', 'arithmetic'],
  calculator: true,
  items: VOLUME,
  curated: [
    ['engine', 0, 5.7], ['kart', 0, 212], ['car', 0, 350], ['printer', 0, 45], ['bike', 0, 125],
    ['truck', 0, 6.7], ['engine', 0, 6.2], ['kart', 0, 196], ['car', 0, 454], ['printer', 0, 120],
  ],
  ideas: VOLUME_IDEAS,
});
