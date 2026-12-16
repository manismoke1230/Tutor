/* #placement — the placement check (upgrade item 1).
 *
 * Intro → one problem at a time (no verdicts, no hints, no solutions, a
 * "Sure / Guessed" tap after each answer) → a printout of what starts as
 * review. The run is saved in Meta.placementRun after every answer, so a
 * reload picks up where it left off. The rules live in engine/placement.ts. */
import '../styles/session.css';
import '../styles/placement.css';
import type { AppContext, LocalDate, MistakeTag, PlacementProbe, PlacementRun, ProblemInstance, SkillDef, SkillId } from '../../types';
import { checkAnswer, parseAnswer } from '../../engine/answer';
import { shortDateLabel } from '../../engine/dates';
import { newSeed } from '../../engine/rng';
import {
  nextProbe, placementOutcome, placementProgress, recordProbe, sanitizePlacementRun, startPlacement,
  type PlacementWorld, type ProbeSpec,
} from '../../engine/placement';
import { h } from '../dom';
import * as motion from '../motion';
import { createAnswerField, type AnswerField } from '../session/answer';
import { renderPrompt } from '../session/problem';
import { button, figureCaption, focusQuietly, guard, safeFigure } from '../session/util';
import { arrive, titleBlock, viewBar } from './chrome';
import { safe } from './derive';

/* ── Home offer ───────────────────────────────────────────────────────── */

export interface PlacementOffer {
  title: string;
  sub: string;
  /** A run is saved part-way. */
  resume: boolean;
}

/** Offered on home until the check is done or skipped. Never when the content is missing. */
export function placementOffer(ctx: AppContext): PlacementOffer | null {
  return safe(() => {
    const meta = ctx.store.getMeta();
    if (meta.placement || !ctx.content.skills.length) return null;
    if (meta.placementRun) return { title: 'Placement check', sub: 'Pick up where you left off. What you already know starts as review.', resume: true };
    return { title: 'Placement check · 20 min', sub: 'So what you already know starts as review instead of a lesson.', resume: false };
  }, null);
}

/** "Skip" on the home offer: the check stays in the command bar for later. */
export function skipPlacement(ctx: AppContext): void {
  if (!ctx.store.getMeta().placement) ctx.store.setMeta({ placement: { status: 'skipped', on: ctx.today() } });
}

/* ── The view ─────────────────────────────────────────────────────────── */

function world(ctx: AppContext): PlacementWorld {
  const skills = ctx.content.skills;
  return { skills, states: skills.map((s) => ctx.store.getSkill(s.id)), templates: ctx.content.templates };
}

function buildName(ctx: AppContext, week: number): string {
  const def = safe(() => ctx.content.week(week), undefined);
  return def ? `${def.code} · ${def.title}` : `Build ${String(week).padStart(2, '0')}`;
}

