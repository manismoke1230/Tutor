/* DEV + TESTS ONLY. A small but realistic content registry for the session:
 * two skills (Pl. 05 gear speed, Pl. 06 working backward), their lessons, one
 * practice template each (with guided steps, hints, a full solution and a
 * misconception-aware diagnose), and every mistake pattern.
 * The template ids match the real ones, so the dev preview can fill gaps in
 * the real registry while the generators are being written. */
import type {
  AnswerSpec, ContentRegistry, ContextId, Diagnosis, Lesson, MistakeInfo, MistakeTag, ParsedAnswer, ProblemInstance, ProblemTemplate, SkillDef,
  SkillId,
} from '../types';
import { checkAnswer, fmt, frac, simplify, texFrac, texNum, valueIs } from '../engine/answer';
import { createRng } from '../engine/rng';

/* ── Skills ─────────────────────────────────────────────────────────── */

export const MOCK_SKILLS: SkillDef[] = [
  {
    id: 'w1.gear-speed',
    week: 1,
    plate: 'Pl. 05',
    title: 'Gear ratios: how fast the wheel spins',
    summary: 'Work out how fast a driven gear turns from the motor speed and both tooth counts.',
    prereqs: [],
    lessonId: 'mock.lesson.gear-speed',
    templateIds: ['w1.speed.slow-down'],
    engineerUse: 'Sizing the gear train between a motor and a robot wheel.',
    estMinutes: 25,
  },
  {
    id: 'w1.work-backward',
    week: 1,
    plate: 'Pl. 06',
    title: 'Working backward from a target speed',
    summary: 'Choose a gear size that gives the speed you need.',
    prereqs: ['w1.gear-speed'],
    lessonId: 'mock.lesson.work-backward',
    templateIds: ['w1.back.teeth-for-ratio'],
    engineerUse: 'Picking a gear so an arm moves at a safe speed.',
    estMinutes: 25,
  },
];

/* ── Template: w1.speed.slow-down ───────────────────────────────────── */

interface SpeedNumbers {
  driver: number;
  driven: number;
  rpm: number;
}

/** Seed 0 is the lesson try-it (SPEC §4); 1–9 are hand-picked; ≥ 10 random. */
const SPEED_CURATED: SpeedNumbers[] = [
  { driver: 10, driven: 25, rpm: 200 },
  { driver: 15, driven: 45, rpm: 240 },
  { driver: 12, driven: 30, rpm: 250 },
  { driver: 16, driven: 40, rpm: 150 },
  { driver: 20, driven: 60, rpm: 360 },
  { driver: 14, driven: 42, rpm: 210 },
  { driver: 18, driven: 45, rpm: 200 },
  { driver: 10, driven: 40, rpm: 320 },
  { driver: 24, driven: 60, rpm: 150 },
  { driver: 12, driven: 48, rpm: 400 },
];

const SPEED_SKINS: Record<string, { lead: (n: SpeedNumbers) => string; out: string; names: [string, string] }> = {
  robot: {
    lead: (n) => `A robot's ${n.driver}-tooth motor gear spins at ${fmt(n.rpm)} RPM and drives a ${n.driven}-tooth wheel gear.`,
    out: 'wheel',
    names: ['motor', 'wheel'],
  },
  car: {
    lead: (n) => `On a test rig, a ${n.driver}-tooth gear on the engine shaft turns at ${fmt(n.rpm)} RPM and drives a ${n.driven}-tooth gear on the output shaft.`,
    out: 'output shaft',
    names: ['engine', 'output'],
  },
  drill: {
    lead: (n) => `A cordless drill's ${n.driver}-tooth motor gear spins at ${fmt(n.rpm)} RPM and drives a ${n.driven}-tooth chuck gear.`,
    out: 'chuck',
    names: ['motor', 'chuck'],
  },
  lego: {
    lead: (n) => `A LEGO motor turns a ${n.driver}-tooth gear at ${fmt(n.rpm)} RPM, and it drives a ${n.driven}-tooth gear on the axle.`,
    out: 'axle',
    names: ['motor', 'axle'],
  },
};

