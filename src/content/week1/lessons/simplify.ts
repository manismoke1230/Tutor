/* Pl. 02 · Simplifying fractions.
 * Worked example (SPEC §4): 12/36 → 1/3.
 * The try-it (w1.simp.fraction, seed 0) belongs to the generator: never restate its numbers here. */
import type { Lesson } from '../../../types';
import { lessonMeta, m, SRC } from './shared';

export const LESSON_SIMPLIFY: Lesson = {
  ...lessonMeta('w1.simplify'),
  goal: 'You can rewrite a fraction with the smallest possible numbers without changing how much of a turn it stands for.',
  picture: {
    figure: { kind: 'fraction-turn', teeth: 12, count: 8 },
    caption: 'Fig. 1 · 12T gear · 8 of 12 teeth past the mark',
  },
  why: [
    {
      kind: 'p',
      text: m`Fig. 1 shows $\frac{8}{12}$ of a turn. Now count the same teeth in groups of 4. The 12 teeth make 3 groups, and the 8 that moved fill exactly 2 of them. So the gear made 2 groups out of 3: $\frac{2}{3}$ of a turn. The gear turned exactly as far as before. You only counted in bigger pieces.`,
    },
    {
      kind: 'figure',
      figure: { kind: 'split-bar', total: 12, parts: 3, take: 2, unit: 'teeth' },
      caption: 'Fig. 2 · The same 12 teeth in 3 groups of 4 · 2 groups marked',
    },
    {
      kind: 'math',
      tex: m`\frac{8}{12} = \frac{8 \div 4}{12 \div 4} = \frac{2}{3}`,
    },
    {
      kind: 'p',
      text: m`That's all simplifying is: **divide the top and the bottom by the same number**. Dividing both by 4 means “count in groups of 4”. The part and the whole shrink together, so the amount stays exactly the same. Divide only one of them and you change the amount, as if the gear had turned less, or more, than it really did.`,
    },
    {
      kind: 'note',
      label: 'Lowest terms',
      text: 'A fraction is in lowest terms when no whole number bigger than 1 divides both the top and the bottom. Dividing by the biggest number that fits both, the greatest common factor, gets you there in one step. Smaller steps work too: divide both by any number that fits, again and again, until only 1 fits. Check 2, 3, 5 and 7, and the smaller number itself: 11 divides both 11 and 55.',
    },
  ],
  worked: {
    prompt: m`A 36-tooth gear turns 12 teeth, so it makes $\frac{12}{36}$ of a turn. Write that fraction in lowest terms.`,
    figure: { kind: 'fraction-turn', teeth: 36, count: 12 },
    steps: [
      {
        text: 'List what divides the top. The numbers that divide 12 evenly are 1, 2, 3, 4, 6 and 12.',
        why: 'Any number that divides both 12 and 36 has to divide 12, so this short list holds every candidate. Start from the smaller number: its list is shorter.',
      },
      {
        text: 'Find the biggest one that also divides 36. Try from the top of the list: 12 goes into 36 exactly 3 times, with nothing left over.',
        math: m`36 \div 12 = 3`,
        why: 'The biggest common factor makes the biggest groups, so you finish in one step. Here the whole 12-tooth part is one group, and 36 teeth hold exactly 3 of them.',
      },
      {
        text: 'Divide the top and the bottom by 12.',
        math: m`\frac{12}{36} = \frac{12 \div 12}{36 \div 12} = \frac{1}{3}`,
        why: 'Dividing both by the same number regroups the teeth without changing the amount: 1 group out of 3 is the same sweep as 12 teeth out of 36.',
      },
      {
        text: m`Check that it's finished. 1 and 3 share no factor bigger than 1, so $\frac{1}{3}$ is in lowest terms.`,
        why: m`If some number still divided both, you could keep going. When the only common factor is 1, you're done. Smaller steps land in the same place: $\frac{12}{36} \to \frac{6}{18} \to \frac{3}{9} \to \frac{1}{3}$.`,
      },
    ],
    check: m`Multiply back to be sure: $1 \times 12 = 12$ and $3 \times 12 = 36$. And 12 teeth is one of three equal chunks of 36, so a third of a turn makes sense.`,
  },
  tryIt: { templateId: 'w1.simp.fraction', seed: 0 },
  engineersCorner: {
    title: 'Why spec sheets use small numbers',
    body: [
      {
        kind: 'p',
        text: "Pick up any gearbox spec sheet and you'll see ratios like 3:1 and 5:1, not 36:12 or 40:8. Engineers simplify for the same reason you just did: small numbers are easy to picture and easy to compare.",
      },
      {
        kind: 'p',
        text: m`LEGO Technic shows why. Its common gears have 8, 12, 16, 20, 24, 36 and 40 teeth, and every one of those numbers is a multiple of 4, so many pairs simplify neatly. Each turn of an 8T gear pushes 8 teeth into a 24T gear, moving it $\frac{8}{24}$ of a turn. A 12T pushing a 36T moves it $\frac{12}{36}$. Simplify both and you get $\frac{1}{3}$ twice: different parts, same job. Before simplifying, that's easy to miss.`,
      },
      {
        kind: 'p',
        text: m`A few more: an 8T into a 40T gives $\frac{8}{40} = \frac{1}{5}$, and a 24T into a 40T gives $\frac{24}{40} = \frac{3}{5}$. Once each pair is in lowest terms, you can line them up and pick the one you need at a glance. The sizes were chosen to fit LEGO's beams as well: an 8T and a 24T mesh perfectly with their axles 2 holes apart. If you have LEGO nearby, build that pair and watch: three turns of the small gear, one turn of the big one.`,
      },
      {
        kind: 'p',
        text: m`Small numbers make mistakes jump out, too. If a design needs the output at a third of the motor's speed and your gears simplify to $\frac{3}{5}$, you know right away they're the wrong pair. Written as $\frac{24}{40}$, the same mistake hides.`,
      },
      {
        kind: 'p',
        text: "One twist is worth knowing. Gear designers sometimes pick tooth counts that can't be simplified at all, on purpose. When two meshing gears share a common factor, the same few teeth keep meeting, turn after turn. When the only common factor is 1, every tooth on one gear eventually meets every tooth on the other, so they wear in evenly. The next plate opens up a famous example: the gears inside a car's rear axle.",
      },
    ],
  },
  sources: [SRC.visualizeFractions, SRC.multiplyFractions],
};
