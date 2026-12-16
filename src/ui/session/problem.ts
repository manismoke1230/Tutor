/* The problem screen: practice, warm-up review, twin, solo check and the
 * lesson's guided try-it all run through this one view.
 *
 *   answer   → Check (Enter) · I'm stuck (H)
 *   confidence → a first real answer asks "Sure · Guessed" (1 / 2, Enter = Sure) BEFORE the verdict
 *   wrong    → feedback rises under the answer · Try again · I'm stuck · Walk me through it
 *   guided   → the problem's GuidedSteps, one at a time, answered in the same field
 *   done     → a check line draws in, "Right." (+ the streak readout on practice) · Next (Space)
 *   revealed → solo check only: the solution after a deliberate hold · Continue
 *
 * Every parsed final answer is one AttemptRecord (pipeline.ts). The lesson
 * try-it logs ONE record when its last step is right. */
import type {
  AttemptMode, Diagnosis, GuidedStep, HintRung, MasteryEvent, MistakeTag, ParsedAnswer, ProblemInstance, ReviewItem, SkillId, SkillState, TML,
} from '../../types';
import { MASTERY_CONTEXTS, MASTERY_STREAK } from '../../types';
import { checkAnswer, parseAnswer } from '../../engine/answer';
import { isSolo } from '../../engine/mastery';
import { parseLocalDate, shortDateLabel } from '../../engine/dates';
import type { AssistantEvent } from '../../engine/briefing';
import { h } from '../dom';
import { splitMath, tml } from '../math';
import * as motion from '../motion';
import type { FigureHandle } from '../../viz';
import type { SessionEnv } from './env';
import { createAnswerField, type AnswerField } from './answer';
import { HintLadder } from './hints';
import { openCalculator } from '../tools/calculator';
import { createHold, type HoldHandle } from './hold';
import { commitAttempt, commitHintOpened, type AttemptOutcome } from './pipeline';
import type { SessionKey } from './keys';
import { answerText, button, checkMark, figureCaption, focusQuietly, guard, reveal, safeFigure } from './util';

export interface ProblemViewOptions {
  env: SessionEnv;
  problem: ProblemInstance;
  mode: AttemptMode;
  /** Mono header above the prompt: "Pl. 05 · Problem 3 · ROBOT". */
  header: string;
  /** A small line under the header (solo check). */
  intro?: string;
  /** Lesson try-it: walk the guided steps from the start; log one record at the end. */
  guidedOnly?: boolean;
  /** Faded worked example (mode 'faded'): this many of the problem's first steps are shown worked
   *  out; the student does the rest, one step at a time. */
  fade?: number;
  /** Offer the on-screen calculator (ALEKS sets, where ALEKS itself would show one). */
  calculator?: boolean;
  /** The "I'm stuck" ladder (off on the solo check). */
  hints: boolean;
  /** Offer "Walk me through it" after a wrong answer. */
  allowWalk: boolean;
  /** The warm-up item this problem answers. */
  review?: ReviewItem;
  /** Practice: show the solo streak readout on a correct answer. */
  readout: boolean;
  /** Label of the button that moves on: "Next problem", "Continue". */
  nextLabel: string;
  /** Wide screens: the figure sits in a column beside the question (session problems, not the lesson try-it). */
  wide?: boolean;
  onWrapUp?: () => void;
  onTwin?: () => void;
  onRefresh?: (to: SkillId) => void;
  onOutcome?: (o: AttemptOutcome) => void;
  onDone: (r: ProblemResult) => void;
}

export interface ProblemResult {
  /** Solved, by any route. */
  correct: boolean;
  /** Solved alone: first answer, no hints, no steps. */
  solo: boolean;
  sawSolution: boolean;
  /** Every mastery event raised while on this problem. */
  events: MasteryEvent[];
  state?: SkillState;
  /** Faded problems: every step the student did was right first time, with no hints. */
  fadeCleared?: boolean;
}

type Phase = 'answer' | 'confidence' | 'wrong' | 'done' | 'revealed';

/** Real attempts get the confidence tap (ALEKS sets too); lesson try-its don't, and placement has its own. */
const CONFIDENCE_MODES: ReadonlySet<AttemptMode> = new Set<AttemptMode>(['practice', 'warmup', 'review', 'check', 'twin', 'shop', 'faded', 'mixed', 'aleks']);

const HELP = 'Type a number like 80, a fraction like 2/5, or a ratio like 3:1.';

function requestAnimationFrameSafe(fn: () => void): void {
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => fn());
  else fn();
}

/** Split "setup. question?" so the question can sit on its own line. Null when it doesn't apply. */
export function splitQuestion(text: TML): [TML, TML] | null {
  let inMath = false;
  let cut = -1;
  for (let i = 0; i < text.length - 2; i++) {
    const c = text[i];
    if (c === '\\' && text[i + 1] === '$') {
      i++;
      continue;
    }
    if (c === '$') {
      inMath = !inMath;
      continue;
    }
    if (!inMath && (c === '.' || c === '?' || c === '!') && text[i + 1] === ' ') cut = i + 1;
  }
  if (cut <= 0) return null;
  const setup = text.slice(0, cut).trim();
  const question = text.slice(cut).trim();
  if (!question.endsWith('?') || setup.length < 12) return null;
  const balanced = (t: string) => (t.match(/\*\*/g)?.length ?? 0) % 2 === 0 && splitMath(t).length > 0 && (t.split('$').length - 1) % 2 === 0;
  if (!balanced(setup) || !balanced(question)) return null;
  return [setup, question];
}

