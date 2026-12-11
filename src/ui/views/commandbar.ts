/* Command bar (⌘K / Ctrl K, or the ring button).
 *
 * An in-page modal: a black, blurred backdrop, one input and a filtered list.
 * Arrow keys move, Enter runs, a click runs, Esc closes (preventDefault on
 * that keydown only, SPEC §10). While it is open the shell sets
 * document.body.dataset.overlay = 'open' so every other keyboard handler
 * steps aside; focus is trapped inside and restored on close. */
import type { AppContext } from '../../types';
import { h, isApple, isTouch } from '../dom';
import * as motion from '../motion';
import { reticleIcon } from './icons';
import { homePlan, unlockedSkills } from './derive';
import type { ShellServices } from './shell';

export interface Command {
  id: string;
  label: string;
  /** A quiet label on the right, e.g. "Go to", "Voice", "Pl. 03". */
  hint?: string;
  /** Extra words that should find this command. */
  keywords?: string;
  run(): void;
}

interface Ranked {
  cmd: Command;
  score: number;
  marks: number[];
}

function norm(text: string): string {
  return text.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
}

function range(a: number, b: number): number[] {
  const out: number[] = [];
  for (let i = a; i < b; i++) out.push(i);
  return out;
}

/** Score one command against a normalized query. null = no match. */
function score(cmd: Command, q: string): Ranked | null {
  if (!q) return { cmd, score: 0, marks: [] };
  const label = norm(cmd.label);
  const at = label.indexOf(q);
  if (at === 0) return { cmd, score: 1000 - label.length, marks: range(0, q.length) };
  if (at > 0) {
    const wordStart = /[\s:·-]/.test(label[at - 1]);
    return { cmd, score: (wordStart ? 800 : 600) - at, marks: range(at, at + q.length) };
  }
  const words = q.split(' ').filter(Boolean);
  if (words.length > 1 && words.every((w) => label.includes(w))) {
    const marks = words.flatMap((w) => {
      const i = label.indexOf(w);
      return range(i, i + w.length);
    });
    return { cmd, score: 500, marks };
  }
  const kw = norm(cmd.keywords ?? '');
  if (kw && (kw.includes(q) || words.every((w) => kw.includes(w)))) return { cmd, score: 300, marks: [] };
  // Subsequence: "gl" → "Gear lab", "mn" → "Mistakes notebook".
  const qs = q.replace(/ /g, '');
  const marks: number[] = [];
  for (let j = 0, i = 0; j < label.length && i < qs.length; j++) {
    if (label[j] === qs[i]) {
      marks.push(j);
      i++;
    }
  }
  if (marks.length === qs.length && qs.length > 0) {
    const spread = marks[marks.length - 1] - marks[0];
    return { cmd, score: 200 - spread - marks[0], marks };
  }
  return null;
}

function rank(commands: Command[], query: string): Ranked[] {
  const q = norm(query);
  const out: (Ranked & { order: number })[] = [];
  commands.forEach((cmd, order) => {
    const r = score(cmd, q);
    if (r) out.push({ ...r, order });
  });
  out.sort((a, b) => b.score - a.score || a.order - b.order);
  return out;
}

/** Filter and order commands for a query (substring first, then subsequence). Empty query keeps the list. */
export function filterCommands(commands: Command[], query: string): Command[] {
  return rank(commands, query).map((r) => r.cmd);
}

export interface CommandBar {
  open(): void;
  close(): void;
  toggle(): void;
  isOpen(): boolean;
  destroy(): void;
}

let uid = 0;

