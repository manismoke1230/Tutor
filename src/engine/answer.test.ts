import { describe, expect, it } from 'vitest';
import { checkAnswer, gcd, isLowestTerms, parseAnswer, sameValue, simplify } from './answer';
import type { AnswerSpec } from '../types';

describe('parseAnswer', () => {
  it('parses integers, decimals and negatives', () => {
    expect(parseAnswer('80')).toMatchObject({ ok: true, form: 'integer', value: 80 });
    expect(parseAnswer(' 2.5 ')).toMatchObject({ ok: true, form: 'decimal', value: 2.5 });
    expect(parseAnswer('.5')).toMatchObject({ ok: true, value: 0.5 });
    expect(parseAnswer('−3')).toMatchObject({ ok: true, value: -3 });
    expect(parseAnswer('1,200')).toMatchObject({ ok: true, value: 1200 });
  });

  it('parses fractions and keeps them unsimplified', () => {
    expect(parseAnswer('12/36')).toMatchObject({ ok: true, form: 'fraction', num: 12, den: 36 });
    expect(parseAnswer('12 / 36')).toMatchObject({ num: 12, den: 36 });
    expect(parseAnswer('2÷5')).toMatchObject({ num: 2, den: 5 });
    expect(parseAnswer('⅓')).toMatchObject({ num: 1, den: 3 });
    expect(parseAnswer('3/-4')).toMatchObject({ num: -3, den: 4 });
  });

  it('parses mixed numbers as improper fractions', () => {
    expect(parseAnswer('1 1/2')).toMatchObject({ ok: true, form: 'mixed', num: 3, den: 2, value: 1.5 });
    expect(parseAnswer('2½')).toMatchObject({ num: 5, den: 2 });
  });

  it('parses ratios', () => {
    expect(parseAnswer('3:1')).toMatchObject({ ok: true, form: 'ratio', a: 3, b: 1, value: 3 });
    expect(parseAnswer('3 to 1')).toMatchObject({ form: 'ratio', a: 3, b: 1 });
    expect(parseAnswer('36 : 12')).toMatchObject({ a: 36, b: 12 });
  });

  it('strips units and answer prefixes', () => {
    expect(parseAnswer('80 RPM')).toMatchObject({ ok: true, value: 80 });
    expect(parseAnswer('48 teeth')).toMatchObject({ ok: true, value: 48 });
    expect(parseAnswer('48T')).toMatchObject({ ok: true, value: 48 });
    expect(parseAnswer('x = 4')).toMatchObject({ ok: true, value: 4 });
    expect(parseAnswer('1/4 of a turn')).toMatchObject({ ok: true, num: 1, den: 4 });
  });

  it('rejects junk with a friendly message', () => {
    expect(parseAnswer('')).toMatchObject({ ok: false });
    expect(parseAnswer('abc').ok).toBe(false);
    expect(parseAnswer('abc').error).toMatch(/number/);
    expect(parseAnswer('5/0')).toMatchObject({ ok: false });
    expect(parseAnswer('3:0')).toMatchObject({ ok: false });
  });
});

describe('number helpers', () => {
  it('gcd / simplify / isLowestTerms', () => {
    expect(gcd(12, 36)).toBe(12);
    expect(simplify(12, 36)).toEqual([1, 3]);
    expect(simplify(4, -6)).toEqual([-2, 3]);
    expect(isLowestTerms(2, 5)).toBe(true);
    expect(isLowestTerms(6, 18)).toBe(false);
  });
});