/** The verdict is already the heading: drop a leading "Not quite." / "Almost." from feedback. */
export function trimVerdict(feedback: TML): TML {
  const rest = feedback.replace(/^\s*(?:not quite|almost)[.!]\s+/i, '');
  return rest.trim() ? rest : feedback;
}

export function renderPrompt(text: TML, className = 'ss-prompt'): HTMLElement {
  const parts = splitQuestion(text);
  if (!parts) return tml(text, 'p', className);
  return h('p', { class: className }, tml(parts[0], 'span', 'ss-prompt-setup'), ' ', tml(parts[1], 'span', 'ss-prompt-q'));
}

export class ProblemView {
  readonly el: HTMLElement;
  private readonly main: HTMLElement;
  private readonly field: AnswerField;
  private readonly result: HTMLElement;
  private readonly actions: HTMLElement;
  private readonly walk: HTMLElement;
  private readonly dockQ: HTMLElement;
  private readonly inlineSolution: HTMLElement;
  private readonly ladder: HintLadder | null;
  private readonly figures: FigureHandle[] = [];
  private readonly holds: HoldHandle[] = [];
  private figureHolder: HTMLElement | null = null;
  private stuckBtn: HTMLButtonElement | null = null;
  private closeCalc: (() => void) | null = null;
  private sureBtn: HTMLButtonElement | null = null;
  /** The parsed answer waiting for the confidence tap. */
  private pending: { raw: string; p: ParsedAnswer } | null = null;
  /** The tap for the answer being committed (null when it wasn't asked). */
  private confidence: 'sure' | 'guess' | null = null;

  private phaseValue: Phase = 'answer';
  /** A pending "Two misses in a row" offer: the skill to refresh. */
  private stepBackTo: SkillId | null = null;
  private stepBackNote: HTMLElement | null = null;
  private guided = false;
  private submissions = 0;
  private maxRung: HintRung = 0;
  private shownAt: number;
  private readonly events: MasteryEvent[] = [];
  private lastState: SkillState | undefined;
  private solvedSolo = false;
  private solved = false;
  private finished = false;

  // Guided walk.
  private stepIndex = 0;
  private stepTries = 0;
  /** Faded problems: the steps shown worked out, and whether any later step needed a second try. */
  private worked = 0;
  private fadeSlip = false;
  private stepList: HTMLOListElement | null = null;
  private firstTag: MistakeTag | undefined;
  private lastFirst: { raw: string; correct: boolean; almost: boolean } | null = null;

  private get phase(): Phase {
    return this.phaseValue;
  }

  private set phase(p: Phase) {
    this.phaseValue = p;
    this.el.dataset.phase = p;
  }

  constructor(private readonly opts: ProblemViewOptions) {
    const { env, problem } = opts;
    this.shownAt = env.nowMs();

    this.field = createAnswerField({
      spec: problem.answer,
      onSubmit: (raw) => this.submit(raw),
      onEdit: () => this.result.classList.add('is-stale'),
    });
    this.result = h('div', { class: 'ss-result', 'data-ss': 'result' });
    this.actions = h('div', { class: 'ss-actions', 'data-ss': 'actions' });
    this.walk = h('section', { class: 'ss-walk', hidden: true, 'aria-label': 'Steps done so far' });
    this.dockQ = h('div', { class: 'ss-dock-q', hidden: true, 'data-ss': 'step-question', 'aria-live': 'polite' });
    this.inlineSolution = h('section', { class: 'ss-inline-solution', hidden: true, 'aria-label': 'Solution' });

    const head =
      opts.header || opts.onWrapUp
        ? h(
            'div',
            { class: 'ss-phead' },
            h('p', { class: 'label ss-phead-label', 'data-ss': 'problem-header' }, opts.header),
            opts.onWrapUp ? button('Wrap up', () => opts.onWrapUp?.(), { kind: 'quiet', ss: 'wrap-up', className: 'ss-wrap' }) : null,
          )
        : null;

    let figure: HTMLElement | null = null;
    if (problem.figure) {
      this.figureHolder = h('div', { class: 'ss-pfig-art' });
      figure = h('figure', { class: 'ss-pfig' }, this.figureHolder, h('figcaption', { class: 'label' }, problem.figureCaption ? `Fig. 1 · ${problem.figureCaption}` : figureCaption(problem.figure)));
    }

    const dock = h('div', { class: 'ss-dock', 'data-ss': 'dock' }, this.dockQ, this.field.el, this.result, this.actions);
    this.main = h(
      'div',
      { class: 'ss-pmain' },
      head,
      opts.intro ? h('p', { class: 'ss-intro' }, opts.intro) : null,
      renderPrompt(problem.prompt),
      figure,
      this.walk,
      this.inlineSolution,
      h('div', { class: 'ss-dock-gap', 'aria-hidden': 'true' }),
      dock,
    );
    this.el = h(
      'div',
      { class: `ss-screen ss-pscreen${opts.wide ? ' is-wide' : ''}`, 'data-ss': 'problem', 'data-mode': opts.mode, 'data-problem': problem.id, 'data-phase': 'answer' },
      this.main,
    );

    this.ladder = opts.hints
      ? new HintLadder({
          env,
          problem,
          onRung: (r) => this.onRung(r),
          onTwin: opts.onTwin,
          onToggle: (open) => this.onLadderToggle(open),
          // Closing the hints means "back to work": on a keyboard, land in the answer field so Enter
          // checks an answer instead of re-opening the hints from the focused "I'm stuck" button.
          // A pending refresher offer waits for a deliberate choice: focusing the field would dismiss it
          // (and focusing its buttons would let a stray Enter pick one), so land on the verdict instead.
          returnFocus: () =>
            this.phase === 'confidence'
              ? this.sureBtn
              : this.stepBackTo
              ? this.result.querySelector<HTMLElement>('[data-ss="verdict"]')
              : !env.touch() && (this.phase === 'answer' || this.phase === 'wrong') ? this.field.input : (this.stuckBtn ?? this.field.input),
        })
      : null;
    if (this.ladder) this.el.append(this.ladder.el, this.ladder.scrim);

    // Tapping back into the field after a miss is the same as "Try again".
    this.field.input.addEventListener('focus', () => {
      // Tapping the field while the confidence tap waits means "let me change my answer".
      if (this.phase === 'confidence') {
        this.cancelConfidence(false);
        return;
      }
      if (this.phase !== 'wrong') return;
      this.clearStepBack();
      this.toRetry();
    });

    if (opts.guidedOnly) this.startGuided(false);
    else if (opts.mode === 'faded' && opts.fade) this.startFaded(opts.fade);
    this.renderActions();
  }

