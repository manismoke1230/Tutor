/* The session controller. Runs a flow of plan items in order
 *   warm-up → lesson | practice → engineer's corner → solo check
 * then the debrief. Owns the frame, the screen stack (refreshers push over
 * the problem they interrupt), the keyboard and the phone keyboard inset. */
import type { AppContext, MasteryEvent, PlanItem, ProblemInstance, ReviewItem, SkillDef, SkillId, SkillState, TodayPlan } from '../../types';
import { markLessonDone, markLessonStarted, recordFade } from '../../engine/mastery';
import { pickPracticeTemplate } from '../../engine/scheduler';
import { sessionSummary } from '../../engine/stats';
import { addDays, parseLocalDate, shortDateLabel } from '../../engine/dates';
import { newSeed } from '../../engine/rng';
import { h } from '../dom';
import * as motion from '../motion';
import { createEnv, type SessionEnv } from './env';
import { Frame } from './frame';
import { sessionKey } from './keys';
import { LessonView } from './lesson';
import { unlockPass } from './pipeline';
import { ProblemView, type ProblemResult } from './problem';
import { calmScreen, cornerScreen, debriefScreen, emptyScreen, shopPrintout, type DebriefData, type Screen } from './screens';
import { attemptsNewestFirst, contextOtherThan, lastContext, practiceSeed, CURATED_LAST } from './seeds';
import { contextLabel, guard, numberWord, settle } from './util';
import { MASTERY_CONTEXTS, MASTERY_STREAK } from '../../types';

export interface FlowItem extends PlanItem {
  /** A lesson opened from the library: afterwards offer "Practice now" or "Done". */
  offerPractice?: boolean;
  /** Practice cap: a practice set from the library ends after ~8 problems. */
  maxProblems?: number;
}

export interface FlowSpec {
  kind: 'normal' | 'short' | 'bonus';
  /** Today plan kind, for the opening line (bonus flows leave it out). */
  planKind?: TodayPlan['kind'];
  /** The plan's "why today" line (shown when there is nothing to do). */
  why?: string;
  items: FlowItem[];
}

export type PracticeEnd = 'mastered' | 'count' | 'time';

/** Practice ends when the skill reaches confirming/solid, after `max` problems, or when time is up
 *  (checked after each problem, so the current problem is always finished first). */
export function practiceEnd(s: { events: MasteryEvent[]; count: number; max: number; elapsedMs: number; minutes: number }): PracticeEnd | null {
  if (s.events.some((e) => e.kind === 'confirming' || e.kind === 'solid')) return 'mastered';
  if (s.count >= s.max) return 'count';
  if (s.minutes > 0 && s.elapsedMs >= s.minutes * 60_000) return 'time';
  return null;
}

/** Bonus practice from the library: about eight problems. */
export const PRACTICE_SET = 8;
export const BONUS_PRACTICE_MINUTES = 40;
/** Practice: one mixed-in older skill after every this many focus problems. */
export const MIX_EVERY = 2;

interface ProblemConfig {
  mode: 'practice' | 'review' | 'check' | 'twin' | 'mixed' | 'shop' | 'faded' | 'aleks';
  header: string;
  intro?: string;
  hints: boolean;
  allowWalk: boolean;
  review?: ReviewItem;
  /** Faded worked example: steps shown worked out. */
  fade?: number;
  /** ALEKS sets: the template allows the on-screen calculator. */
  calculator?: boolean;
  readout: boolean;
  nextLabel: string;
  wrapUp?: () => void;
  onFinish(r: ProblemResult): void;
}

function screenOf(view: { el: HTMLElement; enter(): void; resume(): void; onKey(k: Parameters<NonNullable<Screen['onKey']>>[0]): boolean; destroy(): void }): Screen {
  return {
    el: view.el,
    enter: () => view.enter(),
    resume: () => view.resume(),
    onKey: (k) => view.onKey(k),
    destroy: () => view.destroy(),
  };
}

/** Undo fadeOut leftovers on an element that is shown again. */
function resetFade(el: HTMLElement): void {
  try {
    el.getAnimations?.().forEach((a) => a.cancel());
  } catch {
    /* ignore */
  }
  el.style.opacity = '';
}

