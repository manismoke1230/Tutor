/* Pl. 24 · Estimating and sense checks.
 * Worked example: 38 laps of a 0.62 mi track. Try-it: w4.estimate.round seed 0 (never restated here). */
import type { Lesson } from '../../../types';
import { lessonMeta, m, SRC } from './shared';

export const LESSON_ESTIMATE: Lesson = {
  ...lessonMeta('w4.estimation'),
  goal: m`You can estimate an answer by rounding to easy numbers, and use the estimate to catch a result that's the wrong size.`,
  picture: {
    figure: { kind: 'number-line', min: 30, max: 50, step: 5, marks: [{ at: 38, label: '38' }, { at: 40, label: 'rounds to 40' }] },
    caption: m`Fig. 1 · 38 is closer to 40 than to 30, so it rounds to 40`,
  },
  why: [
    {
      kind: 'p',
      text: m`An estimate is a quick answer made with easy numbers. A good standard is to round each number to one **significant figure**, its first nonzero digit: 38 becomes 40, 0.62 becomes 0.6, and 3,150 becomes 3,000. Look at the digit after the first one: 5 or more rounds up.`,
    },
    {
      kind: 'figure',
      figure: { kind: 'table', head: ['number', 'first nonzero digit', 'rounded'], rows: [['38', '3 (tens)', '40'], ['0.62', '6 (tenths)', '0.6'], ['3,150', '3 (thousands)', '3,000'], ['2.98', '2 (ones)', '3']] },
      caption: m`Fig. 2 · Keep one digit, in its place`,
    },
    {
      kind: 'p',
      text: m`An estimate isn't a lazy answer. It tells you the **size** of the right answer before you calculate. A slipped decimal point is off by a factor of 10, and an upside-down conversion factor is often off by hundreds or thousands. Next to an estimate, those mistakes stand out right away.`,
    },
    {
      kind: 'note',
      label: 'Sense check habit',
      text: m`Before converting, ask which way the number should go: a smaller unit means a bigger number. Then ask roughly how far. With those two answers you can reject most wrong results without redoing the work.`,
    },
  ],
  worked: {
    prompt: m`You run 38 laps of a 0.62 mi kart track. Estimate the total distance by rounding each number to one significant figure.`,
    figure: { kind: 'table', head: ['number', 'given', 'rounded'], rows: [['laps', '38', '?'], ['lap length', '0.62', '?']] },
    steps: [
      {
        text: m`Round the laps.`,
        math: m`38 \to 40`,
        why: m`The first digit is 3 in the tens place. The next digit is 8, which is 5 or more, so it rounds up to 40.`,
      },
      {
        text: m`Round the lap length.`,
        math: m`0.62 \to 0.6`,
        why: m`The first nonzero digit is 6 in the tenths place. The next digit is 2, less than 5, so it stays 0.6.`,
      },
      {
        text: m`Multiply the easy numbers.`,
        math: m`40 \times 0.6 = 24\,\text{mi}`,
        why: m`$4 \times 6 = 24$, and $40 \times 0.6$ has one zero and one decimal place, which cancel out.`,
      },
    ],
    check: m`Sense check: the exact value is $38 \times 0.62 = 23.56$ mi, very close to the estimate of 24.`,
  },
  tryIt: { templateId: 'w4.estimate.round', seed: 0 },
  engineersCorner: {
    title: 'Back-of-the-envelope engineering',
    body: [
      {
        kind: 'p',
        text: m`Engineers estimate before they calculate, and they're not shy about it. In ENGR 1181 you'll be asked to estimate an answer before you build the spreadsheet or the MATLAB script that computes it exactly. The estimate isn't the final answer; it's the check that tells you whether the final answer can be trusted.`,
      },
      {
        kind: 'p',
        text: m`Try one. How many times does a car tire turn in a mile? A tire about 26 inches tall is about $3 \times 26 \approx 80$ inches around, using 3 for pi. A mile is 63,360 inches, call it 60,000. So the tire turns about $60{,}000 \div 80 = 750$ times. The real number for a tire that size is around 775. The estimate took ten seconds and landed within a few percent, close enough to know that a computed answer of 7,750 or 77.5 must have a slipped decimal point.`,
      },
      {
        kind: 'p',
        text: m`Questions like this are called Fermi problems, after the physicist Enrico Fermi, who liked to pose them to his students: chain together rough numbers you trust and see where you land. Estimates like this are how engineers size a motor before choosing one, guess the battery a robot needs, or decide whether a bracket is anywhere near strong enough before running a detailed analysis.`,
      },
      {
        kind: 'p',
        text: m`The habit is cheap. Round each number to one easy digit, decide which way a conversion should move the number, and work the rough answer in your head. Then compare it with what the calculator says. If they agree to within a factor of two or so, carry on. If they're 10 or 1,000 times apart, stop and find the step where a factor flipped or a link went missing.`,
      },
    ],
  },
  sources: [SRC.decimals, SRC.measurement],
};
