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
  | { kind: 'gear-lab'; driverTeeth: number; drivenTeeth: number; driverRpm: number; minTeeth: number; maxTeeth: number };

/* ──────────────────────────────────────────────────────────────────────────
 * Skills, lessons and content
 * ────────────────────────────────────────────────────────────────────────── */

/** Week 1 skill ids, in teaching order. Later weeks add more ids. */
export type SkillId =
  | 'w1.fraction-of-turn'
  | 'w1.simplify'
  | 'w1.ratio'
  | 'w1.multiply-fraction'
  | 'w1.gear-speed'
  | 'w1.work-backward';

export const WEEK1_SKILLS: readonly SkillId[] = [
  'w1.fraction-of-turn',
  'w1.simplify',
  'w1.ratio',
  'w1.multiply-fraction',
  'w1.gear-speed',
  'w1.work-backward',
] as const;

/** Problem "skins": the real-world setting of a problem. Mastery needs ≥2 distinct contexts. */
export type ContextId = 'robot' | 'car' | 'bike' | 'lego' | 'drill' | 'printer' | 'engine' | 'arm';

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

/** Mistake patterns the site tracks. Every diagnosis maps a wrong answer to one. */
export type MistakeTag =
  | 'flipped-fraction'        // wrote the fraction upside down (36/12 instead of 12/36)
  | 'flipped-ratio'           // used a gear ratio upside down (faster when it should be slower)
  | 'not-simplified'          // right value, not in lowest terms
  | 'partly-simplified'       // divided by a common factor, but not the greatest one
  | 'one-part-only'           // changed only the top or only the bottom of a fraction
  | 'added-instead'           // added or subtracted where multiplying or dividing was needed
  | 'used-one-count'          // divided by one tooth count instead of using the ratio (200 ÷ 25)
  | 'multiplied-denominator'  // multiplied by the bottom instead of dividing (300 × 3)
  | 'numerator-only'          // multiplied by the top and forgot to divide by the bottom
  | 'ratio-order'             // wrote a ratio in the wrong order (1:3 instead of 3:1)
  | 'full-turn-size'          // used 100 or 180 for a full turn instead of 360 degrees
  | 'arithmetic'              // the method was right; a calculation slipped
  | 'unknown';                // wrong, and no known pattern matched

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

export type AnswerKind = 'number' | 'fraction' | 'ratio';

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
  /** Absolute tolerance for decimal answers. Default: 1e-9 × max(1, |value|). */
  tolerance?: number;
  /** Shown after the input box, e.g. "RPM", "teeth", "of a turn". */
  unit?: string;
  /** Input placeholder, e.g. "like 3/4". */
  placeholder?: string;
}

/** Result of parsing what the learner typed. Produced by parseAnswer() in src/engine/answer.ts. */
export interface ParsedAnswer {
  ok: boolean;
  raw: string;
  form?: 'integer' | 'decimal' | 'fraction' | 'mixed' | 'ratio';
  /** Numeric value. Ratio a:b → a/b. */
  value?: number;
  /** As typed (not simplified), for fraction or mixed input (mixed converted to improper). */
  num?: number;
  den?: number;
  /** As typed, for ratio input "a:b" or "a to b". */
  a?: number;
  b?: number;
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

export type AttemptMode = 'lesson' | 'practice' | 'warmup' | 'check' | 'twin' | 'review';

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
  updatedAt: Timestamp;
}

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

export type PlanItemKind = 'warmup' | 'lesson' | 'practice' | 'corner' | 'check';

export interface PlanItem {
  kind: PlanItemKind;
  /** Shown on the home screen, e.g. "Warm-up", "Gear ratios". */
  title: string;
  minutes: number;
  skillId?: SkillId;
  /** Warm-up items. */
  reviews?: ReviewItem[];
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

export type ViewName = 'boot' | 'home' | 'session' | 'notebook' | 'library' | 'lab' | 'settings';

export interface ContentRegistry {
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