export class Runner {
  readonly root: HTMLElement;
  readonly env: SessionEnv;
  private readonly frame: Frame;
  private readonly stage: HTMLElement;
  private readonly items: FlowItem[];
  private screen: Screen | null = null;
  private readonly stack: Screen[] = [];
  private idx = -1;
  private started = false;
  private ended = false;
  private destroyed = false;
  private token = 0;
  private readonly startISO: string;
  private readonly startMs: number;
  private readonly startDate: string;
  private readonly cleanups: (() => void)[] = [];

  constructor(
    private readonly ctx: AppContext,
    private readonly container: HTMLElement,
    private readonly spec: FlowSpec,
  ) {
    this.items = spec.items.slice();
    this.frame = new Frame({
      onEnd: () => this.finish(),
      onVoiceState: (cb) => guard(() => ctx.voice.onState(cb), () => undefined, 'voice state'),
    });
    this.env = createEnv(ctx, (line) => this.frame.say(line));
    this.stage = h('main', { class: 'ss-stage', 'data-ss': 'stage' });
    this.root = h('div', { class: 'ss', 'data-ss': 'session' }, this.frame.el, this.frame.captionEl, this.stage, this.frame.confirmEl);
    this.startISO = ctx.now().toISOString();
    this.startMs = ctx.now().getTime();
    this.startDate = ctx.today();
  }

  start(): void {
    this.container.replaceChildren(this.root);
    const onKey = (ev: KeyboardEvent) => this.onKeydown(ev);
    document.addEventListener('keydown', onKey);
    this.cleanups.push(() => document.removeEventListener('keydown', onKey));
    this.watchKeyboardInset();
    this.watchScroll();
    this.frame.setSegments(this.items.map((i) => ({ minutes: i.minutes })));

    if (!this.items.length) {
      this.frame.setLabel('Today');
      this.frame.showEnd(false);
      this.show(emptyScreen(this.spec.why || 'Nothing new is ready today. Come back tomorrow for your reviews.', () => this.ctx.navigate('home')));
      this.ended = true;
      return;
    }
    this.started = true;
    this.ctx.store.startSession(this.spec.kind);
    // One opening line: a lesson or solo check that starts the session says its own
    // (a second line straight after would cut the first one off mid-sentence).
    const opener = this.items[0]?.kind;
    if (this.spec.planKind && opener !== 'lesson' && opener !== 'check') this.env.say({ kind: 'session-start', planKind: this.spec.planKind });
    this.nextItem();
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.token++;
    this.cleanups.forEach((fn) => guard(fn, undefined, 'cleanup'));
    this.screen?.destroy?.();
    this.stack.forEach((s) => s.destroy?.());
    this.stack.length = 0;
    this.screen = null;
    this.frame.destroy();
    guard(() => this.ctx.voice.stop(), undefined, 'voice stop');
    this.endSession();
    this.root.remove();
  }

  /* ── Flow ──────────────────────────────────────────────────────────── */

  private live(): boolean {
    return !this.destroyed && !this.ended;
  }

  private nextItem(): void {
    if (!this.live()) return;
    this.idx++;
    if (this.idx >= this.items.length) {
      this.finish();
      return;
    }
    const item = this.items[this.idx];
    this.frame.setProgress(this.idx, 0);
    switch (item.kind) {
      case 'warmup':
        this.runWarmup(item);
        break;
      case 'lesson':
        this.runLesson(item);
        break;
      case 'practice':
        this.runPractice(item);
        break;
      case 'corner':
        this.runCorner(item);
        break;
      case 'check':
        this.runCheck(item);
        break;
      case 'shop':
        this.runShop(item);
        break;
      case 'aleks':
        this.runAleks(item);
        break;
      default:
        this.nextItem();
    }
  }

  private progress(fraction: number): void {
    this.frame.setProgress(this.idx, fraction);
  }

  private endSession(): void {
    if (!this.started || this.ended) {
      this.ended = true;
      return;
    }
    this.ended = true;
    guard(() => this.ctx.store.endSession(), undefined, 'endSession');
  }

