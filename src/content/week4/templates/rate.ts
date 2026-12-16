/* Pl. 22 · Converting rates: w4.rate.speed (mph and ft/s, exact), w4.rate.rpm (RPM and rev/s,
 * exact) and w4.rate.metric (km/h and mph, liters and gallons per hour or minute; rounded,
 * calculator). In a rate, the bottom unit converts too: its factor goes in the other way up. */
import { M } from './util';
import { U, convTemplate, fac, type Idea, type Item } from './conv';

const SPEED_FACTS = 'Use 1 mi = 5,280 ft and 1 h = 3,600 s.';
/** mi/h → ft/h → ft/s, and back. */
export const MPH_FTS = [fac(5280, U.ft, 1, U.mi, U.fth), fac(1, U.h, 3600, U.s, U.fts, true)];
const FTS_MPH = [fac(3600, U.s, 1, U.h, U.fth, true), fac(1, U.mi, 5280, U.ft, U.mph)];

type SpeedCtx = 'car' | 'kart' | 'bike' | 'race' | 'robot' | 'drone';

const toFts = (scene: (v: string) => string, values: number[]): Item => ({ scene, q: 'How fast is that in feet per second?', facts: SPEED_FACTS, from: U.mph, to: U.fts, chain: MPH_FTS, values });
const toMph = (scene: (v: string) => string, values: number[]): Item => ({ scene, q: 'How fast is that in miles per hour?', facts: SPEED_FACTS, from: U.fts, to: U.mph, chain: FTS_MPH, values });

const SPEED: Record<SpeedCtx, Item[]> = {
  car: [toFts((v) => `You're driving at ${v} mph.`, [60, 30, 45, 75, 15])],
  // Fun karts top out around 30 to 55 mph.
  kart: [toFts((v) => `Your kart hits ${v} mph on the back straight.`, [45, 30, 52.5, 37.5])],
  bike: [toFts((v) => `You're coasting downhill at ${v} mph.`, [15, 22.5, 30, 18.75])],
  race: [toFts((v) => `A stock car laps the speedway at ${v} mph.`, [180, 195, 210, 165])],
  robot: [toMph((v) => `Your robot drives across the shop floor at ${v} ft/s.`, [2.2, 4.4, 5.5, 3.3, 6.6])],
  drone: [toMph((v) => `Your drone flies level at ${v} ft/s.`, [22, 33, 44, 55, 66])],
};

type RpmCtx = 'kart' | 'engine' | 'drone' | 'drill' | 'printer' | 'robot' | 'bike';

const RPM_RPS = [fac(1, U.min, 60, U.s, U.revs, true)];
const RPS_RPM = [fac(60, U.s, 1, U.min, U.rpm, true)];
const toRps = (scene: (v: string) => string, values: number[]): Item => ({ scene, q: 'How many revolutions per second is that?', from: U.rpm, to: U.revs, chain: RPM_RPS, values });
const toRpm = (scene: (v: string) => string, values: number[]): Item => ({ scene, q: 'How many RPM (revolutions per minute) is that?', from: U.revs, to: U.rpm, chain: RPS_RPM, values });

const RPM: Record<RpmCtx, Item[]> = {
  // Kart engines run about 3,600 to 6,000 RPM at speed.
  kart: [toRps((v) => `Your kart's engine is turning ${v} RPM on the straight.`, [4200, 5400, 4800, 3300, 5700])],
  engine: [
    toRps((v) => `A car engine idles at ${v} RPM.`, [750, 900, 660, 810]),
    toRps((v) => `On the highway, the engine turns ${v} RPM.`, [2400, 2100, 2700, 3000]),
  ],
  drone: [toRps((v) => `A drone motor spins ${v} RPM in a hover.`, [18000, 24000, 15000, 21000])],
  // Cordless drills: about 1,500 to 2,100 RPM in high gear.
  drill: [toRps((v) => `Your cordless drill's high gear spins ${v} RPM.`, [1500, 1800, 1650, 2100])],
  printer: [toRpm((v) => `During a fast move, the stepper motor on your printer's X axis turns ${v} revolutions per second.`, [5, 2.5, 8, 12.5, 7.5])],
  robot: [toRpm((v) => `Your robot's wheels turn ${v} revolutions per second.`, [2.5, 3.2, 1.75, 4.5])],
  // Road cadence: about 75 to 100 RPM.
  bike: [toRpm((v) => `Your pedals go around ${v} times per second.`, [1.5, 1.25, 1.6, 1.4])],
};