  /** Call once the element is in the document. */
  enter(): void {
    this.shownAt = this.opts.env.nowMs();
    if (this.figureHolder && this.opts.problem.figure && !this.figures.length) {
      const f = safeFigure(this.figureHolder, this.opts.problem.figure, { size: 'inline', reducedMotion: this.opts.env.reduced() });
      if (f) this.figures.push(f);
    }
    if (!this.opts.env.touch()) {
      this.field.focus();
      // The field takes focus without scrolling; in a short window it can sit below the fold
      // (the lesson's try-it stacks text, picture and steps). Bring the step, field and buttons up.
      requestAnimationFrameSafe(() => {
        const box = this.actions.getBoundingClientRect?.();
        if (box && typeof window !== 'undefined' && box.bottom > window.innerHeight) reveal(this.actions, 'end');
      });
    }
  }

  /** Re-shown after a refresher: keep state, replay figures. */
  resume(): void {
    this.figures.forEach((f) => f.replay());
  }

  onKey(key: SessionKey): boolean {
    switch (key) {
      case 'escape':
        if (this.ladder?.open) {
          this.ladder.close();
          return true;
        }
        if (this.phase === 'confidence') {
          this.cancelConfidence(true);
          return true;
        }
        return false;
      case 'sure':
      case 'guess':
        if (this.phase !== 'confidence') return false;
        this.choose(key);
        return true;
      case 'hint':
        if (this.ladder && (this.phase === 'answer' || this.phase === 'wrong')) {
          this.stuck();
          return true;
        }
        return false;
      case 'enter':
        if (this.phase === 'confidence') {
          this.choose('sure');
          return true;
        }
        // The refresher offer waits for a deliberate choice; a stray Enter must not pick it.
        if (this.stepBackTo) return true;
        if (this.phase === 'done' || this.phase === 'revealed') this.finish();
        else if (this.phase === 'wrong') this.tryAgain();
        else if (this.field.value().trim() === '') this.field.focus();
        else this.submit(this.field.value());
        return true;
      case 'space':
        if (this.phase === 'done' || this.phase === 'revealed') {
          this.finish();
          return true;
        }
        return false;
    }
  }

  destroy(): void {
    this.closeCalc?.();
    this.figures.forEach((f) => f.destroy());
    this.holds.forEach((x) => x.destroy());
    this.ladder?.destroy();
    this.field.destroy();
  }

  /* ── Submitting ─────────────────────────────────────────────────────── */

  private submit(raw: string): void {
    if (this.phase === 'done' || this.phase === 'revealed' || this.phase === 'confidence') return;
    const spec = this.guided ? this.steps[this.stepIndex]?.answer ?? this.opts.problem.answer : this.opts.problem.answer;
    const p = parseAnswer(raw, spec.kind);
    if (!p.ok) {
      // Not an attempt: say what to type, keep focus in the field.
      this.field.showError(p.error ?? HELP);
      motion.nudge(this.field.el);
      return;
    }
    this.field.showError(null);
    if (this.wantsConfidence()) {
      this.askConfidence(raw, p);
      return;
    }
    this.confidence = null;
    this.route(raw, p);
  }

  private route(raw: string, p: ParsedAnswer): void {
    if (this.guided) this.submitStep(raw, p);
    else this.submitFinal(raw, p);
  }

  /* ── The confidence tap ─────────────────────────────────────────────── */

  /** Only a problem's first real answer, before any full solution: not a retry, not a guided step. */
  private wantsConfidence(): boolean {
    const { mode, guidedOnly } = this.opts;
    if (guidedOnly || !CONFIDENCE_MODES.has(mode)) return false;
    if (this.submissions > 0 || this.maxRung >= 4) return false;
    return !this.guided;
  }

