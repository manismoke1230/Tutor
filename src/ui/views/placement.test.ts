// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../viz', () => ({
  mountFigure: (container: HTMLElement) => {
    const el = document.createElement('div');
    el.className = 'fig';
    container.append(el);
    return { el, replay: () => undefined, destroy: () => undefined };
  },
}));

import type { AppContext, ContextId, ViewName } from '../../types';
import { content } from '../../content';
import { canonicalRaw } from '../../content/shared/week-checks';
import { toLocalDate } from '../../engine/dates';
import { mount, placementOffer } from './placement';
import { createFakeVoice, createMemoryStore, type MemoryStore, type Seed } from './testkit';

const NOW = new Date('2026-12-16T17:00:00');

describe('placement check', () => {
  let store: MemoryStore;
  let host: HTMLElement;
  let unmount: (() => void) | null = null;
  let navigated: ViewName[];
  let ctx: AppContext;

  const open = (seed: Seed = {}) => {
    document.documentElement.dataset.motion = 'reduced';
    store = createMemoryStore(seed, () => NOW);
    navigated = [];
    host = document.createElement('div');
    document.body.append(host);
    ctx = {
      root: host,
      store,
      content,
      voice: createFakeVoice(store, { latencyMs: 0 }),
      now: () => NOW,
      today: () => toLocalDate(NOW),
      name: 'Robiel',
      navigate: (view) => void navigated.push(view),
      reducedMotion: () => true,
    };
    unmount = mount(ctx, host, {});
  };
  const ss = (name: string) => host.querySelector<HTMLElement>(`[data-ss="${name}"]`);
  const click = (name: string) => {
    const el = ss(name);
    if (!el) throw new Error(`no ${name}`);
    el.click();
  };
  const plate = () => ss('pc-plate')?.textContent ?? '';
  const answerRight = () => {
    const [t, seed, context] = (ss('problem')?.dataset.problem ?? '').split(':');
    const problem = content.template(t).generate(Number(seed), context as ContextId);
    if (problem.answer.kind === 'choice') {
      click(`choice-${problem.answer.value}`);
      if (ss('check') && host.querySelector('[data-ss="sure"]') === null) click('check');
      return;
    }
    const input = host.querySelector<HTMLInputElement>('[data-ss="input"]')!;
    input.value = canonicalRaw(problem.answer);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  };

  afterEach(() => {
    unmount?.();
    unmount = null;
    host.remove();
    delete document.documentElement.dataset.motion;
  });

  it('intro → a problem with no verdict → sure → the next skill; the run is saved after each answer', () => {
    open();
    expect(ss('pc-start')).not.toBeNull();
    click('pc-start');
    expect(plate()).toContain('Pl. 01');
    expect(store.getMeta().placementRun?.probes).toHaveLength(0);
    answerRight();
    // The tap comes before anything else, and nothing says right or wrong.
    expect(ss('sure')).not.toBeNull();
    expect(host.textContent).not.toMatch(/Right\.|Not quite|correct/i);
    click('sure');
    expect(plate()).toContain('Pl. 02');
    expect(store.getMeta().placementRun?.probes).toMatchObject([{ skillId: 'w1.fraction-of-turn', answer: 'sure', correct: true }]);
    const day = store.getDay(toLocalDate(NOW));
    expect(day.attempts.at(-1)).toMatchObject({ mode: 'placement', confidence: 'sure', hintRung: 0 });
  });

  it('"I haven\'t learned this yet" moves on, and Stop for now applies what is placed', () => {
    open();
    click('pc-start');
    answerRight();
    click('sure');
    click('not-learned');
    // Everything later needs that skill, so the check may already be over; else stop it.
    if (!ss('pc-printout')) click('pc-stop');
    const printout = ss('pc-printout');
    expect(printout).not.toBeNull();
    expect(host.querySelectorAll('[data-ss="pc-row"]')).toHaveLength(1);
    expect(printout!.textContent).toContain('Pl. 01');
    expect(printout!.textContent).not.toMatch(/%/);
    expect(ss('pc-next')?.textContent).toContain('Pl. 02');
    expect(store.getMeta().placement).toEqual({ status: 'done', on: '2026-12-16' });
    expect(store.getMeta().placementRun).toBeUndefined();
    expect(store.getSkill('w1.fraction-of-turn')).toMatchObject({ status: 'confirming', lessonDone: true, placedOn: '2026-12-16' });
    expect(store.getSkill('w1.simplify').status).toBe('ready');
    click('pc-home');
    expect(navigated).toEqual(['home']);
  });

  it('a guessed answer asks once more before placing the skill', () => {
    open();
    click('pc-start');
    answerRight();
    click('guess');
    expect(plate()).toContain('Pl. 01');
    answerRight();
    click('guess');
    expect(plate()).toContain('Pl. 02');
  });

  it('a reload resumes a saved run where it stopped', () => {
    open({
      meta: {
        placementRun: {
          version: 1, seed: 5, startedAt: '2026-12-16T16:50:00.000Z', elapsedMs: 40_000,
          probes: [{ skillId: 'w1.fraction-of-turn', templateId: content.skill('w1.fraction-of-turn').templateIds[0], seed: 12, context: 'robot', answer: 'sure', correct: true, ms: 40_000 }],
        },
      },
    });
    expect(ss('pc-start')).toBeNull();
    expect(plate()).toContain('Pl. 02');
  });

  it('"Not now" skips it, and the home offer goes away', () => {
    open();
    expect(placementOffer(ctx)).toMatchObject({ resume: false });
    click('pc-later');
    expect(store.getMeta().placement).toEqual({ status: 'skipped', on: '2026-12-16' });
    expect(navigated).toEqual(['home']);
    expect(placementOffer(ctx)).toBeNull();
  });
});
