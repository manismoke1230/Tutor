/* Pl. 08 · Adding and subtracting fractions.
 * Worked example: a 3/16 in washer on a 1/2 in spacer. Try-it: w2.add.stack seed 0. */
import type { Lesson } from '../../../types';
import { lessonMeta, m, SRC } from './shared';

export const LESSON_ADD: Lesson = {
  ...lessonMeta('w2.add-fractions'),
  goal: m`You can add and subtract fractions with different bottoms, like stacking spacers, by renaming them into the same size pieces and then counting.`,
  picture: {
    figure: { kind: 'fraction-bars', rows: [{ parts: 2, take: 1, label: '1/2' }, { parts: 3, take: 1, label: '1/3' }, { parts: 6, take: 5, label: '5/6' }] },
    caption: m`Fig. 1 · A half and a third make five sixths: both cut into sixths first`,
  },
  why: [
    {
      kind: 'p',
      text: m`You can only add things that are counted in the same unit: 3 bolts plus 2 bolts is 5 bolts, but 1 quarter plus 3 eighths isn't 4 of anything. So the first move is always the one from Pl. 07: **rename both fractions into the same size pieces**. Then add the tops, because that's the count, and **keep the bottom**, because putting pieces together doesn't change their size.`,
    },
    {
      kind: 'math',
      tex: m`\frac{1}{2} + \frac{1}{3} = \frac{3}{6} + \frac{2}{6} = \frac{5}{6}`,
    },
    {
      kind: 'note',
      label: 'Watch for',
      text: m`Adding straight across, tops plus tops and bottoms plus bottoms. Try it on two halves: $\frac{1}{2} + \frac{1}{2}$ would be $\frac{2}{4}$, a half again. Two half-inch spacers make an inch, so straight across can't be right.`,
    },
    {
      kind: 'p',
      text: m`Subtracting works the same way: rename into the same size pieces, take away tops, keep the bottom. Finish by simplifying, since the answer might count more pieces than it needs to: $\frac{6}{8}$ is $\frac{3}{4}$.`,
    },
    {
      kind: 'figure',
      figure: { kind: 'fraction-bars', rows: [{ parts: 4, take: 3, label: '3/4' }, { parts: 8, take: 6, label: '6/8' }, { parts: 8, take: 1, label: '1/8' }] },
      caption: m`Fig. 2 · Taking $\frac{1}{8}$ from $\frac{3}{4}$: count the $\frac{3}{4}$ in eighths first`,
    },
  ],
  worked: {
    prompt: m`You stack a $\frac{3}{16}$ in washer on a $\frac{1}{2}$ in spacer. How tall is the stack?`,
    figure: { kind: 'fraction-bars', rows: [{ parts: 16, take: 3, label: '3/16' }, { parts: 2, take: 1, label: '1/2' }] },
    steps: [
      {
        text: m`Pick the piece size: 16 is a multiple of 2, so count in sixteenths.`,
        math: m`2 \times 8 = 16`,
        why: m`Sixteenths fit both parts exactly. The smallest bottom both numbers go into keeps the numbers small, and with inch sizes that's usually the bigger bottom.`,
      },
      {
        text: m`Rename $\frac{1}{2}$ in sixteenths: multiply the top and the bottom by 8.`,
        math: m`\frac{1}{2} = \frac{8}{16}`,
        why: m`Cutting each half into 8 pieces makes 8 times as many pieces, each 8 times smaller: the same half inch.`,
      },
      {
        text: 'Add the tops and keep the bottom.',
        math: m`\frac{3}{16} + \frac{8}{16} = \frac{11}{16}`,
        why: 'Both parts are now counted in sixteenths, so you just count: 3 sixteenths and 8 sixteenths are 11 sixteenths. The pieces are still sixteenths, so the bottom stays 16.',
      },
      {
        text: m`Check if it simplifies. 11 and 16 share no factor, so the stack is $\frac{11}{16}$ in.`,
        math: m`\frac{11}{16} \text{ in}`,
        why: 'Simplifying means dividing the top and bottom by a common factor. 11 is prime and doesn\'t go into 16, so this is already in lowest terms.',
      },
    ],
    check: m`Sense check: the stack is taller than the $\frac{1}{2}$ in spacer alone ($\frac{8}{16}$) and shorter than $\frac{3}{4}$ in ($\frac{12}{16}$). Straight across would give $\frac{4}{18}$, less than the spacer alone, which is impossible.`,
  },
  tryIt: { templateId: 'w2.add.stack', seed: 0 },
  engineersCorner: {
    title: 'Stack-ups: choosing the right bolt',
    body: [
      {
        kind: 'p',
        text: m`Engineers add fractions every time they pick a bolt. Say you're bolting a $\frac{1}{2}$ in aluminum plate to a $\frac{1}{4}$ in bracket with a $\frac{1}{4}$-20 bolt. Under the nut goes a flat washer about $\frac{1}{16}$ in thick, and a standard $\frac{1}{4}$-20 hex nut is $\frac{7}{32}$ in thick. The bolt has to reach all the way through. This is called a stack-up.`,
      },
      {
        kind: 'p',
        text: m`Count everything in thirty-seconds: the plate is 16, the bracket 8, the washer 2 and the nut 7.`,
      },
      {
        kind: 'math',
        tex: m`\frac{16 + 8 + 2 + 7}{32} = \frac{33}{32} \text{ in}`,
      },
      {
        kind: 'p',
        text: m`That's just over an inch. A common shop rule is to leave at least two threads showing past the nut, and a 20-thread bolt has $\frac{1}{20}$ in per thread, so add about $\frac{1}{10}$ in. Bolts this size are sold in quarter-inch steps of length, so you'd buy a $1\frac{1}{4}$ in bolt. A 1 in bolt would leave the nut hanging off the end.`,
      },
      {
        kind: 'p',
        text: m`Stack-ups matter for more than bolts. Every part is made a little off its drawing size, within a tolerance. Stack four spacers that can each be $\frac{1}{64}$ in too thick, and the stack can be $\frac{4}{64} = \frac{1}{16}$ in too tall in the worst case. In a kart's rear axle, that's the difference between a sprocket that lines up with the engine's clutch and a chain that rubs and wears.`,
      },
      {
        kind: 'p',
        text: m`When you study mechanical design at Ohio State, tolerance stack-up gets its own chapter, with fancier statistics. But underneath, it's this lesson: rename everything into the same pieces, then add.`,
      },
    ],
  },
  sources: [SRC.commonDenominators, SRC.differentDenominators],
};