  /** The Check row turns into "Guessed · Sure"; the verdict waits for the tap. */
  private askConfidence(raw: string, p: ParsedAnswer): void {
    this.pending = { raw, p };
    this.phase = 'confidence';
    this.field.setLocked(true);
    const q = h('p', { class: 'ss-quiet ss-conf-q', 'data-ss': 'confidence' }, 'Before you see it: sure, or a guess?');
    this.result.replaceChildren(q);
    this.result.classList.remove('is-stale');
    this.result.dataset.state = 'confidence';
    void motion.rise(q, { distance: 6, duration: 320 });
    if (this.ladder?.open) this.ladder.close();
    else this.renderActions();
    if (this.opts.env.touch()) this.field.blur();
    focusQuietly(this.sureBtn);
  }

  private choose(confidence: 'sure' | 'guess'): void {
    if (this.phase !== 'confidence' || !this.pending) return;
    const { raw, p } = this.pending;
    this.pending = null;
    this.confidence = confidence;
    this.phase = 'answer';
    this.field.setLocked(false);
    this.result.replaceChildren();
    delete this.result.dataset.state;
    this.route(raw, p);
  }

  /** Back to editing the answer (Esc, or a tap in the field). */
  private cancelConfidence(focusField: boolean): void {
    if (this.phase !== 'confidence') return;
    this.pending = null;
    this.phase = 'answer';
    this.field.setLocked(false);
    this.result.replaceChildren();
    delete this.result.dataset.state;
    this.renderActions();
    if (focusField) this.field.focus();
  }

  private submitFinal(raw: string, p: ParsedAnswer): void {
    const { problem } = this.opts;
    const dx = guard(() => problem.diagnose(p), checkAnswer(p, problem.answer), 'diagnose');
    const o = this.commit({ raw, correct: dx.correct, almost: dx.almost, tag: dx.tag, guided: false });
    if (dx.correct) this.showRight(o, this.rightHow(o));
    else this.showWrong(dx, o);
  }

  private rightHow(o: AttemptOutcome): 'solo' | 'guess' | 'retry' | 'hinted' | 'solution' {
    if (isSolo(o.attempt)) return 'solo';
    if (this.maxRung === 4) return 'solution';
    if (this.maxRung > 0) return 'hinted';
    return o.attempt.confidence === 'guess' && !o.attempt.retry ? 'guess' : 'retry';
  }

  private commit(a: { raw: string; correct: boolean; almost?: boolean; tag?: MistakeTag; guided: boolean }): AttemptOutcome {
    const { env, problem, mode, review } = this.opts;
    const outcome = commitAttempt(env, {
      problem,
      mode,
      guided: a.guided,
      retry: this.submissions > 0,
      raw: a.raw,
      correct: a.correct,
      almost: a.almost,
      tag: a.tag,
      hintRung: this.maxRung,
      confidence: this.confidence,
      ms: env.nowMs() - this.shownAt,
      review,
      first: this.submissions === 0,
    });
    this.submissions++;
    this.confidence = null;
    this.events.push(...outcome.events);
    this.lastState = outcome.state;
    if (a.correct && isSolo(outcome.attempt)) this.solvedSolo = true;
    this.opts.onOutcome?.(outcome);
    return outcome;
  }

  /* ── Guided steps (lesson try-it and "Walk me through it") ──────────── */

  private get steps(): GuidedStep[] {
    return this.opts.problem.steps;
  }

  private startGuided(announce: boolean): void {
    if (!this.steps.length) return;
    this.guided = true;
    this.stepIndex = 0;
    this.stepTries = 0;
    this.stepList = h('ol', { class: 'ss-steps' });
    const title = this.opts.guidedOnly ? 'Step by step' : this.worked ? 'Worked start' : 'Walk-through';
    this.walk.replaceChildren(h('p', { class: 'label ss-walk-label' }, title), this.stepList);
    this.walk.hidden = true;
    this.renderCurrentStep();
    if (announce) {
      this.field.set('');
      this.result.replaceChildren();
      this.result.classList.remove('is-stale');
      if (!this.opts.env.touch()) this.field.focus();
      this.revealOutcome();
    }
  }

  /** A faded worked example: the first `k` steps arrive worked out (with their "why?"), and the
   *  student picks up from the next one. Always leaves at least the last step to do. */
  private startFaded(k: number): void {
    const n = Math.min(k, this.steps.length - 1);
    if (n <= 0) return;
    this.worked = n;
    this.startGuided(false);
    for (let i = 0; i < n; i++) {
      this.completeStep(answerText(this.steps[i].answer), true);
      this.stepIndex++;
    }
    this.renderCurrentStep();
  }

  /** The current step's question sits in the dock, right above the field. */
  private renderCurrentStep(): void {
    const step = this.steps[this.stepIndex];
    if (!step) return;
    const n = this.stepIndex + 1;
    this.dockQ.replaceChildren(
      // Once a finished step is listed under "Walk-through", the label above
      // the field only needs the count.
      h('p', { class: 'label ss-dock-q-label' }, `${this.worked && n === this.worked + 1 ? 'Your turn · ' : this.opts.guidedOnly || n > 1 ? '' : 'Walk-through · '}Step ${n} of ${this.steps.length}`),
      tml(step.prompt, 'p', 'ss-dock-q-text'),
    );
    this.dockQ.hidden = false;
    this.field.setSpec(step.answer, `Step ${n} answer`);
    void motion.rise(this.dockQ, { distance: 8, duration: 480 });
  }

