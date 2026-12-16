/* Simple session screens: the engineer's corner, calm moments, the lesson-done
 * choice, the debrief and the empty plan. Each returns a Screen for the runner. */
import type { Lesson, LocalDate, MistakeTag } from '../../types';
import { h } from '../dom';
import { renderBlocks, type BlocksHandle } from '../blocks';
import * as motion from '../motion';
import type { SessionEnv } from './env';
import type { SessionKey } from './keys';
import { button, checkMark, focusQuietly, guard, scaleRule } from './util';

export interface Screen {
  el: HTMLElement;
  /** After the element is in the document. */
  enter?(): void;
  /** Shown again after a pushed screen (refresher) was popped. */
  resume?(): void;
  /** Return true when the key was handled. */
  onKey?(key: SessionKey): boolean;
  destroy?(): void;
}

interface Action {
  label: string;
  onClick(): void;
  kind?: 'primary' | 'quiet' | 'plain';
  key?: string;
  ss?: string;
}

function actionRow(actions: Action[], className = 'ss-foot ss-foot-static'): HTMLElement {
  return h(
    'div',
    { class: className },
    actions.map((a) => button(a.label, a.onClick, { kind: a.kind, key: a.key, ss: a.ss })),
  );
}

/* ── Engineer's corner ─────────────────────────────────────────────── */

export function cornerScreen(env: SessionEnv, lesson: Lesson, onDone: () => void): Screen {
  const body = h('div', { class: 'ss-corner-body' });
  const corner = lesson.engineersCorner;
  const el = h(
    'div',
    { class: 'ss-screen ss-corner', 'data-ss': 'corner' },
    h('p', { class: 'label ss-corner-label' }, `${lesson.plate} · ${lesson.title}`),
    h('h1', { class: 'ss-title ss-corner-title', tabindex: '-1' }, corner.title),
    body,
    actionRow([{ label: 'Continue', onClick: () => finish(), kind: 'primary', key: 'Space', ss: 'continue' }]),
  );
  let blocks: BlocksHandle | null = null;
  let done = false;
  // Once only, by key or click: a double click must not skip the next plan item.
  const finish = () => {
    if (done) return;
    done = true;
    onDone();
  };
  return {
    el,
    enter: () => {
      blocks = guard(() => renderBlocks(body, corner.body, { figureSize: 'inline', reducedMotion: env.reduced() }), null, 'corner blocks');
      focusQuietly(el.querySelector<HTMLElement>('.ss-corner-title'));
    },
    onKey: (key) => {
      if (key === 'space' || key === 'enter') {
        finish();
        return true;
      }
      return false;
    },
    destroy: () => blocks?.destroy(),
  };
}

/* ── Calm moments (confirming, solid, time's up, lesson done) ───────── */

export interface CalmOptions {
  label: string;
  title: string;
  body?: string;
  readout?: HTMLElement | null;
  ornament?: 'check' | 'rule';
  actions: Action[];
  ss?: string;
}

export function calmScreen(o: CalmOptions): Screen {
  const art = o.ornament === 'check' ? checkMark('ss-check ss-check-xl') : scaleRule('ss-rule ss-calm-rule');
  const title = h('h1', { class: 'ss-calm-title', tabindex: '-1' }, o.title);
  // One choice per screen, by key or click: a double click must not skip the next plan item.
  let used = false;
  const once = (fn: () => void) => () => {
    if (used) return;
    used = true;
    fn();
  };
  const actions = o.actions.map((a) => ({ ...a, onClick: once(a.onClick) }));
  const el = h(
    'div',
    { class: 'ss-screen ss-calm', 'data-ss': o.ss ?? 'calm' },
    h('div', { class: 'ss-calm-art' }, art),
    h('p', { class: 'label ss-calm-label' }, o.label),
    title,
    o.body ? h('p', { class: 'ss-calm-body' }, o.body) : null,
    o.readout ?? null,
    actionRow(actions, 'ss-foot ss-foot-static ss-calm-actions'),
  );
  const primary = actions.find((a) => a.kind === 'primary') ?? actions[0];
  return {
    el,
    enter: () => {
      void motion.draw(art, { duration: 900, stagger: 30 });
      void motion.rise(Array.from(el.children).slice(1), { delay: 120, stagger: 70 });
      focusQuietly(title);
    },
    onKey: (key) => {
      if ((key === 'space' || key === 'enter') && primary && !used) {
        primary.onClick();
        return true;
      }
      return false;
    },
  };
}

/* ── Debrief ───────────────────────────────────────────────────────── */

export interface DebriefData {
  solo: number;
  total: number;
  hinted: number;
  sawSolution: number;
  minutes: number;
  /** Mistake patterns found today, with notebook names. */
  mistakes: { tag: MistakeTag; name: string }[];
  nextReview?: { date: LocalDate; label: string };
  dateLabel: string;
  /** The assistant's closing line (also spoken). */
  line?: string;
}