function speedNumbers(seed: number): SpeedNumbers {
  if (seed >= 0 && seed < SPEED_CURATED.length) return SPEED_CURATED[seed];
  const rng = createRng(seed);
  const driver = rng.pick([8, 10, 12, 14, 15, 16, 18, 20, 24]);
  const factor = rng.pick([2, 3, 4, 5]);
  const out = rng.int(4, 30) * 5;
  return { driver, driven: driver * factor, rpm: out * factor };
}

function speedDiagnose(n: SpeedNumbers, out: string, answer: AnswerSpec) {
  return (p: ParsedAnswer): Diagnosis => {
    if (!p.ok) return checkAnswer(p, answer);
    const flipped = (n.rpm * n.driven) / n.driver;
    if (valueIs(p, flipped) && !valueIs(p, answer.value)) {
      return {
        correct: false,
        tag: 'flipped-ratio',
        feedback: `You did $${texNum(n.rpm)} \\times ${texFrac(n.driven, n.driver)}$, so the fraction got flipped. Quick check: a small gear driving a bigger one should make it slower, but ${fmt(flipped)} is faster than the motor. Think about one motor turn: it pushes ${n.driver} teeth, and the ${out} needs ${n.driven} for a full turn. So how much of a turn does the ${out} make? Try again.`,
      };
    }
    if (valueIs(p, n.rpm / n.driven) || valueIs(p, n.rpm / n.driver)) {
      return {
        correct: false,
        tag: 'used-one-count',
        feedback: `Each motor turn moves ${n.driver} teeth, not 1. Go back to step 1 of the example.`,
      };
    }
    if (valueIs(p, n.rpm * n.driver)) {
      return {
        correct: false,
        tag: 'numerator-only',
        feedback: `You multiplied by ${n.driver} but never divided by ${n.driven}. A fraction of a turn has a top and a bottom: use both.`,
      };
    }
    return checkAnswer(p, answer);
  };
}