  /** A right step moves up into the list of finished steps, with its "why?". */
  private completeStep(raw: string, workedForYou = false): void {
    const step = this.steps[this.stepIndex];
    if (!step || !this.stepList) return;
    const n = this.stepIndex + 1;
    const why = tml(step.why, 'p', 'ss-why');
    why.hidden = true;
    const toggle = h(
      'button',
      {
        type: 'button',
        class: 'ss-why-toggle',
        'aria-expanded': 'false',
        'data-ss': 'why',
        on: {
          click: () => {
            why.hidden = !why.hidden;
            toggle.setAttribute('aria-expanded', String(!why.hidden));
            toggle.textContent = why.hidden ? 'why?' : 'hide why';
            if (!why.hidden) void motion.rise(why, { distance: 6, duration: 360 });
          },
        },
      },
      'why?',
    );
    const check = checkMark('ss-check ss-check-sm');
    const unit = step.answer.unit ? h('span', { class: 'ss-step-unit' }, step.answer.unit) : null;
    const li = h(
      'li',
      { class: workedForYou ? 'ss-step is-done is-worked' : 'ss-step is-done', 'data-step': String(n), 'data-ss': workedForYou ? 'worked-step' : 'done-step' },
      h('span', { class: 'ss-step-n', 'aria-hidden': 'true' }, String(n).padStart(2, '0')),
      h(
        'div',
        { class: 'ss-step-main' },
        tml(step.prompt, 'p', 'ss-step-prompt'),
        h('p', { class: 'ss-step-answer' }, check, h('span', { class: 'ss-step-raw' }, raw.trim()), unit, toggle),
        why,
      ),
    );
    this.stepList.append(li);
    this.walk.hidden = false;
    void motion.rise(li, { distance: 8, duration: 480 });
    void motion.draw(check, { duration: 520, delay: 120 });
  }

  private submitStep(raw: string, p: ParsedAnswer): void {
    const { problem } = this.opts;
    const step = this.steps[this.stepIndex];
    if (!step) return;
    const last = this.stepIndex === this.steps.length - 1;
    let dx: Diagnosis | null = guard(() => (step.diagnose ? step.diagnose(p) : null), null, 'step diagnose');
    if (!dx) dx = last ? guard(() => problem.diagnose(p), checkAnswer(p, step.answer), 'diagnose') : checkAnswer(p, step.answer);
    const firstTry = this.stepTries === 0;
    this.stepTries++;
    if (!dx.correct && this.worked) this.fadeSlip = true;
    if (!dx.correct && dx.tag && (!this.firstTag || (this.firstTag === 'unknown' && dx.tag !== 'unknown'))) this.firstTag = dx.tag;
    if (last && firstTry) this.lastFirst = { raw, correct: dx.correct, almost: !!dx.almost };

    // "Walk me through it": answers to the last step are final answers, logged as guided retries.
    let outcome: AttemptOutcome | null = null;
    if (!this.opts.guidedOnly && last) outcome = this.commit({ raw, correct: dx.correct, almost: dx.almost, tag: dx.tag, guided: true });

    if (!dx.correct) {
      this.showWrong(dx, outcome);
      return;
    }
    this.completeStep(raw);
    if (!last) {
      this.stepIndex++;
      this.stepTries = 0;
      this.field.set('');
      this.result.replaceChildren();
      this.result.classList.remove('is-stale');
      this.phase = 'answer';
      this.renderCurrentStep();
      this.renderActions();
      if (!this.opts.env.touch()) this.field.focus();
      this.revealOutcome();
      return;
    }
    this.dockQ.hidden = true;
    if (this.opts.guidedOnly) {
      const lf = this.lastFirst ?? { raw, correct: true, almost: false };
      outcome = this.commit({ raw: lf.raw, correct: lf.correct, almost: lf.almost, tag: this.firstTag, guided: true });
      this.showRight(outcome, 'lesson');
    } else if (outcome) {
      this.showRight(outcome, this.worked ? (this.fadeCleared() ? 'faded' : 'faded-slip') : 'walk');
    }
  }

  /* ── Outcomes ──────────────────────────────────────────────────────── */

  /** A faded problem finished cleanly: every own step right first time, no hints. */
  private fadeCleared(): boolean {
    return this.worked > 0 && !this.fadeSlip && this.maxRung === 0;
  }

