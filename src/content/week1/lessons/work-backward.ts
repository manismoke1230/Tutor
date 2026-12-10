/* Pl. 06 · Working backward from a target speed.
 * Worked example (SPEC §4): wheel at 1/3 speed with a 15T motor gear → 45T.
 * The worked example has no figure on purpose: drawing the wheel gear would show the answer.
 * The try-it (w1.back.teeth-for-ratio, seed 0) belongs to the generator: never restate its numbers here. */
import type { Lesson } from '../../../types';
import { lessonMeta, m, SRC } from './shared';

export const LESSON_WORK_BACKWARD: Lesson = {
  ...lessonMeta('w1.work-backward'),
  goal: 'When you know the speed a job needs, you can work backward to choose the gear, or the motor speed, that gets you there.',
  picture: {
    figure: { kind: 'gear-pair', driverTeeth: 8, drivenTeeth: 40, names: ['motor', 'winch'] },
    caption: 'Fig. 1 · 8T driving 40T',
  },
  why: [
    {
      kind: 'p',
      text: "Forward, you know the gears and find the speed. Backward, you know the speed you need and find a gear. It's the same relationship from Pl. 05, solved for a different piece: the speed fraction and the tooth fraction are always equal.",
    },
    {
      kind: 'math',
      tex: m`\frac{\text{output speed}}{\text{motor speed}} = \frac{\text{driver teeth}}{\text{driven teeth}}`,
    },
    {
      kind: 'p',
      text: m`Say the winch in Fig. 1 must turn at $\frac{1}{5}$ of the motor's speed, and the motor gear has 8 teeth. Then driver over driven must equal $\frac{1}{5}$. The 1 on top became 8, so it was multiplied by 8. Do the same to the bottom: $5 \times 8 = 40$ teeth. Put another way, a fifth of the speed needs a gear with 5 times the teeth.`,
    },
    {
      kind: 'figure',
      figure: { kind: 'ratio-bars', a: 40, b: 8, labelA: 'winch gear · 40T', labelB: 'motor gear · 8T' },
      caption: 'Fig. 2 · A fifth of the speed: the winch gear is as long as 5 motor gears',
    },
    {
      kind: 'note',
      label: 'Speed works backward too',
      text: m`Through a 5:1 reduction, the winch turns at a fifth of the motor's speed. So if the winch must turn at 30 RPM, the motor must spin at $5 \times 30 = 150$ RPM. Going backward undoes each step: where forward divides, backward multiplies.`,
    },
  ],
  worked: {
    prompt: m`A wheel must turn at $\frac{1}{3}$ of its motor's speed. The motor gear has 15 teeth. How many teeth does the wheel gear need?`,
    steps: [
      {
        text: 'Write the target as a tooth fraction. Driver over driven must equal the speed fraction.',
        math: m`\frac{15}{\text{driven teeth}} = \frac{1}{3}`,
        why: m`From Pl. 05: each motor turn gives the wheel driver teeth over driven teeth of a turn. The target says that fraction must be $\frac{1}{3}$.`,
      },
      {
        text: 'Compare the tops. The target has 1 on top and the real motor gear has 15, so the top was multiplied by 15.',
        why: 'Equivalent fractions keep their value when the top and the bottom are multiplied by the same number. This is simplifying from Pl. 02, run in reverse.',
      },
      {
        text: 'Do the same to the bottom: the wheel gear needs 45 teeth.',
        math: m`\frac{1}{3} = \frac{1 \times 15}{3 \times 15} = \frac{15}{45}`,
        why: m`Multiplying both by 15 keeps the fraction equal to $\frac{1}{3}$ while making the top match the real motor gear.`,
      },
      {
        text: m`Check it forward. A 15T gear driving a 45T gear gives $\frac{15}{45}$ of a turn per motor turn.`,
        math: m`\frac{15}{45} = \frac{1}{3}`,
        why: 'Running the answer back through the forward calculation is the surest check there is. If it lands on the target, the gear is right.',
      },
    ],
    check: 'To slow the wheel down, its gear must be bigger than the motor gear. 45 teeth is 3 times 15, so the wheel turns 3 times slower: a third of the speed. This makes sense. Dividing instead would give a 5-tooth gear, smaller than the motor gear, and that would speed the wheel up.',
  },
  tryIt: { templateId: 'w1.back.teeth-for-ratio', seed: 0 },
  engineersCorner: {
    title: 'Why the camshaft turns at half speed',
    body: [
      {
        kind: 'p',
        text: m`Inside a four-stroke car engine, each cylinder runs through four strokes: intake, compression, power and exhaust. That takes two full turns of the crankshaft. Each valve has to open just once in those four strokes, so the camshaft, which pushes the valves open, must turn once for every two turns of the crankshaft. The target: cam speed is $\frac{1}{2}$ of crank speed.`,
      },
      {
        kind: 'p',
        text: m`That's a working-backward problem, and engine designers solve it the way you just did. A timing belt or chain links a sprocket on the crankshaft to a sprocket on the camshaft. To turn at half speed, the cam sprocket needs twice the teeth, so a 20-tooth crank sprocket needs a 40-tooth cam sprocket. Check it forward: at 3,000 engine RPM, the cam turns $3{,}000 \times \frac{20}{40} = 1{,}500$ RPM.`,
      },
      {
        kind: 'p',
        text: 'The belt can be any length and wrap around idler pulleys on the way. Only the two sprocket tooth counts set the ratio, because the belt carries the same number of teeth past each sprocket, just like teeth passing the meeting point of two gears.',
      },
      {
        kind: 'p',
        text: m`The timing has to be exact. If a worn belt jumps one tooth on that 40-tooth cam sprocket, the cam slips $\frac{1}{40}$ of a turn: 9 degrees of cam, which is 18 degrees of crankshaft. That's enough to make an engine run badly, and on some engines a bigger jump lets the valves hit the pistons.`,
      },
      {
        kind: 'p',
        text: 'Older engines show the same target in another part. Their distributor, the spinning switch that sends each spark to the right cylinder, was driven at camshaft speed. Every cylinder fires once in its four strokes, so over two crank turns each one needs exactly one spark: half speed again.',
      },
      {
        kind: 'p',
        text: m`Robot builders work backward all the time. Say a conveyor must run at $\frac{1}{6}$ of its motor's speed and the motor gear has 10 teeth: you need $6 \times 10 = 60$ teeth. But gears only come in whole teeth. If the math ever asks for 37.5 teeth, you can't buy half a tooth. Pick a nearby size and accept a slightly different speed, or change the other gear so the numbers come out whole. Start from the target, work back to the parts, then check forward.`,
      },
    ],
  },
  sources: [SRC.proportions, SRC.visualizeFractions],
};
