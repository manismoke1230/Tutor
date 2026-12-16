// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { evaluate, formatResult, openCalculator } from './calculator';

describe('calculator arithmetic', () => {
  it.each([
    ['2+3×4', 14],
    ['(2+3)×4', 20],
    ['10÷4', 2.5],
    ['7−10', -3],
    ['-2^2', -4],
    ['3²', 9],
    ['√16+1', 5],
    ['√(9+16)', 5],
    ['2π', 2 * Math.PI],
    ['3(4)', 12],
    ['.5×4', 2],
  ])('%s = %s', (src, v) => {
    expect(evaluate(src)).toBeCloseTo(v as number, 10);
  });
  it.each(['', '2+', '1/0', '√-4', '2 apples', '(('])('rejects %j', (src) => {
    expect(evaluate(src)).toBeNull();
  });
  it('formats plainly', () => {
    expect(formatResult(0.1 + 0.2)).toBe('0.3');
    expect(formatResult(2 / 3)).toBe('0.6666666667');
    expect(formatResult(-0)).toBe('0');
    expect(formatResult(1.5e12)).toBe('1.5e+12');
  });
});

describe('calculator panel', () => {
  afterEach(() => document.body.replaceChildren());
  const key = (label: string) => document.querySelector<HTMLButtonElement>(`[data-calc="key-${label}"]`)!.click();
  it('works by tapping, shows the result, and closes without touching anything else', () => {
    const anchor = document.createElement('button');
    document.body.append(anchor);
    let closed = 0;
    const close = openCalculator(anchor, { onClose: () => closed++ });
    ['1', '2', '×', '3', '='].forEach(key);
    expect(document.querySelector('[data-calc="value"]')?.textContent).toBe('36');
    close();
    expect(document.querySelector('[data-calc="panel"]')).toBeNull();
    expect(closed).toBe(1);
  });
  it('only one is open at a time', () => {
    const anchor = document.createElement('button');
    openCalculator(anchor);
    openCalculator(anchor);
    expect(document.querySelectorAll('[data-calc="panel"]')).toHaveLength(1);
  });
});