type MetricCtx = 'car' | 'race' | 'bike' | 'drone' | 'kart' | 'engine' | 'truck' | 'shop';

const KM = 'Use 1 mi = 1.609 km.';
const GAL = 'Use 1 gal = 3.785 L.';
const GAL_H = 'Use 1 gal = 3.785 L and 1 h = 60 min.';
const kmhToMph = (scene: (v: string) => string, values: number[]): Item => ({ scene, q: 'What is that in miles per hour?', facts: KM, from: U.kmh, to: U.mph, chain: [fac(1, U.mi, 1.609, U.km, U.mph)], values, places: 1 });

const METRIC: Record<MetricCtx, Item[]> = {
  car: [
    kmhToMph((v) => `On a highway in France, the speed limit sign says ${v} km/h.`, [130, 110, 90, 80]),
    // Common inline fuel pumps are rated about 160 to 340 L/h.
    { scene: (v) => `Your car's electric fuel pump is rated at ${v} liters per hour.`, q: 'What is that in gallons per hour?', facts: GAL, from: U.Lh, to: U.galh, chain: [fac(1, U.gal, 3.785, U.L, U.galh)], values: [255, 190, 340, 160], places: 1 },
  ],
  race: [kmhToMph((v) => `A Formula 1 car hits ${v} km/h at the end of a long straight.`, [340, 320, 360, 330])],
  bike: [kmhToMph((v) => `Pro cyclists in a time trial average about ${v} km/h.`, [50, 45, 52, 48])],
  drone: [kmhToMph((v) => `Your drone's top speed in sport mode is ${v} km/h.`, [68, 75, 54, 62])],
  kart: [{ scene: (v) => `Your kart's top speed is ${v} mph.`, q: 'What is that in kilometers per hour?', facts: KM, from: U.mph, to: U.kmh, chain: [fac(1.609, U.km, 1, U.mi, U.kmh)], values: [40, 45, 55, 35, 62], places: 1 }],
  engine: [{ scene: (v) => `At cruise, your engine's water pump moves ${v} liters of coolant per minute.`, q: 'How many gallons per hour is that?', facts: GAL_H, from: U.Lmin, to: U.galh, chain: [fac(60, U.min, 1, U.h, U.Lh, true), fac(1, U.gal, 3.785, U.L, U.galh)], values: [40, 25, 60, 35], places: 1 }],
  // A diesel pickup at highway speed burns roughly 3.5 to 5 gal/h.
  truck: [{ scene: (v) => `On the highway, your diesel pickup burns about ${v} gallons of fuel per hour.`, q: 'How many liters per minute is that?', facts: GAL_H, from: U.galh, to: U.Lmin, chain: [fac(3.785, U.L, 1, U.gal, U.Lh), fac(1, U.h, 60, U.min, U.Lmin, true)], values: [3.5, 4, 5, 4.5], places: 2 }],
  shop: [{ scene: (v) => `The pump in your shop's parts washer is rated at ${v} gallons per hour.`, q: 'How many liters per minute is that?', facts: GAL_H, from: U.galh, to: U.Lmin, chain: [fac(3.785, U.L, 1, U.gal, U.Lh), fac(1, U.h, 60, U.min, U.Lmin, true)], values: [60, 90, 120, 150], places: 1 }],
};

const SPEED_IDEAS: Idea[] = [
  {
    text: `A rate has a unit on top and a unit on the bottom, and both can change. Miles per hour to feet per second takes two factors: one turns miles into feet (top), one turns hours into seconds (bottom). For the bottom unit, the factor goes in with hours on top, so they cancel the hours underneath.`,
    figure: { kind: 'unit-chain', start: '10 mi/h', steps: [{ factor: '5,280 ft / 1 mi', to: '52,800 ft/h' }, { factor: '1 h / 3,600 s', to: 'ft/s' }] },
  },
  {
    text: `Write the rate as a fraction, like ${M('\\frac{20\\,\\text{mi}}{1\\,\\text{h}}')}, and every unit becomes something you can cancel. Feet per hour to feet per second: an hour is 3,600 seconds, so the number per second is 3,600 times smaller.`,
    figure: { kind: 'unit-chain', start: '20 mi/h', steps: [{ factor: '5,280 ft / 1 mi', to: 'ft/h' }, { factor: '1 h / 3,600 s', to: 'ft/s' }] },
  },
];