function generateSpeed(seed: number, context?: ContextId): ProblemInstance {
  const ctx: ContextId = context && SPEED_SKINS[context] ? context : 'robot';
  const skin = SPEED_SKINS[ctx];
  const n = speedNumbers(seed);
  const [a, b] = simplify(n.driver, n.driven);
  const output = (n.rpm * n.driver) / n.driven;
  const answer: AnswerSpec = { kind: 'number', value: output, unit: 'RPM', placeholder: 'like 120' };
  const diagnose = speedDiagnose(n, skin.out, answer);
  const turnAnswer: AnswerSpec = { kind: 'fraction', value: n.driver / n.driven, num: a, den: b, unit: 'of a turn', placeholder: 'like 1/3' };
  const similar = n.driver === 12 && n.driven === 36 ? { d: 8, D: 32, r: 400 } : { d: 12, D: 36, r: 300 };
  const [sa, sb] = simplify(similar.d, similar.D);
  return {
    id: `w1.speed.slow-down:${seed}:${ctx}`,
    templateId: 'w1.speed.slow-down',
    skillId: 'w1.gear-speed',
    seed,
    context: ctx,
    prompt: `${skin.lead(n)} How fast does the ${skin.out} turn?`,
    figure: { kind: 'gear-pair', driverTeeth: n.driver, drivenTeeth: n.driven, names: skin.names },
    answer,
    steps: [
      {
        id: 'turn-fraction',
        prompt: `One motor turn pushes ${n.driver} teeth past the contact point. The ${skin.out} gear needs ${n.driven} teeth for a full turn. What fraction of a turn does the ${skin.out} make for each motor turn?`,
        answer: turnAnswer,
        why: `Teeth pass one for one, so ${n.driver} of the ${n.driven} teeth go by: ${frac(n.driver, n.driven)}${a !== n.driver ? `, which is ${frac(a, b)}` : ''} of a turn.`,
        diagnose: (p) =>
          valueIs(p, n.driven / n.driver)
            ? {
                correct: false,
                tag: 'flipped-fraction',
                feedback: `That fraction is upside down. The ${skin.out} makes less than one turn for each motor turn, so the fraction must be less than 1. The teeth the motor pushes go on top.`,
              }
            : null,
      },
      {
        id: 'speed',
        prompt: `The motor makes ${fmt(n.rpm)} turns a minute, and each one turns the ${skin.out} ${frac(a, b)} of a turn. How many turns a minute does the ${skin.out} make?`,
        answer,
        why: `${fmt(n.rpm)} turns a minute, each worth ${frac(a, b)} of a turn: $${texNum(n.rpm)} \\times ${texFrac(a, b)} = ${texNum(output)}$. Slower than the motor, as it should be.`,
        diagnose: (p) => diagnose(p),
      },
    ],
    hints: {
      bigIdea: {
        text: 'When a small gear drives a bigger one, the bigger one turns **slower**. Each tooth the small gear pushes moves exactly one tooth on the big gear, so count teeth, not turns.',
        figure: { kind: 'fraction-turn', teeth: n.driven, count: n.driver, name: `${skin.out} gear` },
      },
      firstStep: `Start with one motor turn: ${n.driver} teeth pass the contact point. What fraction of the ${skin.out} gear's ${n.driven} teeth is that?`,
      similar: {
        prompt: `A ${similar.d}-tooth motor gear at ${fmt(similar.r)} RPM drives a ${similar.D}-tooth gear. How fast does the big gear turn?`,
        steps: [
          `One motor turn moves ${frac(similar.d, similar.D)} $= ${texFrac(sa, sb)}$ of a turn of the big gear.`,
          `$${texNum(similar.r)} \\times ${texFrac(sa, sb)} = ${texNum((similar.r * sa) / sb)}$`,
        ],
        answer: `${fmt((similar.r * sa) / sb)} RPM`,
      },
    },
    solution: [
      `One motor turn pushes **${n.driver} teeth** past the contact point.`,
      `The ${skin.out} gear needs ${n.driven} teeth for a full turn, so it turns $${texFrac(n.driver, n.driven)}${a !== n.driver ? ` = ${texFrac(a, b)}` : ''}$ of a turn.`,
      `$${texNum(n.rpm)} \\times ${texFrac(a, b)} = ${texNum(output)}$`,
      `The ${skin.out} turns at **${fmt(output)} RPM**. Sense check: slower than ${fmt(n.rpm)}, as it should be when a small gear drives a big one.`,
    ],
    diagnose,
  };
}

export const MOCK_SPEED_TEMPLATE: ProblemTemplate = {
  id: 'w1.speed.slow-down',
  skillId: 'w1.gear-speed',
  contexts: ['robot', 'car', 'drill', 'lego'],
  targets: ['flipped-ratio', 'used-one-count', 'numerator-only', 'flipped-fraction'],
  generate: generateSpeed,
};

/* ── Template: w1.back.teeth-for-ratio ──────────────────────────────── */

const BACK_CURATED: { k: number; driver: number }[] = [
  { k: 4, driver: 12 },
  { k: 4, driver: 16 },
  { k: 3, driver: 14 },
  { k: 5, driver: 10 },
  { k: 2, driver: 18 },
  { k: 4, driver: 10 },
  { k: 3, driver: 16 },
  { k: 6, driver: 8 },
  { k: 5, driver: 12 },
  { k: 2, driver: 24 },
];

const BACK_SKINS: Record<string, { thing: string }> = {
  arm: { thing: 'robot arm' },
  robot: { thing: "robot's lifting winch" },
  printer: { thing: "3D printer's filament roller" },
};

