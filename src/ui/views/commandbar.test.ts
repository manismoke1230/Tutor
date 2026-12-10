// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCommandBar, filterCommands, type Command, type CommandBar } from './commandbar';

function commands(run: (id: string) => void = () => undefined): Command[] {
  const c = (id: string, label: string, keywords?: string): Command => ({ id, label, keywords, run: () => run(id) });
  return [
    c('start', 'Start session', 'begin today'),
    c('short', 'Short day', 'quick review'),
    c('library', 'Library', 'plates lessons'),
    c('notebook', 'Mistakes notebook', 'errors fixes'),
    c('home', 'Home'),
    c('lab', 'Gear lab', 'playground'),
    c('voice', 'Mute voice', 'sound quiet'),
    c('settings', 'Settings', 'preferences reset'),
    c('lesson:w1.ratio', 'Lesson: Gear ratios as ratios'),
  ];
}

const ids = (list: Command[]) => list.map((c) => c.id);

describe('filterCommands', () => {
  it('keeps every command, in order, for an empty query', () => {
    expect(ids(filterCommands(commands(), ''))).toEqual(ids(commands()));
    expect(ids(filterCommands(commands(), '   '))).toEqual(ids(commands()));
  });

  it('matches substrings, prefixes first', () => {
    expect(ids(filterCommands(commands(), 'lib'))).toEqual(['library']);
    const s = ids(filterCommands(commands(), 'se'));
    // "Settings" and "Start session" both contain "se"; the prefix match leads.
    expect(s[0]).toBe('settings');
    expect(s).toContain('start');
  });

  it('is case-insensitive and finds word starts inside labels', () => {
    expect(ids(filterCommands(commands(), 'NOTEBOOK'))[0]).toBe('notebook');
    expect(ids(filterCommands(commands(), 'lab'))[0]).toBe('lab');
  });

  it('falls back to subsequences', () => {
    expect(ids(filterCommands(commands(), 'mstk'))).toEqual(['notebook']);
    expect(ids(filterCommands(commands(), 'gl'))[0]).toBe('lab');
  });

  it('searches keywords and multi-word queries', () => {
    expect(ids(filterCommands(commands(), 'playground'))).toEqual(['lab']);
    expect(ids(filterCommands(commands(), 'gear ratios'))[0]).toBe('lesson:w1.ratio');
  });

  it('returns nothing when nothing matches', () => {
    expect(filterCommands(commands(), 'zzzz')).toEqual([]);
  });
});

