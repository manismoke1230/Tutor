/* Notebook entries for the mistake tags Week 4 introduces (docs/COURSE.md): conversion-flipped,
 * missed-conversion, squared-units. Examples never reuse a try-it's numbers. */
import type { MistakeInfo } from '../../types';

const m = String.raw;

export const WEEK4_MISTAKES: MistakeInfo[] = [
  {
    tag: 'conversion-flipped',
    name: 'Conversion factor upside down',
    oneLiner: `Multiplied by a conversion factor the wrong way up, so the old unit didn't cancel and the number moved the wrong way.`,
    fix: [
      {
        kind: 'p',
        text: m`Every conversion factor comes in two versions, and both equal one: $\frac{12\text{ in}}{1\text{ ft}}$ and $\frac{1\text{ ft}}{12\text{ in}}$. The one you want has the unit you're getting rid of on the **bottom**, so it cancels the same unit on top of what you have. In a rate like miles per hour, the hours are already on the bottom, so their factor needs hours on top.`,
      },
      {
        kind: 'figure',
        figure: { kind: 'unit-chain', start: '3 ft', steps: [{ factor: '12 in / 1 ft', to: '36 in' }] },
        caption: m`Fig. 1 · Feet on the bottom cancel the feet you have: $3 \times 12 = 36$ inches`,
      },
      {
        kind: 'note',
        label: 'Quick check',
        text: m`Before you multiply, say which way the number should go. A smaller unit takes more of them: 3 feet is 36 inches, a bigger number. A bigger unit takes fewer: 36 inches is 3 feet. If your answer moved the other way, the factor is upside down.`,
      },
    ],
  },
  {
    tag: 'missed-conversion',
    name: 'Missed a link in the chain',
    oneLiner: `Skipped one conversion in a chain (or didn't convert at all), so the answer is still partly in the old units.`,
    fix: [
      {
        kind: 'p',
        text: m`A chain needs one factor for every change of unit. Miles to inches goes through feet, so it takes two factors. Miles per hour to feet per second changes the top (miles to feet) and the bottom (hours to seconds), so it also takes two. Leave one out and the units won't cancel down to the one you want.`,
      },
      {
        kind: 'figure',
        figure: { kind: 'unit-chain', start: '2 mi', steps: [{ factor: '5,280 ft / 1 mi', to: '10,560 ft' }, { factor: '12 in / 1 ft', to: '126,720 in' }] },
        caption: m`Fig. 1 · Two changes of unit, two factors: stop after the first and you're still in feet`,
      },
      {
        kind: 'note',
        label: 'Check the units',
        text: m`Write the units next to every number and cross them out as they cancel. When you finish, the only unit left standing should be the one the question asked for. If you see a stray unit, a link is missing.`,
      },
    ],
  },
  {
    tag: 'squared-units',
    name: 'Used a length factor for an area or volume',
    oneLiner: `Converted square or cubic units with the plain length factor, like 12 for square inches to square feet instead of 144.`,
    fix: [
      {
        kind: 'p',
        text: m`A square foot is a square 12 inches on each side, so it holds $12 \times 12 = 144$ square inches. A cubic foot is 12 by 12 by 12, so it holds $12^3 = 1{,}728$ cubic inches. For areas, square the length factor. For volumes, cube it.`,
      },
      {
        kind: 'figure',
        figure: { kind: 'table', head: ['', 'length', 'area', 'volume'], rows: [['1 ft', '12 in', '144 in²', '1,728 in³'], ['1 in', '2.54 cm', '6.45 cm²', '16.39 cm³']] },
        caption: m`Fig. 1 · The power on the unit is the power on the factor`,
      },
      {
        kind: 'math',
        tex: m`5\,\text{ft}^2 \times \left(\frac{12\,\text{in}}{1\,\text{ft}}\right)^2 = 5 \times 144 = 720\,\text{in}^2`,
      },
      {
        kind: 'note',
        label: 'Watch for',
        text: m`The little 2 or 3 on the unit (in², cm³) is your signal. Put the same power on the factor, then multiply it out before you use it.`,
      },
    ],
  },
];