  private showRight(o: AttemptOutcome, how: 'solo' | 'guess' | 'retry' | 'hinted' | 'solution' | 'walk' | 'lesson' | 'faded' | 'faded-slip'): void {
    const { env } = this.opts;
    this.phase = 'done';
    this.solved = true;
    this.field.setLocked(true);
    this.ladder?.close();

    const sub: Record<typeof how, string> = {
      solo: 'First try, no hints.',
      guess: 'A guess that landed. It counts toward your streak once you are sure.',
      retry: 'You found the slip and fixed it yourself.',
      hinted: 'Got there. Next one, see how far you get before a hint.',
      solution: 'That sticks better with a twin problem. Try one when you are ready.',
      walk: 'You worked through every step. Next one, try it in one go.',
      lesson: 'That is the whole method. Every problem like this works the same way.',
      faded: this.worked > 1 ? 'Clean. Next one, one more step is yours.' : 'Clean. Next one, the whole problem is yours.',
      'faded-slip': 'Got there. Next one starts the same way, so you can do it clean.',
    };
    const check = checkMark('ss-check ss-check-lg');
    const heading = h('p', { class: 'ss-verdict', tabindex: '-1', 'data-ss': 'verdict' }, 'Right.');
    const parts: (Node | null)[] = [
      h('div', { class: 'ss-verdict-row' }, check, heading),
      h('p', { class: 'ss-verdict-sub' }, sub[how]),
    ];
    if (this.opts.readout && how === 'solo') parts.push(this.readout(o.state));
    parts.push(...this.plates(o));
    this.result.replaceChildren(...parts.filter((x): x is Node => !!x));
    this.result.classList.remove('is-stale');
    this.result.dataset.state = 'right';
    void motion.draw(check, { duration: 640 });
    void motion.rise(Array.from(this.result.children).slice(1), { delay: 120, distance: 8 });
    this.renderActions();
    this.say(o, how === 'solo');
    focusQuietly(heading);
    if (env.touch()) this.field.blur();
    this.revealOutcome();
  }

  private showWrong(dx: Diagnosis, o: AttemptOutcome | null): void {
    this.phase = 'wrong';
    motion.nudge(this.field.el);
    const heading = h('p', { class: 'ss-verdict', tabindex: '-1', 'data-ss': 'verdict' }, dx.almost ? 'Almost.' : 'Not quite.');
    const parts: Node[] = [heading, tml(trimVerdict(dx.feedback), 'p', 'ss-feedback')];
    const stepBack = o?.events.find((e): e is Extract<MasteryEvent, { kind: 'step-back' }> => e.kind === 'step-back');
    this.stepBackTo = null;
    this.stepBackNote = null;
    if (stepBack && this.opts.onRefresh) {
      this.stepBackTo = stepBack.to;
      this.stepBackNote = this.stepBackCard(stepBack.to);
      parts.push(this.stepBackNote);
    }
    if (o?.events.some((e) => e.kind === 'review-failed')) {
      parts.push(h('p', { class: 'ss-quiet' }, 'This one comes back tomorrow. Seeing it again is how it sticks.'));
    }
    this.result.replaceChildren(...parts);
    this.result.classList.remove('is-stale');
    this.result.dataset.state = dx.almost ? 'almost' : 'wrong';
    void motion.rise(Array.from(this.result.children), { distance: 10, stagger: 70 });
    this.renderActions();
    if (o) this.say(o, false);
    focusQuietly(heading);
    if (this.opts.env.touch()) this.field.blur();
    this.revealOutcome();
  }

  /** Bring the dock's buttons (and what sits above them) into view; the phone dock is pinned. */
  private revealOutcome(): void {
    const target = this.actions.childElementCount ? this.actions : this.result;
    requestAnimationFrameSafe(() => reveal(target, 'nearest'));
  }

  private readout(state: SkillState): HTMLElement {
    const streak = state.soloStreak;
    const settings = state.streakContexts.length;
    if (state.status === 'confirming' || state.status === 'solid') {
      return h(
        'p',
        { class: 'readout ss-readout', 'data-ss': 'readout' },
        'SOLO STREAK',
        h('b', null, String(streak)),
        h('span', { class: 'ss-dot' }, '·'),
        state.status === 'solid' ? 'SOLID' : 'CONFIRMING',
      );
    }
    return h(
      'p',
      { class: 'readout ss-readout', 'data-ss': 'readout' },
      'SOLO STREAK',
      h('b', null, `${Math.min(streak, MASTERY_STREAK)}/${MASTERY_STREAK}`),
      h('span', { class: 'ss-dot' }, '·'),
      'SETTINGS',
      h('b', null, `${Math.min(settings, MASTERY_CONTEXTS)}/${MASTERY_CONTEXTS}`),
    );
  }

  private plate(label: string, text: string): HTMLElement {
    return h('p', { class: 'ss-plate' }, h('span', { class: 'label ss-plate-label' }, label), h('span', { class: 'ss-plate-rule', 'aria-hidden': 'true' }), h('span', { class: 'ss-plate-text' }, text));
  }

  private plates(o: AttemptOutcome): HTMLElement[] {
    const { env } = this.opts;
    const out: HTMLElement[] = [];
    const plateFor = (id: SkillId) => {
      const def = env.skill(id);
      return def ? `${def.plate} · ${def.title}` : env.skillTitle(id);
    };
    const kinds = new Set(o.events.map((e) => e.kind));
    for (const id of o.unlocked) out.push(this.plate('Unlocked', plateFor(id)));
    if (kinds.has('confirming') && !o.unlocked.length) out.push(this.plate('Confirming', 'One more on a later day makes it solid.'));
    if (kinds.has('solid')) out.push(this.plate('Solid', plateFor(o.attempt.skillId)));
    if (o.beaten) out.push(this.plate('Beaten', env.mistakeName(o.beaten) ?? 'A mistake pattern'));
    const passed = o.events.find((e): e is Extract<MasteryEvent, { kind: 'review-passed' }> => e.kind === 'review-passed');
    if (passed) {
      const when = guard(() => shortDateLabel(parseLocalDate(passed.nextReview)), passed.nextReview, 'date');
      out.push(h('p', { class: 'ss-quiet' }, `Review passed. Next one ${when}.`));
    }
    return out;
  }

