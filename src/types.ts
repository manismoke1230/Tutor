/* ════════════════════════════════════════════════════════════════════════════
 * Torque: shared contracts.
 *
 * Every module codes against these types. Do not change a type here without
 * telling the integrator (the main session): other modules are written in
 * parallel against exactly these shapes.
 * ════════════════════════════════════════════════════════════════════════════ */

/** Local calendar date "YYYY-MM-DD" in the viewer's own time zone.
 *  Always build it with src/engine/dates.ts (never Date.toISOString). */
export type LocalDate = string;

/** ISO 8601 timestamp, from new Date().toISOString(). */
export type Timestamp = string;

/* ──────────────────────────────────────────────────────────────────────────
 * Rich text ("TML")
 *
 * Lesson and problem text is a plain string with two kinds of markup:
 *   • Math between single dollar signs is LaTeX, rendered to MathML by temml:
 *       "So one motor turn moves the wheel $\\frac{12}{36}$ of a turn."
 *     Use \\frac{a}{b}, \\times, \\div, \\cdot, =, \\text{RPM}, \\approx, \\to,
 *     ^{2}, \\sqrt{}. Keep math short; put words outside the dollars.
 *   • **double asterisks** for bold emphasis. Nothing else (no HTML, no links).
 * A literal dollar sign is written \\$ (we never need money in week 1).
 * Render with renderTML() from src/ui/math.ts.
 * ────────────────────────────────────────────────────────────────────────── */
export type TML = string;

/** A block of lesson content. */
export type Block =
  | { kind: 'p'; text: TML }
  /** Display math on its own line, centered. LaTeX without dollar signs. */
  | { kind: 'math'; tex: string }
  /** Catalogue-style annotated note with a small label, e.g. label "Note" or "Watch for". */
  | { kind: 'note'; label: string; text: TML }
  /** A diagram with a catalogue caption, e.g. "Fig. 2 · 10T driving 25T". */
  | { kind: 'figure'; figure: FigureSpec; caption: TML }
  | { kind: 'list'; items: TML[] };

/* ──────────────────────────────────────────────────────────────────────────
 * Figures. Rendered by src/viz as thin white line drawings on black
 * (blueprint style) that draw themselves in. All sizes are abstract; the
 * renderer fits the figure to its container.
 * ────────────────────────────────────────────────────────────────────────── */
