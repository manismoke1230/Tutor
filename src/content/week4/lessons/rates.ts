/* Pl. 22 · Converting rates.
 * Worked example: a 15 mph school zone in ft/s. Try-it: w4.rate.speed seed 0 (never restated here). */
import type { Lesson } from '../../../types';
import { lessonMeta, m, SRC } from './shared';

export const LESSON_RATES: Lesson = {
  ...lessonMeta('w4.rate-conversion'),
  goal: m`You can convert a rate like miles per hour or RPM by converting its top unit and its bottom unit, each with its own factor.`,
  picture: {
    figure: { kind: 'unit-chain', start: '30 mi/h', steps: [{ factor: '5,280 ft / 1 mi', to: '158,400 ft/h' }, { factor: '1 h / 3,600 s', to: '44 ft/s' }] },
    caption: m`Fig. 1 · One factor for the top unit, one for the bottom unit`,
  },
  why: [
    {
      kind: 'p',
      text: m`A rate is a fraction with units on the top and the bottom: 30 mph means $\frac{30\,\text{mi}}{1\,\text{h}}$. To convert it, convert both units. Each one gets its own factor in the chain.`,
    },
    {
      kind: 'p',
      text: m`The top works the way you already know: miles on top, so the factor has miles on the bottom. The bottom is the twist. Hours sit on the **bottom** of the rate, so to cancel them the factor needs hours on **top**: $\frac{1\,\text{h}}{3{,}600\,\text{s}}$. It looks upside down, but it's exactly what makes the hours cancel.`,
    },
    {
      kind: 'math',
      tex: m`\frac{30\,\text{mi}}{1\,\text{h}} \times \frac{5{,}280\,\text{ft}}{1\,\text{mi}} \times \frac{1\,\text{h}}{3{,}600\,\text{s}} = 44\,\frac{\text{ft}}{\text{s}}`,
    },
    {
      kind: 'note',
      label: 'Sense check',
      text: m`A second is much shorter than an hour, so a rate per second is a smaller number than the same rate per hour. RPM to revolutions per second divides by 60, and revolutions per second to RPM multiplies by 60. A handy fact: 1 mph is about 1.5 ft/s.`,
    },
  ],
  worked: {
    prompt: m`A school-zone speed limit is 15 mph. How many feet per second is that?`,
    figure: { kind: 'unit-chain', start: '15 mi/h', steps: [{ factor: '5,280 ft / 1 mi', to: 'ft/h' }, { factor: '1 h / 3,600 s', to: '? ft/s' }] },
    steps: [
      {
        text: m`Write the rate as a fraction and plan both changes: miles to feet on top, hours to seconds on the bottom.`,
        math: m`\frac{15\,\text{mi}}{1\,\text{h}}`,
        why: m`Writing the rate as a fraction shows which units are on top and which are on the bottom, so you can see what each factor has to cancel.`,
      },
      {
        text: m`Top: miles to feet.`,
        math: m`15 \times 5{,}280 = 79{,}200\,\text{ft/h}`,
        why: m`Miles are on top, so the factor $\frac{5{,}280\,\text{ft}}{1\,\text{mi}}$ puts miles on the bottom to cancel them.`,
      },
      {
        text: m`Bottom: hours to seconds.`,
        math: m`79{,}200 \div 3{,}600 = 22\,\text{ft/s}`,
        why: m`Hours are on the bottom, so the factor $\frac{1\,\text{h}}{3{,}600\,\text{s}}$ puts hours on top. Multiplying by $\frac{1}{3{,}600}$ divides by 3,600.`,
      },
    ],
    check: m`Sense check: with 1 mph about 1.5 ft/s, 15 mph should be about 22 or 23 ft/s.`,
  },
  tryIt: { templateId: 'w4.rate.speed', seed: 0 },
  engineersCorner: {
    title: 'How far you go before you brake',
    body: [
      {
        kind: 'p',
        text: m`Speed limits are in miles per hour, but stopping happens in feet and seconds, so rate conversion is the first step of every braking calculation. At 70 mph a car covers about 103 feet every second. An alert driver takes about 1.5 seconds to see a problem and get a foot on the brake, so the car travels around 150 feet, half a football field, before the brakes even start working. Highway engineers use numbers like these to set sight distances on curves and the length of yellow lights.`,
      },
      {
        kind: 'p',
        text: m`Engines are rates too. A tachometer reads in revolutions per minute because the numbers are friendly, but the physics happens per second. An engine at 6,000 RPM turns 100 times a second. In a four-stroke engine each cylinder fires once every two turns, so each cylinder fires 50 times a second, and a V8 makes 400 power strokes a second. The fuel injectors, the ignition and the valve springs all have to keep up with that.`,
      },
      {
        kind: 'p',
        text: m`Fluids are rates as well. Fuel pumps are rated in liters per hour or gallons per hour, coolant pumps in liters or gallons per minute, and a carburetor in cubic feet per minute of air. To compare a pump from a European catalog with a US engine's needs, you convert the top unit (liters to gallons) and the bottom unit (hours to minutes) separately, exactly as in this lesson.`,
      },
      {
        kind: 'p',
        text: m`The rule never changes: write the rate as a fraction, then give each unit you need to change its own factor, set so the old unit cancels. Units on the bottom of the rate get factors with that unit on top. Once the units cancel down to what you want, the arithmetic is just multiplying and dividing.`,
      },
    ],
  },
  sources: [SRC.rates, SRC.measurement],
};