describe('checkAnswer', () => {
  const rpm: AnswerSpec = { kind: 'number', value: 80, unit: 'RPM' };
  const third: AnswerSpec = { kind: 'fraction', value: 1 / 3, num: 1, den: 3, requireSimplest: true };
  const quarterLoose: AnswerSpec = { kind: 'fraction', value: 0.25, num: 1, den: 4 };
  const threeToOne: AnswerSpec = { kind: 'ratio', value: 3, a: 3, b: 1, requireSimplest: true };

  it('numbers', () => {
    expect(checkAnswer(parseAnswer('80'), rpm).correct).toBe(true);
    expect(checkAnswer(parseAnswer('80.0'), rpm).correct).toBe(true);
    expect(checkAnswer(parseAnswer('160/2'), rpm).correct).toBe(true);
    expect(checkAnswer(parseAnswer('500'), rpm)).toMatchObject({ correct: false, tag: 'unknown' });
  });

  it('fractions: simplest form required', () => {
    expect(checkAnswer(parseAnswer('1/3'), third).correct).toBe(true);
    expect(checkAnswer(parseAnswer('12/36'), third)).toMatchObject({ correct: false, almost: true, tag: 'not-simplified' });
    expect(checkAnswer(parseAnswer('0.33'), third)).toMatchObject({ correct: false, almost: true });
    expect(checkAnswer(parseAnswer('1:3'), third)).toMatchObject({ correct: false, almost: true });
    expect(checkAnswer(parseAnswer('3'), third)).toMatchObject({ correct: false });
  });

  it('fractions: any equivalent form when not required', () => {
    expect(checkAnswer(parseAnswer('10/40'), quarterLoose).correct).toBe(true);
    expect(checkAnswer(parseAnswer('0.25'), quarterLoose).correct).toBe(true);
  });

  it('ratios', () => {
    expect(checkAnswer(parseAnswer('3:1'), threeToOne).correct).toBe(true);
    expect(checkAnswer(parseAnswer('36:12'), threeToOne)).toMatchObject({ almost: true, tag: 'not-simplified' });
    expect(checkAnswer(parseAnswer('1:3'), threeToOne)).toMatchObject({ correct: false, tag: 'ratio-order' });
    expect(checkAnswer(parseAnswer('3'), threeToOne)).toMatchObject({ correct: false, almost: true });
  });

  it('unparsable input never counts as a tagged mistake', () => {
    const d = checkAnswer(parseAnswer('???'), rpm);
    expect(d.correct).toBe(false);
    expect(d.tag).toBeUndefined();
  });

  it('sameValue compares fractions exactly', () => {
    expect(sameValue(parseAnswer('2/6'), third)).toBe(true);
    expect(sameValue(parseAnswer('0.333333'), third)).toBe(false);
  });
});

describe('format nudges', () => {
  it('use the problem placeholder and ask for a fraction when lowest terms is the skill', () => {
    const spec = { kind: 'fraction', value: 0.75, num: 3, den: 4, requireSimplest: true, placeholder: 'like 2/5' } as const;
    const dec = checkAnswer(parseAnswer('0.75'), spec as never);
    expect(dec.correct).toBe(false);
    expect(dec.almost).toBe(true);
    expect(dec.tag).toBeUndefined();
    const ratio = checkAnswer(parseAnswer('3:4'), spec as never);
    expect(ratio.feedback).toContain('like 2/5');
    expect(ratio.feedback).not.toContain('1/3');
  });

  it('reads a trailing "ratio" as a unit', () => {
    const p = parseAnswer('5:2 ratio');
    expect(p.ok).toBe(true);
    expect(p.form).toBe('ratio');
  });
});

describe('parseAnswer · money, percents and everyday units', () => {
  it.each([
    ['$4.50', 4.5],
    ['$ 1,200', 1200],
    ['-$3', -3],
    ['25%', 25],
    ['12.5 %', 12.5],
    ['40 percent', 40],
    ['30 mpg', 30],
    ['68 psi', 68],
    ['150 hp', 150],
    ['2.5 gal', 2.5],
    ['5000 mAh', 5000],
    ['12 v', 12],
    ['3 lb', 3],
  ])('%s → %s', (raw, v) => {
    const p = parseAnswer(raw);
    expect(p.ok).toBe(true);
    expect(p.value).toBeCloseTo(v as number, 10);
  });
  it('still needs a number', () => {
    expect(parseAnswer('%').ok).toBe(false);
    expect(parseAnswer('$').ok).toBe(false);
  });
});

describe('parseAnswer · conversion units (Build 04)', () => {
  it.each([
    ['88 ft/s', 88], ['88 ft/sec', 88], ['60 mph', 60], ['96.6 km/h', 96.6], ['96.6 kph', 96.6],
    ['26.8 m/s', 26.8], ['50 rev/s', 50], ['50 revs/sec', 50], ['3.2 L/min', 3.2], ['12 gal/h', 12],
    ['1.5 ft²', 1.5], ['144 in^2', 144], ['144 sq in', 144], ['350 cubic inches', 350], ['5.7 L', 5.7],
    ['5700 cc', 5700], ['2.4 m', 2.4], ['250 mm', 250], ['3 yards', 3], ['1 1/2 in', 1.5], ['0.35 liters', 0.35], ['5280 ft/h', 5280], ['12.5 L/h', 12.5], ['40 rev', 40], ['3 qt', 3], ['2 quarts', 2],
  ])('%s → %s', (raw, v) => {
    const p = parseAnswer(raw);
    expect(p.ok).toBe(true);
    expect(p.value).toBeCloseTo(v as number, 10);
  });
  it('a unit alone is still not an answer', () => {
    expect(parseAnswer('m').ok).toBe(false);
    expect(parseAnswer('km/h').ok).toBe(false);
  });
});