export type FigureSpec =
  /** Two meshing gears, driver on the left. Optional RPM readouts and spin. */
  | {
      kind: 'gear-pair';
      driverTeeth: number;
      drivenTeeth: number;
      driverRpm?: number;
      /** Show tooth-count labels like "12T" (default true). */
      labels?: boolean;
      /** Highlight teeth passing the contact point (default false). */
      highlightMesh?: boolean;
      /** Spin the gears at a speed proportional to RPM (default true; off under reduced motion). */
      animate?: boolean;
      /** Optional short names under each gear, e.g. ["motor", "wheel"]. */
      names?: [string, string];
    }
  /** A row of gears meshing left to right (for later weeks / previews). */
  | { kind: 'gear-train'; teeth: number[]; driverRpm?: number; names?: string[] }
  /** One gear with `count` of its `teeth` highlighted: "what fraction of a turn". */
  | { kind: 'fraction-turn'; teeth: number; count: number; name?: string }
  /** Two horizontal bars of lengths a and b side by side, labeled (ratio a:b). */
  | { kind: 'ratio-bars'; a: number; b: number; labelA: string; labelB: string }
  /** A bar of `total` split into `parts` equal pieces with `take` of them marked
   *  (multiplying by a fraction: 300 × 1/3). `unit` labels the total, e.g. "RPM". */
  | { kind: 'split-bar'; total: number; parts: number; take: number; unit?: string }
  /** Interactive: sliders for both tooth counts, live wheel RPM and push (torque) bar.
   *  The learner predicts before dragging. */
  | { kind: 'gear-lab'; driverTeeth: number; drivenTeeth: number; driverRpm: number; minTeeth: number; maxTeeth: number }
  /* ── Weeks 2–12. Labels in figures are PLAIN text (unicode ok: √ ² ³ θ ° π · × − ≤ ≥), never TML. ── */
  /** Stacked bars, one per fraction, all the same full length, each split into `parts` with `take`
   *  shaded: comparing and adding fractions (3/8 vs 5/16). `label` sits left of the bar ("3/8"). */
  | { kind: 'fraction-bars'; rows: { parts: number; take: number; label?: string }[] }
  /** A number line. `ticks` every `step` from min to max; tick labels as whole numbers, or as
   *  fractions over `den`. `marks` are dots with labels; `jumps` are arcs above the line (adding,
   *  subtracting, steps of a rate); `ray` shades an inequality (open or closed dot). */
  | {
      kind: 'number-line';
      min: number;
      max: number;
      step: number;
      den?: number;
      marks?: { at: number; label?: string }[];
      jumps?: { from: number; to: number; label?: string }[];
      ray?: { from: number; dir: 'left' | 'right'; closed: boolean };
    }
  /** A coordinate plane with a light grid. Plots draw in order; `slopeTriangle` draws the rise/run
   *  steps between two points with "rise" and "run" labels (or `riseLabel`/`runLabel`). */
  | {
      kind: 'coord-plane';
      x: [number, number];
      y: [number, number];
      /** Grid spacing (default 1). */
      grid?: number;
      axisLabels?: [string, string];
      points?: { x: number; y: number; label?: string; open?: boolean }[];
      plots?: PlotSpec[];
      slopeTriangle?: { from: [number, number]; to: [number, number]; riseLabel?: string; runLabel?: string };
    }
  /** A right triangle: legs a (horizontal) and b (vertical), hypotenuse c, right angle marked.
   *  Each side label is text like "3 m", "x" or "?" (omit to leave unlabeled). `angle` marks the
   *  angle at the bottom-left (between a and c) or the top (between b and c) with a label like "θ"
   *  or "30°". `skin` adds a light outline: a ramp with a cart, a ladder against a wall, a robot arm. */
  | {
      kind: 'right-triangle';
      a?: string;
      b?: string;
      c?: string;
      /** Relative leg lengths for the drawing (default 4 and 3). */
      shape?: [number, number];
      angle?: { at: 'base' | 'top'; label: string };
      skin?: 'plain' | 'ramp' | 'ladder' | 'arm';
    }
  /** A circle or wheel with its radius, diameter and/or circumference marked. `roll` draws the
   *  wheel rolling one turn along the ground with the distance labeled (circumference = distance). */
  | {
      kind: 'circle';
      show: ('radius' | 'diameter' | 'circumference')[];
      radiusLabel?: string;
      diameterLabel?: string;
      circumferenceLabel?: string;
      wheel?: boolean;
      roll?: boolean;
    }
  /** An engine cylinder in section: bore (diameter) across, stroke (piston travel) down. */
  | { kind: 'cylinder'; boreLabel: string; strokeLabel: string; volumeLabel?: string }
  /** A row of boxes joined by arrows: a unit-conversion chain. Each step multiplies by `factor`
   *  (plain text like "5280 ft / 1 mi"). */
  | { kind: 'unit-chain'; start: string; steps: { factor: string; to: string }[] }
  /** A balance scale: an equation as two pans that must stay level. Plain text on each pan. */
  | { kind: 'balance'; left: string; right: string; note?: string }
  /** A force (or velocity) arrow at `angleDeg` above horizontal with its x and y components drawn
   *  as dashed arrows. Labels like "120 N", "Fx = ?", "Fy". */
  | { kind: 'vector'; angleDeg: number; magLabel?: string; xLabel?: string; yLabel?: string; showComponents?: boolean }
  /** A powers-of-ten ruler from 10^from to 10^to, with labeled marks ("engine RPM", "kilo"). */
  | { kind: 'powers-of-ten'; from: number; to: number; marks?: { exp: number; label: string }[] }
  /** A small table (function tables, unit rates, data). Plain text cells; `highlight` marks a row. */
  | { kind: 'table'; head: string[]; rows: string[][]; highlight?: number }
  /** Two similar triangles, small and big, with side labels (plain text, "?" for unknowns). */
  | { kind: 'similar-triangles'; small: [string, string, string]; big: [string, string, string] }
  /** A crank and piston (slider-crank) with the crank at `angleDeg`; labels for the crank radius and
   *  the height of the crank pin. Spins slowly when `animate` (off under reduced motion). */
  | { kind: 'crank'; angleDeg: number; radiusLabel?: string; heightLabel?: string; animate?: boolean }
  /** A bar showing a percent of a whole: the whole is 100%, `percent` of it shaded, with labels. */
  | { kind: 'percent-bar'; percent: number; wholeLabel?: string; partLabel?: string };

