/* Notebook entries for the mistake tags Week 2 introduces (docs/COURSE.md): across-add,
 * mixed-number, no-flip-divide, decimal-place. Examples never reuse a try-it's numbers. */
import type { MistakeInfo } from '../../types';

const m = String.raw;

export const WEEK2_MISTAKES: MistakeInfo[] = [
  {
    tag: 'across-add',
    name: 'Added straight across',
    oneLiner: 'Added the tops and the bottoms, like 1/2 + 1/4 = 2/6, instead of making the pieces the same size first.',
    fix: [
      {
        kind: 'p',
        text: m`The bottom number names the size of the pieces: halves, quarters, eighths. Putting two parts together never changes the size of the pieces, so the bottom can't change by adding. Only the count on top goes up, and only once both fractions count the same size pieces.`,
      },
      {
        kind: 'figure',
        figure: { kind: 'fraction-bars', rows: [{ parts: 2, take: 1, label: '1/2' }, { parts: 4, take: 1, label: '1/4' }, { parts: 4, take: 3, label: 'together' }] },
        caption: m`Fig. 1 · $\frac{1}{2}$ and $\frac{1}{4}$ put together fill $\frac{3}{4}$ of the bar`,
      },
      {
        kind: 'math',
        tex: m`\frac{1}{2} + \frac{1}{4} = \frac{2}{4} + \frac{1}{4} = \frac{3}{4}`,
      },
      {
        kind: 'note',
        label: 'Quick check',
        text: m`A sum has to be bigger than each part. Straight across, $\frac{1}{2} + \frac{1}{4}$ gives $\frac{2}{6}$, which is only a third: less than the half you started with. That can't be right.`,
      },
    ],
  },
  {
    tag: 'mixed-number',
    name: 'Lost track of the whole part',
    oneLiner: 'Dropped or mishandled the whole inches of a mixed number: a missed carry or borrow, or wholes and fractions multiplied separately.',
    fix: [
      {
        kind: 'p',
        text: m`A mixed number is whole inches plus a fraction: $2\frac{3}{4} = 2 + \frac{3}{4}$. Keep both parts in play. When the fractions add up to a whole or more, carry that inch into the whole number. When the top fraction is too small to subtract from, borrow one whole inch as pieces: $\frac{4}{4}$, $\frac{8}{8}$ or $\frac{16}{16}$, never 10.`,
      },
      {
        kind: 'figure',
        figure: { kind: 'number-line', min: 0, max: 4, step: 0.25, den: 4, marks: [{ at: 3.25, label: '3 1/4' }], jumps: [{ from: 0, to: 2, label: '2' }, { from: 2, to: 3.25, label: '5/4' }] },
        caption: m`Fig. 1 · $3\frac{1}{4}$ is also 2 whole inches and $\frac{5}{4}$: one inch borrowed as four quarters`,
      },
      {
        kind: 'math',
        tex: m`3\frac{1}{4} - 1\frac{3}{4} = 2\frac{5}{4} - 1\frac{3}{4} = 1\frac{2}{4} = 1\frac{1}{2}`,
      },
      {
        kind: 'note',
        label: 'Multiplying',
        text: m`Change mixed numbers to improper fractions before you multiply: $1\frac{1}{2} \times 2\frac{1}{2}$ is $\frac{3}{2} \times \frac{5}{2} = \frac{15}{4}$. Multiplying the wholes and the fractions separately gives $2\frac{1}{4}$, which misses the cross pieces.`,
      },
    ],
  },
  {
    tag: 'no-flip-divide',
    name: 'Divided without flipping',
    oneLiner: 'Multiplied by the fraction you were dividing by instead of its flip, or flipped the wrong fraction.',
    fix: [
      {
        kind: 'p',
        text: m`Dividing asks how many of something fit. How many $\frac{1}{4}$ in spacers stack up to 2 in? Each inch holds 4 of them, so 2 in holds $2 \times 4 = 8$. Multiplying by 4, the flip of $\frac{1}{4}$, does the same job as dividing by $\frac{1}{4}$.`,
      },
      {
        kind: 'figure',
        figure: {
          kind: 'number-line', min: 0, max: 2, step: 0.25, den: 4,
          jumps: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ from: i / 4, to: (i + 1) / 4, label: '1/4' })),
        },
        caption: m`Fig. 1 · Eight quarter-inch steps fit in 2 in`,
      },
      {
        kind: 'math',
        tex: m`2 \div \frac{1}{4} = 2 \times \frac{4}{1} = 8`,
      },
      {
        kind: 'note',
        label: 'Quick check',
        text: m`Dividing by a fraction less than 1 gives more than you started with, because lots of small pieces fit. If your answer came out smaller, flip the second fraction (only the second one) and multiply.`,
      },
    ],
  },
  {
    tag: 'decimal-place',
    name: 'Decimal point in the wrong place',
    oneLiner: 'Put the decimal point a place or more off, like 6.25 or 0.0625 for 0.625, or wrote 5/8 as 5.8.',
    fix: [
      {
        kind: 'p',
        text: m`Each place after the point is ten times smaller than the one before: tenths, hundredths, thousandths. A fraction of an inch is less than 1, so its decimal is 0 point something. $\frac{5}{8}$ in is a bit more than half an inch, so 0.625 makes sense. 6.25 would be over six inches, and 0.0625 is only a sixteenth.`,
      },
      {
        kind: 'figure',
        figure: { kind: 'number-line', min: 0, max: 1, step: 0.125, den: 8, marks: [{ at: 0.5, label: '1/2 = 0.5' }, { at: 0.625, label: '5/8 = 0.625' }] },
        caption: m`Fig. 1 · $\frac{5}{8}$ sits just past $\frac{1}{2}$, so its decimal sits just past 0.5`,
      },
      {
        kind: 'note',
        label: 'The bar means divide',
        text: m`$\frac{5}{8}$ means $5 \div 8$. It isn't the digits 5 and 8 with a point between them, so it can't be 5.8.`,
      },
      {
        kind: 'note',
        label: 'Line up the points',
        text: m`To add or subtract decimals, line up the points, or count both in the smallest place: $0.500 - 0.002$ is 500 thousandths minus 2 thousandths, which is 498 thousandths, or 0.498.`,
      },
    ],
  },
];
