// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHold, HOLD_MS, type HoldHandle } from './hold';

function pointer(el: Element, type: 'pointerdown' | 'pointerup' | 'pointercancel'): void {
  el.dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: 'touch', button: 0, bubbles: true, cancelable: true }));
}

function key(el: Element, type: 'keydown' | 'keyup', k = ' ', repeat = false): void {
  el.dispatchEvent(new KeyboardEvent(type, { key: k, repeat, bubbles: true, cancelable: true }));
}

describe('hold to reveal', () => {
  let onComplete: ReturnType<typeof vi.fn>;
  let hold: HoldHandle;

  const make = () => {
    hold = createHold({ label: 'Hold to see the full solution', onComplete: onComplete as () => void });
    document.body.append(hold.el);
  };

  beforeEach(() => {
    vi.useFakeTimers();
    onComplete = vi.fn();
  });

  afterEach(() => {
    hold?.destroy();
    document.body.replaceChildren();
    delete document.documentElement.dataset.motion;
    vi.useRealTimers();
  });

  it('explains itself to screen readers', () => {
    make();
    expect(hold.el.getAttribute('aria-label')).toMatch(/hold/i);
    expect(hold.el.tagName).toBe('BUTTON');
  });

  it('does not reveal on an early release, and rewinds', () => {
    document.documentElement.dataset.motion = 'reduced';
    make();
    pointer(hold.el, 'pointerdown');
    vi.advanceTimersByTime(HOLD_MS - 300);
    pointer(hold.el, 'pointerup');
    vi.advanceTimersByTime(3000);
    expect(onComplete).not.toHaveBeenCalled();
    expect(hold.done).toBe(false);
    expect(hold.progress()).toBe(0);
  });

  it('reveals after a full hold, exactly once', () => {
    make();
    pointer(hold.el, 'pointerdown');
    vi.advanceTimersByTime(HOLD_MS + 20);
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(hold.done).toBe(true);
    pointer(hold.el, 'pointerup');
    pointer(hold.el, 'pointerdown');
    vi.advanceTimersByTime(HOLD_MS * 2);
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(hold.el.getAttribute('aria-disabled')).toBe('true');
  });

  it('a plain click or tap never reveals', () => {
    make();
    hold.el.click();
    pointer(hold.el, 'pointerdown');
    pointer(hold.el, 'pointerup');
    hold.el.click();
    vi.advanceTimersByTime(HOLD_MS * 3);
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('works by holding Space or Enter; key repeat does not restart the timer', () => {
    make();
    key(hold.el, 'keydown', ' ');
    vi.advanceTimersByTime(500);
    key(hold.el, 'keyup', ' ');
    vi.advanceTimersByTime(2000);
    expect(onComplete).not.toHaveBeenCalled();

    key(hold.el, 'keydown', 'Enter');
    vi.advanceTimersByTime(600);
    key(hold.el, 'keydown', 'Enter', true);
    vi.advanceTimersByTime(HOLD_MS - 600 + 20);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('a rewound ring needs the full hold again', () => {
    make();
    pointer(hold.el, 'pointerdown');
    vi.advanceTimersByTime(HOLD_MS / 2);
    expect(hold.progress()).toBeGreaterThan(0.3);
    pointer(hold.el, 'pointerup');
    vi.advanceTimersByTime(HOLD_MS);
    expect(hold.progress()).toBe(0);
    pointer(hold.el, 'pointerdown');
    vi.advanceTimersByTime(HOLD_MS - 100);
    expect(onComplete).not.toHaveBeenCalled();
    vi.advanceTimersByTime(120);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('letting go by losing focus or a cancelled touch also rewinds', () => {
    document.documentElement.dataset.motion = 'reduced';
    make();
    key(hold.el, 'keydown', ' ');
    vi.advanceTimersByTime(400);
    hold.el.dispatchEvent(new FocusEvent('blur'));
    pointer(hold.el, 'pointerdown');
    vi.advanceTimersByTime(400);
    pointer(hold.el, 'pointercancel');
    vi.advanceTimersByTime(HOLD_MS * 2);
    expect(onComplete).not.toHaveBeenCalled();
  });
});
