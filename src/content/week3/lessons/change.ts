/* Pl. 17 · Percent increase and decrease.
 * Worked example: a drone's flight time, 25 to 20 minutes. Try-it: w3.change.percent seed 0 (never restated here). */
import type { Lesson } from '../../../types';
import { lessonMeta, m, SRC } from './shared';

export const LESSON_CHANGE: Lesson = {
  ...lessonMeta('w3.percent-change'),
  goal: m`You can measure a change as a percent of where you started, and apply a percent increase or decrease to a value.`,
  picture: {
    figure: { kind: 'number-line', min: 0, max: 70, step: 10, marks: [{ at: 50, label: 'before' }, { at: 60, label: 'after' }], jumps: [{ from: 50, to: 60, label: '+10' }] },
    caption: m`Fig. 1 · From 50 to 60: a change of 10, measured against the 50 you started with`,
  },
  why: [
    {
      kind: 'p',
      text: m`A percent change answers one question: how big is the change compared with where you started? Find the change, divide it by the **starting value**, which is the base, and multiply by 100.`,
    },
    {
      kind: 'math',
      tex: m`\text{percent change} = \frac{\text{change}}{\text{start}} \times 100`,
    },
    {
      kind: 'p',
      text: m`The base matters because the same change can be a big or a small percent. Ten horsepower is a 20% gain on a 50 hp engine but only a 4% gain on a 250 hp one. The way back has a different base too: from 60 down to 50 is a change of 10 out of 60, about 16.7%, not 20%.`,
    },
    {
      kind: 'p',
      text: m`To **apply** a percent change, find that percent of the start and add it on or take it off. The shortcut is a multiplier. Up 20% means you keep 100% and add 20%, so multiply by 1.2. Down 20% leaves 80%, so multiply by 0.8.`,
    },
    {
      kind: 'figure',
      figure: { kind: 'percent-bar', percent: 80, wholeLabel: 'before: 100%', partLabel: 'after a 20% drop: 80%' },
      caption: m`Fig. 2 · A 20% decrease leaves 80% of the start: multiply by 0.8`,
    },
  ],
  worked: {
    prompt: m`When its battery was new, your drone flew 25 minutes on a charge. Now it flies 20 minutes. What's the percent decrease in flight time?`,
    figure: { kind: 'table', head: ['', 'flight time'], rows: [['before', '25 min'], ['after', '20 min'], ['change', '?']] },
    steps: [
      {
        text: m`Find the change.`,
        math: m`25 - 20 = 5`,
        why: m`The change is the gap between before and after. The question already says “decrease”, so you only need its size.`,
      },
      {
        text: m`Divide by the starting value, 25.`,
        math: m`5 \div 25 = 0.2`,
        why: m`The base is always where you started. Dividing by 20, the new value, would compare the change with the end instead.`,
      },
      {
        text: m`Write it as a percent.`,
        math: m`0.2 \times 100 = 20\%`,
        why: m`Percent means per hundred, so multiply the decimal by 100.`,
      },
    ],
    check: m`Sense check: 10% of 25 minutes is 2.5 minutes. The drone lost 5 minutes, twice that, so 20% fits.`,
  },
  tryIt: { templateId: 'w3.change.percent', seed: 0 },
  engineersCorner: {
    title: 'Dyno day: is that gain real?',
    body: [
      {
        kind: 'p',
        text: m`Tuners love percent gains, like “12% more power from an intake and a tune.” A percent is the fair way to compare, because a 20 hp gain means a lot on a small engine and little on a big one. But a percent change is only as good as its base, so the first question an engineer asks is: measured from what?`,
      },
      {
        kind: 'p',
        text: m`On a dyno, the same car can read a couple of percent differently from one run to the next. A hot engine makes less power than a cool one, and thin, warm air holds less oxygen than cool, dense air. So dyno software applies a correction factor to standard weather, and careful shops do several runs before and after a change, on the same day. A 2% “gain” from a single run might be nothing but a cooler afternoon.`,
      },
      {
        kind: 'p',
        text: m`Percents also run backward differently, and that catches people out. If a part's price goes up 25% and then comes down 20%, it's back where it started: 100 becomes 125, and 20% of 125 is 25. The two percents differ because their bases differ. Engineers keep the base in the sentence (“20% less than the stock part”) so nobody has to guess.`,
      },
      {
        kind: 'p',
        text: m`Tire wear is a good everyday case. New car tires have about $\frac{10}{32}$ in of tread, and most states treat $\frac{2}{32}$ in as worn out. Going from 10 to 2 thirty-seconds is a drop of 8 out of 10, an 80% decrease, even though the tire looks only a little smoother. Watching the percent tells you how much life is left; watching the inches makes it look like almost nothing changed.`,
      },
    ],
  },
  sources: [SRC.percentChange, SRC.salesTax],
};
