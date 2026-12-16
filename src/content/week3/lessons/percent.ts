/* Pl. 16 · Percents.
 * Worked example: 55% of a 360 lb kart. Try-it: w3.pct.of seed 0 (never restated here). */
import type { Lesson } from '../../../types';
import { lessonMeta, m, SRC } from './shared';

export const LESSON_PERCENT: Lesson = {
  ...lessonMeta('w3.percent-of'),
  goal: m`You can find a percent of a number, find the whole from a part, and say what percent one number is of another, all from one equation: part = percent × whole.`,
  picture: {
    figure: { kind: 'percent-bar', percent: 30, wholeLabel: '200 hp', partLabel: '60 hp' },
    caption: m`Fig. 1 · 30% of 200 hp is 60 hp: the shaded part out of the whole bar`,
  },
  why: [
    {
      kind: 'p',
      text: m`Percent means **per hundred**. 30% is 30 out of every 100: the fraction $\frac{30}{100}$, or the decimal 0.3. Because a percent is always out of 100, it lets you compare slices of wholes of any size, a 200 hp engine or a 5,000 mAh battery.`,
    },
    {
      kind: 'math',
      tex: m`\text{part} = \text{percent} \times \text{whole}`,
    },
    {
      kind: 'p',
      text: m`That one equation covers all three kinds of percent problem. Two of the numbers are given and you find the third:`,
    },
    {
      kind: 'list',
      items: [
        m`**The part.** 30% of 200 is $0.3 \times 200 = 60$.`,
        m`**The whole.** 60 is 30% of what? $60 \div 0.3 = 200$.`,
        m`**The percent.** 60 out of 200 is $60 \div 200 = 0.3$, which is 30%.`,
      ],
    },
    {
      kind: 'note',
      label: 'Decimal first',
      text: m`Change the percent to a decimal before you multiply or divide: divide by 100, which moves the point two places left. Using 30 instead of 0.3 makes the answer 100 times too big. And to read a decimal as a percent, go the other way: times 100.`,
    },
  ],
  worked: {
    prompt: m`Your kart weighs 360 lb with you in the seat, and 55% of that weight sits on the rear wheels. How many pounds are on the rear wheels?`,
    figure: { kind: 'percent-bar', percent: 55, wholeLabel: '360 lb', partLabel: '?' },
    steps: [
      {
        text: m`Write 55% as a decimal.`,
        math: m`55\% = \frac{55}{100} = 0.55`,
        why: m`Percent means per hundred, so divide by 100. The decimal point moves two places left.`,
      },
      {
        text: m`Find the whole. It's the total weight, 360 lb. The rear wheels carry part of it.`,
        math: m`\text{part} = 0.55 \times 360`,
        why: m`The whole is what the percent is taken of. Here that's the full weight of kart and driver, so the rear-wheel weight is the part.`,
      },
      {
        text: m`Multiply.`,
        math: m`0.55 \times 360 = 198`,
        why: m`“Of” means times. Split it up: $0.5 \times 360 = 180$ and $0.05 \times 360 = 18$, so $180 + 18 = 198$.`,
      },
    ],
    check: m`Sense check: 55% is a bit more than half, and 198 lb is a bit more than half of 360 lb.`,
  },
  tryIt: { templateId: 'w3.pct.of', seed: 0 },
  engineersCorner: {
    title: 'Where your horsepower goes',
    body: [
      {
        kind: 'p',
        text: m`An engine's advertised horsepower is measured at the crankshaft. By the time that power has gone through the transmission, the driveshaft, the differential and the axles, some of it has turned into heat in gears and bearings. On a chassis dyno, which measures at the wheels, a car usually shows about 10 to 20% less. Tuners quote both numbers, and the percent tells you how much the drivetrain eats.`,
      },
      {
        kind: 'p',
        text: m`Weight is talked about in percents too. A sports car with “50/50 weight distribution” carries half its weight on each axle, which helps it turn in and stop evenly. Most front-engine, front-drive cars carry about 60% on the front wheels. A kart puts more on the rear, often 55 to 60%, so the rear tires can grip under power. Racers adjust seat position by fractions of an inch and re-weigh the kart to move that percent.`,
      },
      {
        kind: 'p',
        text: m`Batteries report their charge as a percent of full, called the state of charge. 30% left on a 4,000 mAh drone pack is 1,200 mAh, and that's the number that tells you how many minutes you have. Phones, e-bikes and electric cars all do the same thing: the percent is easy to read, but the part in mAh or kWh is what you plan with.`,
      },
      {
        kind: 'p',
        text: m`The biggest percent in an engine is its efficiency: the share of the fuel's energy that becomes work at the crank. Most gasoline car engines manage about 25 to 35% on the road, and the best new designs get close to 40%. The rest leaves as heat through the radiator and the exhaust. When engineers say an engine is “more efficient”, they mean that percent went up, and every point of it is fuel you don't have to buy.`,
      },
    ],
  },
  sources: [SRC.understandPercent, SRC.percentApplications],
};
