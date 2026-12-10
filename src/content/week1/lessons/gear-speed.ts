/* Pl. 05 · Gear ratios: how fast the wheel spins.
 * Worked example (SPEC §4): 12T motor at 300 RPM drives 36T → 100 RPM.
 * Output speed = input speed × (driver teeth ÷ driven teeth).
 * The try-it (w1.speed.slow-down, seed 0) belongs to the generator: never restate its numbers here,
 * and keep the gear lab's starting values away from them too. */
import type { Lesson } from '../../../types';
import { lessonMeta, m, SRC } from './shared';

export const LESSON_GEAR_SPEED: Lesson = {
  ...lessonMeta('w1.gear-speed'),
  goal: "Given the motor's speed and both tooth counts, you can work out how fast the wheel spins, and check that the answer makes sense.",
  picture: {
    figure: { kind: 'gear-pair', driverTeeth: 12, drivenTeeth: 36, driverRpm: 300, names: ['motor', 'wheel'] },
    caption: 'Fig. 1 · 12T at 300 RPM driving 36T',
  },
  why: [
    {
      kind: 'p',
      text: m`Follow one motor turn in Fig. 1. The motor gear pushes its 12 teeth through the meeting point, so the wheel gear moves 12 teeth too. But the wheel needs 36 teeth for a full turn, so it only gets $\frac{12}{36}$ of a turn. Every motor turn gives the wheel that same fraction, so the wheel's speed is that fraction of the motor's speed.`,
    },
    {
      kind: 'math',
      tex: m`\text{wheel RPM} = \text{motor RPM} \times \frac{\text{driver}}{\text{driven}}`,
    },
    {
      kind: 'note',
      label: 'Sense check',
      text: "Driver and driven are tooth counts. The driver's teeth go on top because the top is what one motor turn delivers, and the bottom is what one wheel turn needs. Small driving big gives a fraction less than 1, so the wheel is slower. Big driving small gives more than 1, so it is faster. The speed you give up comes back as push: a wheel turning 3 times slower pushes about 3 times harder.",
    },
    {
      kind: 'p',
      text: "**Predict before you drag.** The lab below starts with two 12T gears and the motor at 300 RPM, so the wheel matches the motor. Before you touch anything, decide: if the wheel gear grows to 24 teeth, will the wheel go faster or slower, and what will its speed be? Say a number out loud, then drag and check. After that, make the motor gear bigger and predict again.",
    },
    {
      kind: 'figure',
      figure: { kind: 'gear-lab', driverTeeth: 12, drivenTeeth: 12, driverRpm: 300, minTeeth: 8, maxTeeth: 48 },
      caption: "Fig. 2 · Gear lab · drag the tooth counts, then watch the wheel's speed and push",
    },
  ],
  worked: {
    prompt: 'A 12T motor gear spinning at 300 RPM drives a 36T wheel gear. How fast does the wheel spin?',
    figure: { kind: 'gear-pair', driverTeeth: 12, drivenTeeth: 36, driverRpm: 300, highlightMesh: true, animate: false, names: ['motor', 'wheel'] },
    steps: [
      {
        text: 'Start with one motor turn. The motor gear pushes 12 teeth through the mesh, and the wheel needs 36 teeth for a full turn. So each motor turn gives the wheel:',
        math: m`\frac{12}{36} \text{ of a turn}`,
        why: "Teeth pass the meeting point one for one, so each motor turn moves 12 of the wheel's 36 teeth. That's a fraction of a turn, exactly like Pl. 01.",
      },
      {
        text: 'Simplify the fraction.',
        math: m`\frac{12}{36} = \frac{1}{3}`,
        why: "Smaller numbers make the next step easier. It's also the 3:1 ratio from Pl. 03 seen from the wheel's side: 1 wheel turn for every 3 motor turns.",
      },
      {
        text: "Multiply the motor's speed by that fraction.",
        math: m`300 \times \frac{1}{3} = 100`,
        why: "Each of the motor's 300 turns per minute gives the wheel a third of a turn. A third of 300 turns is 100 turns, the same move as Pl. 04.",
      },
      {
        text: 'Add units: the wheel spins at 100 RPM.',
        why: 'Turns per minute in, turns per minute out. The fraction is teeth over teeth, so it has no units.',
      },
    ],
    check: 'Small gear driving a big gear should be slower: 100 RPM is less than 300 RPM, so this makes sense. The ratio agrees too: a 3:1 reduction divides the speed by 3.',
  },
  tryIt: { templateId: 'w1.speed.slow-down', seed: 0 },
  engineersCorner: {
    title: 'Fast and weak, or slow and strong',
    body: [
      {
        kind: 'p',
        text: "A motor puts out a certain amount of power, and power is speed times twisting force, called **torque**. Gears can't add power. They can only trade speed for torque, or torque for speed. Slow the output down 3 times and it pushes about 3 times harder. The “about” is friction: real gears lose a few percent.",
      },
      {
        kind: 'p',
        text: m`VEX robots make this easy to see. The V5 Smart Motor takes swappable gear cartridges. The slowest gives 100 RPM through a 36:1 reduction. The fastest gives 600 RPM through 6:1. Work backward and both give the same motor speed inside: $36 \times 100$ and $6 \times 600$ both equal 3,600 RPM. Same motor, different trade. The 100 RPM cartridge is meant for arms and lifts that need push. The 600 RPM one is meant for intake rollers and flywheels that need speed. In principle it turns 6 times faster with a sixth of the torque.`,
      },
      {
        kind: 'p',
        text: "Drivetrains face the same choice. Gear a robot's wheels for speed and it crosses the field quickly but bogs down when it has to push another robot or climb a ramp. Gear it for torque and it wins the shoving match but crawls. Teams pick a ratio for the job, and some build two-speed gearboxes to get both, just like a car.",
      },
      {
        kind: 'p',
        text: "You've felt this in cars and tools. First gear is slow and strong for pulling away up a hill; top gear is fast and gentle for cruising. A cordless drill's low setting drives screws with lots of torque, and its high setting spins faster for drilling.",
      },
      {
        kind: 'p',
        text: 'Car spec sheets give torque in pound-feet, and gears multiply it the same way they divide speed. Take the 3:1 first gear from Pl. 04: an engine making 300 pound-feet sends about 900 down the driveshaft, and the 4:1 axle multiplies that again before it reaches the tires. Same engine, far more push. That is why first gear can climb a hill that top gear would stall on.',
      },
      {
        kind: 'p',
        text: 'So every gear-speed answer comes with a twin. A 3:1 reduction turns the wheel 3 times slower and makes it push about 3 times harder. If a design needs more speed and more push from the same motor, no gear can deliver both. You need a more powerful motor.',
      },
    ],
  },
  sources: [SRC.multiplyFractions, SRC.ratiosAndRate, SRC.rotationalPower],
};
