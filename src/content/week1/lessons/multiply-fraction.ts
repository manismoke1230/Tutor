/* Pl. 04 · Multiplying by a fraction.
 * Worked example (SPEC §4): 300 × 1/3 = 100.
 * The try-it (w1.mult.rpm, seed 0) belongs to the generator: never restate its numbers here. */
import type { Lesson } from '../../../types';
import { lessonMeta, m, SRC } from './shared';

export const LESSON_MULTIPLY_FRACTION: Lesson = {
  ...lessonMeta('w1.multiply-fraction'),
  goal: "You can take a fraction of any amount, like a third of a motor's speed, by dividing by the bottom number and multiplying by the top.",
  picture: {
    figure: { kind: 'split-bar', total: 120, parts: 4, take: 3, unit: 'RPM' },
    caption: 'Fig. 1 · 120 RPM in 4 equal parts · 3 marked',
  },
  why: [
    {
      kind: 'p',
      text: m`Multiplying by a fraction means taking that fraction of an amount, and the word “of” is your signal to multiply. The **bottom** number says how many equal parts to cut the amount into. The **top** number says how many of those parts to keep. In Fig. 1, $\frac{3}{4}$ of 120 RPM means: cut 120 into 4 parts of 30, then keep 3 of them.`,
    },
    {
      kind: 'math',
      tex: m`120 \times \frac{3}{4} = (120 \div 4) \times 3 = 90`,
    },
    {
      kind: 'note',
      label: 'Why it gets smaller',
      text: 'Multiplying by a whole number makes things bigger, so this can feel backward. But a fraction less than 1 is less than one whole, so you keep less than you started with. If your answer comes out bigger than the amount, you multiplied by the bottom number instead of dividing by it.',
    },
    {
      kind: 'p',
      text: m`The order doesn't matter: $120 \times 3 \div 4$ also gives 90. Dividing first just keeps the numbers small. And it works on anything you can count or measure. A 12T gear that makes $\frac{2}{3}$ of a turn moves $\frac{2}{3}$ of its teeth: $(12 \div 3) \times 2 = 8$ teeth.`,
    },
    {
      kind: 'figure',
      figure: { kind: 'split-bar', total: 12, parts: 3, take: 2, unit: 'teeth' },
      caption: m`Fig. 2 · $\frac{2}{3}$ of 12 teeth: 3 groups of 4, keep 2`,
    },
  ],
  worked: {
    prompt: m`A wheel turns $\frac{1}{3}$ as fast as its motor, and the motor spins at 300 RPM. How fast does the wheel spin?`,
    figure: { kind: 'split-bar', total: 300, parts: 3, take: 1, unit: 'RPM' },
    steps: [
      {
        text: m`Turn the words into math. “$\frac{1}{3}$ as fast as 300 RPM” means $\frac{1}{3}$ of 300.`,
        math: m`300 \times \frac{1}{3}`,
        why: m`“As fast as” and “of” both mean multiply: you're taking a fraction of the motor's speed.`,
      },
      {
        text: 'Divide by the bottom number: cut 300 into 3 equal parts.',
        math: m`300 \div 3 = 100`,
        why: 'A third is one of three equal parts. Dividing by the bottom number gives the size of one part.',
      },
      {
        text: 'Multiply by the top number: keep 1 part.',
        math: m`100 \times 1 = 100`,
        why: m`The top number counts the parts you keep. Here it's 1, so one part is the answer. With $\frac{2}{3}$ you would keep two parts.`,
      },
      {
        text: 'Put the units back: the wheel spins at 100 RPM.',
        math: m`300 \times \frac{1}{3} = 100 \text{ RPM}`,
        why: 'The fraction has no units of its own. It only scales the speed, so RPM in means RPM out.',
      },
    ],
    check: 'Taking part of something should leave less than the whole: 100 RPM is less than 300 RPM, so this makes sense.',
  },
  tryIt: { templateId: 'w1.mult.rpm', seed: 0 },
  engineersCorner: {
    title: 'From engine RPM to wheel RPM',
    body: [
      {
        kind: 'p',
        text: 'A car engine likes to spin fast: a few thousand RPM when you accelerate. The wheels need to turn much slower. Between them sit gear stages, and each stage multiplies the speed by a fraction.',
      },
      {
        kind: 'p',
        text: m`Here's an example with round numbers. Say first gear in the transmission is 3:1, so the transmission's output turns $\frac{1}{3}$ as fast as the engine. The final drive in the axle is 4:1, so the wheels turn $\frac{1}{4}$ as fast as the driveshaft. With the engine at 3,000 RPM:`,
      },
      {
        kind: 'math',
        tex: m`3{,}000 \times \frac{1}{3} \times \frac{1}{4} = 250`,
      },
      {
        kind: 'p',
        text: "The wheels turn at 250 RPM. A typical car tire rolls about 6.5 feet per turn, so that's roughly 18 mph: about right for first gear.",
      },
      {
        kind: 'p',
        text: m`Now shift into a gear that's 1:1. The transmission passes the engine's speed straight through, so at the same 3,000 RPM the wheels turn $3{,}000 \times \frac{1}{4} = 750$ RPM, about 55 mph. Same engine speed, three times the road speed. Shifting swaps one fraction for another.`,
      },
      {
        kind: 'p',
        text: m`Many cars also have an overdrive top gear with a ratio below 1, like 0.75:1. That stage multiplies by a fraction bigger than 1, $\frac{4}{3}$, so the driveshaft spins faster than the engine. The engine can loaf along at highway speed, which saves fuel.`,
      },
      {
        kind: 'p',
        text: m`The same move explains a classic surprise with bigger tires. A speedometer actually measures how fast the wheels or the driveshaft turn, and it assumes each wheel turn covers the distance of the original tire. Fit tires that are $\frac{1}{20}$ bigger around and every turn covers $\frac{21}{20}$ as much road. When the speedometer says 60 mph, you're doing $60 \times \frac{21}{20} = 63$ mph.`,
      },
      {
        kind: 'p',
        text: 'Real transmissions use less tidy ratios, usually with decimals, but the math never changes: one multiplication per stage. Engineers chain the stages exactly like this to check that a car can pull up a steep hill in first gear and still cruise quietly in top gear.',
      },
    ],
  },
  sources: [SRC.multiplyFractions],
};
