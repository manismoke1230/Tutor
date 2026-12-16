/* Pl. 10 · Multiplying fractions and mixed numbers.
 * Worked example: 2/3 of a 3/4 tank. Try-it: w2.mul.of seed 0. */
import type { Lesson } from '../../../types';
import { lessonMeta, m, SRC } from './shared';

export const LESSON_MULTIPLY: Lesson = {
  ...lessonMeta('w2.multiply-fractions'),
  goal: m`You can take a fraction of a fraction, like $\frac{2}{3}$ of a $\frac{3}{4}$ tank, by multiplying tops and bottoms, and multiply mixed numbers by making them improper first.`,
  picture: {
    figure: { kind: 'fraction-bars', rows: [{ parts: 3, take: 1, label: '1/3' }, { parts: 6, take: 1, label: '1/2 of 1/3' }] },
    caption: m`Fig. 1 · Half of a third: cut each third in half and the whole has 6 pieces`,
  },
  why: [
    {
      kind: 'p',
      text: m`From Pl. 04, “of” means multiply. Now the amount you take a part of is itself a fraction. Take $\frac{1}{2}$ of $\frac{1}{3}$: cut the third in half. Every third gets cut the same way, so the whole now has $2 \times 3 = 6$ pieces, and you have one of them, $\frac{1}{6}$. The **bottoms multiply** because cutting pieces into pieces makes smaller pieces. The **tops multiply** because you take some of some.`,
    },
    {
      kind: 'math',
      tex: m`\frac{2}{3} \times \frac{4}{5} = \frac{2 \times 4}{3 \times 5} = \frac{8}{15}`,
    },
    {
      kind: 'note',
      label: 'No common bottom',
      text: m`Adding needs same-size pieces. Multiplying doesn't: you're taking part of a part, not putting parts together. And a part of a part is smaller than both, so the answer should be smaller than each fraction (when both are less than 1).`,
    },
    {
      kind: 'p',
      text: m`**Mixed numbers:** change them into improper fractions first. $1\frac{1}{2} \times 2\frac{1}{2}$ is not $1 \times 2$ plus $\frac{1}{2} \times \frac{1}{2}$: that misses the cross pieces, $1 \times \frac{1}{2}$ and $\frac{1}{2} \times 2$. Picture a rectangle $1\frac{1}{2}$ by $2\frac{1}{2}$: its area has four parts, not two.`,
    },
    {
      kind: 'math',
      tex: m`1\frac{1}{2} \times 2\frac{1}{2} = \frac{3}{2} \times \frac{5}{2} = \frac{15}{4} = 3\frac{3}{4}`,
    },
  ],
  worked: {
    prompt: m`Your kart's tank is $\frac{3}{4}$ full. A practice session burns $\frac{2}{3}$ of the fuel in it. What fraction of a full tank does it burn?`,
    figure: { kind: 'fraction-bars', rows: [{ parts: 4, take: 3, label: 'tank' }] },
    steps: [
      {
        text: m`“$\frac{2}{3}$ of the fuel” means multiply.`,
        math: m`\frac{2}{3} \times \frac{3}{4}`,
        why: m`You're taking a share of what's in the tank, not of a full tank. “Of” turns that into multiplication, the same as Pl. 04.`,
      },
      {
        text: 'Multiply the tops and multiply the bottoms.',
        math: m`\frac{2 \times 3}{3 \times 4} = \frac{6}{12}`,
        why: 'Cutting each quarter into thirds makes 3 × 4 = 12 pieces in a full tank: the bottoms multiply. The fuel fills 3 quarters, which is 9 of those pieces, and you take 2 out of every 3 of them, 2 × 3 = 6 pieces: the tops multiply.',
      },
      {
        text: 'Simplify.',
        math: m`\frac{6}{12} = \frac{1}{2}`,
        why: m`6 and 12 share a factor of 6. You could also cancel before multiplying: the 3 on top and the 3 below divide out, leaving $\frac{2}{4}$.`,
      },
      {
        text: m`The session burns $\frac{1}{2}$ of a full tank.`,
        math: m`\frac{1}{2} \text{ of a tank}`,
        why: m`The answer is a share of a full tank, because the $\frac{3}{4}$ was already measured against a full tank.`,
      },
    ],
    check: m`Sense check: $\frac{2}{3}$ of something should be less than all of it. Half a tank is less than the $\frac{3}{4}$ that was there, and you'd have $\frac{1}{4}$ of a tank left.`,
  },
  tryIt: { templateId: 'w2.mul.of', seed: 0 },
  engineersCorner: {
    title: 'Half the size, an eighth the weight',
    body: [
      {
        kind: 'p',
        text: m`Print a bracket at $\frac{1}{2}$ scale and you might expect it to use half the plastic. It uses about an eighth. Scaling multiplies every length by $\frac{1}{2}$: the length, the width and the height. Volume is length times width times height, so the fraction gets multiplied in three times.`,
      },
      {
        kind: 'math',
        tex: m`\frac{1}{2} \times \frac{1}{2} \times \frac{1}{2} = \frac{1}{8}`,
      },
      {
        kind: 'p',
        text: m`Surface area only uses two lengths, so it shrinks to $\frac{1}{4}$. A real slicer adds walls and infill, so the filament use won't be exactly $\frac{1}{8}$, but it will be close for a solid part, and nowhere near $\frac{1}{2}$.`,
      },
      {
        kind: 'p',
        text: m`This is called the square-cube law, and Galileo wrote about it almost 400 years ago. It explains why a toy car can survive a fall off the table that would wreck the real one. Shrink a car to $\frac{1}{24}$ scale and its weight drops by a factor of $24 \times 24 \times 24 = 13{,}824$, but the strength of its parts, which depends on the area of their cross sections, only drops by $24 \times 24 = 576$. The model is far stronger for its weight.`,
      },
      {
        kind: 'p',
        text: m`It works the other way too. Scale a robot arm up by $1\frac{1}{2}$ and its weight grows by $\frac{3}{2} \times \frac{3}{2} \times \frac{3}{2} = \frac{27}{8}$, almost $3\frac{1}{2}$ times, while the motor torque it needs grows even faster, because the weight also sits farther out. That's why big machines aren't just small machines made bigger: engineers redo the math at the new size.`,
      },
    ],
  },
  sources: [SRC.multiplyDivide, SRC.mixedMultiply],
};