const RPM_IDEAS: Idea[] = [
  {
    text: `RPM means revolutions per minute. A minute is 60 seconds, so in one second the shaft makes a sixtieth as many turns. The minutes sit on the bottom of the rate, so the factor ${M('\\frac{1\\,\\text{min}}{60\\,\\text{s}}')} puts minutes on top to cancel them.`,
    figure: { kind: 'unit-chain', start: '1,200 rev/min', steps: [{ factor: '1 min / 60 s', to: '20 rev/s' }] },
  },
  {
    text: `Going from per second to per minute, there are 60 seconds in every minute, so the number per minute is 60 times bigger: ${M('\\frac{60\\,\\text{s}}{1\\,\\text{min}}')} cancels the seconds.`,
    figure: { kind: 'unit-chain', start: '3 rev/s', steps: [{ factor: '60 s / 1 min', to: '180 rev/min' }] },
  },
];

const METRIC_IDEAS: Idea[] = [
  {
    text: `A mile is about 1.609 km, so a speed in km/h is a bigger number than the same speed in mph. A gallon is about 3.785 L, so a flow in liters is a bigger number than the same flow in gallons. Decide which way the number moves, then set the factor so the old unit cancels.`,
    figure: { kind: 'table', head: ['handy fact', 'so'], rows: [['1 mi = 1.609 km', 'km/h number is bigger'], ['1 gal = 3.785 L', 'L number is bigger'], ['1 h = 60 min', 'per-minute number is smaller']] },
  },
  {
    text: `For a flow like liters per minute, convert the top and the bottom separately: one factor for liters to gallons, one for minutes to hours. Each factor equals one, so you can line up as many as you need.`,
    figure: { kind: 'unit-chain', start: 'L/min', steps: [{ factor: '60 min / 1 h', to: 'L/h' }, { factor: '1 gal / 3.785 L', to: 'gal/h' }] },
  },
];

export const rateSpeed = convTemplate<SpeedCtx>({
  id: 'w4.rate.speed',
  skillId: 'w4.rate-conversion',
  contexts: ['car', 'kart', 'bike', 'race', 'robot', 'drone'],
  targets: ['conversion-flipped', 'missed-conversion', 'arithmetic'],
  items: SPEED,
  curated: [
    ['car', 0, 60], ['kart', 0, 45], ['drone', 0, 22], ['bike', 0, 15], ['race', 0, 180],
    ['robot', 0, 4.4], ['car', 0, 75], ['kart', 0, 52.5], ['drone', 0, 55], ['robot', 0, 5.5],
  ],
  ideas: SPEED_IDEAS,
});

export const rateRpm = convTemplate<RpmCtx>({
  id: 'w4.rate.rpm',
  skillId: 'w4.rate-conversion',
  contexts: ['kart', 'engine', 'drone', 'drill', 'printer', 'robot', 'bike'],
  targets: ['conversion-flipped', 'missed-conversion', 'arithmetic'],
  items: RPM,
  curated: [
    ['kart', 0, 4200], ['printer', 0, 5], ['engine', 0, 750], ['bike', 0, 1.5], ['drone', 0, 24000],
    ['drill', 0, 1500], ['robot', 0, 2.5], ['engine', 1, 2700], ['kart', 0, 5700], ['printer', 0, 12.5],
  ],
  ideas: RPM_IDEAS,
});

export const rateMetric = convTemplate<MetricCtx>({
  id: 'w4.rate.metric',
  skillId: 'w4.rate-conversion',
  contexts: ['car', 'race', 'bike', 'drone', 'kart', 'engine', 'truck', 'shop'],
  targets: ['conversion-flipped', 'missed-conversion', 'arithmetic'],
  calculator: true,
  items: METRIC,
  curated: [
    ['car', 0, 130], ['kart', 0, 45], ['bike', 0, 50], ['race', 0, 340], ['car', 1, 255],
    ['engine', 0, 40], ['drone', 0, 68], ['shop', 0, 90], ['truck', 0, 4], ['kart', 0, 55],
  ],
  ideas: METRIC_IDEAS,
});
