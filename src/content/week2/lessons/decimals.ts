/* Pl. 12 · Fractions and decimals.
 * Worked example: 7/16 in = 0.4375 in. Try-it: w2.dec.convert seed 0. */
import type { Lesson } from '../../../types';
import { lessonMeta, m, SRC } from './shared';

export const LESSON_DECIMALS: Lesson = {
  ...lessonMeta('w2.decimals'),
  goal: m`You can turn an inch fraction into a decimal, like a drill chart does, and work out the smallest and largest sizes a tolerance like $\pm 0.005$ in allows.`,
  picture: {
    figure: { kind: 'number-line', min: 0, max: 1, step: 0.125, den: 8, marks: [{ at: 0.25, label: '0.25' }, { at: 0.5, label: '0.5' }, { at: 0.75, label: '0.75' }] },
    caption: m`Fig. 1 · An inch in eighths, with the quarter marks as decimals`,
  },
  why: [
    {
      kind: 'p',
      text: m`A fraction is a division: $\frac{1}{4}$ means $1 \div 4$, which is 0.25. A decimal is just a fraction whose bottom is 10, 100, 1,000 and so on, written by place: 0.25 is 25 hundredths. To switch, you either divide or find a matching power of ten.`,
    },
    {
      kind: 'p',
      text: m`Inch fractions have a shortcut, because each piece is half the one before. Start from $\frac{1}{2} = 0.5$ and keep halving. Then multiply by the top: $\frac{5}{8} = 5 \times 0.125 = 0.625$.`,
    },
    {
      kind: 'math',
      tex: m`\frac{1}{2} = 0.5 \quad \frac{1}{4} = 0.25 \quad \frac{1}{8} = 0.125`,
    },
    {
      kind: 'p',
      text: m`Going back is reading place value: 0.625 is 625 thousandths, $\frac{625}{1{,}000}$, which simplifies to $\frac{5}{8}$. And to add or subtract decimals, **line up the points**, or count both in the smallest place: $0.500 - 0.002$ is 500 thousandths minus 2 thousandths, so 0.498.`,
    },
    {
      kind: 'note',
      label: 'Place check',
      text: m`An inch fraction is less than 1, so its decimal is 0 point something, and it sits where the fraction sits: $\frac{5}{8}$ is just past half, so its decimal is just past 0.5. If you get 6.25 or 0.0625, the point has slipped.`,
    },
  ],
  worked: {
    prompt: m`Your drill chart lists the $\frac{7}{16}$ in bit as a decimal. What is it?`,
    figure: { kind: 'fraction-bars', rows: [{ parts: 16, take: 7, label: '7/16' }] },
    steps: [
      {
        text: m`Find one sixteenth by halving down from a half.`,
        math: m`\frac{1}{8} = 0.125 \to \frac{1}{16} = 0.0625`,
        why: m`Each halving splits the pieces in two: 0.5, 0.25, 0.125, 0.0625. A sixteenth is half of an eighth.`,
      },
      {
        text: m`$\frac{7}{16}$ is 7 of those, so multiply.`,
        math: m`7 \times 0.0625 = 0.4375`,
        why: m`The top counts the pieces. $7 \times 625 = 4{,}375$, and the answer keeps four decimal places, like 0.0625.`,
      },
      {
        text: 'Check by dividing directly.',
        math: m`7 \div 16 = 0.4375`,
        why: m`A fraction is a division, so long division gives the same digits. The halving route is just faster for inch fractions.`,
      },
    ],
    check: m`Sense check: $\frac{7}{16}$ is just under half ($\frac{8}{16}$), and 0.4375 is just under 0.5. The bit is 0.4375 in.`,
  },
  tryIt: { templateId: 'w2.dec.convert', seed: 0 },
  engineersCorner: {
    title: 'Reading the tolerance block',
    body: [
      {
        kind: 'p',
        text: m`Machine drawings in the US usually give sizes in decimal inches, and the corner of the sheet holds a tolerance block. A common one reads like this: two-place decimals $\pm 0.01$, three-place decimals $\pm 0.005$, fractions $\pm \frac{1}{64}$. The number of places is a promise. 0.5 and 0.500 are the same number, but on a drawing 0.500 means “hold this within five thousandths”.`,
      },
      {
        kind: 'p',
        text: m`Say a shaft is drawn as 0.625 with that block. Counting in thousandths, 625 minus 5 is 620 and 625 plus 5 is 630, so any shaft from 0.620 in to 0.630 in passes. Digital calipers read to 0.001 in, so you can check that on the bench.`,
      },
      {
        kind: 'p',
        text: m`Fractions get the loosest tolerance in the block. $\frac{1}{64}$ in is about 0.016 in, more than three times $\pm 0.005$. A designer who writes $\frac{3}{4}$ means “close enough”, and one who writes 0.750 means “measure it”.`,
      },
      {
        kind: 'p',
        text: m`Drill charts sit between the two worlds. They list fractional, number and letter drills side by side with decimals so you can pick the bit closest to the size you need. To tap a $\frac{1}{4}$-20 thread, charts call for a #7 drill, 0.201 in. If you only have fractional bits, $\frac{13}{64}$ in is 0.2031 in, just 0.002 in bigger, and machinists often use it instead.`,
      },
      {
        kind: 'p',
        text: m`On the ALEKS test and in ENGR 1181 you'll switch between fractions and decimals constantly. The halving trick and lining up the points cover most of it.`,
      },
    ],
  },
  sources: [SRC.decimalsFractions, SRC.decimals],
};
