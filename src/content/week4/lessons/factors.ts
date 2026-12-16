/* Pl. 19 · Conversion factors.
 * Worked example: 78 in of fuel line to feet. Try-it: w4.factor.single seed 0 (never restated here). */
import type { Lesson } from '../../../types';
import { lessonMeta, m, SRC } from './shared';

export const LESSON_FACTORS: Lesson = {
  ...lessonMeta('w4.conversion-factors'),
  goal: m`You can change any amount into another unit by multiplying by a fraction equal to one, set up so the old unit cancels.`,
  picture: {
    figure: { kind: 'unit-chain', start: '2 ft', steps: [{ factor: '12 in / 1 ft', to: '24 in' }] },
    caption: m`Fig. 1 · Multiplying by a fraction equal to one: 2 ft becomes 24 in`,
  },
  why: [
    {
      kind: 'p',
      text: m`A **conversion factor** is a fraction whose top and bottom are the same amount written in two different units, like 12 inches and 1 foot. Because the top and bottom are equal, the fraction equals one. Multiplying by one never changes an amount. It only changes how the amount is written.`,
    },
    {
      kind: 'math',
      tex: m`\frac{12\,\text{in}}{1\,\text{ft}} = 1 = \frac{1\,\text{ft}}{12\,\text{in}}`,
    },
    {
      kind: 'p',
      text: m`Units cancel just like numbers. A number divided by itself is 1, and so is a unit divided by itself. So choose the version of the factor that has the unit you're getting rid of on the **bottom**. It cancels that unit in what you have, and the unit you want is left on top.`,
    },
    {
      kind: 'figure',
      figure: { kind: 'table', head: ['you have', 'you want', 'multiply by'], rows: [['feet', 'inches', '12 in / 1 ft'], ['inches', 'feet', '1 ft / 12 in'], ['pounds', 'ounces', '16 oz / 1 lb'], ['minutes', 'hours', '1 h / 60 min']] },
      caption: m`Fig. 2 · The unit you have goes on the bottom of the factor`,
    },
    {
      kind: 'note',
      label: 'Sense check',
      text: m`A smaller unit takes more of them to cover the same amount. Going from feet to inches, the number should get bigger. Going from inches to feet, it should get smaller. If yours moved the wrong way, the factor is upside down.`,
    },
  ],
  worked: {
    prompt: m`A roll of rubber fuel line is 78 in long. How long is it in feet?`,
    figure: { kind: 'unit-chain', start: '78 in', steps: [{ factor: '1 ft / 12 in', to: '? ft' }] },
    steps: [
      {
        text: m`You have inches and want feet, so the inches have to cancel. Put inches on the bottom of the factor.`,
        math: m`\frac{1\,\text{ft}}{12\,\text{in}}`,
        why: m`A unit cancels when it shows up once on top and once on the bottom. The 78 in is on top, so the factor's inches go on the bottom.`,
      },
      {
        text: m`Multiply. The inches cancel and feet are left.`,
        math: m`78\,\text{in} \times \frac{1\,\text{ft}}{12\,\text{in}} = \frac{78}{12}\,\text{ft}`,
        why: m`Multiplying by $\frac{1}{12}$ is the same as dividing by 12. The units do the same thing the numbers do: in over in is 1.`,
      },
      {
        text: m`Divide.`,
        math: m`78 \div 12 = 6.5\,\text{ft}`,
        why: m`$12 \times 6 = 72$, and the 6 inches left over are half of 12, so it's 6 and a half feet.`,
      },
    ],
    check: m`Sense check: feet are bigger than inches, so there should be fewer of them, and 6.5 is a lot less than 78.`,
  },
  tryIt: { templateId: 'w4.factor.single', seed: 0 },
  engineersCorner: {
    title: 'Lost in conversion',
    body: [
      {
        kind: 'p',
        text: m`In September 1999, NASA's Mars Climate Orbiter fired its engine to slip into orbit around Mars and was never heard from again. The investigation traced the loss to units. Software from one team reported the push of the spacecraft's small thrusters in pound-force seconds, a US unit. The navigation team's software expected newton-seconds, the SI unit. One pound-force is about 4.45 newtons, so every one of those numbers was off by a factor of about 4.45. Over months of small course corrections the error built up, and the orbiter came in far too low over Mars and was lost.`,
      },
      {
        kind: 'p',
        text: m`Nobody did the arithmetic wrong. A number was handed from one program to another without its unit, and nobody multiplied by the factor. That's why engineers write a unit on every number and treat units like algebra. If a calculation is supposed to come out in newton-seconds and the units say pound-force seconds, something is missing, and you can see it before anything flies.`,
      },
      {
        kind: 'p',
        text: m`The same thing happens in a home shop, just with lower stakes. Bolt heads come in inch sizes and metric sizes. A 1/2 in wrench is 12.7 mm, close to 13 mm but not the same, which is how bolt heads get rounded off. A torque spec of 100 newton-meters is about 74 pound-feet, so reading one as the other means a bolt that's badly over or under tightened. A tire gauge might read psi, kPa or bar. Wherever two systems meet, a conversion factor is standing in the gap.`,
      },
      {
        kind: 'p',
        text: m`The habit that prevents all of this is the one in this lesson. Write the units. Pick the version of the factor that makes the old unit cancel. Then ask whether the number moved the way it should: a smaller unit means a bigger number. That ten-second check costs nothing, and it would have saved a spacecraft.`,
      },
    ],
  },
  sources: [SRC.measurement],
};
