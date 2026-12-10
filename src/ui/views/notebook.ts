/* #notebook — the mistakes notebook ("Mistakes").
 * Active patterns: name · "3 times · last Tue" · one line, with the one-minute
 * fix behind a toggle. Beaten patterns are listed faintly below. */
import type { AppContext, MistakeInfo, MistakeState } from '../../types';
import { h } from '../dom';
import * as motion from '../motion';
import { renderBlocks, type BlocksHandle } from '../blocks';
import { arrive, titleBlock, viewBar } from './chrome';
import { humanize, relativeDay, safe, timesLabel } from './derive';
import { chevronDown } from './icons';

function info(ctx: AppContext, m: MistakeState): MistakeInfo {
  return safe(() => ctx.content.mistake(m.tag), { tag: m.tag, name: humanize(m.tag), oneLiner: '', fix: [] });
}

function lastLabel(lastSeen: string, today: string): string {
  const rel = relativeDay(lastSeen, today);
  if (rel === 'today' || rel === 'yesterday') return rel;
  if (/^[A-Z][a-z]{2}$/.test(rel)) return `last ${rel}`;
  return `last seen ${rel}`;
}

let uid = 0;

export function mount(ctx: AppContext, container: HTMLElement, _params: Record<string, string>): () => void {
  let disposed = false;
  const handles: BlocksHandle[] = [];
  const open = new Set<string>();
  const body = h('div', { class: 'nb-body' });
  const title = titleBlock('Notebook', 'Mistakes', 'Every slip you make gets a name and a one\u2011minute fix. Beat a pattern three times and it moves to the bottom.');
  const root = h('div', { class: 'nb screen' }, h('div', { class: 'nb-inner' }, viewBar(ctx), title, body));
  container.append(root);

  const item = (m: MistakeState): HTMLElement => {
    const meta = info(ctx, m);
    const today = ctx.today();
    const fixId = `nb-fix-${++uid}`;
    const fix = h('div', { class: 'nb-fix', id: fixId, hidden: true });
    let handle: BlocksHandle | null = null;
    const chevron = chevronDown(16);
    const toggle = h(
      'button',
      { class: 'nb-toggle', type: 'button', 'aria-expanded': 'false', 'aria-controls': fixId },
      h('span', null, 'One-minute fix'),
      chevron,
    );
    const setOpen = (on: boolean, animate: boolean) => {
      toggle.setAttribute('aria-expanded', on ? 'true' : 'false');
      fix.hidden = !on;
      if (on) open.add(m.tag);
      else open.delete(m.tag);
      if (!on) return;
      if (!handle) {
        if (meta.fix.length) {
          handle = safe(() => renderBlocks(fix, meta.fix, { figureSize: 'small', reducedMotion: motion.reduced() }), null);
          if (handle) handles.push(handle);
        } else {
          fix.append(h('p', { class: 'block-p' }, 'The fix for this one is on its way.'));
        }
      } else if (animate) {
        safe(() => handle?.replay(), undefined);
      }
      if (animate) void motion.rise(fix, { distance: 8, duration: 560 });
    };
    toggle.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') !== 'true', true));
    motion.press(toggle);
    const el = h(
      'article',
      { class: 'nb-item' },
      h('div', { class: 'nb-head' }, h('h2', { class: 'nb-name' }, meta.name), h('span', { class: 'nb-meta' }, `${timesLabel(m.count)} · ${lastLabel(m.lastSeen, today)}`)),
      meta.oneLiner ? h('p', { class: 'nb-one' }, meta.oneLiner) : null,
      toggle,
      fix,
    );
    if (open.has(m.tag)) setOpen(true, false);
    return el;
  };

  const render = (animate: boolean) => {
    if (disposed) return;
    handles.splice(0).forEach((hd) => safe(() => hd.destroy(), undefined));
    const all = safe(() => ctx.store.getMistakes(), [] as MistakeState[]);
    const active = all.filter((m) => m.status === 'active').sort((a, b) => (a.lastSeen < b.lastSeen ? 1 : a.lastSeen > b.lastSeen ? -1 : b.count - a.count));
    const beaten = all.filter((m) => m.status === 'beaten').sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
    const parts: HTMLElement[] = [];
    if (!active.length) {
      parts.push(
        h(
          'div',
          { class: 'app-empty nb-empty' },
          h('p', { class: 'app-empty-title' }, beaten.length ? 'Nothing active right now.' : 'No mistakes logged yet.'),
          h('p', { class: 'app-empty-text' }, beaten.length ? 'Every pattern you had is beaten. New ones will show up here with a fix.' : "They'll show up here with a one\u2011minute fix each."),
        ),
      );
    } else {
      parts.push(h('div', { class: 'nb-list' }, active.map(item)));
    }
    if (beaten.length) {
      parts.push(
        h(
          'section',
          { class: 'nb-beaten', 'aria-label': 'Beaten' },
          h('p', { class: 'label nb-beaten-label' }, 'Beaten'),
          h(
            'ul',
            { class: 'nb-beaten-list' },
            beaten.map((m) =>
              h('li', { class: 'nb-beaten-item' }, h('span', { class: 'nb-beaten-name' }, info(ctx, m).name), h('span', { class: 'nb-beaten-meta' }, timesLabel(m.count))),
            ),
          ),
        ),
      );
    }
    body.replaceChildren(...parts);
    if (animate) {
      const rows = Array.from(body.querySelectorAll('.nb-item, .app-empty, .nb-beaten'));
      arrive([title, ...rows]);
    }
  };

  render(true);
  const off = ctx.store.onChange(() => render(false));

  return () => {
    disposed = true;
    off();
    handles.forEach((hd) => safe(() => hd.destroy(), undefined));
    root.remove();
  };
}
