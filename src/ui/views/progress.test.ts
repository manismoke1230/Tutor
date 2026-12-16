// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import type { AppContext } from '../../types';
import { content } from '../../content';
import { COURSE_PLAN } from '../../content/course';
import { toLocalDate } from '../../engine/dates';
import { mount } from './progress';
import { createFakeVoice, createMemoryStore, type Seed } from './testkit';

const NOW = new Date('2026-12-16T17:00:00');

describe('progress', () => {
  let host: HTMLElement;
  let unmount: () => void;
  const open = (seed: Seed = {}) => {
    const store = createMemoryStore(seed, () => NOW);
    host = document.createElement('div');
    document.body.append(host);
    const ctx: AppContext = {
      root: host, store, content, voice: createFakeVoice(store, { latencyMs: 0 }), now: () => NOW, today: () => toLocalDate(NOW),
      name: 'Robiel', navigate: () => undefined, reducedMotion: () => true,
    };
    unmount = mount(ctx, host, {});
    return store;
  };
  const pg = (name: string) => host.querySelector<HTMLElement>(`[data-pg="${name}"]`);
  afterEach(() => {
    unmount();
    host.remove();
  });

  it('maps every skill in the course, built or planned, and names each state', () => {
    open({ skills: { 'w1.fraction-of-turn': { status: 'solid', lessonDone: true }, 'w1.simplify': { status: 'learning', lessonDone: true } } });
    const plates = host.querySelectorAll<HTMLElement>('[data-pg="plate"]');
    const builtIds = new Set(content.skills.map((s) => s.id));
    expect(plates).toHaveLength(content.skills.length + COURSE_PLAN.filter((c) => !builtIds.has(c.id)).length);
    expect(plates[0].dataset.status).toBe('solid');
    expect(plates[0].getAttribute('aria-label')).toBe('Pl. 01 · Fractions as parts of a turn · Solid');
    expect(plates[1].dataset.status).toBe('learning');
    expect(host.querySelector('[data-status="planned"]')).not.toBeNull();
  });

  it('shows readiness as an estimate and counts down to the ALEKS date, which can be changed', () => {
    const store = open();
    expect(pg('readiness')?.textContent).toContain('0%');
    expect(pg('days')?.textContent).toContain('75');
    const input = host.querySelector<HTMLInputElement>('.pg-date-input')!;
    input.value = '2027-03-11';
    input.dispatchEvent(new Event('change'));
    expect(store.getMeta().aleksDate).toBe('2027-03-11');
    expect(pg('days')?.textContent).toContain('85');
  });

  it('draws twelve weeks of calendar and a bar or a gap for each of eight weeks', () => {
    open();
    expect(host.querySelectorAll('[data-pg="day"]')).toHaveLength(84);
    expect(host.querySelectorAll('.pg-chart .pg-empty')).toHaveLength(8);
    expect(host.querySelector('.pg-table table tbody')?.children).toHaveLength(8);
  });
});
