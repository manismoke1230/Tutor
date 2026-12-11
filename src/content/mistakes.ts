/* Mistake patterns: one entry per MistakeTag (src/types.ts), each with a
 * one-minute fix for the mistakes notebook. The Record type below makes the
 * compiler insist on every tag. Examples use the Week 1 anchor machine
 * (12T motor gear at 300 RPM driving a 36T wheel gear), never a try-it's numbers.
 * Owned by the Lessons workstream. */
import type { MistakeInfo, MistakeTag } from '../types';

/** The tags written here: Week 1's, plus the any-week ones. Weeks 2–12 write their own
 *  (src/content/week<N>/mistakes.ts, exported through the week's index). */
export type CoreMistakeTag = Extract<
  MistakeTag,
  | 'flipped-fraction' | 'flipped-ratio' | 'not-simplified' | 'partly-simplified' | 'one-part-only' | 'added-instead'
  | 'used-one-count' | 'multiplied-denominator' | 'numerator-only' | 'ratio-order' | 'full-turn-size' | 'arithmetic' | 'unknown'
>;

const m = String.raw;

const BY_TAG: Record<CoreMistakeTag, Omit<MistakeInfo, 'tag'>> = {
  'flipped-fraction': {
    name: 'Flipped the fraction',
    oneLiner: 'Wrote the whole on top and the part underneath, like 36/12 instead of 12/36.',
    fix: [
      {
        kind: 'p',
        text: 'The bottom number is the whole: every tooth on the gear, or everything you started with. The top number is the part that actually moved. Say it as “part out of whole” before you write it.',
      },
      {
        kind: 'figure',
        figure: { kind: 'fraction-turn', teeth: 24, count: 8 },
        caption: m`Fig. 1 · 8 teeth past the mark on a 24T gear: $\frac{8}{24}$ of a turn, part over whole`,
      },
      {
        kind: 'note',
        label: 'Quick check',
        text: 'If the gear turned less than a full turn, the top must be smaller than the bottom. A bigger top would mean more than one full turn. Does that match what happened?',
      },
    ],
  },

  'flipped-ratio': {
    name: 'Flipped the ratio',
    oneLiner: 'Used the gear ratio upside down, so a wheel that should slow down came out faster, or the other way round.',
    fix: [
      {
        kind: 'p',
        text: 'Sense check first. A small gear driving a bigger one makes the bigger one turn slower. A big gear driving a small one makes it turn faster. If your answer goes the wrong way, the fraction is upside down.',
      },
      {
        kind: 'figure',
        figure: { kind: 'gear-pair', driverTeeth: 12, drivenTeeth: 36, driverRpm: 300, names: ['motor', 'wheel'] },
        caption: 'Fig. 1 · 12T driving 36T: the big gear has to turn slower than 300 RPM',
      },
      {
        kind: 'p',
        text: m`To set it up right every time, follow one motor turn. It pushes 12 teeth through the mesh, and the wheel needs 36 for a full turn, so the wheel makes $\frac{12}{36}$ of a turn. Driver teeth go on top. Upside down, $300 \times \frac{36}{12}$ gives 900 RPM, faster than the motor itself: that's the giveaway.`,
      },
      {
        kind: 'math',
        tex: m`300 \times \frac{12}{36} = 100 \text{ RPM}`,
      },
    ],
  },

  'not-simplified': {
    name: 'Not in lowest terms',
    oneLiner: 'The amount was right, but the fraction or ratio could still be simplified.',
    fix: [
      {
        kind: 'p',
        text: "Your answer was the right amount. It just wasn't finished. Lowest terms means no whole number bigger than 1 divides both numbers.",
      },
      {
        kind: 'math',
        tex: m`\frac{12}{36} = \frac{12 \div 12}{36 \div 12} = \frac{1}{3}`,
      },
      {
        kind: 'note',
        label: 'Habit',
        text: 'Before you check an answer, ask: is there a number bigger than 1 that goes into both? Try 2, 3, 5 and 7, and the smaller number itself. If one fits, divide both numbers by it, then ask again.',
      },
      {
        kind: 'p',
        text: m`Why bother? $\frac{1}{3}$ says “a third of a turn” at a glance, and $3:1$ says “3 times slower”. Big numbers hide that.`,
      },
    ],
  },

  'partly-simplified': {
    name: 'Stopped simplifying too soon',
    oneLiner: 'Divided by a common factor, but not the biggest one, so the answer can still go lower.',
    fix: [
      {
        kind: 'p',
        text: 'You were on the right track: dividing the top and the bottom by the same number is exactly the move. You just stopped a step early.',
      },
      {
        kind: 'math',
        tex: m`\frac{12}{36} \to \frac{6}{18} \to \frac{3}{9} \to \frac{1}{3}`,
      },
      {
        kind: 'p',
        text: "After every division, check again, and stop only when 1 is the only number that divides both. To finish in one step, divide by the biggest number that goes into both. For 12 and 36, that's 12.",
      },
    ],
  },

  'one-part-only': {
    name: 'Changed only one part',
    oneLiner: 'Changed only the top or only the bottom of a fraction, which changes how much it is.',
    fix: [
      {
        kind: 'p',
        text: 'A fraction compares a part with a whole. Divide only the top and you shrink the part while the whole stays the same size, so the amount changes.',
      },
      {
        kind: 'figure',
        figure: { kind: 'fraction-turn', teeth: 12, count: 8 },
        caption: m`Fig. 1 · 8 of 12 teeth: $\frac{8}{12}$, the same sweep as $\frac{2}{3}$`,
      },
      {
        kind: 'math',
        tex: m`\frac{8}{12} = \frac{8 \div 4}{12 \div 4} = \frac{2}{3}`,
      },
      {
        kind: 'note',
        label: 'Quick check',
        text: m`Dividing only the top would give $\frac{2}{12}$: two teeth out of twelve, a much smaller turn than the picture shows. Whatever you do to the top, do to the bottom.`,
      },
    ],
  },

  'added-instead': {
    name: 'Added instead of multiplying',
    oneLiner: 'Added or subtracted where the problem needed multiplying or dividing.',
    fix: [
      {
        kind: 'p',
        text: "Gears compare by “how many times as big”, not “how many more”. A 36T gear has 24 more teeth than a 12T gear, but that difference doesn't set the speed. What matters is that it's 3 times as big, so the wheel turns 3 times slower.",
      },
      {
        kind: 'figure',
        figure: { kind: 'ratio-bars', a: 36, b: 12, labelA: 'wheel gear · 36T', labelB: 'motor gear · 12T' },
        caption: 'Fig. 1 · 36T is three 12Ts laid end to end: compare by times, not by difference',
      },
      {
        kind: 'note',
        label: 'Quick check',
        text: "If you added or subtracted, ask what the result means. Teeth plus RPM isn't anything at all. In gear problems, speeds, teeth and turns scale: you multiply or divide.",
      },
    ],
  },

  'used-one-count': {
    name: 'Used only one tooth count',
    oneLiner: "Divided by one gear's teeth instead of using both counts, as if the motor gear had a single tooth.",
    fix: [
      {
        kind: 'p',
        text: "Each motor turn pushes the motor gear's whole set of teeth through the mesh, not one tooth. Dividing the motor's speed by the wheel's teeth alone would only be right if the motor gear had a single tooth.",
      },
      {
        kind: 'figure',
        figure: { kind: 'gear-pair', driverTeeth: 12, drivenTeeth: 36, highlightMesh: true, names: ['motor', 'wheel'] },
        caption: 'Fig. 1 · One motor turn moves all 12 of its teeth through the mesh',
      },
      {
        kind: 'p',
        text: m`Start from one motor turn: 12 teeth go through, and the wheel needs 36, so it makes $\frac{12}{36}$ of a turn. Then multiply by the motor's speed. Doing $300 \div 36$ instead gives about 8.3 RPM, twelve times too slow.`,
      },
      {
        kind: 'math',
        tex: m`300 \times \frac{12}{36} = 100 \text{ RPM}`,
      },
    ],
  },

  'multiplied-denominator': {
    name: 'Multiplied by the bottom number',
    oneLiner: 'Multiplied by the bottom of the fraction instead of dividing by it, like 300 × 3 for a third of 300.',
    fix: [
      {
        kind: 'p',
        text: 'A third of something means cutting it into 3 equal parts and keeping 1. The bottom number tells you how many parts to cut, so you divide by it.',
      },
      {
        kind: 'figure',
        figure: { kind: 'split-bar', total: 300, parts: 3, take: 1, unit: 'RPM' },
        caption: 'Fig. 1 · A third of 300 RPM: cut into 3, keep 1',
      },
      {
        kind: 'math',
        tex: m`300 \times \frac{1}{3} = 300 \div 3 = 100`,
      },
      {
        kind: 'note',
        label: 'Quick check',
        text: m`A fraction less than 1 of something must be less than what you started with. $300 \times 3 = 900$ is bigger than 300, so it can't be a third of it.`,
      },
    ],
  },

  'numerator-only': {
    name: 'Forgot to divide by the bottom',
    oneLiner: 'Multiplied by the top number and stopped, without dividing by the bottom.',
    fix: [
      {
        kind: 'p',
        text: 'A fraction does two jobs. The bottom number cuts the amount into equal parts, and the top number counts how many parts you keep. Doing only the top job skips the cutting.',
      },
      {
        kind: 'figure',
        figure: { kind: 'split-bar', total: 300, parts: 5, take: 3, unit: 'RPM' },
        caption: m`Fig. 1 · $\frac{3}{5}$ of 300 RPM: cut into 5, keep 3`,
      },
      {
        kind: 'math',
        tex: m`300 \times \frac{3}{5} = (300 \div 5) \times 3 = 180`,
      },
      {
        kind: 'note',
        label: 'Quick check',
        text: m`With a fraction less than 1, the answer must come out smaller than the amount. $300 \times 3 = 900$ is bigger than 300, so the dividing step is missing.`,
      },
    ],
  },

  'ratio-order': {
    name: 'Wrote the ratio backward',
    oneLiner: 'Had the right numbers in the wrong order, like 1:3 instead of 3:1.',
    fix: [
      {
        kind: 'p',
        text: 'In a ratio, the order is the meaning. Gear ratio is driven teeth : driver teeth, output first. Say it in words before you write the numbers: “wheel gear to motor gear”.',
      },
      {
        kind: 'figure',
        figure: { kind: 'gear-pair', driverTeeth: 12, drivenTeeth: 36, names: ['motor', 'wheel'] },
        caption: m`Fig. 1 · Driven 36T, driver 12T: $36:12 = 3:1$`,
      },
      {
        kind: 'note',
        label: 'Quick check',
        text: m`When a small gear drives a big one, the wheel turns slower, so the first number should be the bigger one. $3:1$ reads as 3 motor turns for every 1 wheel turn.`,
      },
    ],
  },

  'full-turn-size': {
    name: 'Wrong size for a full turn',
    oneLiner: 'Used 100 or 180 for a full turn. A full turn is always 360 degrees.',
    fix: [
      {
        kind: 'p',
        text: 'Degrees are not percent. A circle is split into 360 degrees, so one full turn is 360°, half a turn is 180°, and a quarter turn is 90°.',
      },
      {
        kind: 'figure',
        figure: { kind: 'fraction-turn', teeth: 36, count: 9 },
        caption: m`Fig. 1 · 9 of 36 teeth: $\frac{1}{4}$ of a turn, which is 90°, not 25°`,
      },
      {
        kind: 'math',
        tex: m`\frac{1}{4} \times 360 = 90 \text{ degrees}`,
      },
      {
        kind: 'note',
        label: 'Quick check',
        text: 'A quarter turn is a right angle, the corner of a sheet of paper. If your answer for a quarter turn is not 90°, the full turn you started from was the wrong size.',
      },
    ],
  },

  arithmetic: {
    name: 'Calculation slip',
    oneLiner: 'The method was right, but a multiplication, division or count slipped.',
    fix: [
      {
        kind: 'p',
        text: "Your setup was right, and that's the hard part. Only the arithmetic went wrong, so redo just that step, slowly, on paper.",
      },
      {
        kind: 'note',
        label: 'Check by undoing',
        text: m`Every division can be checked with a multiplication. If you found $300 \div 3 = 100$, then $100 \times 3$ should give back 300. If it doesn't, the slip is right there.`,
      },
      {
        kind: 'p',
        text: 'Estimate before you calculate, too. A third of 300 must be about 100, not 10 or 1,000. When your answer and your estimate disagree, look again.',
      },
    ],
  },

  unknown: {
    name: 'Something else',
    oneLiner: "Something went off that doesn't match a common pattern. A slower second look usually finds it.",
    fix: [
      {
        kind: 'p',
        text: 'Go back to the picture. Sketch the gears, or the gear and the part that turned, and label every number you know.',
      },
      {
        kind: 'list',
        items: [
          'Say what the question asks for, in words, before any math.',
          'Re-read each step and name its units: teeth, turns or RPM.',
          'Sense check: should the answer be bigger or smaller than what you started with?',
        ],
      },
      {
        kind: 'p',
        text: 'Then open the worked example for this plate and follow it step by step with your own numbers. The step where your work and the example part ways is the one to look at.',
      },
    ],
  },
};

/** One entry per MistakeTag, in the order the tags are declared in src/types.ts. */
export const MISTAKES: MistakeInfo[] = (Object.keys(BY_TAG) as CoreMistakeTag[]).map((tag) => ({ tag, ...BY_TAG[tag] }));
