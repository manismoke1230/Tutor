/* Pl. 20 · Metric units and prefixes: w4.metric.length (mm, cm, m, km) and w4.metric.mass-volume
 * (g, kg, mL, L, cc). Every move is a power of ten, so the decimal point slides. */
import { U, convTemplate, metricFac, type Idea, type Item, type Unit } from './conv';

const mv = (scene: (v: string) => string, q: string, from: Unit, to: Unit, values: number[], facts?: string): Item =>
  facts ? { scene, q, from, to, chain: [metricFac(from, to)], values, facts } : { scene, q, from, to, chain: [metricFac(from, to)], values };

type LengthCtx = 'printer' | 'robot' | 'bike' | 'car' | 'shop' | 'drone' | 'race';

const LENGTH: Record<LengthCtx, Item[]> = {
  printer: [
    mv((v) => `Your 3D print is ${v} mm tall.`, 'How tall is it in centimeters?', U.mm, U.cm, [85, 120, 42, 215, 67.5]),
    // Hobby printer beds: about 220 to 350 mm.
    mv((v) => `Your printer's bed is ${v} mm wide.`, 'How wide is that in meters?', U.mm, U.m, [220, 256, 300, 350, 235]),
  ],
  robot: [mv((v) => `Your robot's wheels are ${v} cm across.`, 'How many millimeters is that?', U.cm, U.mm, [6.5, 9, 12.5, 4.8, 7.2])],
  bike: [mv((v) => `A hill climb on your ride is ${v} km long.`, 'How many meters is that?', U.km, U.m, [0.8, 1.2, 2.5, 0.45, 3.6])],
  // Tire sizes like 225/45R17 give the width in millimeters.
  car: [mv((v) => `A tire marked ${v}/45R17 is ${v} mm wide.`, 'How wide is it in centimeters?', U.mm, U.cm, [205, 225, 245, 265, 215])],
  shop: [mv((v) => `You cut a ${v} m length of aluminum extrusion.`, 'How long is it in millimeters?', U.m, U.mm, [1.2, 0.75, 2, 1.5, 0.6])],
  drone: [mv((v) => `Your drone flew ${v} m from where it took off.`, 'How far is that in kilometers?', U.m, U.km, [2500, 800, 4000, 1200, 650])],
  // Racing kart wheelbases are about 1.01 to 1.07 m.
  race: [mv((v) => `A racing kart's wheelbase is ${v} m.`, 'How many centimeters is that?', U.m, U.cm, [1.04, 1.01, 1.07, 1.05])],
};

type MassCtx = 'printer' | 'drone' | 'robot' | 'car' | 'engine' | 'bike' | 'kart';

const MASS: Record<MassCtx, Item[]> = {
  printer: [mv((v) => `This print used ${v} g of filament.`, 'How many kilograms is that?', U.g, U.kg, [340, 85, 620, 45, 155])],
  // Mini camera drones are built to stay under 250 g.
  drone: [mv((v) => `Your drone weighs ${v} g.`, 'How many kilograms is that?', U.g, U.kg, [249, 595, 720, 135])],
  robot: [mv((v) => `Your robot's battery pack weighs ${v} kg.`, 'How many grams is that?', U.kg, U.g, [0.18, 0.35, 0.095, 0.42, 0.26])],
  // A quart of oil is 946 mL; a 5 qt jug is 4.73 L.
  car: [mv((v) => `A bottle of engine oil holds ${v} mL.`, 'How many liters is that?', U.mL, U.L, [946, 4730, 473])],
  engine: [mv((v) => `A motorcycle has a ${v} cc engine.`, 'How many liters is that?', U.cc, U.L, [600, 1200, 125, 1800, 250], '1 cc is the same as 1 mL.')],
  bike: [mv((v) => `Your water bottle holds ${v} mL.`, 'How many liters is that?', U.mL, U.L, [750, 620, 950, 710])],
  // Racing kart tanks hold about 8 L; fun karts 2.5 to 4 L.
  kart: [mv((v) => `Your kart's fuel tank holds ${v} L.`, 'How many milliliters is that?', U.L, U.mL, [8, 3.5, 2.6, 4.2])],
};

const RULER = { kind: 'powers-of-ten' as const, from: -3, to: 3, marks: [{ exp: -3, label: 'milli-' }, { exp: -2, label: 'centi-' }, { exp: 0, label: 'base unit' }, { exp: 3, label: 'kilo-' }] };

const LENGTH_IDEAS: Idea[] = [
  {
    text: `Metric units go up and down by tens. A kilometer is 1,000 meters, a centimeter is a hundredth of a meter, and a millimeter is a thousandth. Changing units slides the decimal point one place for each power of ten between them.`,
    figure: { kind: 'table', head: ['unit', 'in meters'], rows: [['1 km', '1,000 m'], ['1 m', '1 m'], ['1 cm', '0.01 m'], ['1 mm', '0.001 m']] },
  },
  { text: `Picture a ruler of powers of ten. Going to a smaller unit takes more of them, so the number gets bigger and the point slides right. Going to a bigger unit, it slides left.`, figure: RULER },
];

const MASS_IDEAS: Idea[] = [
  {
    text: `Grams and liters use the same prefixes as meters. A kilogram is 1,000 grams and a liter is 1,000 milliliters. A cc (cubic centimeter) is exactly 1 mL. Slide the decimal point one place for each power of ten between the units.`,
    figure: { kind: 'table', head: ['unit', 'is the same as'], rows: [['1 kg', '1,000 g'], ['1 L', '1,000 mL'], ['1 mL', '1 cc']] },
  },
  { text: `Picture a ruler of powers of ten. Going to a smaller unit takes more of them, so the number gets bigger and the point slides right. Going to a bigger unit, it slides left.`, figure: RULER },
];

export const metricLength = convTemplate<LengthCtx>({
  id: 'w4.metric.length',
  skillId: 'w4.metric',
  contexts: ['printer', 'robot', 'bike', 'car', 'shop', 'drone', 'race'],
  targets: ['conversion-flipped', 'decimal-place', 'missed-conversion', 'arithmetic'],
  items: LENGTH,
  curated: [
    ['printer', 0, 85], ['robot', 0, 6.5], ['car', 0, 225], ['shop', 0, 1.2], ['bike', 0, 0.8],
    ['drone', 0, 2500], ['printer', 1, 220], ['race', 0, 1.04], ['shop', 0, 0.75], ['drone', 0, 650],
  ],
  ideas: LENGTH_IDEAS,
});

export const metricMassVolume = convTemplate<MassCtx>({
  id: 'w4.metric.mass-volume',
  skillId: 'w4.metric',
  contexts: ['printer', 'drone', 'robot', 'car', 'engine', 'bike', 'kart'],
  targets: ['conversion-flipped', 'decimal-place', 'missed-conversion', 'arithmetic'],
  items: MASS,
  curated: [
    ['printer', 0, 340], ['drone', 0, 249], ['bike', 0, 750], ['robot', 0, 0.18], ['engine', 0, 600],
    ['car', 0, 946], ['kart', 0, 3.5], ['printer', 0, 85], ['engine', 0, 125], ['robot', 0, 0.095],
  ],
  ideas: MASS_IDEAS,
});
