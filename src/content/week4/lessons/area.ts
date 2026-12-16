/* Pl. 23 · Squared and cubed units.
 * Worked example: a 2 ft² carbon fiber sheet in square inches. Try-it: w4.area.square seed 0 (never restated here). */
import type { Lesson } from '../../../types';
import { lessonMeta, m, SRC } from './shared';

export const LESSON_AREA: Lesson = {
  ...lessonMeta('w4.area-volume-units'),
  goal: m`You can convert areas and volumes by squaring or cubing the length factor, so square feet become square inches and cc become cubic inches correctly.`,
  picture: {
    figure: { kind: 'table', head: ['', 'length', 'area', 'volume'], rows: [['1 ft', '12 in', '144 in²', '1,728 in³']] },
    caption: m`Fig. 1 · One foot, one square foot and one cubic foot, measured in inches`,
  },
  why: [
    {
      kind: 'p',
      text: m`A square foot is a square 1 foot on each side. Measured in inches it's 12 in by 12 in, and it holds $12 \times 12 = 144$ small squares, each one square inch. So 1 ft² is 144 in², not 12. A cubic foot is 12 by 12 by 12 inches and holds 1,728 cubic inches.`,
    },
    {
      kind: 'p',
      text: m`The algebra says the same thing. ft² means ft × ft, so the feet have to cancel twice: multiply by the length factor twice, which is the length factor squared. For ft³, cube it. The little power on the unit tells you the power on the factor.`,
    },
    {
      kind: 'math',
      tex: m`1\,\text{ft}^2 \times \left(\frac{12\,\text{in}}{1\,\text{ft}}\right)^2 = 144\,\text{in}^2`,
    },
    {
      kind: 'figure',
      figure: { kind: 'table', head: ['convert', 'length factor', 'area factor', 'volume factor'], rows: [['ft to in', '12', '144', '1,728'], ['yd to ft', '3', '9', '27'], ['in to cm', '2.54', '6.4516', '16.387'], ['m to cm', '100', '10,000', '1,000,000']] },
      caption: m`Fig. 2 · Square the factor for areas, cube it for volumes`,
    },
    {
      kind: 'note',
      label: 'Engine sizes',
      text: m`Engine displacement is a volume, given in cc (cubic centimeters, the same as mL), in liters, or in cubic inches. 1 L is 1,000 cc, and 1 L is about 61.02 in³.`,
    },
  ],
  worked: {
    prompt: m`A sheet of carbon fiber for a robot chassis covers 2 ft². How many square inches is that?`,
    figure: { kind: 'unit-chain', start: '2 ft²', steps: [{ factor: '(12 in / 1 ft)²', to: '? in²' }] },
    steps: [
      {
        text: m`Square feet are ft × ft, so the feet have to cancel twice. Use the length factor squared.`,
        math: m`\left(\frac{12\,\text{in}}{1\,\text{ft}}\right)^2`,
        why: m`One factor of $\frac{12\,\text{in}}{1\,\text{ft}}$ cancels one foot. Squaring it cancels both and leaves in².`,
      },
      {
        text: m`Work out the area factor.`,
        math: m`12^2 = 144, \text{ so } 1\,\text{ft}^2 = 144\,\text{in}^2`,
        why: m`A square foot is 12 in by 12 in, and that holds 144 square inches.`,
      },
      {
        text: m`Multiply.`,
        math: m`2 \times 144 = 288\,\text{in}^2`,
        why: m`Two square feet, each holding 144 square inches.`,
      },
    ],
    check: m`Sense check: using just 12 would give 24 in², a square under 5 inches on a side, much too small for a sheet that covers 2 ft².`,
  },
  tryIt: { templateId: 'w4.area.square', seed: 0 },
  engineersCorner: {
    title: 'Cubic inches, cc and liters',
    body: [
      {
        kind: 'p',
        text: m`An engine's displacement is the volume its pistons sweep as they travel from the bottom of their stroke to the top, added up over all the cylinders. It's the single number most people use to say how big an engine is, and it comes in three units depending on who's talking.`,
      },
      {
        kind: 'p',
        text: m`Classic American V8s were named in cubic inches: the 302, the 350, the 427, the 454. Modern carmakers use liters, so the same size class shows up as a 5.0, a 5.7 or a 6.2. Motorcycles, dirt bikes and kart engines use cubic centimeters: a kart's 212 cc engine is about a fifth of a liter. Since 1 L = 1,000 cc exactly, liters and cc are a metric slide. Liters to cubic inches needs the cube of the inch: one inch is 2.54 cm, so one cubic inch is $2.54^3 \approx 16.39$ cc, and a liter is about 61.02 cubic inches.`,
      },
      {
        kind: 'p',
        text: m`The squared-and-cubed idea shows up all over a machine. A radiator sheds heat through its front area, so a bigger core is measured in square inches. A piston's push is pressure times area: 100 psi on a piston face of 12 square inches is 1,200 pounds of force. Sheet metal and carbon fiber are sold by area, and filament use is measured by volume. Mix up the power on a unit and the answer is off by a factor of 12, 144 or 1,728.`,
      },
      {
        kind: 'p',
        text: m`Later in the course you'll compute displacement yourself from an engine's bore and stroke, the width of the cylinder and the distance the piston travels. The volume will come out in cubic inches or cubic centimeters, depending on which unit you measured in, and this lesson is how you'll turn it into the number on the spec sheet.`,
      },
    ],
  },
  sources: [SRC.volume, SRC.measurement],
};
