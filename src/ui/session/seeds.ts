/* Seed and context selection for session problems.
 *
 * Every template treats seeds 0–9 as hand-picked problems (0 = the lesson's
 * try-it) and seeds ≥ 10 as random. Practice walks a template's curated seeds
 * 1…9 in order, then switches to fresh random seeds (newSeed() is always ≥ 10).
 * Warm-ups, twins and solo checks always use fresh seeds. */
import type { AttemptRecord, ContextId, DayLog, ProblemTemplate } from '../../types';
import { createRng, newSeed } from '../../engine/rng';

export const CURATED_FIRST = 1;
export const CURATED_LAST = 9;

/** Every attempt in the given day logs, newest first. */
export function attemptsNewestFirst(days: DayLog[]): AttemptRecord[] {
  return days
    .flatMap((d) => d.attempts)
    .slice()
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
}

/** Curated seeds already used on a template by non-lesson attempts (retries of one problem count once). */
export function usedCuratedSeeds(templateId: string, days: DayLog[]): Set<number> {
  const used = new Set<number>();
  for (const d of days) {
    for (const a of d.attempts) {
      if (a.templateId === templateId && a.mode !== 'lesson' && a.seed >= CURATED_FIRST && a.seed <= CURATED_LAST) used.add(a.seed);
    }
  }
  return used;
}

/**
 * The seed for the next practice problem on a template.
 * @param days   store.recentDays(30)
 * @param shown  curated seeds already shown this session but not answered (e.g. skipped via the solution)
 * @param random fresh-seed source (newSeed; injectable for tests)
 */
export function practiceSeed(templateId: string, days: DayLog[], shown: Iterable<number> = [], random: () => number = newSeed): number {
  const used = usedCuratedSeeds(templateId, days);
  for (const seed of shown) used.add(seed);
  for (let seed = CURATED_FIRST; seed <= CURATED_LAST; seed++) if (!used.has(seed)) return seed;
  return random();
}

/** The context of the most recent attempt on a template (attempts newest first). */
export function lastContext(templateId: string, attempts: AttemptRecord[]): ContextId | undefined {
  return attempts.find((a) => a.templateId === templateId)?.context;
}

/** A context of the template other than `avoid` when it has another one; random among the rest. */
export function contextOtherThan(t: ProblemTemplate, avoid: ContextId | undefined, seed: number = newSeed()): ContextId | undefined {
  const others = t.contexts.filter((c) => c !== avoid);
  const pool = others.length ? others : t.contexts;
  if (!pool.length) return undefined;
  return createRng(seed).pick(pool);
}