function generateBack(seed: number, context?: ContextId): ProblemInstance {
  const ctx: ContextId = context && BACK_SKINS[context] ? context : 'arm';
  const { thing } = BACK_SKINS[ctx];
  const n = seed >= 0 && seed < BACK_CURATED.length ? BACK_CURATED[seed] : (() => {
    const rng = createRng(seed);
    return { k: rng.pick([2, 3, 4, 5, 6]), driver: rng.pick([8, 10, 12, 14, 15, 16, 18, 20]) };
  })();
  const teeth = n.k * n.driver;
  const answer: AnswerSpec = { kind: 'number', value: teeth, unit: 'teeth', placeholder: 'like 40' };
  const diagnose = (p: ParsedAnswer): Diagnosis => {
    if (valueIs(p, n.driver / n.k)) {
      return {
        correct: false,
        tag: 'flipped-ratio',
        feedback: `That gear would be smaller than the motor gear, so the ${thing} would spin faster, not slower. To slow down, the driven gear needs more teeth.`,
      };
    }
    if (valueIs(p, n.driver + n.k)) {
      return { correct: false, tag: 'added-instead', feedback: `You added ${n.k}. Slowing to ${frac(1, n.k)} speed means the gear needs ${n.k} times as many teeth.` };
    }
    return checkAnswer(p, answer);
  };
  return {
    id: `w1.back.teeth-for-ratio:${seed}:${ctx}`,
    templateId: 'w1.back.teeth-for-ratio',
    skillId: 'w1.work-backward',
    seed,
    context: ctx,
    prompt: `A ${thing} must turn at ${frac(1, n.k)} of the motor's speed. The motor gear has ${n.driver} teeth. How many teeth does the driven gear need?`,
    answer,
    steps: [
      {
        id: 'times',
        prompt: `To turn ${frac(1, n.k)} as fast, the driven gear needs how many times as many teeth as the motor gear?`,
        answer: { kind: 'number', value: n.k, unit: 'times', placeholder: 'like 2' },
        why: `Speed goes down by the same factor the teeth go up. ${frac(1, n.k)} the speed means ${n.k} times the teeth.`,
      },
      {
        id: 'teeth',
        prompt: `The motor gear has ${n.driver} teeth. How many teeth does the driven gear need?`,
        answer,
        why: `$${n.driver} \\times ${n.k} = ${teeth}$ teeth.`,
        diagnose: (p) => diagnose(p),
      },
    ],
    hints: {
      bigIdea: { text: 'A bigger driven gear turns slower. If it has 3 times the teeth, it turns at a third of the speed.' },
      firstStep: `Ask: how many times bigger must the driven gear be to turn at ${frac(1, n.k)} speed?`,
      similar: {
        prompt: 'A wheel must turn at $\\frac{1}{3}$ of the motor speed with a 15-tooth motor gear. How many teeth on the wheel gear?',
        steps: ['$\\frac{1}{3}$ speed means 3 times the teeth.', '$15 \\times 3 = 45$'],
        answer: '45 teeth',
      },
    },
    solution: [
      `Turning at ${frac(1, n.k)} speed needs a gear with ${n.k} times the teeth.`,
      `$${n.driver} \\times ${n.k} = ${teeth}$`,
      `The driven gear needs **${teeth} teeth**.`,
    ],
    diagnose,
  };
}

export const MOCK_BACK_TEMPLATE: ProblemTemplate = {
  id: 'w1.back.teeth-for-ratio',
  skillId: 'w1.work-backward',
  contexts: ['arm', 'robot', 'printer'],
  targets: ['flipped-ratio', 'added-instead'],
  generate: generateBack,
};

export const MOCK_TEMPLATES: ProblemTemplate[] = [MOCK_SPEED_TEMPLATE, MOCK_BACK_TEMPLATE];

/* ── Lessons ────────────────────────────────────────────────────────── */

