/* Pl. 09 · Mixed numbers.
 * Worked example: 1 5/8 in + 2 3/4 in (with a carry). Try-it: w2.mixed.add seed 0. */
import type { Lesson } from '../../../types';
import { lessonMeta, m, SRC } from './shared';

export const LESSON_MIXED: Lesson = {
  ...lessonMeta('w2.mixed-numbers'),
  goal: m`You can add and subtract lengths like $2\frac{3}{4}$ in, carrying a whole inch when the fractions overflow and borrowing one when they run short.`,
  picture: {
    figure: { kind: 'number-line', min: 0, max: 3, step: 0.25, den: 4, marks: [{ at: 2.75, label: '2 3/4' }], jumps: [{ from: 0, to: 1, label: '1' }, { from: 1, to: 2, label: '1' }, { from: 2, to: 2.75, label: '3/4' }] },
    caption: m`Fig. 1 · $2\frac{3}{4}$ in on a ruler: 2 whole inches, then 3 quarters`,
  },
  why: [
    {
      kind: 'p',
      text: m`A mixed number is whole inches plus a fraction: $2\frac{3}{4}$ means $2 + \frac{3}{4}$. You can also count it all in quarters: each inch is 4 quarters, so it's $2 \times 4 + 3 = 11$ quarters, or $\frac{11}{4}$. Both forms are the same length, and you'll switch between them.`,
    },
    {
      kind: 'math',
      tex: m`2\frac{3}{4} = \frac{2 \times 4 + 3}{4} = \frac{11}{4}`,
    },
    {
      kind: 'p',
      text: m`**Adding:** add the wholes, add the fractions (same-size pieces first). If the fractions come to a whole or more, carry that inch into the wholes, just like carrying a ten in 38 + 47. For example, $\frac{3}{8} + \frac{7}{8} = \frac{10}{8} = 1\frac{2}{8}$, so one inch gets carried.`,
    },
    {
      kind: 'p',
      text: m`**Subtracting:** if the top fraction is too small to take from, borrow one whole inch and turn it into pieces. One inch is $\frac{4}{4}$, not 10, because these are quarters, not tens.`,
    },
    {
      kind: 'math',
      tex: m`3\frac{1}{4} - 1\frac{3}{4} = 2\frac{5}{4} - 1\frac{3}{4} = 1\frac{1}{2}`,
    },
  ],
  worked: {
    prompt: m`You join a $1\frac{5}{8}$ in piece of tube to a $2\frac{3}{4}$ in piece, end to end. How long is it?`,
    figure: { kind: 'number-line', min: 0, max: 5, step: 0.125, den: 8, marks: [{ at: 1.625, label: '1 5/8' }, { at: 2.75, label: '2 3/4' }] },
    steps: [
      {
        text: 'Add the whole inches.',
        math: m`1 + 2 = 3`,
        why: 'Whole inches add like ordinary numbers. Doing them first keeps the fractions on their own, where the work is.',
      },
      {
        text: m`Add the fractions in the same size pieces: eighths.`,
        math: m`\frac{5}{8} + \frac{6}{8} = \frac{11}{8}`,
        why: m`$\frac{3}{4}$ is $\frac{6}{8}$ (top and bottom times 2). Then count: 5 eighths and 6 eighths are 11 eighths.`,
      },
      {
        text: m`$\frac{11}{8}$ is more than a whole inch, so split off the whole.`,
        math: m`\frac{11}{8} = 1\frac{3}{8}`,
        why: m`$\frac{8}{8}$ is one inch, and 3 eighths are left over. This is the carry.`,
      },
      {
        text: 'Carry the whole inch into the 3.',
        math: m`3 + 1\frac{3}{8} = 4\frac{3}{8} \text{ in}`,
        why: m`Writing $3\frac{11}{8}$ is the right length but an unfinished answer, like writing 5 tens and 13 ones. The fraction part of a mixed number should be less than 1.`,
      },
    ],
    check: m`Sense check: the answer should be more than the whole inches alone (3 in) and less than 2 + 3 = 5 in. $4\frac{3}{8}$ in fits.`,
  },
  tryIt: { templateId: 'w2.mixed.add', seed: 0 },
  engineersCorner: {
    title: 'When a 2 by 4 isn\'t 2 by 4',
    body: [
      {
        kind: 'p',
        text: m`Walk into a lumberyard and ask for a 2 by 4, and you'll get a board that measures $1\frac{1}{2}$ in by $3\frac{1}{2}$ in. A 2 by 6 is $1\frac{1}{2}$ by $5\frac{1}{2}$. The names are nominal sizes: the board is first sawn at about 2 by 4 in, then dried, which shrinks it, and planed smooth, which takes off a little more. Plywood does the same thing. A sheet sold as $\frac{3}{4}$ in is usually $\frac{23}{32}$ in thick.`,
      },
      {
        kind: 'p',
        text: m`So if you stack three 2 by 4s flat to build a workbench top, it's $1\frac{1}{2} + 1\frac{1}{2} + 1\frac{1}{2} = 4\frac{1}{2}$ in thick, not 6. Plans that forget this come out short.`,
      },
      {
        kind: 'p',
        text: m`Mixed numbers also run every cut list. Say you need two pieces of tube for a kart frame, $18\frac{3}{8}$ in and $22\frac{5}{8}$ in, from a 48 in stick. The fractions add to $\frac{8}{8}$, a whole inch to carry, so the two pieces total exactly 41 in. Each saw cut also eats about $\frac{1}{8}$ in of metal (the kerf), so two cuts take $\frac{1}{4}$ in, and the leftover is $7 - \frac{1}{4} = 6\frac{3}{4}$ in. Forget the kerf and every piece after the first comes out a little short.`,
      },
      {
        kind: 'p',
        text: m`One more trick hiding in your tape measure: the metal hook on the end slides back and forth by its own thickness, about $\frac{1}{16}$ in. Hooked over an edge it pulls out, and pushed against a wall it slides in, so the zero lands in the right place both ways. It's loose on purpose.`,
      },
      {
        kind: 'p',
        text: m`Construction plans, cut lists and hardware catalogs in the US use mixed numbers of inches all the time. Machine drawings mostly switch to decimal inches, which is Pl. 12. Either way, being quick with carrying and borrowing saves real mistakes in the shop.`,
      },
    ],
  },
  sources: [SRC.mixedAddSubtract, SRC.visualize],
};
