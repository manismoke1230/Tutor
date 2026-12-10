/* Pl. 01 · Fractions as parts of a turn.
 * Worked example (SPEC §4): LEGO 24-tooth gear, 6 teeth pass → 6/24 (= 1/4) of a turn.
 * The try-it (w1.fot.teeth, seed 0) belongs to the generator: never restate its numbers here. */
import type { Lesson } from '../../../types';
import { lessonMeta, m, SRC } from './shared';

export const LESSON_FRACTION_OF_TURN: Lesson = {
  ...lessonMeta('w1.fraction-of-turn'),
  goal: 'When a gear turns, you can count the teeth that pass a fixed mark and say exactly what fraction of a full turn it made.',
  picture: {
    figure: { kind: 'fraction-turn', teeth: 12, count: 5 },
    caption: 'Fig. 1 · 12T gear · 5 teeth past the mark',
  },
  why: [
    {
      kind: 'p',
      text: m`The teeth on a gear are evenly spaced, so they cut its circle into equal slices, one per tooth. Put a mark beside the gear and turn it once, all the way around: every tooth passes the mark exactly once. So a 12-tooth gear carries its own ruler. One full turn is 12 teeth, and each tooth is $\frac{1}{12}$ of a turn.`,
    },
    {
      kind: 'p',
      text: m`That hands you both numbers of a fraction. The **bottom** number is the whole: the teeth in one full turn. The **top** number is the part: the teeth that actually went past. In Fig. 1, 5 teeth went past, so the gear made $\frac{5}{12}$ of a turn. Read it as “5 out of 12”.`,
    },
    {
      kind: 'figure',
      figure: { kind: 'fraction-turn', teeth: 12, count: 12 },
      caption: m`Fig. 2 · All 12 teeth past the mark: one full turn, $\frac{12}{12} = 1$`,
    },
    {
      kind: 'note',
      label: 'Watch for',
      text: m`The bottom number counts every tooth on the gear, including the ones that went past. In Fig. 1 that's 12, not the 7 that didn't move. Five teeth out of twelve is $\frac{5}{12}$ of a turn.`,
    },
    {
      kind: 'p',
      text: m`Degrees work the same way. A full turn is 360 degrees, shared equally by the 12 teeth, so each tooth is worth $360 \div 12 = 30$ degrees. Five teeth is $5 \times 30 = 150$ degrees of turn.`,
    },
  ],
  worked: {
    prompt: 'A LEGO 24-tooth gear turns until 6 teeth have gone past a mark. What fraction of a full turn did it make?',
    figure: { kind: 'fraction-turn', teeth: 24, count: 6, name: 'LEGO 24T' },
    steps: [
      {
        text: 'Find the whole. One full turn means all 24 teeth pass the mark, so 24 goes on the bottom.',
        why: 'The bottom number is the size of one full turn, measured in teeth. It comes from the gear itself, not from how far it moved.',
      },
      {
        text: 'Count the part. 6 teeth went past, so 6 goes on top.',
        why: m`The top number counts what actually happened. Each tooth is $\frac{1}{24}$ of a turn, and 6 teeth is 6 of those slices.`,
      },
      {
        text: 'Write part over whole.',
        math: m`\frac{6}{24} \text{ of a turn}`,
        why: 'A fraction is part over whole: 6 slices out of the 24 that make one full turn.',
      },
      {
        text: 'Look for a simpler name. The 24 teeth make 4 groups of 6, and the 6 that moved fill exactly 1 of those groups.',
        math: m`\frac{6}{24} = \frac{1}{4}`,
        why: 'Both fractions describe the same sweep of the gear: a quarter turn. The next plate shows how to find the simplest name every time. For now, either one is right.',
      },
      {
        text: m`Turn it into degrees. Each tooth is $360 \div 24 = 15$ degrees, so 6 teeth is:`,
        math: m`6 \times 15 = 90 \text{ degrees}`,
        why: 'A full turn is 360 degrees, shared equally by all 24 teeth. A quarter turn is 90 degrees, a right angle: worth knowing by heart.',
      },
    ],
    check: '6 teeth is a small part of 24, so the answer should be well under half a turn. A quarter turn is less than half, so this makes sense.',
  },
  tryIt: { templateId: 'w1.fot.teeth', seed: 0 },
  engineersCorner: {
    title: 'How machines count their turns',
    body: [
      {
        kind: 'p',
        text: "Your robot can't see its own wheels. So how does it know it has driven exactly one meter, or turned exactly 90 degrees? It counts slices of a turn, the same way you just counted teeth.",
      },
      {
        kind: 'p',
        text: 'Most robot motors carry an **encoder**: a disk with evenly spaced slots or magnets that turns with the shaft, plus a sensor that ticks each time one goes past. Its spec sheet lists **counts per revolution**, the number of ticks in one full turn. That number is the bottom of your fraction. The ticks counted so far are the top.',
      },
      {
        kind: 'p',
        text: m`The large motor in LEGO's SPIKE Prime kit, for example, has a sensor rated at 360 counts per revolution: one count per degree. If it has counted 120, the shaft has made $\frac{120}{360}$ of a turn, or 120 degrees. If it has counted 900, it has made $\frac{900}{360}$ of a turn: two and a half turns. A top bigger than the bottom just means more than one full turn.`,
      },
      {
        kind: 'p',
        text: 'Once a robot knows how much of a turn its wheel made, it multiplies by how far the wheel rolls in one turn to get the distance it drove. That method is called odometry. Competition robots use encoders with thousands of counts per turn, so they can measure very thin slices of a turn.',
      },
      {
        kind: 'p',
        text: m`Car engines count too. A toothed ring on the crankshaft, called a trigger wheel, spins past a sensor. A common design is the 60-2 wheel: room for 60 evenly spaced teeth, with 2 left out to make a gap. Each tooth space is $\frac{1}{60}$ of a turn, or 6 degrees. The engine computer finds the gap, then counts teeth from it. Twenty teeth after the gap, the crankshaft has turned $\frac{20}{60}$ of a turn, which is 120 degrees. The computer uses that angle to time every spark and every squirt of fuel.`,
      },
      {
        kind: 'p',
        text: 'Cars with anti-lock brakes have a toothed ring at each wheel as well. How quickly its teeth go by tells the computer how fast that wheel is turning, and whether it is about to lock up.',
      },
    ],
  },
  sources: [SRC.visualizeFractions, SRC.angles],
};
