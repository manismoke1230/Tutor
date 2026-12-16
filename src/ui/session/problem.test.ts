// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Figures are drawn by the viz module (SVG measuring jsdom can't do): stand in a plain box.
vi.mock('../../viz', () => ({
  mountFigure: (container: HTMLElement) => {
    const el = document.createElement('div');
    el.className = 'fig';
    container.append(el);
    return { el, replay: () => undefined, destroy: () => undefined };
  },
}));

import type { AttemptRecord, ContextId } from '../../types';
import { createEnv } from './env';
import { ProblemView, splitQuestion, trimVerdict, type ProblemViewOptions } from './problem';
import { click, createHarness, q, submit, type Harness } from './test-kit';

const T = 'w1.speed.slow-down';

describe('problem view: the attempt pipeline', () => {
  let hx: Harness;
  let views: ProblemView[];

  /** Seed 1 (robot): a 15T motor gear at 240 RPM drives 45T. Right: 80 RPM; flipped ratio: 720. */
  function mount(opts: Partial<ProblemViewOptions> & { seed?: number; context?: ContextId } = {}) {
    const env = createEnv(hx.ctx, () => undefined);
    const problem = hx.content.template(T).generate(opts.seed ?? 1, opts.context ?? 'robot');
    const onDone = vi.fn();
    const view = new ProblemView({
      env,
      problem,
      mode: 'practice',
      header: 'Pl. 05 · Problem 1 · ROBOT',
      hints: true,
      allowWalk: true,
      readout: true,
      nextLabel: 'Next problem',
      onDone,
      ...opts,
    });
    hx.host.append(view.el);
    view.enter();
    views.push(view);
    return { view, problem, onDone };
  }

  const attempts = (): AttemptRecord[] => hx.store.getDay(hx.ctx.today()).attempts;

  beforeEach(() => {
    document.documentElement.dataset.motion = 'reduced';
    hx = createHarness();
    hx.seed('w1.gear-speed', { status: 'learning', lessonDone: true });
    views = [];
  });

  afterEach(() => {
    views.forEach((v) => v.destroy());
    hx.dispose();
    delete document.documentElement.dataset.motion;
  });

  it('an answer that cannot be read is not an attempt', () => {
    mount();
    submit(hx.host, 'eighty');
    expect(attempts()).toHaveLength(0);
    expect(q(hx.host, 'input')?.getAttribute('aria-invalid')).toBe('true');
    expect(hx.host.querySelector('.ss-error')?.textContent).toMatch(/number|fraction/i);
    submit(hx.host, '');
    expect(attempts()).toHaveLength(0);
  });

  it('logs a first answer, then the try-again as a retry', () => {
    mount();
    submit(hx.host, '720');
    expect(attempts()).toHaveLength(1);
    const first = attempts()[0];
    expect(first).toMatchObject({
      skillId: 'w1.gear-speed',
      templateId: T,
      seed: 1,
      context: 'robot',
      mode: 'practice',
      guided: false,
      raw: '720',
      correct: false,
      tag: 'flipped-ratio',
      hintRung: 0,
      confidence: 'sure',
      retry: false,
    });
    expect(q(hx.host, 'verdict')?.textContent).toBe('Not quite.');
    expect(hx.store.getMistakes().map((m) => m.tag)).toEqual(['flipped-ratio']);

    click(hx.host, 'try-again');
    submit(hx.host, '80');
    expect(attempts()).toHaveLength(2);
    // A retry is not asked again: the tap is for first answers only.
    expect(attempts()[1]).toMatchObject({ correct: true, retry: true, hintRung: 0, guided: false, raw: '80', confidence: null });
    expect(q(hx.host, 'verdict')?.textContent).toBe('Right.');
    // A retry is never solo: no streak readout, and the mistake count did not grow.
    expect(q(hx.host, 'readout')).toBeNull();
    expect(hx.store.getMistakes()[0].count).toBe(1);
  });

  it('asks "Sure · Guessed" after Check and before the verdict; nothing is logged until the tap', () => {
    mount();
    submit(hx.host, '80', { confidence: 'none' });
    expect(attempts()).toHaveLength(0);
    expect(q(hx.host, 'verdict')).toBeNull();
    expect(q(hx.host, 'problem')?.dataset.phase).toBe('confidence');
    expect(q(hx.host, 'check')).toBeNull();
    expect(q(hx.host, 'sure')?.textContent).toMatch(/Sure/);
    expect(q(hx.host, 'guess')?.textContent).toMatch(/Guessed/);
    expect(document.activeElement).toBe(q(hx.host, 'sure'));
    expect(q<HTMLInputElement>(hx.host, 'input')?.readOnly).toBe(true);
    // 2 = Guessed: now the verdict, and the record says so.
    expect(views[0].onKey('guess')).toBe(true);
    expect(attempts()).toHaveLength(1);
    expect(attempts()[0]).toMatchObject({ correct: true, confidence: 'guess' });
    expect(q(hx.host, 'verdict')?.textContent).toBe('Right.');
    // Not solo: no streak readout, and the streak did not move.
    expect(q(hx.host, 'readout')).toBeNull();
    expect(hx.store.getSkill('w1.gear-speed')).toMatchObject({ soloStreak: 0, hintedCorrect: 1, soloCorrect: 0 });
  });

  it('Enter means Sure; Escape goes back to editing the answer', () => {
    const { view } = mount();
    submit(hx.host, '70', { confidence: 'none' });
    expect(view.onKey('escape')).toBe(true);
    expect(q(hx.host, 'problem')?.dataset.phase).toBe('answer');
    expect(q<HTMLInputElement>(hx.host, 'input')?.readOnly).toBe(false);
    expect(attempts()).toHaveLength(0);
    submit(hx.host, '80', { confidence: 'none' });
    expect(view.onKey('enter')).toBe(true);
    expect(attempts()[0]).toMatchObject({ correct: true, confidence: 'sure', raw: '80' });
    expect(q(hx.host, 'readout')?.textContent).toMatch(/1\/3/);
  });

  it('the lesson try-it and guided steps never ask', () => {
    mount({ mode: 'lesson', guidedOnly: true });
    expect(q(hx.host, 'step-question')).not.toBeNull();
    submit(hx.host, '1/3', { confidence: 'none' });
    expect(q(hx.host, 'sure')).toBeNull();
    expect(q(hx.host, 'problem')?.dataset.phase).not.toBe('confidence');
  });

  it('a wrong retry is logged but makes no new mistake entry', () => {
    mount();
    submit(hx.host, '720');
    click(hx.host, 'try-again');
    hx.clock.advance(5000); // the store keys attempts by time, problem and answer
    submit(hx.host, '720');
    expect(attempts().map((a) => a.retry)).toEqual([false, true]);
    expect(hx.store.getMistakes()[0].count).toBe(1);
  });

  it('a right first answer with no help is solo and shows the streak readout', () => {
    mount();
    submit(hx.host, '80');
    expect(attempts()[0]).toMatchObject({ correct: true, retry: false, hintRung: 0, guided: false });
    expect(q(hx.host, 'readout')?.textContent).toContain('SOLO STREAK');
    expect(q(hx.host, 'readout')?.textContent).toContain('1/3');
    expect(hx.store.getSkill('w1.gear-speed').soloStreak).toBe(1);
  });

  it('records the highest hint rung opened before the answer', () => {
    const { view } = mount();
    view.onKey('hint');
    view.onKey('hint');
    expect(q(hx.host, 'hints')?.querySelectorAll('.ss-rung')).toHaveLength(2);
    submit(hx.host, '80');
    expect(attempts()[0]).toMatchObject({ correct: true, retry: false, hintRung: 2 });
    expect(q(hx.host, 'readout')).toBeNull();
    expect(hx.store.getSkill('w1.gear-speed').soloStreak).toBe(0);
  });

  it('hints come one rung per press, and the full solution only after a hold', () => {
    const { view } = mount();
    for (let i = 0; i < 4; i++) view.onKey('hint');
    const panel = q(hx.host, 'hints') as HTMLElement;
    expect(panel.querySelectorAll('.ss-rung')).toHaveLength(4);
    // The hold control is there, but the solution is not.
    expect(q(panel, 'hold')).not.toBeNull();
    expect((q(panel, 'solution') as HTMLElement).hidden).toBe(true);
    expect(panel.textContent).not.toContain('The wheel turns at');
    view.onKey('escape');
    expect(panel.hidden).toBe(true);
  });

  it('"Walk me through it" logs the last step as a guided retry', () => {
    mount();
    submit(hx.host, '720');
    click(hx.host, 'walk');
    expect(q(hx.host, 'step-question')?.textContent).toContain('Step 1 of 2');
    submit(hx.host, '1/3');
    expect(attempts()).toHaveLength(1); // a middle step is not a final answer
    expect(q(hx.host, 'step-question')?.textContent).toContain('Step 2 of 2');
    submit(hx.host, '80');
    expect(attempts()).toHaveLength(2);
    expect(attempts()[1]).toMatchObject({ correct: true, guided: true, retry: true, raw: '80' });
    expect(q(hx.host, 'verdict')?.textContent).toBe('Right.');
  });

  it('the lesson try-it logs exactly one guided record when the last step is right', () => {
    const { view } = mount({ mode: 'lesson', guidedOnly: true, seed: 0, readout: false, header: '', allowWalk: false });
    // Seed 0: a 10T motor gear at 200 RPM drives 25T. Step 1: 2/5 of a turn. Step 2: 80 RPM.
    submit(hx.host, '5/2'); // upside down: diagnosed, not logged
    expect(attempts()).toHaveLength(0);
    expect(q(hx.host, 'verdict')?.textContent).toBe('Not quite.');
    view.onKey('hint'); // one hint along the way
    submit(hx.host, '2/5');
    expect(attempts()).toHaveLength(0);
    submit(hx.host, '80');
    expect(attempts()).toHaveLength(1);
    expect(attempts()[0]).toMatchObject({ mode: 'lesson', guided: true, correct: true, tag: 'flipped-fraction', hintRung: 1, seed: 0 });
  });

  it('the try-it record is not correct when the last step needed a second go', () => {
    mount({ mode: 'lesson', guidedOnly: true, seed: 0, readout: false, header: '', allowWalk: false });
    submit(hx.host, '2/5');
    submit(hx.host, '500'); // flipped ratio on the last step
    submit(hx.host, '80');
    expect(attempts()).toHaveLength(1);
    expect(attempts()[0]).toMatchObject({ mode: 'lesson', guided: true, correct: false, raw: '500', tag: 'flipped-ratio' });
  });

  it('two misses in a row offer a refresher; a stray Enter does not take it', () => {
    const onRefresh = vi.fn();
    const a = mount({ onRefresh });
    submit(hx.host, '720');
    a.view.destroy();
    a.view.el.remove();
    const b = mount({ onRefresh, seed: 2, context: 'car' });
    // Seed 2: 12T at 250 RPM driving 30T → 100 RPM; flipped: 625.
    submit(hx.host, '625');
    expect(q(hx.host, 'step-back')?.textContent).toMatch(/Two misses in a row/);
    expect(q(hx.host, 'try-again')).toBeNull();
    expect(b.view.onKey('enter')).toBe(true);
    expect(onRefresh).not.toHaveBeenCalled();
    click(hx.host, 'keep-going');
    expect(q(hx.host, 'step-back')).toBeNull();
    expect(q(hx.host, 'try-again')).not.toBeNull();
  });

  it('closing the hints leaves a pending refresher offer waiting for a choice', () => {
    const onRefresh = vi.fn();
    mount({ onRefresh });
    submit(hx.host, '720');
    views[0].destroy();
    views[0].el.remove();
    const b = mount({ onRefresh, seed: 2, context: 'car' });
    b.view.onKey('hint'); // hints open while answering
    submit(hx.host, '625'); // second miss in a row: the offer appears beside the open hints
    expect(q(hx.host, 'step-back')).not.toBeNull();
    b.view.onKey('escape');
    expect((q(hx.host, 'hints') as HTMLElement).hidden).toBe(true);
    expect(q(hx.host, 'step-back')).not.toBeNull();
    expect(q(hx.host, 'refresh')).not.toBeNull();
    expect(b.view.onKey('enter')).toBe(true);
    expect(onRefresh).not.toHaveBeenCalled();
  });

  it('Refresh hands the skill to the runner', () => {
    const onRefresh = vi.fn();
    mount({ onRefresh });
    submit(hx.host, '720');
    views[0].destroy();
    views[0].el.remove();
    mount({ onRefresh, seed: 2, context: 'car' });
    submit(hx.host, '625');
    click(hx.host, 'refresh');
    expect(onRefresh).toHaveBeenCalledWith('w1.gear-speed');
  });

  it('Next reports the result; Enter and Space only move on once it is answered', () => {
    const { view, onDone } = mount();
    expect(view.onKey('space')).toBe(false);
    submit(hx.host, '80');
    view.onKey('space');
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone.mock.calls[0][0]).toMatchObject({ correct: true, solo: true, sawSolution: false });
  });

  it('Next moves on once, even on a double click (the old screen stays clickable while it fades)', () => {
    const { onDone } = mount();
    submit(hx.host, '80');
    const next = q<HTMLButtonElement>(hx.host, 'next') as HTMLButtonElement;
    next.click();
    next.click();
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('a double click on Refresh hands the skill over once', () => {
    const onRefresh = vi.fn();
    mount({ onRefresh });
    submit(hx.host, '720');
    views[0].destroy();
    views[0].el.remove();
    mount({ onRefresh, seed: 2, context: 'car' });
    submit(hx.host, '625');
    const refresh = q<HTMLButtonElement>(hx.host, 'refresh') as HTMLButtonElement;
    refresh.click();
    refresh.click();
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it('a hint before any answer ends the solo streak at once (the problem may never be answered: solution, then twin)', () => {
    hx.seed('w1.gear-speed', { status: 'learning', lessonDone: true, soloStreak: 2, streakContexts: ['robot', 'car'] });
    const { view } = mount();
    view.onKey('hint');
    expect(hx.store.getSkill('w1.gear-speed')).toMatchObject({ status: 'learning', soloStreak: 0, streakContexts: [] });
    expect(attempts()).toHaveLength(0);
  });

  it('a hint in the lesson try-it leaves the streak alone (lesson answers never move mastery)', () => {
    hx.seed('w1.gear-speed', { status: 'learning', lessonDone: true, soloStreak: 2, streakContexts: ['robot', 'car'] });
    const { view } = mount({ mode: 'lesson', guidedOnly: true, seed: 0, readout: false, header: '', allowWalk: false });
    view.onKey('hint');
    expect(hx.store.getSkill('w1.gear-speed').soloStreak).toBe(2);
  });

  it('a warm-up mistake item answered right after a hint does not count toward beating the pattern', () => {
    hx.store.putMistake({
      tag: 'flipped-ratio', count: 2, firstSeen: '2026-12-01', lastSeen: '2026-12-07', lastSkillId: 'w1.gear-speed',
      lastTemplateId: 'w1.speed.speed-up', beatStreak: 2, beatDays: ['2026-12-08', '2026-12-09'], reviewStage: 1,
      nextReview: '2026-12-10', status: 'active', updatedAt: '2026-12-09T18:00:00.000Z',
    });
    const { view } = mount({ mode: 'review', review: { skillId: 'w1.gear-speed', templateId: T, reason: 'mistake', tag: 'flipped-ratio' } });
    view.onKey('hint');
    submit(hx.host, '80');
    expect(attempts()[0]).toMatchObject({ correct: true, hintRung: 1 });
    expect(hx.store.getMistakes()[0]).toMatchObject({ status: 'active', beatStreak: 0, nextReview: '2026-12-11' });
    expect(q(hx.host, 'result')?.textContent).not.toContain('Beaten');
  });

  it('the solo check has no hints and keeps the solution behind a hold', () => {
    const { view } = mount({ mode: 'check', hints: false, allowWalk: false, readout: false, header: 'Pl. 05 · One problem · ROBOT' });
    expect(q(hx.host, 'stuck')).toBeNull();
    expect(view.onKey('hint')).toBe(false);
    submit(hx.host, '720');
    expect(q(hx.host, 'walk')).toBeNull();
    expect(q(hx.host, 'hold')).not.toBeNull();
    expect(q(hx.host, 'solution')).toBeNull();
    expect(attempts()[0]).toMatchObject({ mode: 'check', correct: false, hintRung: 0 });
  });
});

describe('prompt and feedback text', () => {
  it('puts the question on its own line', () => {
    expect(splitQuestion("A robot's 15-tooth motor gear spins at 240 RPM and drives a 45-tooth wheel gear. How fast does the wheel turn?")).toEqual([
      "A robot's 15-tooth motor gear spins at 240 RPM and drives a 45-tooth wheel gear.",
      'How fast does the wheel turn?',
    ]);
  });

  it('never splits inside math, and leaves a prompt without a closing question alone', () => {
    expect(splitQuestion('Each turn moves $\\frac{1.5}{3}$ of the wheel. What is that as a fraction?')?.[1]).toBe('What is that as a fraction?');
    expect(splitQuestion('Work out the wheel speed. Use the tooth counts.')).toBeNull();
    expect(splitQuestion('How fast?')).toBeNull();
  });

  it('drops a verdict the heading already says', () => {
    expect(trimVerdict('Not quite. Start with one motor turn.')).toBe('Start with one motor turn.');
    expect(trimVerdict('Almost! Check the units.')).toBe('Check the units.');
    expect(trimVerdict('You did 240 × 45/15, so the fraction got flipped.')).toBe('You did 240 × 45/15, so the fraction got flipped.');
    expect(trimVerdict('Not quite.')).toBe('Not quite.');
  });
});
