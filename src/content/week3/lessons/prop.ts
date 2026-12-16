/* Pl. 14 · Solving proportions.
 * Worked example: 4 brackets use 54 g, so 10 brackets? Try-it: w3.prop.trip seed 0 (never restated here). */
import type { Lesson } from '../../../types';
import { lessonMeta, m, SRC } from './shared';

export const LESSON_PROP: Lesson = {
  ...lessonMeta('w3.proportions'),
  goal: m`You can scale a rate you know to a new amount, like fuel for a longer trip, by writing a proportion with the same units on top and cross multiplying.`,
  picture: {
    figure: {
      kind: 'number-line', min: 0, max: 300, step: 50,
      jumps: [{ from: 0, to: 100, label: '3 gal' }, { from: 100, to: 200, label: '3 gal' }, { from: 200, to: 300, label: '3 gal' }],
    },
    caption: m`Fig. 1 · Every 100 miles takes another 3 gallons, so the gallons grow in step with the miles`,
  },
  why: [
    {
      kind: 'p',
      text: m`A **proportion** is two equal ratios. If your car burns fuel at a steady rate, the gallons-to-miles ratio for a short drive equals the gallons-to-miles ratio for a long one. One of the four numbers is the unknown, so you call it x and solve.`,
    },
    {
      kind: 'math',
      tex: m`\frac{\text{gallons}}{\text{miles}} = \frac{\text{gallons}}{\text{miles}}`,
    },
    {
      kind: 'p',
      text: m`**Cross multiplying** clears the fractions. Multiply both sides by both bottoms, and each top ends up times the other side's bottom. Then divide to get x on its own. It's the balance from algebra: do the same thing to both sides and they stay equal.`,
    },
    {
      kind: 'math',
      tex: m`\frac{a}{b} = \frac{c}{d} \;\to\; a \times d = b \times c`,
    },
    {
      kind: 'note',
      label: 'Line up the units',
      text: m`The one way to go wrong is to put gallons on top on one side and miles on top on the other. Write the units beside the numbers and check that the tops match. Then ask which way the answer should move: a longer trip needs more fuel.`,
    },
  ],
  worked: {
    prompt: m`Printing 4 brackets used 54 g of filament. How many grams will 10 of the same bracket use?`,
    figure: { kind: 'table', head: ['grams', 'brackets'], rows: [['54', '4'], ['?', '10']] },
    steps: [
      {
        text: m`Put the same unit on top on both sides: grams over brackets. Call the unknown x.`,
        math: m`\frac{54}{4} = \frac{x}{10}`,
        why: m`Both sides say grams per bracket. x is the grams for 10 brackets, so it sits on top, over the 10.`,
      },
      {
        text: m`Cross multiply.`,
        math: m`4x = 54 \times 10 = 540`,
        why: m`Multiplying both sides by 4 and by 10 clears both fractions. Each top ends up times the other side's bottom.`,
      },
      {
        text: m`Divide both sides by 4.`,
        math: m`x = 540 \div 4 = 135`,
        why: m`Dividing by 4 undoes “4 times x” and leaves x on its own. Both sides stay balanced because you did the same to each.`,
      },
    ],
    check: m`Sense check: 10 brackets is 2.5 times as many as 4, and $54 \times 2.5 = 135$. The unit rate agrees too: 13.5 g per bracket.`,
  },
  tryIt: { templateId: 'w3.prop.trip', seed: 0 },
  engineersCorner: {
    title: 'Fuel to the finish',
    body: [
      {
        kind: 'p',
        text: m`In endurance racing, fuel is a proportion problem that runs the whole race. The crew watches how much fuel the car burns over a few laps, then scales it up to the laps that are left. If the car used 6 liters in 2 laps and there are 15 laps to go, the strategist sets up $\frac{6}{2} = \frac{x}{15}$ and knows the car needs 45 liters, plus a safety margin.`,
      },
      {
        kind: 'p',
        text: m`Carrying too much fuel is slow, because every extra liter is weight the engine has to haul around the track. Carrying too little is worse: the car stops. So teams recompute the proportion every lap as conditions change. A safety car period, when everyone drives slowly behind a pace car, lowers the burn per lap, and a team that spots it first can skip a pit stop.`,
      },
      {
        kind: 'p',
        text: m`The same move shows up in the shop. Two-stroke engines in karts, dirt bikes and string trimmers run on gas with oil mixed in, at a ratio like 40:1. A full gallon is 128 ounces, so the oil for it comes from $\frac{40}{1} = \frac{128}{x}$, which gives 3.2 ounces. Epoxy, paint hardener and concrete all come with mix ratios on the label, and getting the proportion wrong means a part that never cures or an engine that seizes.`,
      },
      {
        kind: 'p',
        text: m`Engineers use proportions to plan production too. If a test run of 50 parts used 3 hours of machine time and 12 kg of aluminum, a run of 800 parts needs 16 times as much of each. That only works while the rate really is steady, which is why engineers always ask whether anything changes at the bigger size: a faster machine, a bulk discount, a different setup. When the rate changes, the proportion no longer holds.`,
      },
    ],
  },
  sources: [SRC.proportions],
};
