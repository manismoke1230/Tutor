// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../viz', () => ({
  mountFigure: (container: HTMLElement) => {
    const el = document.createElement('div');
    el.className = 'fig';
    container.append(el);
    return { el, replay: () => undefined, destroy: () => undefined };
  },
}));

import type { ContextId, ProblemInstance, ReviewItem } from '../../types';
import { content as realContent } from '../../content';
import { canonicalRaw } from '../../content/shared/week-checks';
import { buildFlow, mountSession } from './index';
import { practiceEnd, runFlow, type FlowSpec } from './runner';
import { shopLine } from './screens';
import { click, createHarness, press, q, submit, type Harness } from './test-kit';

const SKILL = 'w1.gear-speed' as const;

const flush = async () => {
  for (let i = 0; i < 3; i++) await new Promise<void>((r) => setTimeout(r, 0));
};

describe('practiceEnd', () => {
  const base = { events: [], count: 1, max: 8, elapsedMs: 60_000, minutes: 25 };
  it('ends on confirming or solid first', () => {
    expect(practiceEnd({ ...base, events: [{ kind: 'confirming' }] })).toBe('mastered');
    expect(practiceEnd({ ...base, events: [{ kind: 'solid' }], count: 99 })).toBe('mastered');
  });
  it('ends after the problem cap', () => {
    expect(practiceEnd({ ...base, count: 7 })).toBeNull();
    expect(practiceEnd({ ...base, count: 8 })).toBe('count');
  });
  it('ends when the minutes are up (checked after a problem)', () => {
    expect(practiceEnd({ ...base, elapsedMs: 24 * 60_000 })).toBeNull();
    expect(practiceEnd({ ...base, elapsedMs: 25 * 60_000 })).toBe('time');
    expect(practiceEnd({ ...base, max: Number.POSITIVE_INFINITY, count: 50, elapsedMs: 0 })).toBeNull();
  });
  it('a streak event alone does not end practice', () => {
    expect(practiceEnd({ ...base, events: [{ kind: 'streak', n: 2 }] })).toBeNull();
  });
});

describe('shopLine', () => {
  it('counts plainly, never a grade', () => {
    expect(shopLine({ solo: 1, helped: 0, missed: 0 })).toBe('On your own');
    expect(shopLine({ solo: 2, helped: 0, missed: 0 })).toBe('2 of 2 on your own');
    expect(shopLine({ solo: 1, helped: 1, missed: 1 })).toBe('1 on your own, 1 with help, one to look at again');
    expect(shopLine({ solo: 0, helped: 0, missed: 2 })).toBe('2 to look at again');
  });
});

