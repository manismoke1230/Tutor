/* Pl. 07 · Comparing fractions.
 * Worked example: 5/8 in vs 9/16 in. Try-it: w2.compare.bigger seed 0 (never restated here). */
import type { Lesson } from '../../../types';
import { lessonMeta, m, SRC } from './shared';

export const LESSON_COMPARE: Lesson = {
  ...lessonMeta('w2.compare-fractions'),
  goal: m`You can tell which of two sizes is bigger, even when the bottom numbers differ, by cutting both into the same size pieces first.`,
  picture: {
    figure: {
      kind: 'fraction-bars',
      rows: [{ parts: 2, take: 1, label: '1/2' }, { parts: 4, take: 2, label: '2/4' }, { parts: 8, take: 4, label: '4/8' }, { parts: 16, take: 8, label: '8/16' }],
    },
    caption: m`Fig. 1 · Half an inch, cut four ways: $\frac{1}{2} = \frac{2}{4} = \frac{4}{8} = \frac{8}{16}$`,
  },
  why: [
    {
      kind: 'p',
      text: m`The bottom number of a fraction sets the **size of the pieces**: cut an inch into 8 and each piece is an eighth; cut it into 16 and each piece is a sixteenth, half as big. The top number **counts** pieces. So a bigger bottom means smaller pieces, and you can't compare two fractions by their numbers alone when the pieces are different sizes.`,
    },
    {
      kind: 'figure',
      figure: { kind: 'fraction-bars', rows: [{ parts: 8, take: 1, label: '1/8' }, { parts: 16, take: 1, label: '1/16' }] },
      caption: m`Fig. 2 · One eighth is twice as long as one sixteenth`,
    },
    {
      kind: 'p',
      text: m`The fix is to count both in the **same size pieces**. Cut every piece of one fraction into equal smaller pieces, and you multiply the bottom and the top by the same number: there are that many times more pieces, each that many times smaller. The amount doesn't change, as Fig. 1 shows. That's renaming, and it's the same move as simplifying from Pl. 02, run backward.`,
    },
    {
      kind: 'math',
      tex: m`\frac{\text{top}}{\text{bottom}} = \frac{\text{top} \times 2}{\text{bottom} \times 2}`,
    },
    {
      kind: 'note',
      label: 'Which pieces?',
      text: m`Pick a bottom number both fractions can reach: a number both bottoms go into. With inch sizes this is easy, because 2, 4, 8, 16, 32 and 64 each go into the next, so the bigger bottom works. For $\frac{2}{3}$ and $\frac{3}{4}$, neither bottom goes into the other, so use 12: $\frac{8}{12}$ against $\frac{9}{12}$.`,
    },
  ],
  worked: {
    prompt: m`Which socket is bigger: $\frac{5}{8}$ in or $\frac{9}{16}$ in?`,
    figure: { kind: 'fraction-bars', rows: [{ parts: 8, take: 1, label: '1/8' }, { parts: 16, take: 2, label: '2/16' }] },
    steps: [
      {
        text: m`Choose a piece size both can use. 16 is a multiple of 8, so count in sixteenths.`,
        math: m`8 \times 2 = 16`,
        why: m`Each eighth cut in half makes two sixteenths, so sixteenths fit both sizes exactly. The bigger bottom works here because 8 goes into 16.`,
      },
      {
        text: m`Rename $\frac{5}{8}$ in sixteenths: multiply the top and the bottom by 2.`,
        math: m`\frac{5}{8} = \frac{5 \times 2}{8 \times 2} = \frac{10}{16}`,
        why: m`Halving every piece doubles how many pieces there are, so the top doubles too. Change only the bottom and you'd get $\frac{5}{16}$, half the size: a different socket.`,
      },
      {
        text: m`$\frac{9}{16}$ is already in sixteenths, so leave it alone.`,
        math: m`\frac{9}{16} = \frac{9}{16}`,
        why: 'Only the fraction with the bigger pieces needs cutting down. The other one already counts sixteenths.',
      },
      {
        text: m`Compare the tops: 10 sixteenths against 9 sixteenths. The $\frac{5}{8}$ in socket is bigger.`,
        math: m`\frac{10}{16} > \frac{9}{16}`,
        why: m`Now the pieces are the same size, so more pieces means more inch. Notice $\frac{9}{16}$ has the bigger numbers but is the smaller socket.`,
      },
    ],
    check: m`Sense check: half an inch is $\frac{8}{16}$. $\frac{5}{8}$ is two sixteenths past half, and $\frac{9}{16}$ only one, so $\frac{5}{8}$ in is bigger by $\frac{1}{16}$ in.`,
  },
  tryIt: { templateId: 'w2.compare.bigger', seed: 0 },
  engineersCorner: {
    title: 'Why your socket set counts in sixteenths',
    body: [
      {
        kind: 'p',
        text: m`Open an SAE socket set and the sizes run $\frac{1}{4}$, $\frac{5}{16}$, $\frac{3}{8}$, $\frac{7}{16}$, $\frac{1}{2}$, $\frac{9}{16}$, $\frac{5}{8}$ and up. It looks jumpy until you rename everything in sixteenths: 4, 5, 6, 7, 8, 9, 10 sixteenths. Each socket is exactly $\frac{1}{16}$ in bigger than the one before. Some sets squeeze in an $\frac{11}{32}$ in socket, and in thirty-seconds it lands right between its neighbors: 10, 11, 12.`,
      },
      {
        kind: 'p',
        text: m`The size on a socket is the distance across the flats of the bolt head, not the bolt's thickness. A $\frac{1}{4}$ in bolt has a $\frac{7}{16}$ in head, a $\frac{5}{16}$ in bolt takes a $\frac{1}{2}$ in wrench, a $\frac{3}{8}$ in bolt takes $\frac{9}{16}$, and a $\frac{1}{2}$ in bolt takes $\frac{3}{4}$. So “grab the half-inch wrench” in a shop usually means a $\frac{5}{16}$ in bolt.`,
      },
      {
        kind: 'p',
        text: m`Sizes $\frac{1}{16}$ in apart are close enough to fool your eye, and a socket that's one size too big slips and rounds off the corners of the head. Mechanics compare in their heads exactly the way you just did: same-size pieces, then count.`,
      },
      {
        kind: 'p',
        text: m`Bike chains are a nice example of why the comparison matters. A single-speed chain is $\frac{1}{8}$ in wide inside, and a chain for a bike with gears is $\frac{3}{32}$ in. In thirty-seconds that's 4 against 3. The wider $\frac{1}{8}$ in chain will run on a narrow $\frac{3}{32}$ in cog, a bit loosely, but the narrow chain won't fit over the thick teeth of a $\frac{1}{8}$ in cog at all.`,
      },
      {
        kind: 'p',
        text: m`Engineers face the same problem on a bigger scale. One supplier lists a part in sixteenths, another in thirty-seconds, a third in millimeters. Before any comparison, everything gets converted to one common unit. In the shop that's usually the decimal inch, which is where Pl. 12 is headed.`,
      },
    ],
  },
  sources: [SRC.visualize, SRC.differentDenominators],
};