  /** End → the debrief. */
  private finish(): void {
    if (this.destroyed || this.ended) return;
    this.endSession();
    this.frame.closeConfirm(false);
    this.frame.setProgress(this.items.length, 0);
    this.frame.setLabel('Session report');
    this.frame.showEnd(false);
    const data = this.debriefData();
    const next = data.nextReview?.date;
    data.line = this.env.say({
      kind: 'session-done',
      solo: data.solo,
      total: data.total,
      minutes: data.minutes,
      // The engine words it: 'tomorrow' or a LocalDate ("Friday, Dec 11").
      nextReview: next ? (next === addDays(this.env.today(), 1) ? 'tomorrow' : next) : undefined,
    });
    this.stack.forEach((s) => s.destroy?.());
    this.stack.length = 0;
    this.show(
      debriefScreen(data, {
        home: () => this.ctx.navigate('home'),
        notebook: () => this.ctx.navigate('notebook'),
      }),
    );
  }

  private debriefData(): DebriefData {
    const { store } = this.ctx;
    const today = this.env.today();
    // A late-night session can cross midnight: its answers then sit in two day logs.
    const log = () => {
      const day = store.getDay(today);
      if (this.startDate === today) return day;
      return { ...day, attempts: [...store.getDay(this.startDate).attempts, ...day.attempts] };
    };
    const summary = guard(() => sessionSummary(log(), this.startISO), { solo: 0, hinted: 0, sawSolution: 0, wrong: 0, tags: [], minutes: 0 }, 'sessionSummary');
    const total = summary.solo + summary.hinted + summary.sawSolution + summary.wrong;
    const elapsed = Math.max(1, Math.round((this.env.nowMs() - this.startMs) / 60_000));
    const tags = [...new Set(summary.tags)].filter((t) => t !== 'unknown');
    const next = this.nextReviewDate();
    let nextReview: DebriefData['nextReview'];
    if (next) {
      const label = guard(() => shortDateLabel(parseLocalDate(next)), next, 'date');
      nextReview = { date: next, label: next === addDays(today, 1) ? `Tomorrow · ${label}` : label };
    }
    return {
      solo: summary.solo,
      total,
      hinted: summary.hinted,
      sawSolution: summary.sawSolution,
      minutes: summary.minutes > 0 ? summary.minutes : elapsed,
      mistakes: tags.map((tag) => ({ tag, name: this.env.mistakeName(tag) ?? tag })),
      nextReview,
      dateLabel: shortDateLabel(this.ctx.now()),
    };
  }

  /** The soonest review after today: solid skills, confirming skills, active mistakes. */
  private nextReviewDate(): string | undefined {
    const { store } = this.ctx;
    const today = this.env.today();
    const dates: string[] = [];
    for (const def of this.env.content.skills) {
      const st = guard(() => store.getSkill(def.id), null, 'getSkill');
      if (!st) continue;
      if (st.status === 'solid' && st.nextReview) dates.push(st.nextReview);
      if (st.status === 'confirming' && st.confirmAfter) dates.push(st.confirmAfter);
    }
    for (const m of guard(() => store.getMistakes(), [], 'getMistakes')) if (m.status === 'active' && m.nextReview) dates.push(m.nextReview);
    return dates.filter((d) => d > today).sort()[0];
  }

  /* ── Screens ───────────────────────────────────────────────────────── */

  private show(next: Screen, mode: 'replace' | 'push' | 'resume' = 'replace'): void {
    const prev = this.screen;
    if (prev && mode === 'push') this.stack.push(prev);
    this.screen = next;
    const token = ++this.token;
    const old = Array.from(this.stage.children);
    const place = () => {
      if (token !== this.token || this.destroyed) {
        if (mode !== 'push' && prev && prev !== next) prev.destroy?.();
        return;
      }
      if (prev && prev !== next && mode !== 'push') prev.destroy?.();
      resetFade(next.el);
      this.frame.clearStale();
      this.stage.replaceChildren(next.el);
      this.scrollToTop();
      if (mode === 'resume') next.resume?.();
      else next.enter?.();
      void motion.rise(next.el, { distance: 10, duration: 520 });
    };
    if (old.length && !this.env.reduced()) void settle(motion.fadeOut(old, { duration: 160 }), 240).then(place);
    else place();
  }

  private push(next: Screen): void {
    this.show(next, 'push');
  }

  /** Back to the screen under the current one; the current one is destroyed once it has faded out. */
  private pop(): void {
    const prev = this.stack.pop();
    if (prev) this.show(prev, 'resume');
  }

  private scrollToTop(): void {
    const top = this.root.getBoundingClientRect().top;
    if (top < 0 && typeof window.scrollBy === 'function') guard(() => window.scrollBy({ top }), undefined, 'scroll');
  }

