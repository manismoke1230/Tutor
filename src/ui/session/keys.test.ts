// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { sessionKey, type SessionKey } from './keys';

/** Dispatch a keydown on `target` and classify it the way the session does. */
function classify(key: string, target: Element = document.body, init: KeyboardEventInit = {}): SessionKey | null {
  let out: SessionKey | null | undefined;
  const listener = (ev: KeyboardEvent) => {
    out = sessionKey(ev);
  };
  document.addEventListener('keydown', listener);
  target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }));
  document.removeEventListener('keydown', listener);
  if (out === undefined) throw new Error('keydown never reached the document');
  return out;
}

describe('session keys', () => {
  let input: HTMLInputElement;
  let btn: HTMLButtonElement;
  let heading: HTMLElement;

  beforeEach(() => {
    input = document.createElement('input');
    input.type = 'text';
    btn = document.createElement('button');
    heading = document.createElement('p');
    heading.tabIndex = -1;
    document.body.append(input, btn, heading);
  });

  afterEach(() => {
    document.body.replaceChildren();
    delete document.body.dataset.overlay;
  });

  it('maps 1 and 2 to the confidence tap, on the page and on a focused button, never in a field', () => {
    expect(classify('1')).toBe('sure');
    expect(classify('2')).toBe('guess');
    expect(classify('1', btn)).toBe('sure');
    expect(classify('2', input)).toBeNull();
    expect(classify('3')).toBeNull();
    expect(classify('1', document.body, { repeat: true })).toBeNull();
  });

  it('maps Enter, Space, H and Escape on the page', () => {
    expect(classify('Enter')).toBe('enter');
    expect(classify(' ')).toBe('space');
    expect(classify('h')).toBe('hint');
    expect(classify('H')).toBe('hint');
    expect(classify('Escape')).toBe('escape');
    expect(classify('x')).toBeNull();
    expect(classify('Enter', heading)).toBe('enter');
  });

  it('ignores every key while an app overlay is open', () => {
    document.body.dataset.overlay = 'command';
    for (const k of ['Enter', ' ', 'h', 'Escape']) expect(classify(k)).toBeNull();
    expect(classify('h', input)).toBeNull();
  });

  it('leaves typing alone: H, Space and Enter in a text field are not session keys', () => {
    expect(classify('h', input)).toBeNull();
    expect(classify(' ', input)).toBeNull();
    expect(classify('Enter', input)).toBeNull();
    // Escape still reaches the session (it closes the hint panel).
    expect(classify('Escape', input)).toBe('escape');
  });

  it('lets buttons handle Enter and Space themselves, but H still opens the next hint', () => {
    expect(classify('Enter', btn)).toBeNull();
    expect(classify(' ', btn)).toBeNull();
    expect(classify('h', btn)).toBe('hint');
  });

  it('ignores auto-repeat, modifiers and handled events', () => {
    expect(classify('h', document.body, { repeat: true })).toBeNull();
    expect(classify('Enter', document.body, { repeat: true })).toBeNull();
    expect(classify('h', document.body, { metaKey: true })).toBeNull();
    expect(classify('Enter', document.body, { ctrlKey: true })).toBeNull();
    const handled = (ev: KeyboardEvent) => ev.preventDefault();
    heading.addEventListener('keydown', handled);
    expect(classify('Enter', heading)).toBeNull();
    heading.removeEventListener('keydown', handled);
  });
});
