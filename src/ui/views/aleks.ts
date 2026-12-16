/* #aleks — ALEKS practice (upgrade item 7).
 *
 * Timed mixed sets in the style of the ALEKS placement test: problems from
 * every skill you have had a lesson on, weighted by how often ALEKS asks for
 * them, no hints during the set, and the calculator only where a template
 * says ALEKS would show one. The set runs in the session flow (frame, keys,
 * debrief); this view is the intro. */
import '../styles/session.css';
import '../styles/progress.css';
import '../styles/placement.css';
import type { AppContext } from '../../types';
import { DEFAULT_ALEKS_DATE } from '../../types';
import { parseLocalDate } from '../../engine/dates';
import { newSeed } from '../../engine/rng';
import { ALEKS_MINUTES_PER_PROBLEM, aleksPool, aleksSet, daysToAleks } from '../../engine/progress';
import { h } from '../dom';
import { runFlow } from '../session/runner';
import { button, focusQuietly } from '../session/util';
import { arrive, titleBlock, viewBar } from './chrome';
import { safe } from './derive';

const SIZES = [
  { n: 10, label: 'Short set', ss: 'aleks-10' },
  { n: 20, label: 'Long set', ss: 'aleks-20' },
] as const;

export function mount(ctx: AppContext, container: HTMLElement, _params: Record<string, string>): () => void {
  const { store, content } = ctx;
  let stopFlow: (() => void) | null = null;
  const skills = safe(() => content.skills, []);
  const states = skills.map((s) => store.getSkill(s.id));
  const pool = aleksPool(skills, states);
  const aleksDate = store.getMeta().aleksDate ?? DEFAULT_ALEKS_DATE;
  const left = daysToAleks(ctx.today(), aleksDate);
  const when = safe(() => parseLocalDate(aleksDate).toLocaleDateString('en-US', { month: 'long', day: 'numeric' }), aleksDate);

  const start = (n: number) => {
    const mixed = aleksSet({ skills, states: skills.map((s) => store.getSkill(s.id)), templates: content.templates, size: n, seed: newSeed() });
    if (!mixed.length) return;
    root.remove();
    stopFlow = runFlow(ctx, container, { kind: 'bonus', items: [{ kind: 'aleks', title: 'ALEKS practice', minutes: n * ALEKS_MINUTES_PER_PROBLEM, mixed }] });
  };

  const title = titleBlock(
    left >= 0 ? `ALEKS · ${left === 0 ? 'today' : `${left} day${left === 1 ? '' : 's'} to go`} · ${when}` : 'ALEKS practice',
    'Practice like the real test',
    'Mixed problems from everything you have had a lesson on, weighted the way ALEKS weights them.',
  );
  const notes = h(
    'ul',
    { class: 'pc-notes pg-notes' },
    h('li', null, 'No hints during a set, like the real test. You can still see the solution after a miss, with a deliberate hold.'),
    h('li', null, 'ALEKS shows its own calculator only on some problems. Here it appears only on those kinds of problems, so you practice the rest by hand.'),
    h('li', null, `A clock runs, but nothing is timed out. About ${ALEKS_MINUTES_PER_PROBLEM} minutes a problem is a calm pace.`),
    h('li', null, 'Right answers count toward your skills like any practice, and misses come back in reviews.'),
  );
  const actions = h(
    'div',
    { class: 'pc-actions' },
    pool.length
      ? SIZES.map((s, i) => button(`${s.label} · ${s.n} problems`, () => start(s.n), { kind: i === 0 ? 'primary' : undefined, ss: s.ss, key: i === 0 ? '↵' : undefined }))
      : [h('p', { class: 'pg-note', 'data-ss': 'aleks-empty' }, 'Sets open after your first lesson, so every problem is one you have seen the idea behind.')],
  );
  const root = h('div', { class: 'pg screen' }, h('div', { class: 'pg-inner' }, viewBar(ctx), title, notes, actions));
  container.append(root);
  arrive([title, notes, actions]);
  focusQuietly(title.querySelector('h1'));
  const onKey = (ev: KeyboardEvent) => {
    if (stopFlow || ev.defaultPrevented || ev.key !== 'Enter' || ev.target instanceof HTMLButtonElement || !pool.length) return;
    if (document.body.dataset.overlay === 'open') return;
    ev.preventDefault();
    start(SIZES[0].n);
  };
  document.addEventListener('keydown', onKey);

  return () => {
    document.removeEventListener('keydown', onKey);
    stopFlow?.();
    root.remove();
  };
}
