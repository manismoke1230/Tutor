/* Pl. 21 · Chains of conversions.
 * Worked example: a 1.5 h robot battery in seconds. Try-it: w4.chain.length seed 0 (never restated here). */
import type { Lesson } from '../../../types';
import { lessonMeta, m, SRC } from './shared';

export const LESSON_CHAIN: Lesson = {
  ...lessonMeta('w4.chain-conversion'),
  goal: m`You can line up several conversion factors in a row, so that every unit cancels except the one you want.`,
  picture: {
    figure: { kind: 'unit-chain', start: '1 mi', steps: [{ factor: '5,280 ft / 1 mi', to: '5,280 ft' }, { factor: '12 in / 1 ft', to: '63,360 in' }] },
    caption: m`Fig. 1 · Miles to inches in two links: every unit but the last cancels`,
  },
  why: [
    {
      kind: 'p',
      text: m`Some conversions don't have one factor you know by heart. Few people know there are 63,360 inches in a mile, but you do know miles to feet and feet to inches. So chain them. Each factor equals one, so you can multiply by as many as you like without changing the amount.`,
    },
    {
      kind: 'math',
      tex: m`1\,\text{mi} \times \frac{5{,}280\,\text{ft}}{1\,\text{mi}} \times \frac{12\,\text{in}}{1\,\text{ft}} = 63{,}360\,\text{in}`,
    },
    {
      kind: 'p',
      text: m`Plan the route before you multiply. Write the unit you have and the unit you want, then fill in the stops between them. Each link cancels one unit and brings in the next. When you finish, cross units out in pairs, one on top and one on the bottom. Only the unit you want should be left.`,
    },
    {
      kind: 'note',
      label: 'Crossing systems',
      text: m`Between US and metric lengths, the bridge is 1 in = 2.54 cm, exact by definition. Get to inches or centimeters, cross the bridge, then carry on to the unit you need.`,
    },
  ],
  worked: {
    prompt: m`Your robot's battery lasts 1.5 hours. How many seconds is that?`,
    figure: { kind: 'unit-chain', start: '1.5 h', steps: [{ factor: '60 min / 1 h', to: 'min' }, { factor: '60 s / 1 min', to: '? s' }] },
    steps: [
      {
        text: m`Plan the route: hours to minutes to seconds.`,
        math: m`\text{h} \to \text{min} \to \text{s}`,
        why: m`You may not know a factor straight from hours to seconds, but you know both links.`,
      },
      {
        text: m`First link: put hours on the bottom.`,
        math: m`1.5\,\text{h} \times \frac{60\,\text{min}}{1\,\text{h}} = 90\,\text{min}`,
        why: m`The 1.5 h is on top, so this factor needs hours on the bottom to cancel them. Minutes are left.`,
      },
      {
        text: m`Second link: put minutes on the bottom.`,
        math: m`90\,\text{min} \times \frac{60\,\text{s}}{1\,\text{min}} = 5{,}400\,\text{s}`,
        why: m`Now you hold minutes, so the next factor has minutes on the bottom. They cancel and seconds are left, the unit you wanted.`,
      },
    ],
    check: m`Sense check: an hour is 3,600 seconds, so an hour and a half should be one and a half times that, 5,400.`,
  },
  tryIt: { templateId: 'w4.chain.length', seed: 0 },
  engineersCorner: {
    title: 'Units that check your work',
    body: [
      {
        kind: 'p',
        text: m`Engineers call this method **dimensional analysis**, and it does more than convert. It tells you which numbers to multiply and which to divide, and it catches mistakes before they cost anything. In ENGR 1181 at Ohio State, and in every physics class after it, you're expected to carry units through each line of a calculation for exactly this reason.`,
      },
      {
        kind: 'p',
        text: m`Here's a real one. How fast is a kart going if its rear wheels turn 900 times a minute and each tire is about 31.4 inches around? You have revolutions per minute and inches per revolution, and you want miles per hour. Line the factors up so everything cancels:`,
      },
      {
        kind: 'math',
        tex: m`\frac{900\,\text{rev}}{1\,\text{min}} \times \frac{31.4\,\text{in}}{1\,\text{rev}} \times \frac{60\,\text{min}}{1\,\text{h}} \times \frac{1\,\text{mi}}{63{,}360\,\text{in}} \approx 26.8\,\frac{\text{mi}}{\text{h}}`,
      },
      {
        kind: 'p',
        text: m`Revolutions cancel, minutes cancel, inches cancel, and miles per hour is what's left. You never had to remember a formula for kart speed: the units built it. If you had put the 60 minutes on the bottom by mistake, the units would have come out as miles times hours divided by minutes squared, which isn't a speed at all, so you'd know right away.`,
      },
      {
        kind: 'p',
        text: m`The same habit works in a spreadsheet or in MATLAB code. Label each column or variable with its unit, like speed_mph or length_mm, and check that every formula combines them in a way that makes sense. Long chains are where slips hide: a skipped link leaves a stray unit behind, and a flipped link leaves a unit squared. Both are easy to see if the units are written down, and nearly impossible to see if they aren't. Writing them takes a few extra seconds per line, and it pays for itself the first time it catches a mistake.`,
      },
    ],
  },
  sources: [SRC.measurement],
};
