/* Pl. 11 · Dividing fractions.
 * Worked example: how many 3/8 in washers make a 3 in stack. Try-it: w2.div.fit seed 0. */
import type { Lesson } from '../../../types';
import { lessonMeta, m, SRC } from './shared';

export const LESSON_DIVIDE: Lesson = {
  ...lessonMeta('w2.divide-fractions'),
  goal: m`You can divide by a fraction, like working out how many $\frac{3}{8}$ in washers make a 3 in stack, and you know why flipping and multiplying works.`,
  picture: {
    figure: {
      kind: 'number-line', min: 0, max: 1, step: 0.25, den: 4,
      jumps: [{ from: 0, to: 0.25, label: '1/4' }, { from: 0.25, to: 0.5, label: '1/4' }, { from: 0.5, to: 0.75, label: '1/4' }, { from: 0.75, to: 1, label: '1/4' }],
    },
    caption: m`Fig. 1 · $1 \div \frac{1}{4} = 4$: four quarter-inch steps fit in an inch`,
  },
  why: [
    {
      kind: 'p',
      text: m`Division asks **how many of these fit in that**. $6 \div 2 = 3$ because three 2s fit in 6. Fractions work the same way: $2 \div \frac{1}{4}$ asks how many quarter inches fit in 2 inches. Each inch holds 4 of them, so 2 inches hold $2 \times 4 = 8$. Dividing by $\frac{1}{4}$ gave the same answer as multiplying by 4.`,
    },
    {
      kind: 'p',
      text: m`Now try pieces $\frac{3}{8}$ in long. An inch is 8 eighths, and each piece uses 3 of them, so $\frac{8}{3}$ pieces fit in one inch (two whole ones and part of a third). That number, $\frac{8}{3}$, is $\frac{3}{8}$ flipped. **The flip counts how many pieces fit in one whole.** Multiply it by the number of wholes and you have your answer.`,
    },
    {
      kind: 'math',
      tex: m`\text{amount} \div \frac{3}{8} = \text{amount} \times \frac{8}{3}`,
    },
    {
      kind: 'note',
      label: 'Sense check',
      text: m`Dividing by a fraction less than 1 gives a bigger number than you started with, because lots of small pieces fit. If your answer shrank, you multiplied without flipping.`,
    },
    {
      kind: 'p',
      text: m`A fraction divided by a fraction works the same way: keep the first, flip only the one you divide by, then multiply. $\frac{3}{4} \div \frac{1}{8} = \frac{3}{4} \times 8 = 6$, and you can check it by renaming: $\frac{3}{4}$ is $\frac{6}{8}$, which is exactly six eighths.`,
    },
  ],
  worked: {
    prompt: m`How many $\frac{3}{8}$ in washers do you need to make a 3 in stack?`,
    figure: { kind: 'number-line', min: 0, max: 3, step: 0.125, den: 8, jumps: [{ from: 0, to: 0.375, label: '3/8' }, { from: 0.375, to: 0.75, label: '3/8' }, { from: 0.75, to: 1.125, label: '3/8' }] },
    steps: [
      {
        text: m`“How many $\frac{3}{8}$s fit in 3” is a division.`,
        math: m`3 \div \frac{3}{8}`,
        why: 'You are counting how many washers fit in the height, the same question as “how many 2s fit in 6”.',
      },
      {
        text: m`Find how many washers fit in one inch: flip $\frac{3}{8}$.`,
        math: m`1 \div \frac{3}{8} = \frac{8}{3}`,
        why: m`One inch is 8 eighths and each washer uses 3 of them, so $\frac{8}{3}$ washers fit per inch: $2\frac{2}{3}$, two whole ones and part of a third.`,
      },
      {
        text: 'Three inches hold three times as many.',
        math: m`3 \times \frac{8}{3} = \frac{24}{3} = 8`,
        why: m`Multiply by the number of inches. The 3s cancel, so the stack takes exactly 8 washers.`,
      },
    ],
    check: m`Sense check: multiply back. $8 \times \frac{3}{8} = \frac{24}{8} = 3$ in, the height you wanted. And 8 is more than 3, as it should be when the pieces are shorter than an inch.`,
  },
  tryIt: { templateId: 'w2.div.fit', seed: 0 },
  engineersCorner: {
    title: 'Threads, chains and dividing by a fraction',
    body: [
      {
        kind: 'p',
        text: m`A $\frac{3}{8}$-16 bolt has 16 threads per inch, so each full turn moves it $\frac{1}{16}$ in. How many turns to drive it $\frac{3}{4}$ in into a tapped hole? That's $\frac{3}{4} \div \frac{1}{16} = \frac{3}{4} \times 16 = 12$ turns. Count the turns as you tighten and you know how deep the bolt went without looking.`,
      },
      {
        kind: 'p',
        text: m`Fine threads use the same math with a smaller step. A $\frac{1}{4}$-28 bolt moves only $\frac{1}{28}$ in per turn, so it takes more turns to go the same distance. That's why fine threads show up where adjustment has to be precise, like an adjusting screw.`,
      },
      {
        kind: 'p',
        text: m`A micrometer is this idea built into a tool. Its spindle is a screw with 40 threads per inch, so one turn moves it $\frac{1}{40}$ in, which is 0.025 in. The thimble is marked with 25 lines, so each line is $\frac{1}{25}$ of a turn: $\frac{1}{40} \times \frac{1}{25} = \frac{1}{1{,}000}$ in. That's how a hand tool reads to a thousandth of an inch.`,
      },
      {
        kind: 'p',
        text: m`Roller chain is named the same way. The first digit of the chain number is the pitch in eighths of an inch: #25 chain has a $\frac{2}{8} = \frac{1}{4}$ in pitch, #35 has $\frac{3}{8}$ in, and #40 has $\frac{4}{8} = \frac{1}{2}$ in. To find how many links a chain needs, divide its length by the pitch, which is exactly what FRC teams and kart builders do when they size a chain.`,
      },
      {
        kind: 'p',
        text: m`One catch when you cut stock into pieces: every saw cut removes a sliver of metal, about $\frac{1}{8}$ in for a typical blade. Real cut lists add that kerf to each piece before dividing, so the count comes out a bit lower than the clean division says.`,
      },
    ],
  },
  sources: [SRC.multiplyDivide, SRC.mixedMultiply],
};
