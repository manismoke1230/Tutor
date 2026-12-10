import { describe, expect, it } from 'vitest';
import {
  apNumber, countOf, firstThatFits, hashString, joinList, lowerFirst, monthDay, numberWord, relativeDay, roundToFive,
  shortDay, shortPlanSummary, speakable, upperFirst, warmupLead, weekdayName,
} from './engine-text';

describe('numbers', () => {
  it.each<[number, string]>([
    [0, 'zero'], [1, 'one'], [7, 'seven'], [10, 'ten'], [13, 'thirteen'], [20, 'twenty'], [21, 'twenty-one'],
    [40, 'forty'], [45, 'forty-five'], [99, 'ninety-nine'], [100, '100'], [-1, '-1'], [2.5, '2.5'],
  ])('spells %d as "%s"', (n, word) => {
    expect(numberWord(n)).toBe(word);
  });

  it('follows AP style for short lines: words below ten, digits from ten', () => {
    expect([apNumber(0), apNumber(9), apNumber(10), apNumber(38)]).toEqual(['zero', 'nine', '10', '38']);
  });

  it('counts nouns in words, with the right plural', () => {
    expect(countOf(1, 'review')).toBe('one review');
    expect(countOf(3, 'review')).toBe('three reviews');
    expect(countOf(0, 'review')).toBe('zero reviews');
    expect(countOf(2, 'later skill builds', 'later skills build')).toBe('two later skills build');
    expect(countOf(1, 'later skill builds', 'later skills build')).toBe('one later skill builds');
  });

  it('rounds minutes to the nearest five, never below five once there is anything to do', () => {
    expect([38, 33, 43, 37, 37.5, 12, 13, 2, 0].map(roundToFive)).toEqual([40, 35, 45, 35, 40, 10, 15, 5, 0]);
  });
});

describe('words in sentences', () => {
  it('lower-cases a title for the middle of a sentence, but keeps acronyms', () => {
    expect(lowerFirst('Gear ratios as ratios')).toBe('gear ratios as ratios');
    expect(lowerFirst('A gear pair')).toBe('a gear pair');
    expect(lowerFirst('LEGO gear trains')).toBe('LEGO gear trains');
    expect(lowerFirst('RPM')).toBe('RPM');
    expect(lowerFirst('3D printer gears')).toBe('3D printer gears');
    expect(lowerFirst('')).toBe('');
  });

  it('capitalises the start of a sentence', () => {
    expect(upperFirst('three reviews')).toBe('Three reviews');
    expect(upperFirst('')).toBe('');
  });

  it('joins a list the plain way', () => {
    expect(joinList([])).toBe('');
    expect(joinList(['a'])).toBe('a');
    expect(joinList(['a', 'b'])).toBe('a and b');
    expect(joinList(['a', 'b', 'c'])).toBe('a, b and c');
  });

  it('leads a plan with its warm-up count', () => {
    expect(warmupLead(1)).toBe('One review first, so it sticks.');
    expect(warmupLead(3)).toBe('Three reviews first, so it sticks.');
  });

  it('sums up a short plan from its items', () => {
    const warm = { kind: 'warmup' as const, title: 'Warm-up', minutes: 4, reviews: [{ skillId: 'w1.simplify' as const, templateId: 't', reason: 'confirm' as const }] };
    const practice = { kind: 'practice' as const, title: 'Simplifying fractions', minutes: 5, skillId: 'w1.simplify' as const };
    const check = { kind: 'check' as const, title: 'Solo check', minutes: 5, skillId: 'w1.simplify' as const };
    expect(shortPlanSummary([warm, practice, check])).toBe('one review, five minutes of practice and one problem on your own');
    expect(shortPlanSummary([check])).toBe('one problem on your own');
    expect(shortPlanSummary([])).toBe('nothing due right now');
  });

  it('picks the first candidate that fits', () => {
    expect(firstThatFits(10, 'far too long for ten', 'fits fine')).toBe('fits fine');
    expect(firstThatFits(10, 'far too long for ten')).toBeUndefined();
    expect(firstThatFits(10, undefined, '', 'fits')).toBe('fits');
  });

  it('makes text safe to read aloud', () => {
    expect(speakable('Pl. 05 · **Gear ratios** — fast & calm   now')).toBe('Pl. 05, Gear ratios, fast and calm now');
    expect(speakable('Use `$x$` #tag_one')).toBe('Use x tagone');
  });
});

describe('dates as words (from the LocalDate itself, never UTC)', () => {
  it('formats short labels', () => {
    expect(monthDay('2026-12-03')).toBe('Dec 3');
    expect(shortDay('2026-12-03')).toBe('Thu, Dec 3');
    expect(shortDay('2027-01-01')).toBe('Fri, Jan 1');
    expect(weekdayName('2026-12-07')).toBe('Monday');
  });

  it.each<[string, string]>([
    ['2026-12-10', 'today'],
    ['2026-12-11', 'today'], // a date in the future (clock skew) reads as today
    ['2026-12-09', 'yesterday'],
    ['2026-12-08', 'Tuesday'],
    ['2026-12-04', 'Friday'],
    ['2026-12-03', 'on Dec 3'],
    ['2026-11-01', 'on Nov 1'],
  ])('says %s as "%s" when today is Thu Dec 10', (date, words) => {
    expect(relativeDay(date, '2026-12-10')).toBe(words);
  });
});

describe('hashString', () => {
  it('is a stable unsigned 32-bit hash', () => {
    const h = hashString('2026-12-10:1');
    expect(hashString('2026-12-10:1')).toBe(h);
    expect(Number.isInteger(h) && h >= 0 && h <= 0xffffffff).toBe(true);
    expect(hashString('2026-12-11:1')).not.toBe(h);
  });

  it('spreads consecutive dates evenly enough across three buckets', () => {
    const buckets = [0, 0, 0];
    for (let d = 1; d <= 28; d++) for (let m = 1; m <= 12; m++) {
      buckets[hashString(`2027-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`) % 3] += 1;
    }
    for (const b of buckets) expect(b / 336).toBeGreaterThan(0.25);
  });
});