/** One thing drawn on a coordinate plane. */
export type PlotSpec =
  | { kind: 'line'; m: number; b: number; label?: string; dashed?: boolean }
  | { kind: 'vline'; x: number; label?: string; dashed?: boolean }
  | { kind: 'segment'; from: [number, number]; to: [number, number]; label?: string; dashed?: boolean }
  | { kind: 'polyline'; pts: [number, number][]; label?: string; dashed?: boolean }
  /** y = a·x² + b·x + c */
  | { kind: 'quadratic'; a: number; b: number; c: number; label?: string; dashed?: boolean }
  /** y = a · base^x */
  | { kind: 'exp'; a: number; base: number; label?: string; dashed?: boolean }
  /** Shade the half-plane above or below y = m·x + b (inequalities). */
  | { kind: 'shade'; m: number; b: number; side: 'above' | 'below' };

/* ──────────────────────────────────────────────────────────────────────────
 * Skills, lessons and content
 * ────────────────────────────────────────────────────────────────────────── */

/** Week 1 skill ids, in teaching order. */
export type Week1SkillId =
  | 'w1.fraction-of-turn'
  | 'w1.simplify'
  | 'w1.ratio'
  | 'w1.multiply-fraction'
  | 'w1.gear-speed'
  | 'w1.work-backward';

/** Every skill id is "w<week>.<slug>", e.g. "w4.chain-conversion". Week 1's ids are listed above;
 *  later weeks define theirs in src/content/week<N>/skills.ts. */
export type SkillId = Week1SkillId | `w${number}.${string}`;

export const WEEK1_SKILLS: readonly SkillId[] = [
  'w1.fraction-of-turn',
  'w1.simplify',
  'w1.ratio',
  'w1.multiply-fraction',
  'w1.gear-speed',
  'w1.work-backward',
] as const;

/** Problem "skins": the real-world setting of a problem. Mastery needs ≥2 distinct contexts. */
export type Week1ContextId = 'robot' | 'car' | 'bike' | 'lego' | 'drill' | 'printer' | 'engine' | 'arm';
export type ContextId =
  | Week1ContextId
  /** Added for weeks 2–12. */
  | 'kart' | 'drone' | 'shop' | 'truck' | 'race';

export interface SkillDef {
  id: SkillId;
  week: number;
  /** Catalogue plate label, e.g. "Pl. 01". */
  plate: string;
  /** Sentence case, short: "Fractions as parts of a turn". */
  title: string;
  /** One plain-English line: what you'll be able to do. */
  summary: string;
  prereqs: SkillId[];
  lessonId: string;
  /** Practice templates for this skill. Together they must cover ≥2 contexts. */
  templateIds: string[];
  /** One line: where a mechanical engineer uses this. */
  engineerUse: string;
  /** Lesson + practice time estimate in minutes (used by the Today plan). */
  estMinutes: number;
  /** How central this skill is to the ALEKS placement test: 0 not on it, 1 touches it, 2 on it, 3 core.
   *  Drives the "ALEKS readiness" estimate. Default 0. */
  aleks?: 0 | 1 | 2 | 3;
  /** The template the placement check uses to probe this skill (default templateIds[0]). */
  placementTemplate?: string;
}

/** One week of the course ("Build 02 · Fraction operations"). */
export interface WeekDef {
  week: number;
  /** "Build 02" */
  code: string;
  /** Sentence case: "Fraction operations". */
  title: string;
  /** One line for the library: what this build is for. */
  blurb: string;
}

export interface WorkedStep {
  text: TML;
  /** Optional display math for the step (LaTeX, no dollar signs). */
  math?: string;
  /** Shown when the learner taps "why?" on this step. */
  why: TML;
}

export interface SourceRef {
  label: string;
  url: string;
  note?: string;
}

export interface Lesson {
  id: string;
  skillId: SkillId;
  plate: string;
  title: string;
  /** Plain-English goal, one sentence: "When one gear drives another, ...". */
  goal: TML;
  /** First thing on screen: the picture. */
  picture: { figure: FigureSpec; caption: TML };
  /** "Why it works": the theory, 2–5 short blocks. */
  why: Block[];
  /** Worked example: every step has a "why?". `check` is the sense-check line. */
  worked: { prompt: TML; figure?: FigureSpec; steps: WorkedStep[]; check?: TML };
  /** The first guided problem after the example (a template + fixed seed). */
  tryIt: { templateId: string; seed: number; context?: ContextId };
  /** "Engineer's corner": about a 3-minute read tying it to cars, engines, robots. */
  engineersCorner: { title: string; body: Block[] };
  sources: SourceRef[];
}

/** Mistake patterns the site tracks. Every diagnosis maps a wrong answer to one.
 *  The list is the contract: weeks 2–12 write a MistakeInfo for each tag they introduce. */