export function createCommandBar(host: HTMLElement, getCommands: () => Command[]): CommandBar {
  let root: HTMLElement | null = null;
  let input: HTMLInputElement | null = null;
  let listEl: HTMLUListElement | null = null;
  let emptyEl: HTMLElement | null = null;
  let closeBtn: HTMLButtonElement | null = null;
  let commands: Command[] = [];
  let results: Ranked[] = [];
  let active = 0;
  let restoreTo: Element | null = null;
  let unfit: (() => void) | null = null;
  const listId = `cmd-list-${++uid}`;

  function optionId(i: number) {
    return `${listId}-opt-${i}`;
  }

  /** Fade the list's last edge only while there is more to scroll to. */
  function updateMore() {
    if (!listEl) return;
    listEl.classList.toggle('has-more', listEl.scrollHeight - listEl.scrollTop - listEl.clientHeight > 2);
  }

  /** Keep the list above the on-screen keyboard (visual viewport) on phones. */
  function fitViewport(el: HTMLElement): () => void {
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    const fit = () => {
      const height = vv?.height ?? window.innerHeight;
      if (height > 0) el.style.setProperty('--cmd-vh', `${Math.round(height)}px`);
      updateMore();
    };
    fit();
    vv?.addEventListener('resize', fit);
    window.addEventListener('resize', fit);
    return () => {
      vv?.removeEventListener('resize', fit);
      window.removeEventListener('resize', fit);
    };
  }

  function labelNode(r: Ranked): HTMLElement {
    const span = h('span', { class: 'cmd-label' });
    if (!r.marks.length) {
      span.textContent = r.cmd.label;
      return span;
    }
    const marks = new Set(r.marks);
    let buf = '';
    let inMark = false;
    const flush = () => {
      if (!buf) return;
      span.append(inMark ? h('mark', null, buf) : document.createTextNode(buf));
      buf = '';
    };
    // Marks index into the normalized label; labels are plain ASCII-ish text so positions line up.
    Array.from(r.cmd.label).forEach((ch, i) => {
      const m = marks.has(i);
      if (m !== inMark) {
        flush();
        inMark = m;
      }
      buf += ch;
    });
    flush();
    return span;
  }

  function render() {
    if (!listEl || !input || !emptyEl) return;
    results = rank(commands, input.value);
    if (active >= results.length) active = Math.max(0, results.length - 1);
    listEl.replaceChildren(
      ...results.map((r, i) =>
        h(
          'li',
          {
            id: optionId(i),
            class: i === active ? 'cmd-item is-active' : 'cmd-item',
            role: 'option',
            'aria-selected': i === active ? 'true' : 'false',
            'data-command': r.cmd.id,
            on: {
              mousemove: () => setActive(i, false),
              click: (ev: MouseEvent) => {
                ev.preventDefault();
                runAt(i);
              },
            },
          },
          labelNode(r),
          r.cmd.hint ? h('span', { class: 'cmd-hint' }, r.cmd.hint) : null,
          h('kbd', { class: 'cmd-enter', 'aria-hidden': 'true' }, '↵'),
        ),
      ),
    );
    emptyEl.hidden = results.length > 0;
    if (results.length) input.setAttribute('aria-activedescendant', optionId(active));
    else input.removeAttribute('aria-activedescendant');
    if (listEl.isConnected) updateMore();
  }

  function setActive(i: number, scroll = true) {
    if (!listEl || !input || !results.length) return;
    const n = results.length;
    const next = ((i % n) + n) % n;
    if (next === active && listEl.children[next]?.classList.contains('is-active')) return;
    listEl.children[active]?.classList.remove('is-active');
    listEl.children[active]?.setAttribute('aria-selected', 'false');
    active = next;
    const el = listEl.children[active] as HTMLElement | undefined;
    el?.classList.add('is-active');
    el?.setAttribute('aria-selected', 'true');
    input.setAttribute('aria-activedescendant', optionId(active));
    if (scroll) el?.scrollIntoView?.({ block: 'nearest' });
  }

  function runAt(i: number) {
    const r = results[i];
    if (!r) return;
    close();
    try {
      r.cmd.run();
    } catch (err) {
      if (typeof console !== 'undefined') console.warn('[torque] command failed:', err);
    }
  }

  function onKey(ev: KeyboardEvent) {
    switch (ev.key) {
      case 'ArrowDown':
        ev.preventDefault();
        ev.stopPropagation();
        setActive(active + 1);
        break;
      case 'ArrowUp':
        ev.preventDefault();
        ev.stopPropagation();
        setActive(active - 1);
        break;
      case 'Home':
        if (ev.target === input && input?.value) return;
        ev.preventDefault();
        setActive(0);
        break;
      case 'End':
        if (ev.target === input && input?.value) return;
        ev.preventDefault();
        setActive(results.length - 1);
        break;
      case 'Enter':
        if (ev.target === closeBtn) return;
        ev.preventDefault();
        ev.stopPropagation();
        runAt(active);
        break;
      case 'Escape':
        // Only this keydown: the platform's read-aloud keeps playing.
        ev.preventDefault();
        ev.stopPropagation();
        close();
        break;
      case 'Tab': {
        // Focus trap: the input and the close button.
        const items = [input, closeBtn].filter((x): x is HTMLInputElement | HTMLButtonElement => !!x);
        if (!items.length) return;
        ev.preventDefault();
        const i = items.indexOf(document.activeElement as HTMLInputElement | HTMLButtonElement);
        const next = ev.shiftKey ? (i <= 0 ? items.length - 1 : i - 1) : i === items.length - 1 ? 0 : i + 1;
        items[next].focus();
        break;
      }
    }
  }

  function open() {
    if (root) return;
    restoreTo = document.activeElement;
    commands = safeCommands(getCommands);
    active = 0;
    const apple = isApple();
    input = h('input', {
      class: 'cmd-input',
      type: 'text',
      role: 'combobox',
      'aria-expanded': 'true',
      'aria-controls': listId,
      'aria-autocomplete': 'list',
      'aria-label': 'Type a command',
      placeholder: 'Type a command',
      autocomplete: 'off',
      autocapitalize: 'off',
      autocorrect: 'off',
      spellcheck: 'false',
      enterkeyhint: 'go',
      on: {
        input: () => {
          active = 0;
          render();
          listEl?.scrollTo?.({ top: 0 });
        },
      },
    });
    closeBtn = h(
      'button',
      { class: 'cmd-close', type: 'button', 'aria-label': 'Close command bar', on: { click: () => close() } },
      isTouch() ? h('span', { class: 'cmd-close-text' }, 'Close') : h('kbd', null, 'esc'),
    );
    listEl = h('ul', { class: 'cmd-list', id: listId, role: 'listbox', 'aria-label': 'Commands' });
    listEl.addEventListener('scroll', updateMore, { passive: true });
    emptyEl = h('p', { class: 'cmd-empty', hidden: true }, 'No matching command.');
    const panel = h(
      'div',
      { class: 'cmd-panel', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Command bar', on: { keydown: onKey } },
      h('div', { class: 'cmd-field' }, h('span', { class: 'cmd-glyph' }, reticleIcon(20)), input, closeBtn),
      listEl,
      emptyEl,
      isTouch() ? null : h('p', { class: 'cmd-foot', 'aria-hidden': 'true' }, `↑↓ to move  ·  ↵ to run  ·  esc to close  ·  ${apple ? '⌘K' : 'Ctrl K'} to toggle`),
    );
    const backdrop = h('div', { class: 'cmd-backdrop', on: { click: () => close() } });
    root = h('div', { class: 'cmd' }, backdrop, panel);
    render();
    host.append(root);
    unfit = fitViewport(root);
    document.body.dataset.overlay = 'open';
    document.documentElement.classList.add('app-locked');
    input.focus({ preventScroll: true });
    void motion.fadeIn(backdrop, { duration: 180 });
    void motion.rise(panel, { distance: 10, duration: 360 });
  }

  function close() {
    if (!root) return;
    const el = root;
    root = null;
    unfit?.();
    unfit = null;
    input = null;
    listEl = null;
    emptyEl = null;
    closeBtn = null;
    delete document.body.dataset.overlay;
    document.documentElement.classList.remove('app-locked');
    el.style.pointerEvents = 'none';
    if (motion.reduced()) el.remove();
    else void motion.fadeOut(el, { duration: 140, distance: 0 }).then(() => el.remove());
    const back = restoreTo;
    restoreTo = null;
    if (back instanceof HTMLElement && back.isConnected && back !== document.body) {
      try {
        back.focus({ preventScroll: true });
      } catch {
        /* ignore */
      }
    }
  }

  return {
    open,
    close,
    toggle: () => (root ? close() : open()),
    isOpen: () => !!root,
    destroy() {
      if (root) {
        unfit?.();
        unfit = null;
        root.remove();
        root = null;
        delete document.body.dataset.overlay;
        document.documentElement.classList.remove('app-locked');
      }
    },
  };
}

function safeCommands(get: () => Command[]): Command[] {
  try {
    return get().filter((c) => c && typeof c.run === 'function' && !!c.label);
  } catch {
    return [];
  }
}

/** The app's commands (SPEC §3): sessions, places, voice, and every unlocked lesson by title. */
export function appCommands(ctx: AppContext, shell: ShellServices | undefined): Command[] {
  const { lateNight } = homePlan(ctx);
  const cmds: Command[] = [
    {
      id: 'start',
      label: 'Start session',
      hint: lateNight ? 'Short day' : 'Today',
      keywords: 'begin go today plan practice study',
      run: () => ctx.navigate('session', { mode: lateNight ? 'short' : 'normal' }),
    },
    { id: 'short', label: 'Short day', hint: '15 min', keywords: 'quick review fifteen minutes', run: () => ctx.navigate('session', { mode: 'short' }) },
    { id: 'library', label: 'Library', hint: 'Go to', keywords: 'plates skills lessons build 01', run: () => ctx.navigate('library') },
    { id: 'notebook', label: 'Mistakes notebook', hint: 'Go to', keywords: 'errors fixes patterns', run: () => ctx.navigate('notebook') },
    { id: 'home', label: 'Home', hint: 'Go to', keywords: 'dashboard today back', run: () => ctx.navigate('home') },
    { id: 'lab', label: 'Gear lab', hint: 'Go to', keywords: 'gears ratio playground experiment', run: () => ctx.navigate('lab') },
    { id: 'progress', label: 'Progress', hint: 'Go to', keywords: 'map plates skills stats readiness calendar trend solo rate', run: () => ctx.navigate('progress') },
    { id: 'aleks', label: 'ALEKS practice', hint: 'Big test', keywords: 'aleks placement test practice exam timed mixed', run: () => ctx.navigate('aleks') },
    { id: 'placement', label: 'Placement check', hint: 'Check', keywords: 'diagnostic placement what do i know skip known', run: () => ctx.navigate('placement') },
  ];
  if (ctx.voice.available) {
    const on = ctx.voice.enabled();
    cmds.push({
      id: 'voice',
      label: on ? 'Mute voice' : 'Unmute voice',
      hint: 'Voice',
      keywords: 'sound speech audio quiet silence speak',
      run: () => {
        ctx.voice.setEnabled(!on);
        if (on) ctx.voice.stop();
      },
    });
  }
  cmds.push(
    {
      id: 'briefing',
      label: 'Replay briefing',
      hint: 'Assistant',
      keywords: 'again repeat summary today voice',
      run: () => {
        shell?.speakBriefing();
        ctx.navigate('home', { briefing: '1' });
      },
    },
    { id: 'settings', label: 'Settings', hint: 'Go to', keywords: 'preferences motion voice reset sync install', run: () => ctx.navigate('settings') },
  );
  for (const skill of unlockedSkills(ctx)) {
    cmds.push({
      id: `lesson:${skill.id}`,
      label: `Lesson: ${skill.title}`,
      hint: skill.plate,
      keywords: `${skill.summary} open review`,
      run: () => ctx.navigate('session', { lesson: skill.id }),
    });
  }
  return cmds;
}
