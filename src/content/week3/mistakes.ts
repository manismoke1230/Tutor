/* Notebook entries for the mistake tags Week 3 introduces (docs/COURSE.md): proportion-setup,
 * percent-base, percent-as-whole. Examples never reuse a try-it's numbers. */
import type { MistakeInfo } from '../../types';

const m = String.raw;

export const WEEK3_MISTAKES: MistakeInfo[] = [
  {
    tag: 'proportion-setup',
    name: 'Proportion set up upside down',
    oneLiner: 'Put the units in a different order on the two sides of a proportion, or used a rate, scale or gear the wrong way round.',
    fix: [
      {
        kind: 'p',
        text: m`A proportion says two rates are the same, so both sides have to say the same thing. If the left side is gallons over miles, the right side must be gallons over miles too. Write the units next to the numbers before you cross multiply, and check that the tops match.`,
      },
      {
        kind: 'figure',
        figure: { kind: 'table', head: ['', 'gallons', 'miles'], rows: [['known trip', '3', '90'], ['new trip', 'x', '150']] },
        caption: m`Fig. 1 · Keep each unit in its own column: $\frac{3}{90} = \frac{x}{150}$, so $x = 5$`,
      },
      {
        kind: 'note',
        label: 'Quick check',
        text: m`Before you start, say which way the answer should move. A longer trip needs more fuel. A 1:24 model is smaller than the car. A bigger driven gear turns slower. If your answer moved the other way, one side is upside down.`,
      },
    ],
  },
  {
    tag: 'percent-base',
    name: 'Took the percent of the wrong amount',
    oneLiner: 'Used the wrong base for a percent, like dividing a change by the new value instead of the starting value, or treating the part as the whole.',
    fix: [
      {
        kind: 'p',
        text: m`Every percent is a percent of something: the base. For a percent change, the base is always where you started. Going from 40 to 50 is a change of 10, and 10 is 25% of 40. Dividing by 50 gives 20%, which answers a different question: how big the change is compared with the end.`,
      },
      {
        kind: 'figure',
        figure: { kind: 'number-line', min: 0, max: 60, step: 10, marks: [{ at: 40, label: 'start 40' }, { at: 50, label: 'end 50' }], jumps: [{ from: 40, to: 50, label: '+10' }] },
        caption: m`Fig. 1 · The change of 10 is measured against the 40 you started with: $\frac{10}{40} = 25\%$`,
      },
      {
        kind: 'note',
        label: 'Part or whole?',
        text: m`In a “percent of” problem the whole is what the percent is taken from: the full tank, the crank horsepower, the total weight. The part is what that percent comes to. Part = percent × whole, so the whole is never the smaller number when the percent is under 100.`,
      },
    ],
  },
  {
    tag: 'percent-as-whole',
    name: 'Used the percent as a whole number',
    oneLiner: 'Multiplied or divided by 12 for 12% instead of 0.12, or left an answer as a decimal when a percent was asked for.',
    fix: [
      {
        kind: 'p',
        text: m`Percent means per hundred: 12% is 12 out of every 100, the fraction $\frac{12}{100}$, the decimal 0.12. To use a percent in a calculation, divide it by 100 first, which moves the decimal point two places left. Using 12 instead makes the answer 100 times too big.`,
      },
      {
        kind: 'math',
        tex: m`12\% = \frac{12}{100} = 0.12`,
      },
      {
        kind: 'figure',
        figure: { kind: 'percent-bar', percent: 12, wholeLabel: '100', partLabel: '12' },
        caption: m`Fig. 1 · 12% of 100 is 12, and 12% of anything is 0.12 times it`,
      },
      {
        kind: 'note',
        label: 'Going back',
        text: m`To turn a decimal answer into a percent, multiply by 100: 0.35 is 35%. If a percent of something comes out bigger than the whole, or a percent comes out as 0.something, check this step first.`,
      },
    ],
  },
];