export const MISTAKE_TAGS = [
  /* Week 1 */
  'flipped-fraction',        // wrote the fraction upside down (36/12 instead of 12/36)
  'flipped-ratio',           // used a gear ratio upside down (faster when it should be slower)
  'not-simplified',          // right value, not in lowest terms
  'partly-simplified',       // divided by a common factor, but not the greatest one
  'one-part-only',           // changed only the top or only the bottom of a fraction
  'added-instead',           // added or subtracted where multiplying or dividing was needed
  'used-one-count',          // divided by one tooth count instead of using the ratio (200 ÷ 25)
  'multiplied-denominator',  // multiplied by the bottom instead of dividing (300 × 3)
  'numerator-only',          // multiplied by the top and forgot to divide by the bottom
  'ratio-order',             // wrote a ratio in the wrong order (1:3 instead of 3:1)
  'full-turn-size',          // used 100 or 180 for a full turn instead of 360 degrees
  /* Week 2 · fraction operations */
  'across-add',              // added tops and bottoms straight across (1/4 + 1/2 = 2/6)
  'mixed-number',            // lost or mishandled the whole part of a mixed number
  'no-flip-divide',          // divided fractions without flipping the second one (or flipped the first)
  'decimal-place',           // decimal point or power of ten in the wrong place
  /* Week 3 · ratios, rates, proportions, percents */
  'proportion-setup',        // set up a proportion with mismatched or upside-down parts
  'percent-base',            // took the percent of the wrong amount (percent change from the new value)
  'percent-as-whole',        // used 15 instead of 0.15 for 15%
  /* Week 4 · units */
  'conversion-flipped',      // used a conversion factor upside down
  'missed-conversion',       // skipped one link in a conversion chain
  'squared-units',           // converted area or volume with the plain length factor
  /* Week 5 · expressions and formulas */
  'sign-error',              // lost or flipped a negative sign
  'order-of-operations',     // did operations in the wrong order
  'distribution',            // multiplied only the first term in brackets (or dropped a sign doing it)
  'inverse-operation',       // undid a step with the wrong operation when solving or rearranging
  /* Week 6 · lines */
  'slope-flipped',           // used run over rise
  'slope-sign',              // slope with the wrong sign
  'intercept',               // wrong or swapped y-intercept
  /* Week 7 · exponents and roots */
  'exponent-rule',           // multiplied exponents where they add (or added where they multiply)
  'negative-exponent',       // treated a negative exponent as a negative number
  'sci-form',                // right value, but not in scientific notation (first part not 1 to 10)
  /* Week 8 · Pythagoras and geometry */
  'added-sides',             // added the legs instead of using a² + b² = c²
  'forgot-root',             // stopped at c² (or a²) and forgot the square root
  'radius-diameter',         // mixed up radius and diameter
  /* Week 9 · trig */
  'trig-ratio',              // used the wrong ratio (sine where cosine fits)
  'angle-mode',              // mixed up degrees and radians
  'inverse-trig',            // used sin where sin⁻¹ was needed (or the other way)
  /* Week 10 · functions */
  'swapped-xy',              // mixed up input and output (x and y)
  /* Week 11 · systems and inequalities */
  'inequality-flip',         // forgot to flip the inequality after multiplying or dividing by a negative
  'partial-solution',        // found only one variable (or one of two solutions)
  /* Week 12 · quadratics and precalculus */
  'factor-sign',             // factored with the wrong signs
  'growth-decay',            // used 1 + r for decay or 1 − r for growth
  /* Any week */
  'arithmetic',              // the method was right; a calculation slipped
  'unknown',                 // wrong, and no known pattern matched
] as const;

export type MistakeTag = (typeof MISTAKE_TAGS)[number];

export interface MistakeInfo {
  tag: MistakeTag;
  /** Notebook title, sentence case: "Flipped the ratio". */
  name: string;
  /** One line describing the pattern. */
  oneLiner: string;
  /** The one-minute fix: a short re-explanation with a picture where useful. */
  fix: Block[];
}

/* ──────────────────────────────────────────────────────────────────────────
 * Problems
 * ────────────────────────────────────────────────────────────────────────── */

/** number · fraction · ratio: typed. choice: buttons (pick one). pair: an ordered pair "(2, 5)".
 *  set: several numbers in any order, like the two solutions of a quadratic "−3, 2". */
export type AnswerKind = 'number' | 'fraction' | 'ratio' | 'choice' | 'pair' | 'set';

