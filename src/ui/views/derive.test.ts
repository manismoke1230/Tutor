import { describe, expect, it } from 'vitest';
import { captionLines } from './derive';

describe('captionLines with the name added', () => {
  it('drops a spoken line that only repeats the why line with "Robiel" added', () => {
    const why = "It's late, so just the short version tonight. Ten minutes to start fractions as parts of a turn.";
    const lines = ["It's late, Robiel, so just the short version tonight.", 'Ready when you are.'];
    expect(captionLines(lines, why)).toEqual(['Ready when you are.']);
  });

  it('keeps the name in lines that are not repeats', () => {
    expect(captionLines(['Good to see you, Robiel.'], 'Three right in a row makes it yours.')).toEqual(['Good to see you, Robiel.']);
  });
});
