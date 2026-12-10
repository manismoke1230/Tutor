/* Pl. 03 · Gear ratios as ratios.
 * Worked example (SPEC §4): 12T driving 36T → 36:12 = 3:1.
 * Convention: gear ratio = driven teeth : driver teeth (output : input), simplified.
 * The try-it (w1.ratio.gear-ratio, seed 0) belongs to the generator: never restate its numbers here. */
import type { Lesson } from '../../../types';
import { lessonMeta, m, SRC } from './shared';

export const LESSON_RATIO: Lesson = {
  ...lessonMeta('w1.ratio'),
  goal: 'You can describe any gear pair with one simplified ratio, driven teeth to driver teeth, and say what it means in turns.',
  picture: {
    figure: { kind: 'gear-pair', driverTeeth: 12, drivenTeeth: 24, highlightMesh: true, names: ['motor', 'wheel'] },
    caption: 'Fig. 1 · 12T driving 24T',
  },
  why: [
    {
      kind: 'p',
      text: 'Watch the point where the teeth meet. They go through it one for one: each time a motor tooth passes, a wheel tooth passes too. So over any stretch of time, both gears move the same number of teeth.',
    },
    {
      kind: 'p',
      text: m`Now follow one full turn of the wheel. All 24 of its teeth have to pass the meeting point. The motor gear has only 12, so it must turn twice to push 24 teeth through. Two motor turns for every wheel turn: that's the gear ratio, $24:12$, which simplifies to $2:1$.`,
    },
    {
      kind: 'note',
      label: 'Convention',
      text: m`Gear ratio = **driven teeth : driver teeth**, simplified. The driver is the gear the motor turns; the driven gear is the one it pushes. Read $2:1$ as “2 motor turns for every 1 wheel turn”. The bigger the first number, the slower and stronger the output.`,
    },
    {
      kind: 'p',
      text: m`Ratios don't always end in 1. A 16T gear driving a 24T gear gives $24:16$. Both numbers divide by 8, so it's $3:2$: the motor turns 3 times while the wheel turns 2. You simplify a ratio exactly like a fraction, by dividing both numbers by the same thing.`,
    },
    {
      kind: 'figure',
      figure: { kind: 'ratio-bars', a: 24, b: 16, labelA: 'wheel gear · 24T', labelB: 'motor gear · 16T' },
      caption: m`Fig. 2 · Cut both into 8-tooth pieces: 3 pieces against 2, so $24:16 = 3:2$`,
    },
  ],
  worked: {
    prompt: 'A 12T motor gear drives a 36T wheel gear. What is the gear ratio, and what does it mean?',
    figure: { kind: 'gear-pair', driverTeeth: 12, drivenTeeth: 36, highlightMesh: true, names: ['motor', 'wheel'] },
    steps: [
      {
        text: "Name the gears. The motor turns the 12T gear, so it's the driver. The 36T gear gets pushed, so it's driven.",
        why: 'A ratio has an order, so you need to know which gear is the input. Power always comes in through the driver.',
      },
      {
        text: 'Write driven teeth : driver teeth.',
        math: m`36:12`,
        why: "Output first, input second. Written this way, the first number grows as the output gets slower, which is how engineers read a reduction.",
      },
      {
        text: 'Simplify by dividing both numbers by 12, the biggest number that divides both.',
        math: m`36:12 = 3:1`,
        why: 'Dividing both sides by the same number keeps the comparison the same, just like simplifying a fraction.',
      },
      {
        text: 'Say what it means: the motor turns 3 times for every 1 turn of the wheel.',
        why: m`One wheel turn needs all 36 of its teeth to pass the meeting point. Each motor turn pushes 12 through, and $36 \div 12 = 3$ motor turns.`,
      },
    ],
    check: "The wheel gear is bigger, so one wheel turn should take more than one motor turn. The first number, 3, is bigger than the second, so this makes sense. It's a 3:1 reduction: the wheel turns 3 times slower and pushes about 3 times harder.",
  },
  tryIt: { templateId: 'w1.ratio.gear-ratio', seed: 0 },
  engineersCorner: {
    title: 'What 3.73 means on a car',
    body: [
      {
        kind: 'p',
        text: "Car people talk about axle ratios like 3.73 or 4.10. Those are gear ratios written as something to 1. Inside a rear-wheel-drive car's axle, a small gear called the pinion, on the end of the driveshaft, drives a big ring gear that turns the wheels. The pinion is the driver; the ring gear is driven.",
      },
      {
        kind: 'p',
        text: m`Open up a 3.73 axle and you'll often find a ring gear with 41 teeth and a pinion with 11. Driven to driver, that's $41:11$, and since $41 \div 11 \approx 3.73$, it's sold as 3.73:1. It means the driveshaft turns about 3.73 times for every turn of the rear wheels.`,
      },
      {
        kind: 'p',
        text: m`Why write 3.73:1 instead of 41:11? Because “to 1” makes ratios easy to compare. A 4.10:1 axle turns the driveshaft more times per wheel turn, so it multiplies the engine's push more: quicker off the line, but the engine spins faster on the highway. A 3.08:1 axle does the opposite. It's the same comparison as $3:1$ against $2:1$ on a robot, just with decimals.`,
      },
      {
        kind: 'p',
        text: m`Bikes run the same idea the other way. A 44-tooth front chainring (the driver, turned by your pedals) pulls the chain over an 11-tooth rear cog (driven). Driven to driver, that's $11:44$, or $1:4$. One pedal turn spins the rear wheel 4 times: a speed-up. Cyclists usually flip it and call it a ratio of 4, so whenever you read a ratio, check which gear comes first. If you have a bike, count the teeth on your front and back sprockets and work out your own.`,
      },
      {
        kind: 'p',
        text: m`Now look at 41 and 11 again. Both are prime, so nothing but 1 divides both, and $41:11$ can't be simplified. That's deliberate. Gear makers call it a **hunting tooth** design. Because the counts share no factor, each pinion tooth meets every one of the ring gear's 41 teeth before any pair repeats, so the teeth wear in evenly and run quietly. With 40 and 10 teeth, each pinion tooth would only ever touch the same 4 ring teeth.`,
      },
      {
        kind: 'p',
        text: 'So when you see 3.73:1 on a spec sheet, read it in turns: 3.73 turns in, 1 turn out. A bigger first number means a slower, stronger output.',
      },
    ],
  },
  sources: [SRC.ratiosAndRate, SRC.multiplyFractions],
};