export interface AnswerSpec {
  kind: AnswerKind;
  /** Canonical numeric value. For a ratio a:b this is a/b. */
  value: number;
  /** Fraction answers: canonical numerator/denominator in lowest terms. */
  num?: number;
  den?: number;
  /** Ratio answers: canonical a and b in lowest terms (a:b). */
  a?: number;
  b?: number;
  /** If true, an equivalent answer not in lowest terms is NOT correct (diagnosed not-simplified). */
  requireSimplest?: boolean;
  /** Absolute tolerance for decimal answers. Default: 1e-9 × max(1, |value|). Rounded answers
   *  (trig, roots, conversions) set this, e.g. 0.05 for "to one decimal place". */
  tolerance?: number;
  /** choice: the options as TML, shown as buttons in this order. `value` is the right index. */
  choices?: TML[];
  /** pair: the ordered pair (x, y). `value` is x. */
  x?: number;
  y?: number;
  /** set: the numbers in any order (no repeats). `value` is the first. */
  values?: number[];
  /** number: the answer must be written in scientific notation (else "almost", tag sci-form). */
  requireSci?: boolean;
  /** Extra touch keys beside the input (the iPhone number pad has no minus, comma or root sign),
   *  e.g. ['−', '√']. Unset: keys that fit the kind ('/' and '−' for numbers and fractions,
   *  ':' for ratios, '( , )' and '−' for pairs, ',' and '−' for sets, '×10^' when requireSci). */
  keys?: string[];
  /** Shown after the input box, e.g. "RPM", "teeth", "of a turn". */
  unit?: string;
  /** Input placeholder, e.g. "like 3/4". */
  placeholder?: string;
}

/** Result of parsing what the learner typed. Produced by parseAnswer() in src/engine/answer.ts. */
export interface ParsedAnswer {
  ok: boolean;
  raw: string;
  form?: 'integer' | 'decimal' | 'fraction' | 'mixed' | 'ratio' | 'sci' | 'root' | 'pi' | 'pair' | 'list' | 'choice';
  /** Numeric value. Ratio a:b → a/b. */
  value?: number;
  /** As typed (not simplified), for fraction or mixed input (mixed converted to improper). */
  num?: number;
  den?: number;
  /** As typed, for ratio input "a:b" or "a to b". */
  a?: number;
  b?: number;
  /** pair (x, y) and list input: each number, in the order typed. */
  values?: number[];
  /** choice: the index picked. */
  choice?: number;
  /** sci input "4.5 × 10^3": 4.5 and 3. */
  mantissa?: number;
  exponent?: number;
  /** When !ok: a short, friendly message, e.g. "Type a number like 80 or a fraction like 2/5." */
  error?: string;
}

export interface Diagnosis {
  correct: boolean;
  /** Equivalent to the answer but not in the required form (e.g. not simplified). Not correct. */
  almost?: boolean;
  /** The mistake pattern, for wrong (or almost) answers. */
  tag?: MistakeTag;
  /** Shown under the learner's answer. Specific, kind, points at the step that went wrong. */
  feedback: TML;
}

export interface GuidedStep {
  id: string;
  /** "How much of a wheel turn does one motor turn make?" */
  prompt: TML;
  answer: AnswerSpec;
  /** Revealed by the "why?" button once the step is right. */
  why: TML;
  /** Step-specific misconception check. Return null to fall back to the generic checker. */
  diagnose?: (p: ParsedAnswer) => Diagnosis | null;
}

export interface Hints {
  /** Rung 1: the big idea, ideally with a picture. */
  bigIdea: { text: TML; figure?: FigureSpec };
  /** Rung 2: just the first step. */
  firstStep: TML;
  /** Rung 3: a similar problem, solved, with different numbers. */
  similar: { prompt: TML; steps: TML[]; answer: TML };
}

export interface ProblemInstance {
  /** `${templateId}:${seed}:${context}` */
  id: string;
  templateId: string;
  skillId: SkillId;
  seed: number;
  context: ContextId;
  prompt: TML;
  figure?: FigureSpec;
  /** Plain-text catalogue caption for the figure, without "Fig. 1 ·" (never the answer).
   *  Unset: a caption is made from the figure. */
  figureCaption?: string;
  answer: AnswerSpec;
  /** Guided steps for learning mode. The last step's answer equals `answer`. 1–4 steps. */
  steps: GuidedStep[];
  hints: Hints;
  /** Full worked solution lines (rung 4, behind hold-to-reveal). */
  solution: TML[];
  /** Diagnose a parsed FINAL answer. correct:true iff equivalent to `answer`
   *  (and in lowest terms when answer.requireSimplest). Never throws. */
  diagnose(p: ParsedAnswer): Diagnosis;
}