  private stepBackCard(to: SkillId): HTMLElement {
    const title = this.opts.env.skillTitle(to);
    // A root skill steps back to itself: that means its own lesson.
    const same = to === this.opts.problem.skillId;
    const text = same
      ? 'Two misses in a row. Take five minutes to go back over the lesson?'
      : `Two misses in a row. Take five minutes on ${title.charAt(0).toLowerCase()}${title.slice(1)}?`;
    return h(
      'div',
      { class: 'ss-stepback', 'data-ss': 'step-back' },
      h('p', { class: 'label ss-stepback-label' }, same ? 'Refresher · the lesson' : `Refresher · ${this.opts.env.skill(to)?.plate ?? 'earlier skill'}`),
      h('p', { class: 'ss-stepback-text' }, text),
    );
  }

  /** Settle the "Two misses in a row" offer either way; the usual choices come back. */
  private clearStepBack(): void {
    if (!this.stepBackTo) return;
    this.stepBackTo = null;
    this.stepBackNote?.remove();
    this.stepBackNote = null;
    this.renderActions();
  }

  /** "Keep going": drop the offer and carry on with this problem. */
  private declineStepBack(): void {
    this.clearStepBack();
    focusQuietly(this.actions.querySelector<HTMLElement>('.btn-primary'));
  }

  /** "Refresh": the refresher runs, then this problem is waiting as it was. */
  private acceptStepBack(to: SkillId): void {
    if (this.stepBackTo !== to) return; // already settled (a double click must not push two refreshers)
    this.clearStepBack();
    this.opts.onRefresh?.(to);
  }

  /** One assistant line per answer: the biggest moment wins. */
  private say(o: AttemptOutcome, solo: boolean): void {
    const { env } = this.opts;
    const kinds = new Set(o.events.map((e) => e.kind));
    const title = env.skillTitle(o.attempt.skillId);
    let ev: AssistantEvent | null = null;
    if (kinds.has('confirming')) ev = { kind: 'confirming', skillTitle: title, nextTitle: o.unlocked[0] ? env.skillTitle(o.unlocked[0]) : undefined };
    else if (kinds.has('solid')) ev = { kind: 'solid', skillTitle: title };
    else if (o.beaten) ev = { kind: 'mistake-beaten', mistakeName: env.mistakeName(o.beaten) ?? 'that mistake' };
    else if (o.unlocked.length) ev = { kind: 'unlocked', skillTitle: env.skillTitle(o.unlocked[0]) };
    else {
      const back = o.events.find((e): e is Extract<MasteryEvent, { kind: 'step-back' }> => e.kind === 'step-back');
      const streak = o.events.find((e): e is Extract<MasteryEvent, { kind: 'streak' }> => e.kind === 'streak');
      if (back) ev = { kind: 'step-back', toTitle: env.skillTitle(back.to), fromTitle: title };
      else if (streak && solo) ev = { kind: 'correct-solo', streak: streak.n };
    }
    if (ev) env.say(ev);
  }

  /* ── Actions ───────────────────────────────────────────────────────── */

  private stuck(): void {
    if (!this.ladder) return;
    this.clearStepBack();
    if (this.opts.env.touch()) this.field.blur();
    this.ladder.press();
    this.renderActions();
  }

  private onRung(rung: 1 | 2 | 3 | 4): void {
    // A hint before the first answer ends the solo streak at once: the problem may never be
    // answered (full solution → twin), and the twin must not carry the streak on.
    if (this.maxRung === 0 && this.submissions === 0 && !this.guided && this.opts.mode !== 'lesson') {
      commitHintOpened(this.opts.env, this.opts.problem.skillId);
    }
    if (rung > this.maxRung) this.maxRung = rung;
    if (rung === 4) this.opts.env.say({ kind: 'solution-shown' });
    else this.opts.env.say({ kind: 'hint', rung });
    this.renderActions();
  }

  private onLadderToggle(open: boolean): void {
    this.el.classList.toggle('has-hints', open);
    this.renderActions();
  }

  private tryAgain(): void {
    if (this.phase !== 'wrong' || this.stepBackTo) return;
    this.toRetry();
    this.field.focus({ select: true });
  }

  /** Back to answering; the last verdict stays, dimmed, as a reminder. */
  private toRetry(): void {
    this.phase = 'answer';
    this.result.classList.add('is-stale');
    this.renderActions();
  }

  private walkThrough(): void {
    if (this.guided || !this.steps.length) return;
    this.phase = 'answer';
    this.startGuided(true);
    this.renderActions();
  }

