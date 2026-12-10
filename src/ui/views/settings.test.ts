// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppContext, ViewName } from '../../types';
import { content } from '../../content';
import { toLocalDate } from '../../engine/dates';
import { mount } from './settings';
import { createFakeVoice, createMemoryStore, devSeed, type FakeVoice, type MemoryStore } from './testkit';

const flush = () => new Promise<void>((r) => setTimeout(r, 0));

describe('settings', () => {
  let store: MemoryStore;
  let voice: FakeVoice;
  let host: HTMLElement;
  let unmount: () => void;
  let navigated: ViewName[];

  const q = <T extends HTMLElement>(sel: string) => host.querySelector<T>(sel) as T;
  const typeInto = (input: HTMLInputElement, text: string) => {
    input.value = text;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };

  beforeEach(() => {
    const { seed, now } = devSeed('evening');
    seed.meta = { ...seed.meta, settings: { voice: true, voiceName: 'glassy', motion: 'reduced' } };
    document.documentElement.dataset.motion = 'reduced';
    store = createMemoryStore(seed, () => now);
    voice = createFakeVoice(store, { latencyMs: 0 });
    navigated = [];
    host = document.createElement('div');
    document.body.append(host);
    const ctx: AppContext = {
      root: host,
      store,
      content,
      voice,
      now: () => now,
      today: () => toLocalDate(now),
      name: 'Robiel',
      navigate: (view) => void navigated.push(view),
      reducedMotion: () => true,
    };
    unmount = mount(ctx, host, {});
  });

  afterEach(() => {
    unmount();
    host.remove();
    delete document.documentElement.dataset.motion;
    vi.restoreAllMocks();
  });

  it('only resets after "reset" is typed', async () => {
    const open = q<HTMLButtonElement>('.set-reset-open');
    const panel = q<HTMLElement>('.set-reset-panel');
    const input = q<HTMLInputElement>('.set-reset-input');
    const confirm = q<HTMLButtonElement>('.set-reset-confirm');
    expect(panel.hidden).toBe(true);

    open.click();
    expect(panel.hidden).toBe(false);
    expect(document.activeElement).toBe(input);
    expect(confirm.disabled).toBe(true);

    typeInto(input, 'rese');
    expect(confirm.disabled).toBe(true);
    confirm.click();
    await flush();
    expect(store.resets).toBe(0);

    typeInto(input, 'yes');
    expect(confirm.disabled).toBe(true);

    typeInto(input, ' Reset ');
    expect(confirm.disabled).toBe(false);
    confirm.click();
    await flush();
    await flush();
    expect(store.resets).toBe(1);
    expect(panel.hidden).toBe(true);
    expect(q<HTMLElement>('.set-reset-status').textContent).toBe('Progress cleared. Build 01 starts fresh.');
  });

  it('submits with Enter once typed, and Escape backs out without resetting', async () => {
    const input = q<HTMLInputElement>('.set-reset-input');
    q<HTMLButtonElement>('.set-reset-open').click();

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    await flush();
    expect(store.resets).toBe(0);

    typeInto(input, 'reset');
    const esc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    input.dispatchEvent(esc);
    expect(esc.defaultPrevented).toBe(true);
    expect(q<HTMLElement>('.set-reset-panel').hidden).toBe(true);
    expect(input.value).toBe('');
    expect(store.resets).toBe(0);

    q<HTMLButtonElement>('.set-reset-open').click();
    typeInto(input, 'reset');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    await flush();
    await flush();
    expect(store.resets).toBe(1);
  });

  it('says so when the reset fails, and changes nothing', async () => {
    vi.spyOn(store, 'resetAll').mockRejectedValue(new Error('offline'));
    q<HTMLButtonElement>('.set-reset-open').click();
    typeInto(q<HTMLInputElement>('.set-reset-input'), 'reset');
    q<HTMLButtonElement>('.set-reset-confirm').click();
    await flush();
    await flush();
    expect(q<HTMLElement>('.set-reset-status').textContent).toBe("Couldn't reset just now. Nothing was changed.");
    expect(q<HTMLElement>('.set-reset-panel').hidden).toBe(false);
    expect(q<HTMLButtonElement>('.set-reset-confirm').disabled).toBe(false);
  });

  it('applies the motion choice immediately and saves it', () => {
    const pick = (value: string) => q<HTMLButtonElement>(`.set-seg-btn[data-value="${value}"]`).click();
    pick('full');
    expect(document.documentElement.dataset.motion).toBe('full');
    expect(store.getMeta().settings.motion).toBe('full');
    pick('system');
    expect(document.documentElement.dataset.motion).toBeUndefined();
    expect(store.getMeta().settings.motion).toBe('system');
    expect(q<HTMLButtonElement>('.set-seg-btn[data-value="system"]').getAttribute('aria-checked')).toBe('true');
  });

  it('turns the voice off and quiets it', () => {
    const stop = vi.spyOn(voice, 'stop');
    const sw = q<HTMLButtonElement>('.set-switch');
    expect(sw.getAttribute('aria-checked')).toBe('true');
    sw.click();
    expect(store.getMeta().settings.voice).toBe(false);
    expect(stop).toHaveBeenCalled();
    expect(sw.getAttribute('aria-checked')).toBe('false');
    expect(q<HTMLButtonElement>('.set-sample').disabled).toBe(true);
  });
});
