/* Pl. 18 · Direct and inverse variation.
 * Worked example: a drive at 40 mph takes 4.5 hours, so at 60 mph? Try-it: w3.vary.gears seed 0 (never restated here). */
import type { Lesson } from '../../../types';
import { lessonMeta, m, SRC } from './shared';

export const LESSON_VARY: Lesson = {
  ...lessonMeta('w3.inverse-variation'),
  goal: m`You can tell whether two amounts vary directly ($y = kx$) or inversely ($xy = k$), find k from one pair, and predict a new value.`,
  picture: {
    figure: {
      kind: 'coord-plane', x: [0, 8], y: [0, 8], axisLabels: ['x', 'y'],
      plots: [{ kind: 'line', m: 1, b: 0, label: 'y = kx' }, { kind: 'polyline', pts: [[1, 8], [2, 4], [4, 2], [8, 1]], label: 'xy = k' }],
    },
    caption: m`Fig. 1 · Direct variation is a straight line through 0; inverse variation is a curve that drops as x grows`,
  },
  why: [
    {
      kind: 'p',
      text: m`Two amounts **vary directly** when they grow in step: double one and the other doubles. Their ratio stays the same, and that constant is k: $y = kx$. Every unit rate from Pl. 13 is a k. A spring that stretches 0.04 in for every pound of load has $k = 0.04$.`,
    },
    {
      kind: 'p',
      text: m`Two amounts **vary inversely** when one shrinks as the other grows, so that their product stays the same: $xy = k$. Double one and the other halves. Speed and time on a fixed trip work this way: 40 mph for 3 hours and 60 mph for 2 hours both cover 120 miles.`,
    },
    {
      kind: 'math',
      tex: m`y = kx \qquad xy = k`,
    },
    {
      kind: 'p',
      text: m`Gears are inverse variation. With the same driver, the driven gear's teeth times its RPM stays the same, because the driver pushes the same number of teeth past every minute. That's the Pl. 05 rule seen a new way: a gear with more teeth turns slower in exactly the same proportion.`,
    },
    {
      kind: 'note',
      label: 'Which one?',
      text: m`Ask what happens to y when x goes up. If y goes up in step, it's direct. If y goes down, check that x times y stays the same: then it's inverse. Treating an inverse problem as a direct proportion is the most common mistake here.`,
    },
  ],
  worked: {
    prompt: m`At a steady 40 mph, a drive takes 4.5 hours. How long does the same drive take at 60 mph?`,
    figure: { kind: 'table', head: ['speed (mph)', 'time (h)'], rows: [['40', '4.5'], ['60', '?']] },
    steps: [
      {
        text: m`Direct or inverse? Faster means less time for the same drive, so it's inverse.`,
        math: m`xy = k`,
        why: m`The distance doesn't change. Speed times time is the distance, so their product is fixed.`,
      },
      {
        text: m`Find k from the pair you know.`,
        math: m`k = 40 \times 4.5 = 180`,
        why: m`For inverse variation, k is the product. Here it means something real: the drive is 180 miles.`,
      },
      {
        text: m`Divide k by the new speed.`,
        math: m`y = 180 \div 60 = 3`,
        why: m`$xy = k$ means $y = k \div x$. The same 180 miles at 60 mph takes 3 hours.`,
      },
    ],
    check: m`Sense check: 60 mph is 1.5 times as fast as 40 mph, so the time should be 1.5 times shorter: $4.5 \div 1.5 = 3$.`,
  },
  tryIt: { templateId: 'w3.vary.gears', seed: 0 },
  engineersCorner: {
    title: 'Gearing a kart for the track',
    body: [
      {
        kind: 'p',
        text: m`A racing kart has no gearbox: a small sprocket on the engine's clutch drives a big sprocket on the rear axle with a chain. Changing the axle sprocket is how racers set up for each track, and it's inverse variation. At a given engine speed, the axle sprocket's teeth times the axle's RPM stays the same, so more teeth means a slower axle.`,
      },
      {
        kind: 'p',
        text: m`Why would anyone want a slower axle? Because torque goes the other way. The twist at the axle varies directly with the axle sprocket's teeth: a sprocket with 10% more teeth turns the axle about 10% slower and pushes about 10% harder. On a tight track with short straights, racers fit a bigger axle sprocket for punch out of the corners. On a fast track with a long straight, they fit a smaller one, so the engine doesn't hit its top RPM before the end of the straight.`,
      },
      {
        kind: 'p',
        text: m`The same pair shows up all over a car. A spring's stretch varies directly with the load on it, $x = \frac{F}{k}$, which is why suspension springs are rated in pounds per inch. A wrench works by inverse variation: the twist you need on a bolt is fixed, so a handle twice as long needs half the push. That's why a breaker bar frees nuts your hand wrench can't.`,
      },
      {
        kind: 'p',
        text: m`Engineers spot the type of variation before they calculate anything. If doubling the input doubles the output, it's direct, and a graph of it is a straight line through zero. If doubling the input halves the output, it's inverse, and the graph is a curve that never touches the axes. Getting the type right is half the problem; the other half is one multiplication or division.`,
      },
    ],
  },
  sources: [SRC.variation],
};