export const MOCK_LESSONS: Lesson[] = [
  {
    id: 'mock.lesson.gear-speed',
    skillId: 'w1.gear-speed',
    plate: 'Pl. 05',
    title: 'Gear ratios: how fast the wheel spins',
    goal: 'When a small gear drives a bigger one, the bigger one turns **slower**. You will work out exactly how much slower, from the tooth counts.',
    picture: {
      figure: { kind: 'gear-pair', driverTeeth: 12, drivenTeeth: 36, driverRpm: 300, names: ['motor', 'wheel'] },
      caption: 'Fig. 1 · 12T motor gear driving a 36T wheel gear · 3:1',
    },
    why: [
      { kind: 'p', text: 'Gears do not slip. Every time a tooth on the motor gear passes the contact point, exactly one tooth on the wheel gear passes too.' },
      {
        kind: 'p',
        text: 'So in one motor turn, **12 teeth** go by. The wheel needs **36** to go all the way around, so it only gets $\\frac{12}{36} = \\frac{1}{3}$ of the way.',
      },
      { kind: 'math', tex: '\\text{wheel RPM} = \\text{motor RPM} \\times \\frac{\\text{driver teeth}}{\\text{driven teeth}}' },
      { kind: 'note', label: 'Sense check', text: 'Small gear driving a big gear: the answer must be **slower** than the motor. Big driving small: faster.' },
    ],
    worked: {
      prompt: 'A 12-tooth motor gear spins at 300 RPM and drives a 36-tooth wheel gear. How fast does the wheel turn?',
      figure: { kind: 'gear-pair', driverTeeth: 12, drivenTeeth: 36, highlightMesh: true, animate: false, names: ['motor', 'wheel'] },
      steps: [
        { text: 'In one motor turn, 12 teeth pass the contact point.', why: 'Gears mesh tooth by tooth, so counting teeth is counting how far each gear moves.' },
        {
          text: 'The wheel needs 36 teeth for a full turn, so each motor turn gives it:',
          math: '\\frac{12}{36} = \\frac{1}{3} \\text{ of a turn}',
          why: 'Part over whole: the teeth that went by, over the teeth in a full turn. Then simplify.',
        },
        {
          text: 'The motor turns 300 times a minute, so:',
          math: '300 \\times \\frac{1}{3} = 100 \\text{ RPM}',
          why: 'Each motor turn moves the wheel a third of a turn, 300 times a minute.',
        },
      ],
      check: '100 RPM is slower than 300 RPM. A small gear driving a big one slows things down, so this makes sense.',
    },
    tryIt: { templateId: 'w1.speed.slow-down', seed: 0, context: 'robot' },
    engineersCorner: {
      title: 'Why your car has a gearbox',
      body: [
        {
          kind: 'p',
          text: 'An engine is happiest spinning between about 1,500 and 6,000 RPM, but the wheels of a car pulling out of a parking spot turn maybe 50 times a minute.',
        },
        {
          kind: 'p',
          text: 'First gear is a big reduction: roughly 3.5 to 1 in the gearbox, and about 3 to 1 more at the axle. The engine spins fast, the wheels turn slowly, and the push at the wheels goes up by about the same factor.',
        },
        { kind: 'note', label: 'Same math', text: 'Wheel speed = engine speed × (driver teeth ÷ driven teeth), once for every pair of gears.' },
      ],
    },
    sources: [{ label: 'OpenStax, Prealgebra 2e · Ratios and rate', url: 'https://openstax.org/details/books/prealgebra-2e', note: 'Rice University, CC BY 4.0' }],
  },
  {
    id: 'mock.lesson.work-backward',
    skillId: 'w1.work-backward',
    plate: 'Pl. 06',
    title: 'Working backward from a target speed',
    goal: 'Start from the speed you need and pick the gear that gives it.',
    picture: {
      figure: { kind: 'gear-pair', driverTeeth: 15, drivenTeeth: 45, names: ['motor', 'wheel'] },
      caption: 'Fig. 1 · 15T motor gear driving a 45T wheel gear · 3:1',
    },
    why: [{ kind: 'p', text: 'To turn at a third of the speed, the driven gear needs three times the teeth.' }],
    worked: {
      prompt: 'A wheel must turn at $\\frac{1}{3}$ of the motor speed. The motor gear has 15 teeth. How many teeth on the wheel gear?',
      steps: [
        { text: 'A third of the speed means three times the teeth.', why: 'Speed goes down by the factor the teeth go up.' },
        { text: 'Multiply:', math: '15 \\times 3 = 45', why: 'Three times 15 teeth.' },
      ],
      check: '45 teeth is bigger than 15, so the wheel turns slower. Good.',
    },
    tryIt: { templateId: 'w1.back.teeth-for-ratio', seed: 0, context: 'arm' },
    engineersCorner: {
      title: 'Picking a gear for a robot arm',
      body: [{ kind: 'p', text: 'Arms move slowly and carefully, so their gears are big reductions.' }],
    },
    sources: [],
  },
];