  private onKeydown(ev: KeyboardEvent): void {
    if (this.destroyed) return;
    const key = sessionKey(ev);
    if (!key) return;
    if (this.frame.confirming) {
      if (key === 'escape') {
        ev.preventDefault();
        this.frame.closeConfirm();
      }
      return;
    }
    const handled = this.screen?.onKey?.(key) ?? false;
    if (handled && key !== 'hint') ev.preventDefault();
  }

  /** Content slides under the header through a fade, but only once the page has scrolled. */
  private watchScroll(): void {
    if (typeof window === 'undefined') return;
    let scrolled = false;
    const update = () => {
      const next = window.scrollY > 6;
      if (next === scrolled) return;
      scrolled = next;
      this.root.classList.toggle('ss-scrolled', next);
    };
    window.addEventListener('scroll', update, { passive: true });
    update();
    this.cleanups.push(() => window.removeEventListener('scroll', update));
  }

  /** Phones: expose the on-screen keyboard height so the dock can sit above it. */
  private watchKeyboardInset(): void {
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    if (!vv) return;
    const update = () => {
      const inset = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      this.root.style.setProperty('--ss-kb', `${inset}px`);
      this.root.style.setProperty('--ss-vvh', `${Math.round(vv.height)}px`);
      this.root.classList.toggle('ss-kb-open', inset > 80);
    };
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    update();
    this.cleanups.push(() => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
    });
  }

  /* ── Problems (shared by warm-up, practice, check, twins) ──────────── */

  private showProblem(problem: ProblemInstance, cfg: ProblemConfig): void {
    let view: ProblemView | null = null;
    view = new ProblemView({
      env: this.env,
      problem,
      mode: cfg.mode,
      header: cfg.header,
      intro: cfg.intro,
      hints: cfg.hints,
      allowWalk: cfg.allowWalk,
      review: cfg.review,
      fade: cfg.fade,
      calculator: cfg.calculator,
      readout: cfg.readout,
      nextLabel: cfg.nextLabel,
      wide: true,
      onWrapUp: cfg.wrapUp,
      onTwin: cfg.mode === 'check' ? undefined : () => this.twin(problem, cfg, view?.snapshot()),
      onRefresh: (to) => this.refresher(to),
      onDone: (r) => {
        if (this.live()) cfg.onFinish(r);
      },
    });
    this.show(screenOf(view));
  }

  /** Same template, a fresh seed, a different context, mode 'twin'. */
  private twin(original: ProblemInstance, cfg: ProblemConfig, prior: ProblemResult | undefined): void {
    if (!this.live()) return;
    const t = this.env.template(original.templateId);
    const context = t ? contextOtherThan(t, original.context) : undefined;
    const problem = t ? guard(() => t.generate(newSeed(), context), null, 'twin generate') : null;
    if (!problem) {
      cfg.onFinish(prior ?? { correct: false, solo: false, sawSolution: true, events: [] });
      return;
    }
    const plate = this.env.skill(problem.skillId)?.plate ?? '';
    this.showProblem(problem, {
      ...cfg,
      mode: 'twin',
      review: undefined,
      header: `${plate ? `${plate} · ` : ''}Twin · ${contextLabel(problem.context)}`,
      intro: 'Same idea, new numbers. This one is yours.',
      onFinish: (r) =>
        cfg.onFinish({
          ...r,
          events: [...(prior?.events ?? []), ...r.events],
          sawSolution: r.sawSolution || !!prior?.sawSolution,
        }),
    });
  }

  /** "Two misses in a row": that lesson's picture, why and worked example, then back to the problem. */
  private refresher(to: SkillId): void {
    if (!this.live()) return;
    const lesson = this.env.lesson(to);
    if (!lesson) return;
    const view = new LessonView({
      env: this.env,
      lesson,
      skill: this.env.skill(to),
      refresher: true,
      onProgress: () => undefined,
      onDone: () => this.pop(),
    });
    this.push(screenOf(view));
  }

  /* ── Items ─────────────────────────────────────────────────────────── */

  private runWarmup(item: FlowItem): void {
    const reviews = item.reviews ?? [];
    const total = reviews.length;
    let i = 0;
    const next = () => {
      if (!this.live()) return;
      if (i >= total) {
        this.progress(1);
        this.nextItem();
        return;
      }
      const review = reviews[i];
      const n = ++i;
      const t = this.env.template(review.templateId);
      if (!t) {
        next();
        return;
      }
      const attempts = attemptsNewestFirst(this.ctx.store.recentDays(30));
      const context = contextOtherThan(t, lastContext(t.id, attempts));
      const problem = guard(() => t.generate(newSeed(), context), null, 'warm-up generate');
      if (!problem) {
        next();
        return;
      }
      this.frame.setLabel(`Warm-up · ${n} of ${total}`);
      this.progress((n - 1) / Math.max(1, total));
      const plate = this.env.skill(problem.skillId)?.plate ?? '';
      const kind = review.reason === 'mistake' ? 'Same idea, new setting' : review.reason === 'confirm' ? 'Confirm' : 'Review';
      this.showProblem(problem, {
        mode: 'review',
        header: `${plate ? `${plate} · ` : ''}${kind} · ${contextLabel(problem.context)}`,
        hints: true,
        allowWalk: true,
        review,
        readout: false,
        nextLabel: n < total ? 'Next' : 'Continue',
        onFinish: () => next(),
      });
    };
    next();
  }

  /** A fresh problem for a review item, in a context other than its last one. Shows it and returns
   *  true, or returns false when the template is missing or can't make one. */
  private reviewProblem(review: ReviewItem, what: string, cfg: (p: ProblemInstance, kind: string) => ProblemConfig): boolean {
    const t = this.env.template(review.templateId);
    if (!t) return false;
    const attempts = attemptsNewestFirst(this.ctx.store.recentDays(30));
    const context = contextOtherThan(t, lastContext(t.id, attempts));
    const problem = guard(() => t.generate(newSeed(), context), null, `${what} generate`);
    if (!problem) return false;
    const kind = review.reason === 'mistake' ? 'Same idea, new setting' : review.reason === 'confirm' ? 'Confirm' : 'From before';
    this.showProblem(problem, cfg(problem, kind));
    return true;
  }

  /** The weekly shop test: mixed problems from every made skill, the usual hint ladder, then a
   *  printout of how each skill went (counts, never a grade). */
  private runShop(item: FlowItem): void {
    const list = item.mixed ?? [];
    const total = list.length;
    const results = new Map<SkillId, { solo: number; helped: number; missed: number }>();
    let i = 0;
    const done = () => {
      this.ctx.store.setMeta({ lastShopTest: this.ctx.today() });
      this.progress(1);
      if (!results.size) {
        this.nextItem();
        return;
      }
      this.show(shopPrintout(this.env, results, () => this.nextItem()));
    };
    const next = () => {
      if (!this.live()) return;
      if (i >= total) {
        done();
        return;
      }
      const review = list[i];
      const n = ++i;
      this.frame.setLabel(`Shop test · ${n} of ${total}`);
      this.progress((n - 1) / Math.max(1, total));
      const shown = this.reviewProblem(review, 'shop', (problem) => ({
        mode: 'shop',
        header: `${this.env.skill(problem.skillId)?.plate ?? ''} · Shop test · ${contextLabel(problem.context)}`.replace(/^ · /, ''),
        intro: n === 1 ? 'Mixed problems from everything you have made yours. Hints are there if you need them.' : undefined,
        hints: true,
        allowWalk: true,
        review,
        readout: false,
        nextLabel: n < total ? 'Next' : 'See the printout',
        onFinish: (r) => {
          const row = results.get(problem.skillId) ?? { solo: 0, helped: 0, missed: 0 };
          if (r.solo) row.solo++;
          else if (r.correct) row.helped++;
          else row.missed++;
          results.set(problem.skillId, row);
          next();
        },
      }));
      if (!shown) next();
    };
    next();
  }

  /** An ALEKS-style set: mixed, no hints, a calm running clock, the calculator only where the
   *  template says ALEKS would show one, then a printout per skill with the time taken. */
  private runAleks(item: FlowItem): void {
    const list = item.mixed ?? [];
    const total = list.length;
    const results = new Map<SkillId, { solo: number; helped: number; missed: number }>();
    const started = this.env.nowMs();
    let i = 0;
    let label = '';
    const clock = () => {
      const s = Math.max(0, Math.floor((this.env.nowMs() - started) / 1000));
      return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    };
    const tick = setInterval(() => {
      if (this.live() && label) this.frame.setLabel(`${label} · ${clock()}`);
    }, 1000);
    this.cleanups.push(() => clearInterval(tick));
    const done = () => {
      clearInterval(tick);
      this.progress(1);
      if (!results.size) {
        this.nextItem();
        return;
      }
      const minutes = Math.max(1, Math.round((this.env.nowMs() - started) / 60_000));
      const answered = [...results.values()].reduce((n, r) => n + r.solo + r.helped + r.missed, 0);
      this.show(
        shopPrintout(this.env, results, () => this.nextItem(), {
          label: 'ALEKS practice · Printout',
          title: 'Set done.',
          body: `${numberWord(answered)} problems in ${minutes === 1 ? 'one minute' : `${minutes} minutes`}. ALEKS has no clock on each problem; about two minutes each is a calm pace. Misses come back in your reviews.`,
        }),
      );
    };
    const next = () => {
      if (!this.live()) return;
      if (i >= total) {
        done();
        return;
      }
      const review = list[i];
      const n = ++i;
      label = `ALEKS practice · ${n} of ${total}`;
      this.frame.setLabel(`${label} · ${clock()}`);
      this.progress((n - 1) / Math.max(1, total));
      const calc = this.env.template(review.templateId)?.calculator === true;
      const shown = this.reviewProblem(review, 'aleks', (problem) => ({
        mode: 'aleks',
        header: `${this.env.skill(problem.skillId)?.plate ?? ''} · ALEKS style · ${contextLabel(problem.context)}`.replace(/^ · /, ''),
        intro: n === 1 ? (calc ? 'No hints in a set. This one allows the calculator, as ALEKS would.' : 'No hints in a set, and no calculator unless ALEKS would show one.') : calc ? 'Calculator allowed on this one.' : undefined,
        hints: false,
        allowWalk: false,
        calculator: calc,
        review,
        readout: false,
        nextLabel: n < total ? 'Next' : 'See the printout',
        onFinish: (r) => {
          const row = results.get(problem.skillId) ?? { solo: 0, helped: 0, missed: 0 };
          if (r.solo) row.solo++;
          else if (r.correct) row.helped++;
          else row.missed++;
          results.set(problem.skillId, row);
          next();
        },
      }));
      if (!shown) next();
    };
    next();
  }

  private runLesson(item: FlowItem): void {
    const id = item.skillId;
    const lesson = id ? this.env.lesson(id) : undefined;
    if (!id || !lesson) {
      this.nextItem();
      return;
    }
    const { store } = this.ctx;
    const def = this.env.skill(id);
    store.putSkill(markLessonStarted(store.getSkill(id), this.env.nowISO()));
    store.setMeta({ inProgress: { skillId: id, stage: 'lesson', startedAt: this.env.nowISO() } });
    this.frame.setLabel(`${lesson.plate} · ${lesson.title}`);
    this.env.say({ kind: 'lesson-start', skillTitle: def?.title ?? lesson.title });
    const view = new LessonView({
      env: this.env,
      lesson,
      skill: def,
      onProgress: (f) => {
        this.progress(f);
        this.frame.clearStale();
      },
      onDone: () => {
        if (!this.live()) return;
        store.putSkill(markLessonDone(store.getSkill(id), this.env.nowISO()));
        const unlocked = unlockPass(this.env);
        if (unlocked.unlocked[0]) this.env.say({ kind: 'unlocked', skillTitle: this.env.skillTitle(unlocked.unlocked[0]) });
        store.setMeta({ inProgress: undefined });
        this.progress(1);
        if (item.offerPractice) this.offerPractice(id, lesson.plate);
        else this.nextItem();
      },
    });
    this.show(screenOf(view));
  }

  private offerPractice(id: SkillId, plate: string): void {
    this.frame.setLabel(`${plate} · ${this.env.skillTitle(id)}`);
    this.show(
      calmScreen({
        label: `${plate} · Lesson done`,
        title: 'Lesson done.',
        body: 'Practice it now while it is fresh? A few problems on your own, with hints if you need them.',
        ornament: 'check',
        ss: 'lesson-done',
        actions: [
          {
            label: 'Practice now',
            kind: 'primary',
            key: 'Space',
            ss: 'practice-now',
            onClick: () => {
              if (!this.live()) return;
              const def = this.env.skill(id);
              this.items.push({ kind: 'practice', title: def?.title ?? 'Practice', minutes: BONUS_PRACTICE_MINUTES, skillId: id, maxProblems: PRACTICE_SET });
              this.frame.setSegments(this.items.map((x) => ({ minutes: x.minutes })));
              this.nextItem();
            },
          },
          {
            label: 'Done',
            ss: 'done',
            onClick: () => {
              this.endSession();
              this.ctx.navigate('home');
            },
          },
        ],
      }),
    );
  }

  private runPractice(item: FlowItem): void {
    const id = item.skillId;
    const def = id ? this.env.skill(id) : undefined;
    if (!id || !def) {
      this.nextItem();
      return;
    }
    const { store } = this.ctx;
    store.setMeta({ inProgress: { skillId: id, stage: 'practice', startedAt: this.env.nowISO() } });
    const startedMs = this.env.nowMs();
    const minutes = item.minutes > 0 ? item.minutes : 25;
    const max = item.maxProblems ?? Number.POSITIVE_INFINITY;
    const shown = new Map<string, Set<number>>();
    let count = 0;
    let closed = false;
    this.frame.setLabel(`${def.plate} · ${def.title}`);

    const close = (reason: PracticeEnd | 'wrap' | 'empty', last?: ProblemResult) => {
      if (closed || !this.live()) return;
      closed = true;
      store.setMeta({ inProgress: undefined });
      this.progress(1);
      if (reason === 'mastered' && last) this.masteredMoment(def, last);
      else if (reason === 'time') this.timeUpMoment(def);
      else this.nextItem();
    };

    // Older skills come between the focus skill's problems: one after every second problem.
    const mixed = (item.mixed ?? []).slice();
    let sinceMixed = 0;

    const next = () => {
      if (closed || !this.live()) return;
      if (mixed.length && sinceMixed >= MIX_EVERY) {
        sinceMixed = 0;
        const review = mixed.shift()!;
        const shownMixed = this.reviewProblem(review, 'mixed', (problem, kind) => ({
          mode: 'mixed',
          header: `${this.env.skill(problem.skillId)?.plate ?? ''} · ${kind} · ${contextLabel(problem.context)}`.replace(/^ · /, ''),
          hints: true,
          allowWalk: true,
          review,
          readout: false,
          nextLabel: 'Next problem',
          wrapUp: () => close('wrap'),
          onFinish: () => {
            // A mixed-in problem never ends practice by mastery (it's another skill's event);
            // only the clock can.
            if (this.env.nowMs() - startedMs >= minutes * 60_000) close('time');
            else next();
          },
        }));
        if (!shownMixed) next();
        return;
      }
      sinceMixed++;
      const recent = attemptsNewestFirst(store.recentDays(30));
      const pick = guard(() => pickPracticeTemplate(def, this.env.content.templates, recent), null, 'pickPracticeTemplate');
      const t = pick ? this.env.template(pick.templateId) : undefined;
      if (!pick || !t) {
        close('empty');
        return;
      }
      const used = shown.get(t.id) ?? new Set<number>();
      const seed = practiceSeed(t.id, store.recentDays(30), used);
      if (seed <= CURATED_LAST) used.add(seed);
      shown.set(t.id, used);
      const problem = guard(() => t.generate(seed, pick.context), null, 'practice generate');
      if (!problem) {
        close('empty');
        return;
      }
      count++;
      const elapsed = this.env.nowMs() - startedMs;
      const byCount = Number.isFinite(max) ? (count - 1) / max : 0;
      this.progress(Math.min(0.95, Math.max(byCount, elapsed / (minutes * 60_000))));
      // Faded worked examples: right after the lesson, the first steps come worked out.
      const fade = store.getSkill(id).fade ?? 0;
      const faded = fade > 0 && problem.steps.length > 1;
      this.showProblem(problem, {
        mode: faded ? 'faded' : 'practice',
        fade: faded ? fade : undefined,
        header: `${def.plate} · Problem ${count}${faded ? ' · Worked start' : ''} · ${contextLabel(problem.context)}`,
        hints: true,
        allowWalk: !faded,
        readout: !faded,
        nextLabel: 'Next problem',
        wrapUp: () => close('wrap'),
        onFinish: (r) => {
          if (faded) store.putSkill(recordFade(store.getSkill(id), !!r.fadeCleared, this.env.nowISO()));
          const end = practiceEnd({ events: r.events, count, max, elapsedMs: this.env.nowMs() - startedMs, minutes });
          if (end) close(end, r);
          else next();
        },
      });
    };
    next();
  }

  private masteredMoment(def: SkillDef, r: ProblemResult): void {
    const solid = r.events.some((e) => e.kind === 'solid');
    const state: SkillState | undefined = r.state;
    const unlocked = r.events.flatMap((e) => (e.kind === 'unlocked' ? [e.skillId] : []));
    const nextTitle = unlocked[0] ? this.env.skillTitle(unlocked[0]) : undefined;
    const streak = Math.max(state?.soloStreak ?? MASTERY_STREAK, MASTERY_STREAK);
    const settings = Math.max(state?.streakContexts.length ?? MASTERY_CONTEXTS, MASTERY_CONTEXTS);
    const readout = h(
      'p',
      { class: 'readout ss-readout' },
      'SOLO STREAK',
      h('b', null, solid ? String(streak) : `${Math.min(streak, MASTERY_STREAK)}/${MASTERY_STREAK}`),
      h('span', { class: 'ss-dot' }, '·'),
      solid ? 'SOLID' : 'SETTINGS',
      solid ? null : h('b', null, `${Math.min(settings, MASTERY_CONTEXTS)}/${MASTERY_CONTEXTS}`),
    );
    this.show(
      calmScreen({
        label: `${def.plate} · ${solid ? 'Solid' : 'Confirming'}`,
        title: solid ? 'Solid.' : `${numberWord(streak)} on your own, in ${numberWord(settings, false)} settings.`,
        body: solid
          ? `${def.title} is yours now. It will come back now and then for a quick review, so it stays that way.`
          : nextTitle
            ? `${nextTitle} is unlocked.`
            : 'One more on a later day makes it solid.',
        readout,
        ornament: 'check',
        ss: 'mastered',
        actions: [{ label: 'Continue', kind: 'primary', key: 'Space', ss: 'continue', onClick: () => this.nextItem() }],
      }),
    );
  }

  private timeUpMoment(def: SkillDef): void {
    this.show(
      calmScreen({
        label: `${def.plate} · Practice`,
        title: 'That is the time for practice.',
        body: 'A good place to stop. Your streak and every answer are saved for next time.',
        ornament: 'rule',
        ss: 'time-up',
        actions: [{ label: 'Continue', kind: 'primary', key: 'Space', ss: 'continue', onClick: () => this.nextItem() }],
      }),
    );
  }

  private runCorner(item: FlowItem): void {
    const lesson = item.skillId ? this.env.lesson(item.skillId) : undefined;
    if (!lesson) {
      this.nextItem();
      return;
    }
    this.frame.setLabel("Engineer's corner");
    this.show(
      cornerScreen(this.env, lesson, () => {
        this.progress(1);
        this.nextItem();
      }),
    );
  }

  private runCheck(item: FlowItem): void {
    const id = item.skillId;
    const def = id ? this.env.skill(id) : undefined;
    if (!def) {
      this.nextItem();
      return;
    }
    const recent = attemptsNewestFirst(this.ctx.store.recentDays(30));
    const pick = guard(() => pickPracticeTemplate(def, this.env.content.templates, recent), null, 'pickPracticeTemplate');
    const t = pick ? this.env.template(pick.templateId) : undefined;
    const problem = t && pick ? guard(() => t.generate(newSeed(), pick.context), null, 'check generate') : null;
    if (!problem) {
      this.nextItem();
      return;
    }
    this.frame.setLabel('Solo check · no hints');
    this.env.say({ kind: 'solo-check' });
    this.showProblem(problem, {
      mode: 'check',
      header: `${def.plate} · One problem · ${contextLabel(problem.context)}`,
      hints: false,
      allowWalk: false,
      readout: false,
      nextLabel: 'Continue',
      onFinish: () => {
        this.progress(1);
        this.nextItem();
      },
    });
  }
}

/** Run a flow inside `container`. Returns the unmount function. */
export function runFlow(ctx: AppContext, container: HTMLElement, spec: FlowSpec): () => void {
  const runner = new Runner(ctx, container, spec);
  runner.start();
  return () => runner.destroy();
}