export function debriefScreen(data: DebriefData, actions: { home(): void; notebook(): void }): Screen {
  const big = h('span', { class: 'ss-big-n', 'data-ss': 'solo-count' }, String(data.solo));
  const hasScore = data.total > 0;
  const headline = hasScore
    ? h(
        'h1',
        { class: 'ss-big', tabindex: '-1', 'aria-label': `${data.solo} of ${data.total} on your own` },
        big,
        h('span', { class: 'ss-big-of' }, ' of '),
        h('span', { class: 'ss-big-n' }, String(data.total)),
      )
    : h('h1', { class: 'ss-big', tabindex: '-1' }, h('span', { class: 'ss-big-n' }, String(data.minutes)), h('span', { class: 'ss-big-of' }, ' min'));
  const sub = hasScore ? 'on your own' : data.minutes === 1 ? 'minute of focused work' : 'of focused work';
  // Each "LABEL value" pair stays together when the line wraps on a phone.
  const pair = (label: string, value: number) => h('span', { class: 'ss-pair' }, label, h('b', null, String(value)));
  const dot = () => h('span', { class: 'ss-dot', 'aria-hidden': 'true' }, '·');
  const readouts = h(
    'p',
    { class: 'readout ss-debrief-readout' },
    pair('SOLO', data.solo),
    dot(),
    pair('WITH HINTS', data.hinted),
    dot(),
    pair('SAW SOLUTION', data.sawSolution),
    dot(),
    pair('MIN', data.minutes),
  );

  const rows: HTMLElement[] = [];
  if (data.mistakes.length) {
    rows.push(
      h(
        'section',
        { class: 'ss-dsec' },
        h('p', { class: 'label' }, data.mistakes.length === 1 ? 'A pattern to watch' : 'Patterns to watch'),
        h('ul', { class: 'ss-dlist' }, data.mistakes.map((m) => h('li', null, m.name))),
        h('button', { type: 'button', class: 'ss-link', 'data-ss': 'notebook-link', on: { click: () => actions.notebook() } }, 'Open the mistakes notebook'),
      ),
    );
  }
  if (data.nextReview) {
    rows.push(h('section', { class: 'ss-dsec' }, h('p', { class: 'label' }, 'Next review'), h('p', { class: 'ss-dvalue' }, data.nextReview.label)));
  }

  const rule = scaleRule('ss-rule ss-debrief-rule');
  const el = h(
    'div',
    { class: 'ss-screen ss-debrief', 'data-ss': 'debrief' },
    h('p', { class: 'label ss-debrief-label' }, data.dateLabel),
    headline,
    h('p', { class: 'ss-big-sub' }, sub),
    readouts,
    rule,
    rows.length ? h('div', { class: 'ss-dgrid' }, rows) : null,
    actionRow(
      [
        { label: 'Home', onClick: actions.home, kind: 'primary', ss: 'home' },
        { label: 'Mistakes', onClick: actions.notebook, ss: 'mistakes' },
      ],
      'ss-foot ss-foot-static ss-debrief-actions',
    ),
  );
  return {
    el,
    enter: () => {
      focusQuietly(headline);
      void motion.countUp(big, data.solo, { duration: 900 });
      void motion.draw(rule, { duration: 900, stagger: 25 });
      void motion.rise(Array.from(el.children).slice(2), { delay: 80, stagger: 60 });
    },
    onKey: (key) => {
      if (key === 'enter' || key === 'space') {
        actions.home();
        return true;
      }
      return false;
    },
  };
}

/* ── Empty plan ────────────────────────────────────────────────────── */

export function emptyScreen(why: string, home: () => void): Screen {
  return calmScreen({
    label: 'Today',
    title: 'Nothing due right now.',
    body: why,
    ornament: 'rule',
    ss: 'empty',
    actions: [{ label: 'Home', onClick: home, kind: 'primary', ss: 'home' }],
  });
}

/* ── Shop test printout ────────────────────────────────────────────── */

export interface ShopRow {
  solo: number;
  helped: number;
  missed: number;
}

/** One quiet line per skill: "2 of 2 on your own", never a percentage or a grade. */
export function shopLine(r: ShopRow): string {
  const total = r.solo + r.helped + r.missed;
  if (r.solo === total) return total === 1 ? 'On your own' : `${total} of ${total} on your own`;
  const parts: string[] = [];
  if (r.solo) parts.push(`${r.solo} on your own`);
  if (r.helped) parts.push(`${r.helped} with help`);
  if (r.missed) parts.push(r.missed === 1 ? 'one to look at again' : `${r.missed} to look at again`);
  return parts.join(', ').replace(/^./, (c) => c.toUpperCase());
}

export function shopPrintout(env: SessionEnv, results: Map<string, ShopRow>, onContinue: () => void, copy?: { label: string; title: string; body: string }): Screen {
  const rows = [...results.entries()].map(([id, r]) => {
    const skill = env.skill(id as never);
    return h(
      'li',
      { class: 'ss-shop-row', 'data-ss': 'shop-row' },
      h('span', { class: 'label ss-shop-plate' }, skill?.plate ?? ''),
      h('span', { class: 'ss-shop-title' }, skill?.title ?? env.skillTitle(id as never)),
      h('span', { class: 'readout ss-shop-line' }, shopLine(r)),
    );
  });
  const again = [...results.values()].some((r) => r.missed > 0);
  return calmScreen({
    label: copy?.label ?? 'Shop test · Printout',
    title: copy?.title ?? 'Shop test done.',
    body:
      copy?.body ??
      (again ? 'Anything you missed comes back in your reviews this week, in a new setting.' : 'Everything held up. Reviews will keep it that way.'),
    readout: h('ol', { class: 'ss-shop-list' }, rows),
    ornament: 'rule',
    ss: 'shop-printout',
    actions: [{ label: 'Continue', kind: 'primary', key: 'Space', ss: 'continue', onClick: onContinue }],
  });
}
