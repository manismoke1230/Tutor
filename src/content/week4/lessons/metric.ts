/* Pl. 20 · Metric units and prefixes.
 * Worked example: a 0.32 m drone arm in millimeters. Try-it: w4.metric.length seed 0 (never restated here). */
import type { Lesson } from '../../../types';
import { lessonMeta, m, SRC } from './shared';

export const LESSON_METRIC: Lesson = {
  ...lessonMeta('w4.metric'),
  goal: m`You can move between metric units like mm, cm, m and km, or g and kg, by sliding the decimal point the right number of places the right way.`,
  picture: {
    figure: { kind: 'powers-of-ten', from: -3, to: 3, marks: [{ exp: -3, label: 'mm' }, { exp: -2, label: 'cm' }, { exp: 0, label: 'm' }, { exp: 3, label: 'km' }] },
    caption: m`Fig. 1 · Metric units sit on a ladder of powers of ten`,
  },
  why: [
    {
      kind: 'p',
      text: m`In the metric system every unit is the base unit times a power of ten, and the **prefix** says which power. Kilo- means 1,000. Centi- means one hundredth. Milli- means one thousandth. The base unit can be the meter for length, the gram for mass or the liter for volume, and the prefixes mean the same thing on all three.`,
    },
    {
      kind: 'figure',
      figure: { kind: 'table', head: ['prefix', 'means', 'example'], rows: [['kilo- (k)', '1,000', '1 km = 1,000 m'], ['none', '1', '1 m'], ['centi- (c)', '1/100', '1 m = 100 cm'], ['milli- (m)', '1/1,000', '1 m = 1,000 mm']] },
      caption: m`Fig. 2 · The prefixes you'll meet most`,
    },
    {
      kind: 'p',
      text: m`Because every conversion factor is a power of ten, multiplying by it just slides the decimal point. Multiplying by 10 moves the point one place right, and by 1,000 moves it three places. Dividing moves it left. Count the powers of ten between the two units and you know how far to move.`,
    },
    {
      kind: 'note',
      label: 'Which way?',
      text: m`A smaller unit takes more of them, so the number gets bigger and the point moves right. Meters to millimeters: right. Millimeters to meters: left. If a length in millimeters comes out smaller than the same length in meters, the point went the wrong way.`,
    },
  ],
  worked: {
    prompt: m`A drone's arm is 0.32 m long. How long is it in millimeters?`,
    figure: { kind: 'powers-of-ten', from: -3, to: 3, marks: [{ exp: 0, label: 'm (start)' }, { exp: -3, label: 'mm (goal)' }] },
    steps: [
      {
        text: m`Find the gap: a meter is 1,000 millimeters.`,
        math: m`1\,\text{m} = 1{,}000\,\text{mm}`,
        why: m`Milli- means one thousandth, so it takes 1,000 millimeters to make a meter. 1,000 has three zeros, so the point will move three places.`,
      },
      {
        text: m`Pick the direction. Millimeters are smaller, so the number gets bigger: the point moves right.`,
        math: m`0.32\,\text{m} \times \frac{1{,}000\,\text{mm}}{1\,\text{m}}`,
        why: m`This is the conversion factor with meters on the bottom, so the meters cancel. Multiplying by 1,000 makes the number bigger.`,
      },
      {
        text: m`Slide the point three places right, writing a zero when you run out of digits.`,
        math: m`0.32 \to 3.2 \to 32 \to 320\,\text{mm}`,
        why: m`Each place to the right multiplies by 10, so three places multiply by 1,000.`,
      },
    ],
    check: m`Sense check: a phone is about 150 mm long, and a drone arm about twice that sounds right.`,
  },
  tryIt: { templateId: 'w4.metric.length', seed: 0 },
  engineersCorner: {
    title: 'Millimeters in the machine',
    body: [
      {
        kind: 'p',
        text: m`Open the G-code a slicer writes for a 3D printer and you'll see lines like G1 X120.5 Y87.25. Those numbers are millimeters. A typical layer is 0.2 mm thick and the nozzle opening is 0.4 mm. The printer thinks in millimeters because almost all engineering design does: CAD programs default to them, and so do the drawings a machine shop works from.`,
      },
      {
        kind: 'p',
        text: m`The reason is the one in this lesson. Metric units are built on powers of ten, the same as our number system, so changing units is just moving a decimal point. Compare US units: 12 inches in a foot, 3 feet in a yard, 5,280 feet in a mile, 16 ounces in a pound. Every one of those needs its own factor and a real multiplication. In metric, 2.75 m is 2,750 mm, done.`,
      },
      {
        kind: 'p',
        text: m`Cars mix both systems, often in a single label. A tire marked 225/45R17 is 225 millimeters wide, its sidewall is 45 percent of that width, and it fits a 17 inch wheel. Engines are sized in liters or cubic centimeters, the bolts holding them together take 10 mm and 13 mm wrenches, and the speedometer may read in miles per hour. Being quick with metric moves makes those labels easy to read.`,
      },
      {
        kind: 'p',
        text: m`Engineering also goes far below the millimeter. Machinists talk about tolerances of a few hundredths of a millimeter, and a micrometer, or micron, is a thousandth of a millimeter. A human hair is roughly 70 microns thick. The prefixes keep going in both directions, mega- and giga- for big things, micro- and nano- for small ones, and you'll meet them again with powers of ten later in the course. Each step is still a slide of the decimal point.`,
      },
    ],
  },
  sources: [SRC.measurement, SRC.decimals],
};
