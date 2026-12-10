import { describe, expect, it } from 'vitest';
import type { AttemptMode, AttemptRecord, DayLog } from '../../types';
import { newSeed } from '../../engine/rng';
import { createMockContent } from '../../dev/session-mock';
import { attemptsNewestFirst, contextOtherThan, lastContext, practiceSeed, usedCuratedSeeds } from './seeds';

const T = 'w1.speed.slow-down';

function attempt(seed: number, opts: { mode?: AttemptMode; retry?: boolean; at?: string; templateId?: string; context?: string } = {}): AttemptRecord {
  return {
    at: opts.at ?? '2026-12-10T17:00:00.000Z',
    skillId: 'w1.gear-speed',
    templateId: opts.templateId ?? T,
    seed,
    context: (opts.context ?? 'robot') as AttemptRecord['context'],
    mode: opts.mode ?? 'practice',
    guided: false,
    raw: '1',
    correct: true,
    hintRung: 0,
    confidence: null,
    ms: 1000,
    retry: opts.retry ?? false,
  };
}

const day = (date: string, attempts: AttemptRecord[]): DayLog => ({ date, attempts, sessions: [], updatedAt: `${date}T20:00:00.000Z` });

describe('practice seeds', () => {
  it('walks the curated seeds 1 to 9 in order', () => {
    expect(practiceSeed(T, [])).toBe(1);
    expect(practiceSeed(T, [day('2026-12-10', [attempt(1)])])).toBe(2);
    expect(practiceSeed(T, [day('2026-12-09', [attempt(1), attempt(2)]), day('2026-12-10', [attempt(3)])])).toBe(4);
  });

  it('fills a gap before moving on', () => {
    expect(practiceSeed(T, [day('2026-12-10', [attempt(1), attempt(3)])])).toBe(2);
  });

  it('switches to fresh random seeds (10 and up) once 1 to 9 are used', () => {
    const all = day('2026-12-10', [1, 2, 3, 4, 5, 6, 7, 8, 9].map((s) => attempt(s)));
    expect(practiceSeed(T, [all], [], () => 4242)).toBe(4242);
    const real = practiceSeed(T, [all]);
    expect(real).toBeGreaterThanOrEqual(10);
    for (let i = 0; i < 50; i++) expect(newSeed()).toBeGreaterThanOrEqual(10);
  });

  it('does not count lesson attempts, other templates or random seeds', () => {
    const days = [day('2026-12-10', [attempt(1, { mode: 'lesson' }), attempt(1, { templateId: 'other' }), attempt(1234), attempt(0, { mode: 'lesson' })])];
    expect(usedCuratedSeeds(T, days).size).toBe(0);
    expect(practiceSeed(T, days)).toBe(1);
  });

  it('counts a retried problem once, and counts warm-up, twin and check attempts', () => {
    const days = [day('2026-12-10', [attempt(1), attempt(1, { retry: true }), attempt(2, { mode: 'review' }), attempt(3, { mode: 'twin' })])];
    expect([...usedCuratedSeeds(T, days)].sort()).toEqual([1, 2, 3]);
    expect(practiceSeed(T, days)).toBe(4);
  });

  it('skips seeds already shown this session but not answered', () => {
    expect(practiceSeed(T, [], [1, 2])).toBe(3);
  });

  it('sorts attempts newest first and finds the last context on a template', () => {
    const a = attempt(1, { at: '2026-12-09T10:00:00.000Z', context: 'car' });
    const b = attempt(2, { at: '2026-12-10T10:00:00.000Z', context: 'drill' });
    const sorted = attemptsNewestFirst([day('2026-12-09', [a]), day('2026-12-10', [b])]);
    expect(sorted.map((x) => x.seed)).toEqual([2, 1]);
    expect(lastContext(T, sorted)).toBe('drill');
    expect(lastContext('nope', sorted)).toBeUndefined();
  });

  it('picks a different context than the last one when the template has others', () => {
    const t = createMockContent().template(T);
    for (let seed = 10; seed < 40; seed++) expect(contextOtherThan(t, 'robot', seed)).not.toBe('robot');
  });
});
