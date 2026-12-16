/* Pl. 15 · Scale models and drawings.
 * Worked example: a 1:18 pickup model, 12.5 in long. Try-it: w3.scale.model seed 0 (never restated here). */
import type { Lesson } from '../../../types';
import { lessonMeta, m, SRC } from './shared';

export const LESSON_SCALE: Lesson = {
  ...lessonMeta('w3.scale'),
  goal: m`You can go between a model or a drawing and the real thing, because a scale is one ratio that every length shares.`,
  picture: {
    figure: { kind: 'ratio-bars', a: 1, b: 18, labelA: 'model: 1', labelB: 'real car: 18' },
    caption: m`Fig. 1 · A 1:18 scale: every length on the real car is 18 times the model's`,
  },
  why: [
    {
      kind: 'p',
      text: m`A scale like 1:18 is a ratio, model to real. It says every length on the model, the wheelbase, a tire, a mirror, is $\frac{1}{18}$ of the real length. So going from model to real you multiply by 18, and going from real to model you divide by 18.`,
    },
    {
      kind: 'math',
      tex: m`\text{real} = \text{model} \times 18`,
    },
    {
      kind: 'p',
      text: m`Drawings often write the scale with units, like $\frac{1}{4}$ in = 1 ft. That's a unit rate in disguise: 4 quarter inches make an inch, so 1 in of drawing stands for 4 ft. Find what 1 inch is worth, then multiply, the same way as Pl. 13.`,
    },
    {
      kind: 'figure',
      figure: { kind: 'table', head: ['drawing', 'real'], rows: [['1/4 in', '1 ft'], ['1 in', '4 ft'], ['3 in', '12 ft']], highlight: 1 },
      caption: m`Fig. 2 · A $\frac{1}{4}$ in = 1 ft scale, turned into a rate for 1 inch`,
    },
    {
      kind: 'note',
      label: 'Bigger or smaller?',
      text: m`Before any arithmetic, ask which one is bigger. The real thing always is. If your real length came out smaller than the model, you divided when you should have multiplied.`,
    },
  ],
  worked: {
    prompt: m`A 1:18 model of a pickup is 12.5 in long. How long is the real truck, in inches?`,
    figure: { kind: 'table', head: ['', 'model', 'real truck'], rows: [['scale', '1', '18'], ['length', '12.5 in', '?']] },
    steps: [
      {
        text: m`Read the scale: 1 in on the model stands for 18 in on the truck.`,
        math: m`\text{model} : \text{real} = 1 : 18`,
        why: m`A scale is a ratio, model first. Every length on the model shares it, so one number does all the work.`,
      },
      {
        text: m`Decide the direction. The real truck is bigger, so multiply by 18.`,
        why: m`Going from a small thing to a big thing makes the number grow. Dividing would give a truck smaller than the toy.`,
      },
      {
        text: m`Multiply.`,
        math: m`12.5 \times 18 = 225`,
        why: m`$12 \times 18 = 216$, and half of 18 is 9, so $216 + 9 = 225$.`,
      },
    ],
    check: m`Sense check: 225 in is just under 19 ft, about the length of a full-size pickup.`,
  },
  tryIt: { templateId: 'w3.scale.model', seed: 0 },
  engineersCorner: {
    title: 'Models, wind tunnels and drawings',
    body: [
      {
        kind: 'p',
        text: m`Die-cast cars come in standard scales: 1:18 for big detailed models, 1:24 and 1:43 for shelf models, and about 1:64 for the pocket-size cars you grew up with. At 1:64, a 14 ft car, 168 in, becomes $168 \div 64 \approx 2.6$ in long. Every part shrinks by the same factor, which is why a good model looks right: the proportions match.`,
      },
      {
        kind: 'p',
        text: m`Race teams use scale models for real work. Formula 1 rules let teams test models of up to 60% scale in their wind tunnels, because a full-size tunnel is huge and expensive. Engineers measure the forces on the model and then correct them for the full-size car. That last step is harder than multiplying by a ratio: air doesn't scale the way lengths do, so the tunnel runs faster air or uses special corrections. Lengths scale simply; forces and flows need more physics.`,
      },
      {
        kind: 'p',
        text: m`Engineering drawings state their scale in the title block, the box in the corner: SCALE 1:2 means the part is drawn at half size, and SCALE 2:1 means it's drawn twice as big so small details show. House plans and shop layouts use architect's scales like $\frac{1}{4}$ in = 1 ft. A garage that's 20 ft deep is drawn 5 in long.`,
      },
      {
        kind: 'p',
        text: m`Many drawings also say DO NOT SCALE DRAWING. Paper stretches, printers shrink pages to fit, and a PDF can be zoomed to any size, so measuring the drawing with a ruler is risky. The written dimensions are what count. In CAD, engineers model every part at full size, 1:1, and choose a scale only when they print. The math you just learned is what the printer does: one ratio applied to every length.`,
      },
    ],
  },
  sources: [SRC.similarFigures, SRC.proportions],
};