describe('session flows', () => {
  let hx: Harness;
  let unmount: (() => void) | null;

  const problem = (): ProblemInstance => {
    const id = q(hx.host, 'problem')?.dataset.problem;
    if (!id) throw new Error('no problem on screen');
    const [t, seed, context] = id.split(':');
    return hx.content.template(t).generate(Number(seed), context as ContextId);
  };
  const right = () => canonicalRaw(problem().answer);
  const attempts = () => hx.store.getDay(hx.ctx.today()).attempts;
  const sessions = () => hx.store.getDay(hx.ctx.today()).sessions;

  /** Answer the problem on screen with one hint first (right, but not solo), then move on. */
  const answerWithHint = async () => {
    press('h');
    press('Escape');
    hx.clock.advance(20_000);
    submit(hx.host, right());
    click(hx.host, 'next');
    await flush();
  };

  beforeEach(() => {
    document.documentElement.dataset.motion = 'reduced';
    hx = createHarness();
    hx.seed(SKILL, { status: 'learning', lessonDone: true });
    unmount = null;
  });

  afterEach(() => {
    unmount?.();
    hx.dispose();
    delete document.documentElement.dataset.motion;
    delete document.body.dataset.overlay;
  });

  it('a library practice set starts a bonus session, marks practice in progress, and closes the session on unmount', async () => {
    unmount = mountSession(hx.ctx, hx.host, { mode: 'normal', practiceSkill: SKILL });
    await flush();
    expect(q(hx.host, 'problem')).not.toBeNull();
    expect(sessions()).toHaveLength(1);
    expect(sessions()[0]).toMatchObject({ kind: 'bonus' });
    expect(sessions()[0].endedAt).toBeUndefined();
    expect(hx.store.getMeta().inProgress).toMatchObject({ skillId: SKILL, stage: 'practice' });
    // Curated seeds, in order.
    expect(problem().seed).toBe(1);
    hx.clock.advance(60_000);
    unmount();
    unmount = null;
    expect(sessions()[0].endedAt).toBeDefined();
  });

  it('walks curated seeds problem by problem and ends after the problem cap', async () => {
    const spec: FlowSpec = { kind: 'bonus', items: [{ kind: 'practice', title: 'Practice', minutes: 40, skillId: SKILL, maxProblems: 2 }] };
    unmount = runFlow(hx.ctx, hx.host, spec);
    await flush();
    expect(problem().seed).toBe(1);
    await answerWithHint();
    expect(problem().seed).toBe(2);
    expect(q(hx.host, 'problem-header')?.textContent).toContain('Problem 2');
    await answerWithHint();
    expect(q(hx.host, 'debrief')).not.toBeNull();
    expect(hx.store.getMeta().inProgress).toBeUndefined();
    expect(sessions()[0].endedAt).toBeDefined();
    expect(attempts().map((a) => a.hintRung)).toEqual([1, 1]);
  });

  it('ends practice when the skill reaches confirming, with a calm moment, then the debrief', async () => {
    hx.seed(SKILL, { status: 'learning', lessonDone: true, soloStreak: 2, streakContexts: ['robot', 'car'] });
    unmount = mountSession(hx.ctx, hx.host, { mode: 'normal', practiceSkill: SKILL });
    await flush();
    hx.clock.advance(30_000);
    submit(hx.host, right());
    expect(hx.store.getSkill(SKILL).status).toBe('confirming');
    expect(q(hx.host, 'readout')?.textContent).toContain('CONFIRMING');
    // The next skill unlocks the moment this one is confirming.
    expect(hx.store.getSkill('w1.work-backward').status).not.toBe('locked');
    click(hx.host, 'next');
    await flush();
    const moment = q(hx.host, 'mastered');
    expect(moment?.textContent).toContain('Three on your own, in two settings.');
    expect(moment?.textContent).toContain('Working backward from a target speed is unlocked.');
    press(' ');
    await flush();
    expect(q(hx.host, 'debrief')?.textContent).toContain('on your own');
    expect(hx.store.getMeta().inProgress).toBeUndefined();
  });

  it('when time is up the current problem is finished first', async () => {
    const spec: FlowSpec = { kind: 'bonus', items: [{ kind: 'practice', title: 'Practice', minutes: 5, skillId: SKILL }] };
    unmount = runFlow(hx.ctx, hx.host, spec);
    await flush();
    hx.clock.advance(6 * 60_000);
    // Still on the problem: nothing cuts it off.
    expect(q(hx.host, 'problem')).not.toBeNull();
    await answerWithHint();
    expect(q(hx.host, 'time-up')).not.toBeNull();
    click(hx.host, 'continue');
    await flush();
    expect(q(hx.host, 'debrief')).not.toBeNull();
  });

  it('"Wrap up" ends practice early, and the debrief counts the work', async () => {
    unmount = mountSession(hx.ctx, hx.host, { mode: 'normal', practiceSkill: SKILL });
    await flush();
    hx.clock.advance(40_000);
    submit(hx.host, String(problem().answer.value * 9)); // flipped-ratio for these gears
    click(hx.host, 'wrap-up');
    await flush();
    const debrief = q(hx.host, 'debrief');
    expect(debrief).not.toBeNull();
    expect(debrief?.textContent).toContain('Flipped the ratio');
    click(hx.host, 'notebook-link');
    click(hx.host, 'home');
    expect(hx.navigated).toEqual(['notebook', 'home']);
  });

  it('End asks first, in the page; Esc keeps going; End shows the debrief and closes the session', async () => {
    unmount = mountSession(hx.ctx, hx.host, { mode: 'normal', practiceSkill: SKILL });
    await flush();
    click(hx.host, 'end');
    const confirm = q(hx.host, 'confirm') as HTMLElement;
    expect(confirm.hidden).toBe(false);
    expect(confirm.textContent).toContain('End the session?');
    expect(confirm.textContent).toContain('Everything so far is saved.');
    // While it is open, session keys do nothing but Esc.
    press('h');
    expect((q(hx.host, 'hints') as HTMLElement).hidden).toBe(true);
    press('Escape');
    expect(confirm.hidden).toBe(true);
    expect(q(hx.host, 'problem')).not.toBeNull();
    click(hx.host, 'end');
    click(hx.host, 'confirm-end');
    await flush();
    expect(q(hx.host, 'debrief')).not.toBeNull();
    expect(sessions()[0].endedAt).toBeDefined();
  });

  it('keyboard: ignored under an app overlay; H in the answer field is typing; Esc closes the hint panel', async () => {
    unmount = mountSession(hx.ctx, hx.host, { mode: 'normal', practiceSkill: SKILL });
    await flush();
    const panel = q(hx.host, 'hints') as HTMLElement;

    document.body.dataset.overlay = 'command';
    press('h');
    expect(panel.hidden).toBe(true);
    delete document.body.dataset.overlay;

    const input = q<HTMLInputElement>(hx.host, 'input') as HTMLInputElement;
    press('h', {}, input);
    expect(panel.hidden).toBe(true);

    press('h');
    expect(panel.hidden).toBe(false);
    const esc = press('Escape');
    expect(panel.hidden).toBe(true);
    expect(esc.defaultPrevented).toBe(true);

    // Space moves on only once the problem is answered, and never from inside the field.
    hx.clock.advance(10_000);
    submit(hx.host, right());
    document.body.dataset.overlay = 'command';
    press(' ');
    expect(problem().seed).toBe(1);
    delete document.body.dataset.overlay;
    press(' ');
    await flush();
    expect(problem().seed).toBe(2);
  });

  it('the lesson: picture first, then why, the worked example, a guided try-it; then done, with practice offered', async () => {
    hx.seed(SKILL, { status: 'ready', lessonDone: false });
    unmount = mountSession(hx.ctx, hx.host, { mode: 'normal', lessonSkill: SKILL });
    await flush();
    expect(sessions()[0]).toMatchObject({ kind: 'bonus' });
    expect(hx.store.getMeta().inProgress).toMatchObject({ skillId: SKILL, stage: 'lesson' });
    const stage = () => q(hx.host, 'stage-label')?.textContent ?? '';
    const next = async () => {
      click(hx.host, 'continue');
      await flush();
    };
    expect(stage()).toContain('The plate');
    await next();
    expect(stage()).toContain('The picture');
    expect(hx.host.querySelector('.ss-hero-art .fig')).not.toBeNull();
    await next();
    expect(stage()).toContain('Why it works');
    await next();
    expect(stage()).toContain('Worked example');
    // The example's steps come one at a time, each on its own press.
    const steps = () => hx.host.querySelectorAll('.ss-wstep:not([hidden])').length;
    const before = steps();
    await next();
    expect(steps()).toBe(before + 1);
    for (let i = 0; i < 12 && !stage().includes('Your turn'); i++) await next();
    expect(stage()).toContain('Your turn');
    expect(attempts()).toHaveLength(0);

    // Seed 0 try-it: 2/5 of a turn, then 80 RPM.
    submit(hx.host, '2/5');
    submit(hx.host, '80');
    expect(attempts()).toHaveLength(1);
    expect(attempts()[0]).toMatchObject({ mode: 'lesson', guided: true, correct: true });
    click(hx.host, 'next');
    await flush();
    expect(hx.store.getSkill(SKILL).lessonDone).toBe(true);
    expect(hx.store.getMeta().inProgress).toBeUndefined();
    expect(q(hx.host, 'lesson-done')).not.toBeNull();
    click(hx.host, 'done');
    expect(hx.navigated).toEqual(['home']);
    expect(sessions()[0].endedAt).toBeDefined();
  });

  it('a warm-up mistake item: a right first answer can beat the pattern', async () => {
    hx.store.putMistake({
      tag: 'flipped-ratio',
      count: 2,
      firstSeen: '2026-12-01',
      lastSeen: '2026-12-07',
      lastSkillId: SKILL,
      lastTemplateId: 'w1.speed.slow-down',
      beatStreak: 2,
      beatDays: ['2026-12-08', '2026-12-09'],
      reviewStage: 1,
      nextReview: '2026-12-10',
      status: 'active',
      updatedAt: '2026-12-09T18:00:00.000Z',
    });
    const spec: FlowSpec = {
      kind: 'normal',
      planKind: 'normal',
      items: [{ kind: 'warmup', title: 'Warm-up', minutes: 5, reviews: [{ skillId: SKILL, templateId: 'w1.speed.slow-down', reason: 'mistake', tag: 'flipped-ratio' }] }],
    };
    unmount = runFlow(hx.ctx, hx.host, spec);
    await flush();
    expect(q(hx.host, 'frame-label')?.textContent).toBe('Warm-up · 1 of 1');
    expect(q(hx.host, 'problem-header')?.textContent).toContain('Same idea, new setting');
    expect(problem().seed).toBeGreaterThanOrEqual(10); // warm-ups use fresh seeds
    hx.clock.advance(30_000);
    submit(hx.host, right());
    expect(attempts()[0]).toMatchObject({ mode: 'review', correct: true, retry: false });
    expect(hx.store.getMistakes()[0].status).toBe('beaten');
    expect(q(hx.host, 'result')?.textContent).toContain('Beaten');
    expect(q(hx.host, 'result')?.textContent).toContain('Flipped the ratio');
    click(hx.host, 'next');
    await flush();
    expect(q(hx.host, 'debrief')).not.toBeNull();
  });

  it('a double click never skips ahead: warm-up Next, the corner and a calm moment each move on once', async () => {
    const spec: FlowSpec = {
      kind: 'normal',
      items: [
        {
          kind: 'warmup', title: 'Warm-up', minutes: 5,
          reviews: [
            { skillId: SKILL, templateId: 'w1.speed.slow-down', reason: 'skill-review' },
            { skillId: SKILL, templateId: 'w1.speed.slow-down', reason: 'skill-review' },
          ],
        },
        { kind: 'practice', title: 'Practice', minutes: 1, skillId: SKILL },
        { kind: 'corner', title: "Engineer's corner", minutes: 3, skillId: SKILL },
        { kind: 'check', title: 'Solo check', minutes: 5, skillId: SKILL },
      ],
    };
    const dbl = (ss: string) => {
      const b = q<HTMLButtonElement>(hx.host, ss) as HTMLButtonElement;
      b.click();
      b.click();
    };
    unmount = runFlow(hx.ctx, hx.host, spec);
    await flush();
    hx.clock.advance(10_000);
    submit(hx.host, right());
    dbl('next');
    await flush();
    expect(q(hx.host, 'frame-label')?.textContent).toBe('Warm-up · 2 of 2');
    hx.clock.advance(10_000);
    submit(hx.host, right());
    click(hx.host, 'next');
    await flush();
    // Practice (one minute): the first answer ends it on time, then the calm "time is up" moment.
    hx.clock.advance(2 * 60_000);
    press('h');
    press('Escape');
    submit(hx.host, right());
    click(hx.host, 'next');
    await flush();
    expect(q(hx.host, 'time-up')).not.toBeNull();
    dbl('continue');
    await flush();
    expect(q(hx.host, 'corner')).not.toBeNull();
    dbl('continue');
    await flush();
    expect(q(hx.host, 'frame-label')?.textContent).toBe('Solo check · no hints');
    expect(q(hx.host, 'debrief')).toBeNull();
  });

  it('a session that crosses midnight reports every answer in the debrief', async () => {
    hx.clock.advance((6 * 60 + 58) * 60_000); // 23:58
    unmount = mountSession(hx.ctx, hx.host, { mode: 'normal', practiceSkill: SKILL });
    await flush();
    hx.clock.advance(20_000);
    submit(hx.host, right());
    click(hx.host, 'next');
    await flush();
    hx.clock.advance(5 * 60_000); // 00:03 the next day
    submit(hx.host, right());
    click(hx.host, 'end');
    click(hx.host, 'confirm-end');
    await flush();
    expect(q(hx.host, 'debrief')?.querySelector('h1')?.getAttribute('aria-label')).toBe('2 of 2 on your own');
  });

  it("a normal session runs today's plan and records the session kind", async () => {
    const spec = buildFlow(hx.ctx, { mode: 'short' });
    expect(spec.kind).toBe('short');
    expect(spec.items.length).toBeGreaterThan(0);
    unmount = mountSession(hx.ctx, hx.host, { mode: 'normal' });
    await flush();
    expect(sessions()[0]).toMatchObject({ kind: 'normal' });
    expect(q(hx.host, 'problem') ?? q(hx.host, 'lesson')).not.toBeNull();
    // The opening line is on screen (and would be spoken with the voice on).
    expect(q(hx.host, 'caption')?.textContent?.length).toBeGreaterThan(0);
  });

  it('speaks each assistant line when the voice is on, and never when it is off', async () => {
    unmount = mountSession(hx.ctx, hx.host, { mode: 'normal', practiceSkill: SKILL });
    await flush();
    hx.clock.advance(10_000);
    submit(hx.host, right());
    expect(q(hx.host, 'caption')?.textContent).toBeTruthy();
    expect(hx.spoken).toHaveLength(0);
    unmount();
    hx.dispose();
    hx = createHarness({ voice: true });
    hx.seed(SKILL, { status: 'learning', lessonDone: true });
    unmount = mountSession(hx.ctx, hx.host, { mode: 'normal', practiceSkill: SKILL });
    await flush();
    hx.clock.advance(10_000);
    submit(hx.host, right());
    await flush();
    expect(hx.spoken).toEqual([q(hx.host, 'caption')?.textContent]);
  });

  it('a refresher pushes over the problem and comes back to it', async () => {
    unmount = mountSession(hx.ctx, hx.host, { mode: 'normal', practiceSkill: SKILL });
    await flush();
    hx.clock.advance(20_000);
    submit(hx.host, String(problem().answer.value * 9));
    click(hx.host, 'try-again');
    submit(hx.host, right());
    click(hx.host, 'next');
    await flush();
    const second = problem().id;
    hx.clock.advance(20_000);
    submit(hx.host, String(problem().answer.value * 9));
    expect(q(hx.host, 'step-back')).not.toBeNull();
    click(hx.host, 'refresh');
    await flush();
    expect(q(hx.host, 'refresher')).not.toBeNull();
    for (let i = 0; i < 12 && q(hx.host, 'refresher'); i++) {
      click(hx.host, 'continue');
      await flush();
    }
    expect(problem().id).toBe(second);
    expect(q(hx.host, 'try-again')).not.toBeNull();
  });

  it('mixes an older skill in after every second practice problem, as mode "mixed"', async () => {
    hx.dispose();
    hx = createHarness({ content: realContent });
    hx.seed('w1.simplify', { status: 'solid', lessonDone: true, nextReview: '2026-12-10' });
    const spec: FlowSpec = {
      kind: 'normal',
      items: [{ kind: 'practice', title: 'Practice', minutes: 40, skillId: SKILL, maxProblems: 4, mixed: [{ skillId: 'w1.simplify', templateId: 'w1.simp.fraction', reason: 'skill-review' }] }],
    };
    unmount = runFlow(hx.ctx, hx.host, spec);
    await flush();
    await answerWithHint();
    await answerWithHint();
    expect(problem().skillId).toBe('w1.simplify');
    expect(q(hx.host, 'problem-header')?.textContent).toContain('From before');
    await answerWithHint();
    expect(problem().skillId).toBe(SKILL);
    expect(q(hx.host, 'problem-header')?.textContent).toContain('Problem 3');
    expect(attempts().map((a) => a.mode)).toEqual(['practice', 'practice', 'mixed']);
  });

  it('the shop test runs its mixed list, then a printout per skill with no grade, and stamps the week', async () => {
    hx.dispose();
    hx = createHarness({ content: realContent });
    hx.seed('w1.simplify', { status: 'solid', lessonDone: true });
    hx.seed(SKILL, { status: 'confirming', lessonDone: true });
    const mixed: ReviewItem[] = [
      { skillId: 'w1.simplify', templateId: 'w1.simp.fraction', reason: 'skill-review' as const },
      { skillId: SKILL, templateId: 'w1.speed.slow-down', reason: 'skill-review' as const },
      { skillId: 'w1.simplify', templateId: 'w1.simp.teeth', reason: 'skill-review' as const },
    ];
    unmount = runFlow(hx.ctx, hx.host, { kind: 'normal', items: [{ kind: 'shop', title: 'Shop test', minutes: 15, mixed }] });
    await flush();
    expect(q(hx.host, 'frame-label')?.textContent).toBe('Shop test · 1 of 3');
    hx.clock.advance(20_000);
    submit(hx.host, right());
    click(hx.host, 'next');
    await flush();
    await answerWithHint();
    hx.clock.advance(20_000);
    submit(hx.host, right());
    click(hx.host, 'next');
    await flush();
    const printout = q(hx.host, 'shop-printout');
    expect(printout).not.toBeNull();
    const rows = Array.from(printout!.querySelectorAll('[data-ss="shop-row"]')).map((r) => r.textContent ?? '');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain('2 of 2 on your own');
    expect(rows[1]).toContain('1 with help');
    expect(printout!.textContent).not.toMatch(/%/);
    expect(attempts().every((a) => a.mode === 'shop')).toBe(true);
    expect(hx.store.getMeta().lastShopTest).toBe(hx.ctx.today());
  });

  it('a Build 02 choice problem answers by tapping a choice, then the confidence tap', async () => {
    hx.dispose();
    hx = createHarness({ content: realContent });
    hx.seed('w2.compare-fractions', { status: 'learning', lessonDone: true });
    unmount = runFlow(hx.ctx, hx.host, { kind: 'bonus', items: [{ kind: 'practice', title: 'Practice', minutes: 40, skillId: 'w2.compare-fractions', maxProblems: 1 }] });
    await flush();
    const p = problem();
    expect(p.skillId).toBe('w2.compare-fractions');
    if (p.answer.kind === 'choice') {
      click(hx.host, `choice-${p.answer.value}`);
      const confirm = q(hx.host, 'check');
      if (confirm) confirm.click();
    } else {
      submit(hx.host, String(p.answer.value), { confidence: 'none' });
    }
    hx.clock.advance(10_000);
    // The tap comes before the verdict.
    expect(q(hx.host, 'problem')?.dataset.phase).toBe('confidence');
    click(hx.host, 'sure');
    expect(attempts()[0]).toMatchObject({ skillId: 'w2.compare-fractions', correct: true, confidence: 'sure' });
  });

  it('a faded worked example: the first steps come worked out, the rest are yours, and a clean finish fades one more', async () => {
    hx.dispose();
    hx = createHarness({ content: realContent });
    hx.seed(SKILL, { status: 'learning', lessonDone: true, fade: 2 });
    unmount = runFlow(hx.ctx, hx.host, { kind: 'bonus', items: [{ kind: 'practice', title: 'Practice', minutes: 40, skillId: SKILL, maxProblems: 2 }] });
    await flush();
    const p = problem();
    const shown = Math.min(2, p.steps.length - 1);
    expect(shown).toBeGreaterThan(0);
    expect(q(hx.host, 'problem-header')?.textContent).toContain('Worked start');
    expect(hx.host.querySelectorAll('[data-ss="worked-step"]')).toHaveLength(shown);
    for (let i = shown; i < p.steps.length; i++) {
      hx.clock.advance(5_000);
      submit(hx.host, canonicalRaw(p.steps[i].answer), { confidence: 'none' });
    }
    expect(q(hx.host, 'verdict')?.textContent).toBe('Right.');
    expect(attempts()[0]).toMatchObject({ mode: 'faded', correct: true, guided: true });
    click(hx.host, 'next');
    await flush();
    expect(hx.store.getSkill(SKILL).fade).toBe(1);
    // Faded answers are scaffolded: they never build the solo streak.
    expect(hx.store.getSkill(SKILL).soloStreak).toBe(0);
  });

  it('an ALEKS set: no hints, the calculator only where allowed, Move on after a miss, then a printout with the time', async () => {
    hx.dispose();
    const calcIds = new Set(['w1.simp.fraction']);
    const content = { ...realContent, template: (id: string) => {
      const t = realContent.template(id);
      return calcIds.has(id) ? { ...t, calculator: true } : t;
    } };
    hx = createHarness({ content });
    hx.seed('w1.simplify', { status: 'learning', lessonDone: true });
    hx.seed(SKILL, { status: 'learning', lessonDone: true });
    const mixed: ReviewItem[] = [
      { skillId: 'w1.simplify', templateId: 'w1.simp.fraction', reason: 'skill-review' },
      { skillId: SKILL, templateId: 'w1.speed.slow-down', reason: 'skill-review' },
    ];
    unmount = runFlow(hx.ctx, hx.host, { kind: 'bonus', items: [{ kind: 'aleks', title: 'ALEKS practice', minutes: 4, mixed }] });
    await flush();
    expect(q(hx.host, 'frame-label')?.textContent).toMatch(/^ALEKS practice · 1 of 2 · 0:00/);
    expect(q(hx.host, 'stuck')).toBeNull();
    expect(q(hx.host, 'calc')).not.toBeNull();
    hx.clock.advance(90_000);
    submit(hx.host, right());
    click(hx.host, 'next');
    await flush();
    expect(q(hx.host, 'calc')).toBeNull();
    hx.clock.advance(60_000);
    submit(hx.host, '0');
    click(hx.host, 'move-on');
    await flush();
    const printout = q(hx.host, 'shop-printout');
    expect(printout?.textContent).toContain('Set done.');
    expect(printout?.textContent).toMatch(/Two problems in (2|3) minutes/);
    expect(attempts().map((a) => a.mode)).toEqual(['aleks', 'aleks']);
  });
});