/* ── Mistakes ───────────────────────────────────────────────────────── */

const MISTAKE_NAMES: Partial<Record<MistakeTag, [string, string]>> = {
  'flipped-fraction': ['Flipped the fraction', 'Wrote the fraction upside down.'],
  'flipped-ratio': ['Flipped the ratio', 'Used the gear ratio upside down, so slower became faster.'],
  'not-simplified': ['Not in lowest terms', 'Right value, but it could be simpler.'],
  'partly-simplified': ['Simplified part way', 'Divided by a common factor, but not the biggest one.'],
  'one-part-only': ['Changed only one part', 'Changed only the top or only the bottom of a fraction.'],
  'added-instead': ['Added instead of multiplied', 'Added or subtracted where multiplying was needed.'],
  'used-one-count': ['Used one tooth count', 'Divided by one tooth count instead of using the ratio.'],
  'multiplied-denominator': ['Multiplied by the bottom', 'Multiplied by the bottom instead of dividing.'],
  'numerator-only': ['Forgot the bottom', 'Multiplied by the top and forgot to divide by the bottom.'],
  'ratio-order': ['Ratio in the wrong order', 'Wrote 1:3 where 3:1 was meant.'],
  'full-turn-size': ['Wrong size for a full turn', 'Used 100 or 180 for a full turn instead of 360 degrees.'],
  arithmetic: ['Arithmetic slip', 'The method was right; a calculation slipped.'],
  unknown: ['Something else', 'Wrong, and no known pattern matched.'],
};

export const MOCK_MISTAKES: MistakeInfo[] = (Object.entries(MISTAKE_NAMES) as [MistakeTag, [string, string]][]).map(([tag, [name, oneLiner]]) => ({
  tag,
  name,
  oneLiner,
  fix: [{ kind: 'p', text: oneLiner }],
}));

/* ── Registry ───────────────────────────────────────────────────────── */

function need<T>(found: T | undefined, what: string): T {
  if (found === undefined) throw new Error(`Mock content not found: ${what}`);
  return found;
}

/** Build a registry from parts (the dev preview merges real and mock parts). */
export function makeRegistry(parts: { skills: SkillDef[]; lessons: Lesson[]; templates: ProblemTemplate[]; mistakes: MistakeInfo[] }): ContentRegistry {
  const { skills, lessons, templates, mistakes } = parts;
  const weeks = [...new Set(skills.map((s) => s.week))].map((w) => ({ week: w, code: `Build ${String(w).padStart(2, '0')}`, title: `Week ${w}`, blurb: '' }));
  return {
    weeks,
    week: (n: number) => need(weeks.find((w) => w.week === n), `week ${n}`),
    skills,
    skill: (id: SkillId) => need(skills.find((s) => s.id === id), `skill ${id}`),
    lessons,
    lesson: (id: string) => need(lessons.find((l) => l.id === id), `lesson ${id}`),
    lessonForSkill: (id: SkillId) => {
      const def = skills.find((s) => s.id === id);
      return need(lessons.find((l) => l.id === def?.lessonId) ?? lessons.find((l) => l.skillId === id), `lesson for ${id}`);
    },
    templates,
    template: (id: string) => need(templates.find((t) => t.id === id), `template ${id}`),
    mistakes,
    mistake: (tag: MistakeTag) => need(mistakes.find((m) => m.tag === tag), `mistake ${tag}`),
  };
}

export function createMockContent(): ContentRegistry {
  return makeRegistry({ skills: MOCK_SKILLS, lessons: MOCK_LESSONS, templates: MOCK_TEMPLATES, mistakes: MOCK_MISTAKES });
}