export function mount(ctx: AppContext, container: HTMLElement, _params: Record<string, string>): () => void {
  const { store, content } = ctx;
  let disposed = false;
  let cleanup: (() => void)[] = [];
  const stage = h('div', { class: 'pc-stage' });
  const root = h('div', { class: 'pc screen', 'data-pc': 'placement' }, h('div', { class: 'pc-inner' }, viewBar(ctx), stage));
  container.append(root);

  const nowISO = () => ctx.now().toISOString();
  const clear = () => {
    cleanup.forEach((fn) => guard(fn, undefined, 'placement cleanup'));
    cleanup = [];
    stage.replaceChildren();
  };
  const onKey = (fn: (ev: KeyboardEvent) => void) => {
    const handler = (ev: KeyboardEvent) => {
      if (disposed || ev.defaultPrevented || document.body.dataset.overlay === 'open') return;
      fn(ev);
    };
    document.addEventListener('keydown', handler);
    cleanup.push(() => document.removeEventListener('keydown', handler));
  };

  let run: PlacementRun | null = sanitizePlacementRun(store.getMeta().placementRun ?? null);
  const save = () => store.setMeta({ placementRun: run ?? undefined });

  /* Intro */
  const intro = () => {
    clear();
    const meta = store.getMeta();
    const done = meta.placement?.status === 'done' ? meta.placement.on : undefined;
    const made = world(ctx).states.some((s) => s.status === 'confirming' || s.status === 'solid');
    const title = titleBlock('Placement check', 'What do you already know?', 'About twenty minutes. One problem at a time, so skills you already know start as review instead of a lesson.');
    const notes = h(
      'ul',
      { class: 'pc-notes' },
      h('li', null, 'No grades and no score. Nothing here counts against you.'),
      h('li', null, "“I haven't learned this yet” is always a fine answer. It just means that lesson comes first."),
      h('li', null, 'You can stop any time and keep what is placed so far.'),
      made ? h('li', null, 'Skills you have already made yours stay exactly as they are.') : null,
      done ? h('li', null, `You did this on ${guard(() => shortDateLabel(new Date(`${done}T12:00:00`)), done, 'date')}. Running it again only moves skills forward, never back.`) : null,
    );
    const start = button('Start the check', () => begin(), { kind: 'primary', key: '↵', ss: 'pc-start' });
    const later = button('Not now', () => notNow(), { kind: 'quiet', ss: 'pc-later' });
    const actions = h('div', { class: 'pc-actions' }, start, later);
    stage.append(title, notes, actions);
    arrive([title, notes, actions]);
    focusQuietly(title.querySelector('h1'));
    onKey((ev) => {
      if (ev.key === 'Enter' && !(ev.target instanceof HTMLButtonElement)) {
        ev.preventDefault();
        begin();
      }
    });
  };

  const notNow = () => {
    skipPlacement(ctx);
    ctx.navigate('home');
  };

  const begin = () => {
    run = startPlacement(newSeed(), nowISO());
    save();
    probe();
  };

  /* One problem */
  const probe = () => {
    if (disposed || !run) return;
    clear();
    const w = world(ctx);
    const spec = nextProbe(run, w);
    if (!spec) {
      finish();
      return;
    }
    const template = safe(() => content.template(spec.templateId), undefined);
    const problem = template ? guard<ProblemInstance | null>(() => template.generate(spec.seed, spec.context), null, 'placement generate') : null;
    if (!problem) {
      // Nothing to show for this skill: it waits for its lesson.
      record(spec, { answer: 'not-learned', correct: false, ms: 0, raw: '' });
      probe();
      return;
    }
    showProblem(spec, problem, w);
  };

  const record = (spec: ProbeSpec, a: { answer: PlacementProbe['answer']; correct: boolean; ms: number; raw: string; tag?: MistakeTag }) => {
    if (!run) return;
    run = recordProbe(run, { skillId: spec.skillId, templateId: spec.templateId, seed: spec.seed, context: spec.context, answer: a.answer, correct: a.correct, ms: a.ms });
    save();
    if (a.answer === 'not-learned' && !a.raw) return;
    guard(
      () =>
        store.logAttempt({
          at: nowISO(),
          skillId: spec.skillId,
          templateId: spec.templateId,
          seed: spec.seed,
          context: spec.context,
          mode: 'placement',
          guided: false,
          raw: a.raw,
          correct: a.correct,
          tag: a.tag,
          hintRung: 0,
          confidence: a.answer === 'not-learned' ? null : a.answer,
          ms: a.ms,
        }),
      undefined,
      'placement log',
    );
  };

  const showProblem = (spec: ProbeSpec, problem: ProblemInstance, w: PlacementWorld) => {
    const skill = w.skills.find((s) => s.id === spec.skillId) as SkillDef;
    const shownAt = ctx.now().getTime();
    const elapsed = () => ctx.now().getTime() - shownAt;
    let phase: 'answer' | 'confidence' | 'gone' = 'answer';
    let pending: { raw: string; correct: boolean; tag?: MistakeTag } | null = null;

    const bar = h('i', { class: 'pc-progress-fill' });
    bar.style.transform = `scaleX(${placementProgress(run as PlacementRun, w).toFixed(3)})`;
    const progress = h('div', { class: 'pc-progress', role: 'progressbar', 'aria-label': 'How far along the check is', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(placementProgress(run as PlacementRun, w) * 100)) }, bar);
    const stop = h('button', { class: 'pc-stop', type: 'button', 'data-ss': 'pc-stop', on: { click: () => finish() } }, 'Stop for now');
    motion.press(stop);
    const head = h(
      'div',
      { class: 'pc-head' },
      h('p', { class: 'label pc-plate', 'data-ss': 'pc-plate' }, `${skill.plate} · ${skill.title}`),
      stop,
    );
    const promptEl = renderPrompt(problem.prompt, 'ss-prompt pc-prompt');
    let figure: { destroy(): void } | null = null;
    let figureEl: HTMLElement | null = null;
    if (problem.figure) {
      const holder = h('div', { class: 'pc-figure-holder' });
      figureEl = h('figure', { class: 'pc-figure' }, holder, h('figcaption', { class: 'label pc-caption' }, problem.figureCaption ?? figureCaption(problem.figure)));
      figure = safeFigure(holder, problem.figure, { reducedMotion: motion.reduced() });
    }

    let field: AnswerField | null = null;
    const ask = h('p', { class: 'pc-ask', hidden: true }, 'Before the next one: sure, or a guess?');
    const actions = h('div', { class: 'pc-actions pc-probe-actions' });
    const live = h('p', { class: 'pc-live', 'aria-live': 'polite' });

    const submit = (raw: string) => {
      if (phase !== 'answer' || !field) return;
      const p = parseAnswer(raw, problem.answer.kind);
      if (!p.ok) {
        field.showError(p.error ?? 'Type your answer first.');
        motion.nudge(field.el);
        return;
      }
      field.showError(null);
      const dx = guard(() => problem.diagnose(p), checkAnswer(p, problem.answer), 'placement diagnose');
      pending = { raw, correct: !!dx.correct, tag: dx.correct ? undefined : dx.tag };
      phase = 'confidence';
      field.setLocked(true);
      ask.hidden = false;
      renderActions();
    };

    const choose = (answer: 'sure' | 'guess') => {
      if (phase !== 'confidence' || !pending) return;
      phase = 'gone';
      record(spec, { answer, correct: pending.correct, ms: elapsed(), raw: pending.raw, tag: pending.tag });
      next();
    };

    const notLearned = () => {
      if (phase === 'gone') return;
      phase = 'gone';
      record(spec, { answer: 'not-learned', correct: false, ms: elapsed(), raw: '—' });
      next();
    };

    const next = () => {
      live.textContent = 'Noted.';
      probe();
    };

    const renderActions = () => {
      actions.replaceChildren();
      if (phase === 'confidence') {
        actions.append(
          button('Guessed', () => choose('guess'), { ss: 'guess', key: '2' }),
          button('Sure', () => choose('sure'), { kind: 'primary', ss: 'sure', key: '1' }),
        );
        actions.querySelector<HTMLButtonElement>('[data-ss="sure"]')?.focus({ preventScroll: true });
      } else {
        actions.append(
          button('Check', () => field && submit(field.value()), { kind: 'primary', ss: 'check', key: '↵' }),
          button("I haven't learned this yet", () => notLearned(), { kind: 'quiet', ss: 'not-learned' }),
        );
      }
    };

    field = createAnswerField({
      spec: problem.answer,
      label: 'Your answer',
      onSubmit: (raw) => submit(raw),
    });
    // Changing your mind before the tap: back to the field.
    field.input.addEventListener('focus', () => {
      if (phase !== 'confidence' || !field) return;
      phase = 'answer';
      pending = null;
      ask.hidden = true;
      field.setLocked(false);
      renderActions();
    });
    renderActions();

    const body = h('div', { class: `pc-problem${figureEl ? ' has-figure' : ''}`, 'data-ss': 'problem', 'data-problem': `${problem.templateId}:${problem.seed}:${problem.context}` }, h('div', { class: 'pc-main' }, promptEl, field.el, ask, actions), figureEl);
    stage.append(progress, head, body, live);
    cleanup.push(() => {
      figure?.destroy();
      field?.destroy();
    });
    void motion.rise([head, body], { distance: 10, duration: 520, stagger: 60 });
    if (!document.documentElement.dataset.touch) field.focus();

    onKey((ev) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        finish();
        return;
      }
      if (phase !== 'confidence') return;
      if (ev.key === '1' || ev.key === 'Enter') {
        ev.preventDefault();
        choose('sure');
      } else if (ev.key === '2') {
        ev.preventDefault();
        choose('guess');
      }
    });
  };

  /* The end: apply, then the printout */
  const finish = () => {
    if (disposed) return;
    const today: LocalDate = ctx.today();
    const w = world(ctx);
    const outcome = run ? guard(() => placementOutcome(run as PlacementRun, w.skills, w.states, today, nowISO()), { changed: [], placed: [], next: null }, 'placement outcome') : { changed: [], placed: [] as SkillId[], next: null };
    outcome.changed.forEach((s) => store.putSkill(s));
    store.setMeta({ placementRun: undefined, placement: { status: 'done', on: today } });
    run = null;
    printout(outcome.placed, outcome.next);
  };

  const printout = (placed: SkillId[], nextId: SkillId | null) => {
    clear();
    const skills = content.skills;
    const placedDefs = skills.filter((s) => placed.includes(s.id));
    const next = nextId ? skills.find((s) => s.id === nextId) : undefined;
    const title = titleBlock(
      'Placement check · Printout',
      placedDefs.length ? `${placedDefs.length === 1 ? 'One skill starts' : `${placedDefs.length} skills start`} as review.` : 'You start at the beginning.',
      placedDefs.length
        ? 'They come back as quick reviews over the next few days, so they end up solid, not just remembered.'
        : "That's useful to know too. The lessons start from the picture and build up, one step at a time.",
    );
    const weeks = [...new Set(placedDefs.map((s) => s.week))];
    const groups = weeks.map((week) =>
      h(
        'section',
        { class: 'pc-group' },
        h('p', { class: 'label pc-group-label' }, buildName(ctx, week)),
        h(
          'ol',
          { class: 'pc-rows' },
          placedDefs
            .filter((s) => s.week === week)
            .map((s) => h('li', { class: 'pc-row', 'data-ss': 'pc-row' }, h('span', { class: 'label pc-row-plate' }, s.plate), h('span', { class: 'pc-row-title' }, s.title), h('span', { class: 'readout pc-row-kind' }, 'REVIEW'))),
        ),
      ),
    );
    const nextLine = next
      ? h('p', { class: 'pc-next', 'data-ss': 'pc-next' }, h('span', { class: 'label' }, 'First lesson'), h('span', null, `${next.plate} · ${next.title}`))
      : null;
    const home = button('Go to home', () => ctx.navigate('home'), { kind: 'primary', key: '↵', ss: 'pc-home' });
    const actions = h('div', { class: 'pc-actions' }, home);
    const sheet = h('div', { class: 'pc-printout', 'data-ss': 'pc-printout' }, ...groups, nextLine);
    stage.append(title, sheet, actions);
    arrive([title, sheet, actions]);
    focusQuietly(title.querySelector('h1'));
    onKey((ev) => {
      if (ev.key === 'Enter' && !(ev.target instanceof HTMLButtonElement)) {
        ev.preventDefault();
        ctx.navigate('home');
      }
    });
  };

  if (!content.skills.length) {
    stage.append(titleBlock('Placement check', 'Lessons are still loading.', 'Come back in a moment.'));
  } else if (run) {
    probe();
  } else {
    intro();
  }

  return () => {
    disposed = true;
    clear();
    root.remove();
  };
}