export interface ProblemTemplate {
  /** e.g. "w1.gear-speed.slow-down" */
  id: string;
  skillId: SkillId;
  /** Contexts this template can be skinned in. */
  contexts: ContextId[];
  /** Mistake tags this template's diagnose() can produce (used to pick review items for a tag). */
  targets: MistakeTag[];
  /** Deterministic: the same (seed, context) must always give the same problem. */
  generate(seed: number, context?: ContextId): ProblemInstance;
  /** ALEKS would show its on-screen calculator on a problem like this (default false). */
  calculator?: boolean;
}

/* ──────────────────────────────────────────────────────────────────────────
 * Progress state (persisted)
 * ────────────────────────────────────────────────────────────────────────── */

/**
 * locked     prerequisites not yet solid
 * ready      unlocked, lesson not started
 * learning   lesson started / practicing
 * confirming hit the solo streak; needs one more solo-correct answer on a LATER day
 * solid      can do it alone; on the spaced-review schedule
 */
export type SkillStatus = 'locked' | 'ready' | 'learning' | 'confirming' | 'solid';

/** Days between reviews, by reviewStage. */
export const REVIEW_INTERVALS: readonly number[] = [1, 3, 7, 14, 30];

/** Solo-correct answers in a row (in ≥ MASTERY_CONTEXTS contexts) to reach 'confirming'. */
export const MASTERY_STREAK = 3;
export const MASTERY_CONTEXTS = 2;

export interface SkillState {
  skillId: SkillId;
  status: SkillStatus;
  lessonDone: boolean;
  /** Consecutive solo-correct answers. Resets on a wrong answer or any hint use. */
  soloStreak: number;
  /** Distinct contexts within the current solo streak. */
  streakContexts: ContextId[];
  /** Set on entering 'confirming': the earliest LocalDate a confirming answer may happen. */
  confirmAfter?: LocalDate;
  solidOn?: LocalDate;
  /** Consecutive wrong final answers (drives the "step back" refresher at 2). */
  missStreak: number;
  attempts: number;
  soloCorrect: number;
  hintedCorrect: number;
  sawSolution: number;
  lastPracticed?: LocalDate;
  /** Index into REVIEW_INTERVALS (solid skills). */
  reviewStage: number;
  nextReview?: LocalDate;
  /** Faded worked examples: how many of a problem's steps are still shown worked out.
   *  Unset until the lesson is done; counts down to 0 (then plain solo practice). */
  fade?: number;
  /** Set when the placement check marked this skill as already known. */
  placedOn?: LocalDate;
  updatedAt: Timestamp;
}

export interface MistakeState {
  tag: MistakeTag;
  count: number;
  firstSeen: LocalDate;
  lastSeen: LocalDate;
  lastSkillId: SkillId;
  lastTemplateId: string;
  /** Correct answers in a row on review items aimed at this tag. 3 over ≥2 different days → beaten. */
  beatStreak: number;
  beatDays: LocalDate[];
  reviewStage: number;
  nextReview: LocalDate;
  status: 'active' | 'beaten';
  updatedAt: Timestamp;
}

/** 0 none · 1 big idea · 2 first step · 3 similar problem · 4 saw the full solution */
export type HintRung = 0 | 1 | 2 | 3 | 4;

export type AttemptMode =
  | 'lesson' | 'practice' | 'warmup' | 'check' | 'twin' | 'review'
  /** Added with weeks 2–12: placement check, faded example, weekly shop test, ALEKS practice set,
   *  and an older skill mixed into practice. */
  | 'placement' | 'faded' | 'shop' | 'aleks' | 'mixed';

export interface AttemptRecord {
  at: Timestamp;
  skillId: SkillId;
  templateId: string;
  seed: number;
  context: ContextId;
  mode: AttemptMode;
  /** True when answered with the guided steps visible (learning mode). Guided answers never count as solo. */
  guided: boolean;
  /** True when an earlier answer to this SAME problem was wrong or almost (a "try again").
   *  Retries never count as solo, never move missStreak, and never create a mistake entry. */
  retry?: boolean;
  raw: string;
  correct: boolean;
  almost?: boolean;
  tag?: MistakeTag;
  hintRung: HintRung;
  confidence: 'sure' | 'guess' | null;
  /** Milliseconds from problem shown to final answer. */
  ms: number;
}

/** One problem in a placement check, as kept in the saved run (never a practice attempt). */
export interface PlacementProbe {
  skillId: SkillId;
  templateId: string;
  seed: number;
  context: ContextId;
  /** Answered and marked sure, answered and marked guessed, or "I haven't learned this yet". */
  answer: 'sure' | 'guess' | 'not-learned';
  /** The answer was right (always false for 'not-learned'). Never shown to the learner. */
  correct: boolean;
  /** Milliseconds from the problem shown to the last tap. */
  ms: number;
}

