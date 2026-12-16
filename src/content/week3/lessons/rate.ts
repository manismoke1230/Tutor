/* Pl. 13 · Unit rates.
 * Worked example: a pickup, 342 mi on 18 gal. Try-it: w3.rate.per-one seed 0 (never restated here). */
import type { Lesson } from '../../../types';
import { lessonMeta, m, SRC } from './shared';

export const LESSON_RATE: Lesson = {
  ...lessonMeta('w3.unit-rate'),
  goal: m`You can turn any total into a rate for one, like miles per gallon or RPM per volt, by dividing by the amount after “per”.`,
  picture: {
    figure: {
      kind: 'number-line', min: 0, max: 100, step: 25,
      jumps: [{ from: 0, to: 25, label: '1 gal' }, { from: 25, to: 50, label: '1 gal' }, { from: 50, to: 75, label: '1 gal' }, { from: 75, to: 100, label: '1 gal' }],
    },
    caption: m`Fig. 1 · 100 miles on 4 gallons: each gallon carries you 25 miles`,
  },
  why: [
    {
      kind: 'p',
      text: m`A **rate** compares two different kinds of amount: miles and gallons, RPM and volts, dollars and feet. It's a ratio with units, like the gear ratios from Pl. 03. A **unit rate** is that ratio scaled so the bottom is 1: how much for one.`,
    },
    {
      kind: 'math',
      tex: m`\text{unit rate} = \frac{\text{total}}{\text{count}}`,
    },
    {
      kind: 'p',
      text: m`Dividing works because a unit rate shares the total out evenly. If 4 gallons carried you 100 miles, each gallon did an equal share: $100 \div 4 = 25$. Halving both numbers keeps the rate the same, and so does quartering them, which lands on the unit rate.`,
    },
    {
      kind: 'figure',
      figure: { kind: 'table', head: ['gallons', 'miles'], rows: [['4', '100'], ['2', '50'], ['1', '25']], highlight: 2 },
      caption: m`Fig. 2 · Same rate, smaller amounts: the bottom row is the unit rate`,
    },
    {
      kind: 'note',
      label: 'Read the units',
      text: m`The word **per** tells you which way to divide. “Miles per gallon” is miles divided by gallons. “Gallons per mile” is the same trip seen the other way: a tiny number like 0.04. Say the units out loud and the division writes itself.`,
    },
  ],
  worked: {
    prompt: m`Your pickup went 342 miles on 18 gallons of gas. How many miles per gallon did it get?`,
    figure: { kind: 'table', head: ['gallons', 'miles'], rows: [['18', '342'], ['1', '?']] },
    steps: [
      {
        text: m`Read the rate: miles per gallon means miles for each one gallon.`,
        math: m`\text{mpg} = \text{miles} \div \text{gallons}`,
        why: m`The word after “per” is the one you divide by. Gallons go on the bottom, so each gallon gets an equal share of the miles.`,
      },
      {
        text: m`Divide the miles by the gallons.`,
        math: m`342 \div 18 = 19`,
        why: m`$18 \times 20 = 360$ is one 18 too many, so 18 goes into 342 nineteen times.`,
      },
      {
        text: m`Name it with its units: 19 miles per gallon.`,
        math: m`\frac{342 \text{ mi}}{18 \text{ gal}} = \frac{19 \text{ mi}}{1 \text{ gal}}`,
        why: m`A unit rate is the same ratio with 1 on the bottom. Dividing the top and the bottom by 18 keeps the ratio and makes the bottom 1.`,
      },
    ],
    check: m`Sense check: 19 mpg is normal for a pickup, and $19 \times 18 = 342$ gets the miles back.`,
  },
  tryIt: { templateId: 'w3.rate.per-one', seed: 0 },
  engineersCorner: {
    title: 'Rates on a spec sheet',
    body: [
      {
        kind: 'p',
        text: m`Look at any spec sheet and it's full of unit rates. A car's window sticker gives fuel economy in miles per gallon. A drone motor is sold by its KV rating, the RPM it spins for each volt with no propeller: a 1,700 KV motor on a 14.8 V pack spins about $1{,}700 \times 14.8 \approx 25{,}000$ RPM. A 3D printer lists its speed in millimeters per second, and the hardware store prices wire, chain and fuel line per foot.`,
      },
      {
        kind: 'p',
        text: m`Rates exist so you can compare things of different sizes. One spool of wire is 25 ft for one price and another is 100 ft for a different price. You can't tell which is the better deal from the stickers, but price per foot puts them on the same footing. The same goes for two motors tested at different voltages, or two cars measured on trips of different lengths.`,
      },
      {
        kind: 'p',
        text: m`The window sticker also shows the rate flipped: gallons per 100 miles. That's the number that tracks what you actually spend. Going from a 10 mpg truck to a 20 mpg one cuts the fuel for 100 miles from 10 gallons to 5. Going from 30 mpg to 40 mpg only cuts it from about 3.3 gallons to 2.5. The bigger mpg jump saves less fuel, which surprises most people. Both rates are true; they just answer different questions.`,
      },
      {
        kind: 'p',
        text: m`Engineers flip rates on purpose all the time. A motor's KV tells you speed per volt; flip it and you get volts per RPM, which is roughly the voltage the spinning motor pushes back against the battery. A printer at 60 mm/s takes about $\frac{1}{60}$ of a second per millimeter, which is how slicer software estimates print times. Whenever you meet a new rate, say its units out loud, and ask whether the flipped version answers your question better.`,
      },
    ],
  },
  sources: [SRC.ratesRatios],
};