describe('createCommandBar', () => {
  let host: HTMLElement;
  let opener: HTMLButtonElement;
  let ran: string[];
  let bar: CommandBar;

  const input = () => document.querySelector<HTMLInputElement>('.cmd-input');
  const items = () => Array.from(document.querySelectorAll<HTMLElement>('.cmd-item'));
  const activeId = () => document.querySelector<HTMLElement>('.cmd-item.is-active')?.dataset.command;
  const key = (target: Element, k: string, init: KeyboardEventInit = {}) => {
    const ev = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(ev);
    return ev;
  };
  const type = (text: string) => {
    const el = input();
    if (!el) throw new Error('command bar is not open');
    el.value = text;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  };

  beforeEach(() => {
    // Reduced motion: the bar opens and closes without waiting on animations.
    document.documentElement.dataset.motion = 'reduced';
    host = document.createElement('div');
    opener = document.createElement('button');
    opener.textContent = 'Open';
    document.body.append(opener, host);
    ran = [];
    bar = createCommandBar(host, () => commands((id) => ran.push(id)));
    opener.focus();
  });

  afterEach(() => {
    bar.destroy();
    document.body.replaceChildren();
    delete document.body.dataset.overlay;
    delete document.documentElement.dataset.motion;
  });

  it('opens with the overlay flag, the input focused and every command listed', () => {
    bar.open();
    expect(bar.isOpen()).toBe(true);
    expect(document.body.dataset.overlay).toBe('open');
    expect(document.activeElement).toBe(input());
    expect(items()).toHaveLength(commands().length);
    expect(activeId()).toBe('start');
    expect(input()?.getAttribute('aria-activedescendant')).toBe(items()[0].id);
    expect(document.querySelector('.cmd-panel')?.getAttribute('aria-modal')).toBe('true');
  });

  it('moves with the arrow keys (wrapping) and runs the active command on Enter', () => {
    bar.open();
    const field = input() as HTMLInputElement;
    key(field, 'ArrowDown');
    expect(activeId()).toBe('short');
    key(field, 'ArrowUp');
    key(field, 'ArrowUp');
    expect(activeId()).toBe('lesson:w1.ratio');
    key(field, 'ArrowDown');
    key(field, 'ArrowDown');
    expect(activeId()).toBe('short');
    const enter = key(field, 'Enter');
    expect(enter.defaultPrevented).toBe(true);
    expect(ran).toEqual(['short']);
    expect(bar.isOpen()).toBe(false);
  });

  it('filters as you type and runs the top match', () => {
    bar.open();
    type('mstk');
    expect(items().map((li) => li.dataset.command)).toEqual(['notebook']);
    expect(items()[0].querySelectorAll('mark').length).toBeGreaterThan(0);
    key(input() as HTMLInputElement, 'Enter');
    expect(ran).toEqual(['notebook']);
  });

  it('shows a quiet empty line when nothing matches, and Enter does nothing', () => {
    bar.open();
    type('zzzz');
    expect(items()).toHaveLength(0);
    expect(document.querySelector<HTMLElement>('.cmd-empty')?.hidden).toBe(false);
    key(input() as HTMLInputElement, 'Enter');
    expect(ran).toEqual([]);
    expect(bar.isOpen()).toBe(true);
  });

  it('runs a command on click', () => {
    bar.open();
    items()[2].dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(ran).toEqual(['library']);
    expect(bar.isOpen()).toBe(false);
  });

  it('closes on Escape, preventing default on that keydown only, and restores focus', () => {
    const outside = vi.fn();
    document.addEventListener('keydown', outside);
    bar.open();
    const down = key(input() as HTMLInputElement, 'ArrowDown');
    expect(down.defaultPrevented).toBe(true);
    const esc = key(input() as HTMLInputElement, 'Escape');
    expect(esc.defaultPrevented).toBe(true);
    // The bar keeps its keys to itself while open.
    expect(outside).not.toHaveBeenCalled();
    expect(bar.isOpen()).toBe(false);
    expect(document.querySelector('.cmd')).toBeNull();
    expect(document.body.dataset.overlay).toBeUndefined();
    expect(document.activeElement).toBe(opener);
    // Later keydowns are left alone.
    const later = key(document.body, 'Escape');
    expect(later.defaultPrevented).toBe(false);
    document.removeEventListener('keydown', outside);
  });

  it('closes when the backdrop is clicked', () => {
    bar.open();
    document.querySelector('.cmd-backdrop')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(bar.isOpen()).toBe(false);
    expect(document.body.dataset.overlay).toBeUndefined();
  });

  it('traps Tab between the input and the close button', () => {
    bar.open();
    const field = input() as HTMLInputElement;
    const close = document.querySelector<HTMLButtonElement>('.cmd-close') as HTMLButtonElement;
    const tab = key(field, 'Tab');
    expect(tab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(close);
    key(close, 'Tab');
    expect(document.activeElement).toBe(field);
    key(field, 'Tab', { shiftKey: true });
    expect(document.activeElement).toBe(close);
  });

  it('toggles, and survives a command list that throws', () => {
    bar.toggle();
    expect(bar.isOpen()).toBe(true);
    bar.toggle();
    expect(bar.isOpen()).toBe(false);
    const broken = createCommandBar(host, () => {
      throw new Error('no content yet');
    });
    broken.open();
    expect(items()).toHaveLength(0);
    expect(document.querySelector<HTMLElement>('.cmd-empty')?.hidden).toBe(false);
    broken.destroy();
    expect(document.body.dataset.overlay).toBeUndefined();
  });
});