/** A placement check in progress: plain JSON, kept in Meta.placementRun so a reload resumes it. */
export interface PlacementRun {
  version: 1;
  /** Seeds every probe (src/engine/placement.ts), so a resumed run shows the same problems. */
  seed: number;
  startedAt: Timestamp;
  /** Time spent on problems so far (each problem capped), for the ≈22-minute budget. */
  elapsedMs: number;
  probes: PlacementProbe[];
}

export interface SessionRecord {
  startedAt: Timestamp;
  endedAt?: Timestamp;
  kind: 'normal' | 'short' | 'bonus';
  minutes: number;
}

export interface DayLog {
  date: LocalDate;
  sessions: SessionRecord[];
  /** Capped at DAY_ATTEMPT_CAP per day (oldest dropped). */
  attempts: AttemptRecord[];
  updatedAt: Timestamp;
}
export const DAY_ATTEMPT_CAP = 300;

export type VoiceName = 'glassy' | 'rounded' | 'airy' | 'buttery';

export interface Settings {
  voice: boolean;
  /** Claude's voice style (inside a Claude artifact). */
  voiceName: VoiceName;
  /** A system voice by name (the standalone site); unset means the best British voice this device has. */
  browserVoice?: string;
  /** 'system' follows prefers-reduced-motion. */
  motion: 'system' | 'reduced' | 'full';
}

export interface Meta {
  version: 1;
  firstVisit: LocalDate;
  lastVisit?: LocalDate;
  /** The visit day before lastVisit (for "Welcome back" after ≥3 days away). */
  prevVisit?: LocalDate;
  visitsToday: number;
  lastGreetingId?: string;
  lastGreetingDate?: LocalDate;
  lastBriefingDate?: LocalDate;
  /** A lesson or practice left halfway ("Let's finish what we started"). */
  inProgress?: { skillId: SkillId; stage: 'lesson' | 'practice'; startedAt: Timestamp };
  /** Most recent skill that turned solid, and when (for "New skill unlocked"). */
  lastSolid?: { skillId: SkillId; on: LocalDate };
  settings: Settings;
  /** Skills known from outside the week-1 graph, e.g. 'slope-two-points' (from the quick check). */
  knownSkills: string[];
  /** The placement check: done (with the day) or skipped. Unset: not offered yet. */
  placement?: { status: 'done' | 'skipped'; on: LocalDate };
  /** A placement check in progress (cleared when it ends). */
  placementRun?: PlacementRun;
  /** Target date for the ALEKS placement test ("the big test"). Default DEFAULT_ALEKS_DATE. */
  aleksDate?: LocalDate;
  /** The last weekly shop test (mixed review). */
  lastShopTest?: LocalDate;
  updatedAt: Timestamp;
}

export const DEFAULT_ALEKS_DATE: LocalDate = '2027-03-01';

/* ──────────────────────────────────────────────────────────────────────────
 * Engine outputs
 * ────────────────────────────────────────────────────────────────────────── */

export type MasteryEvent =
  | { kind: 'streak'; n: number }
  | { kind: 'confirming' }
  | { kind: 'solid' }
  | { kind: 'step-back'; to: SkillId }
  | { kind: 'review-passed'; nextReview: LocalDate }
  | { kind: 'review-failed' }
  | { kind: 'unlocked'; skillId: SkillId };

export interface ReviewItem {
  skillId: SkillId;
  templateId: string;
  reason: 'skill-review' | 'mistake' | 'confirm';
  tag?: MistakeTag;
}

export type PlanItemKind = 'warmup' | 'lesson' | 'practice' | 'corner' | 'check' | 'shop' | 'aleks';

export interface PlanItem {
  kind: PlanItemKind;
  /** Shown on the home screen, e.g. "Warm-up", "Gear ratios". */
  title: string;
  minutes: number;
  skillId?: SkillId;
  /** Warm-up items. */
  reviews?: ReviewItem[];
  /** Older skills mixed in: interleaved between a practice block's problems, or (kind 'shop')
   *  the whole weekly shop test, in order. */
  mixed?: ReviewItem[];
}

export interface TodayPlan {
  kind: 'normal' | 'short' | 'welcome-back' | 'late-night' | 'all-caught-up';
  items: PlanItem[];
  totalMinutes: number;
  /** The "why today" line, plain English, one or two sentences. */
  why: string;
  focusSkill?: SkillId;
  reviewsDue: number;
}