  private revealInline(): void {
    this.maxRung = 4;
    this.opts.env.say({ kind: 'solution-shown' });
    const items = this.opts.problem.solution.map((line) => tml(line, 'li'));
    const title = h('p', { class: 'label', tabindex: '-1' }, 'Solution');
    this.inlineSolution.replaceChildren(title, h('ol', { class: 'ss-solution', 'data-ss': 'solution' }, items));
    this.inlineSolution.hidden = false;
    this.phase = 'revealed';
    this.field.setLocked(true);
    this.result.classList.add('is-stale');
    this.renderActions();
    reveal(this.inlineSolution, 'start');
    // Off the spent hold control, so Space moves on once the solution has been read.
    focusQuietly(title);
    void motion.rise(items, { stagger: 260, distance: 10, duration: 560 });
  }

  /** What happened on this problem so far. */
  snapshot(): ProblemResult {
    return {
      correct: this.solved,
      solo: this.solvedSolo,
      sawSolution: this.maxRung === 4,
      events: this.events.slice(),
      state: this.lastState,
      ...(this.worked ? { fadeCleared: this.solved && this.fadeCleared() } : {}),
    };
  }

  private finish(): void {
    // Once only: a double click on "Next" (the old screen stays clickable while it fades out)
    // must not move the flow on twice and skip the next problem or plan item.
    if (this.finished) return;
    this.finished = true;
    this.ladder?.close();
    this.opts.onDone(this.snapshot());
  }

  /** "Calculator" opens the HUD calculator; it never writes into the answer field. */
  private calcButton(): HTMLButtonElement {
    const b = button('Calculator', () => {
      if (this.closeCalc) {
        this.closeCalc();
        return;
      }
      this.closeCalc = openCalculator(b, { onClose: () => (this.closeCalc = null) });
    }, { ss: 'calc', className: 'ss-calc' });
    return b;
  }

  private renderActions(): void {
    const { opts } = this;
    const list: HTMLElement[] = [];
    this.stuckBtn = null;
    const stuckButton = () => {
      const opened = this.ladder?.opened ?? 0;
      const label = opened === 0 ? "I'm stuck" : `Hints · ${opened} of 4`;
      const b = button(label, () => this.stuck(), { key: 'H', ss: 'stuck', className: 'ss-stuck' });
      this.stuckBtn = b;
      return b;
    };

    this.sureBtn = null;
    if (this.phase === 'confidence') {
      list.push(button('Guessed', () => this.choose('guess'), { key: '2', ss: 'guess', className: 'ss-guess' }));
      this.sureBtn = button('Sure', () => this.choose('sure'), { kind: 'primary', key: '1', ss: 'sure', className: 'ss-sure' });
      list.push(this.sureBtn);
    } else if (this.phase === 'done' || this.phase === 'revealed') {
      if (this.phase === 'done' && this.maxRung === 4 && opts.onTwin) list.push(button('Try a twin problem', () => opts.onTwin?.(), { ss: 'twin' }));
      list.push(button(opts.nextLabel, () => this.finish(), { kind: 'primary', key: 'Space', ss: 'next', className: 'ss-next' }));
    } else if (this.phase === 'wrong' && this.stepBackTo) {
      const to = this.stepBackTo;
      list.push(button('Keep going', () => this.declineStepBack(), { ss: 'keep-going' }));
      list.push(button('Refresh', () => this.acceptStepBack(to), { kind: 'primary', ss: 'refresh', className: 'ss-refresh' }));
    } else if (this.phase === 'wrong') {
      // While the ladder is open it carries its own "Next hint".
      if (this.ladder && !this.ladder.open) list.push(stuckButton());
      if (opts.calculator) list.push(this.calcButton());
      // An ALEKS set keeps moving: a miss can be left for the printout.
      if (opts.mode === 'aleks') list.push(button('Move on', () => this.finish(), { ss: 'move-on' }));
      if (opts.allowWalk && !this.guided && this.steps.length) list.push(button('Walk me through it', () => this.walkThrough(), { ss: 'walk' }));
      if (this.ladder?.revealed && !this.ladder.open && opts.onTwin) list.push(button('Try a twin problem', () => opts.onTwin?.(), { ss: 'twin' }));
      list.push(button('Try again', () => this.tryAgain(), { kind: 'primary', key: '↵', ss: 'try-again', className: 'ss-try' }));
    } else {
      if (this.ladder && !this.ladder.open) list.push(stuckButton());
      if (this.ladder?.revealed && !this.ladder.open && opts.onTwin) list.push(button('Try a twin problem', () => opts.onTwin?.(), { ss: 'twin' }));
      if (opts.calculator) list.push(this.calcButton());
      list.push(button('Check', () => this.submit(this.field.value()), { kind: 'primary', key: '↵', ss: 'check', className: 'ss-checkbtn' }));
    }
    if (this.phase === 'done' || this.phase === 'revealed') {
      this.closeCalc?.();
      this.closeCalc = null;
    }
    this.actions.replaceChildren(...list);
    this.actions.dataset.count = String(list.length);

    // Solo check: after a wrong answer the solution waits behind a deliberate hold.
    if (!this.ladder && this.phase === 'wrong' && !this.guided && (opts.mode === 'check' || opts.mode === 'aleks')) {
      const hold = createHold({ label: 'Hold to see the solution', ss: 'hold', onComplete: () => this.revealInline() });
      this.holds.push(hold);
      this.actions.append(h('div', { class: 'ss-hold-row' }, hold.el));
    }
  }
}