export interface Readouts {
  /** Solo-correct ÷ final answers over the last 7 days, 0–1, or null with no answers yet. */
  soloRate: number | null;
  /** Days with a session this ISO week (Mon–Sun), out of 5 planned. */
  sessionsThisWeek: number;
  /** Skills currently solid (week-1 graph) plus knownSkills. */
  skillsSolid: number;
  reviewsDue: number;
}

export interface Greeting {
  id: string;
  /** "Good afternoon, Robiel." */
  text: string;
  /** Optional small line under it, e.g. "3 skills solid this week". */
  sub?: string;
}

/* ──────────────────────────────────────────────────────────────────────────
 * Platform services
 * ────────────────────────────────────────────────────────────────────────── */

export interface Store {
  /** Resolves once local data is loaded (fast). Remote sync continues in the background. */
  ready: Promise<void>;
  /** 'local' (only this device), 'syncing', 'synced', or 'offline' (remote failed; local still works). */
  syncState(): 'local' | 'syncing' | 'synced' | 'offline';
  /** Fires after remote changes are merged in, or after sync state changes. Returns unsubscribe. */
  onChange(cb: () => void): () => void;

  getMeta(): Meta;
  setMeta(patch: Partial<Meta>): void;

  /** Returns a default ('locked' or 'ready') state if none is stored. */
  getSkill(id: SkillId): SkillState;
  allSkills(): SkillState[];
  putSkill(s: SkillState): void;

  getMistakes(): MistakeState[];
  putMistake(m: MistakeState): void;

  getDay(date: LocalDate): DayLog;
  /** The last n day logs that exist, newest first. */
  recentDays(n: number): DayLog[];
  logAttempt(a: AttemptRecord): void;
  startSession(kind: SessionRecord['kind']): void;
  endSession(): void;

  /** Danger: wipe all progress (used by Settings → Reset, behind a typed confirmation). */
  resetAll(): Promise<void>;

  /** All progress as a JSON text, for moving it to another browser or device by file. */
  exportProgress(): string;
  /** Merge a file made by exportProgress into this progress (never loses either side's progress). */
  importProgress(text: string): ImportResult;
}

export interface ImportResult {
  ok: boolean;
  /** True when anything here changed. */
  changed: boolean;
  /** A plain sentence for the learner when ok is false. */
  message?: string;
}

export interface Voice {
  /** A voice is available in this viewer (Claude TTS or browser speech). */
  readonly available: boolean;
  /** The learner's setting (persisted via Meta.settings.voice). */
  enabled(): boolean;
  setEnabled(on: boolean): void;
  setVoiceName(name: VoiceName): void;
  /** Speaks if enabled and available; resolves when done or skipped. Never rejects. */
  speak(text: string): Promise<void>;
  stop(): void;
  /** 'speaking' | 'idle'. Returns unsubscribe. */
  onState(cb: (state: 'speaking' | 'idle') => void): () => void;
  /** The device's English voices, best default first (outside Claude only; empty inside). */
  browserVoices(): BrowserVoice[];
  /** Pick a system voice by name (null: back to the automatic choice). */
  setBrowserVoice(name: string | null): void;
  /** Browsers load their voice list late: fires when it changes. Returns unsubscribe. */
  onVoicesChanged(cb: () => void): () => void;
}

export interface BrowserVoice {
  name: string;
  /** "British", "American"… */
  region: string;
}

export type ViewName =
  | 'boot' | 'home' | 'session' | 'notebook' | 'library' | 'lab' | 'settings'
  | 'placement' | 'progress' | 'aleks';

export interface ContentRegistry {
  /** Every build (week), in order. */
  weeks: WeekDef[];
  week(n: number): WeekDef;
  /** All skills, week by week, in teaching order. */
  skills: SkillDef[];
  skill(id: SkillId): SkillDef;
  lessons: Lesson[];
  lesson(id: string): Lesson;
  lessonForSkill(id: SkillId): Lesson;
  templates: ProblemTemplate[];
  template(id: string): ProblemTemplate;
  mistakes: MistakeInfo[];
  mistake(tag: MistakeTag): MistakeInfo;
}

export interface AppContext {
  root: HTMLElement;
  store: Store;
  content: ContentRegistry;
  voice: Voice;
  /** Current time (overridable in tests). */
  now(): Date;
  /** Today's LocalDate. */
  today(): LocalDate;
  /** Learner's first name for greetings. */
  name: string;
  navigate(view: ViewName, params?: Record<string, string>): void;
  /** True when motion should be reduced (settings + system preference). */
  reducedMotion(): boolean;
}
