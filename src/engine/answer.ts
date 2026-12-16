import type { AnswerSpec, Diagnosis, ParsedAnswer } from '../types';

/* ════════════════════════════════════════════════════════════════════════════
 * Answer parsing and checking.
 *
 * parseAnswer() turns whatever the learner typed into numbers.
 * checkAnswer() is the GENERIC checker: correct / almost / wrong.
 * Problem templates run their own misconception checks first and fall back
 * to checkAnswer() for anything they don't recognise.
 * ════════════════════════════════════════════════════════════════════════════ */

const VULGAR: Record<string, string> = {
  '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅕': '1/5', '⅖': '2/5',
  '⅗': '3/5', '⅘': '4/5', '⅙': '1/6', '⅚': '5/6', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8',
};

// Trailing unit words people naturally type after a number: "80 rpm", "48 teeth", "48t", "25%", "30 mpg".
const TRAILING_UNITS =
  /\s*(?:km\s*\/\s*hr?|kph|km\s+per\s+hour|miles?\s+per\s+hour|m\s*\/\s*s|meters?\s+per\s+second|rev(?:olution)?s?\s*\/\s*s(?:ec(?:ond)?)?|rps|revs?\s+per\s+second|ft\s*\/\s*sec|fps|feet\s+per\s+second|ft\s*\/\s*min|gal(?:lons?)?\s*\/\s*hr?|gph|ft\s*\/\s*hr?|l\s*\/\s*hr?|revs?|qts?|quarts?|l\s*\/\s*min|lpm|liters?\s+per\s+minute|(?:sq(?:uare)?\.?\s*|cu(?:bic)?\.?\s*)?(?:inches|inch|in|feet|foot|ft|cm|mm|m|meters?|metres?|yards?|yd)(?:\s*\^\s*[23])?|cc|ci|cid|liters?|litres?|l|meters?|metres?|m|yards?|yd|ms|milliseconds?|%|percent|per\s*cent|dollars?|cents?|mpg|miles?\s+per\s+gallon|psi|hp|horsepower|lbs?|pounds?|gal(?:lons?)?|mah|wh|ml|oz|ounces?|miles?|mi|km|kg|grams?|g|volts?|v|watts?|w|amps?|hours?|hrs?|h|ratio|pieces?|sixteenths?|eighths?|quarters?|thousandths?|laps?|washers?|spacers?|rpm|revs?\s*\/\s*min(?:ute)?|revolutions?\s+per\s+minute|teeth|tooth|t|turns?|of\s+a\s+turn|rotations?|revolutions?|times|x|mph|ft\s*\/\s*s|feet|ft|inches|inch|in|cm|mm|seconds?|secs?|s|minutes?|mins?|degrees?|deg|°)\.?$/;

const NUM = String.raw`-?(?:\d+(?:\.\d*)?|\.\d+)`;
const RE_NUMBER = new RegExp(`^${NUM}$`);
const RE_RATIO = new RegExp(`^(${NUM})\\s*(?::|to)\\s*(${NUM})$`);
const RE_FRACTION = new RegExp(`^(${NUM})\\s*\\/\\s*(${NUM})$`);
const RE_MIXED = /^(-?)(\d+)\s+(\d+)\s*\/\s*(\d+)$/;
// 4.5 × 10^3, 4.5x10^-3, 4.5*10^(3), 4.5 · 10^3, 10^3, 4.5e3
const RE_SCI = new RegExp(`^(?:(${NUM})\\s*(?:x|×|\\*|·|⋅)\\s*)?10\\s*\\^\\s*\\(?\\s*(-?\\d+)\\s*\\)?$`);
const RE_E = new RegExp(`^(${NUM})e(-?\\d+)$`);
// 2√13, -√52, √(52), √3/2
const RE_ROOT = new RegExp(`^(${NUM}|-)?\\s*(?:\\*|×)?\\s*√\\s*\\(?\\s*(${NUM})\\s*\\)?(?:\\s*\\/\\s*(${NUM}))?$`);
// 2π, π/4, 3π/2, -π
const RE_PI = new RegExp(`^(${NUM}|-)?\\s*(?:\\*|×)?\\s*π(?:\\s*\\/\\s*(${NUM}))?$`);

const HELP = 'Type a number like 80, a fraction like 2/5, or a ratio like 3:1.';

const SUPERSCRIPT: Record<string, string> = {
  '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-',
};

/** Normalise unicode and noise so the regexes can do their job. `list` keeps commas (pairs and sets). */
function normalise(raw: string, list = false): string {
  let s = raw.trim().toLowerCase();
  s = s.replace(/^\$\s*(?=[\d.])/, '').replace(/^-\s*\$\s*(?=[\d.])/, '-'); // "$4.50" → "4.50"
  s = s.replace(/[−–—]/g, '-');      // minus / dashes → hyphen-minus
  s = s.replace(/[⁄∕÷]/g, '/');           // fraction slash, division slash, ÷ → /
  s = s.replace(/[∶：]/g, ':');            // ratio colon variants
  s = s.replace(/ /g, ' ');
  // "1½" → "1 1/2", lone "½" → "1/2"
  s = s.replace(/(\d)\s*([½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞])/g, (_m, d: string, v: string) => `${d} ${VULGAR[v]}`);
  s = s.replace(/[½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞]/g, (v) => VULGAR[v]);
  // 10³ → 10^3, 10⁻⁴ → 10^-4
  s = s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+/g, (sup) => `^${[...sup].map((c) => SUPERSCRIPT[c]).join('')}`);
  s = s.replace(/square\s*root\s*(?:of\s*)?/g, '√').replace(/sqrt\s*/g, '√');
  s = s.replace(/(?<![a-z])pi(?![a-z])/g, 'π');
  s = list ? s.replace(/^(?:answer\s*[:=]?|=|≈|~)\s*/, '') : s.replace(/^(?:answer\s*[:=]?|[a-z]\s*=|=|≈|~)\s*/, '');  // "x = 4", "= 4", "≈ 4"
  if (!list) s = s.replace(/(\d)\s*,\s*(?=\d{3}(?:\D|$))/g, '$1');  // 1,200 → 1200
  // Strip one trailing unit word, but never strip everything.
  const stripped = s.replace(TRAILING_UNITS, '');
  if (stripped.trim() !== '') s = stripped;
  return s.replace(/\s+/g, ' ').trim();
}

const isInt = (x: number) => Number.isFinite(x) && Math.abs(x - Math.round(x)) < 1e-12;

/** Parse what the learner typed. Never throws. Pass the answer kind for pairs, sets and choices
 *  (a choice's raw text is the index of the button pressed). */
export function parseAnswer(raw: string, kind?: AnswerSpec['kind']): ParsedAnswer {
  const base: ParsedAnswer = { ok: false, raw };
  if (raw.trim() === '') return { ...base, error: kind === 'choice' ? 'Pick one first.' : 'Type your answer first.' };
  if (kind === 'choice') {
    const i = Number(raw.trim());
    return Number.isInteger(i) && i >= 0 && i < 26 ? { ok: true, raw, form: 'choice', choice: i, value: i } : { ...base, error: 'Pick one first.' };
  }
  if (kind === 'pair' || kind === 'set') return parseList(raw, kind);
  return parseScalar(raw, normalise(raw));
}

function parseScalar(raw: string, s: string): ParsedAnswer {
  const base: ParsedAnswer = { ok: false, raw };

  let m = RE_MIXED.exec(s);
  if (m) {
    const sign = m[1] === '-' ? -1 : 1;
    const whole = Number(m[2]);
    const n = Number(m[3]);
    const d = Number(m[4]);
    if (d === 0) return { ...base, error: "The bottom of a fraction can't be 0." };
    const num = sign * (whole * d + n);
    return { ok: true, raw, form: 'mixed', num, den: d, value: num / d };
  }

  m = RE_FRACTION.exec(s);
  if (m) {
    const n = Number(m[1]);
    const d = Number(m[2]);
    if (d === 0) return { ...base, error: "The bottom of a fraction can't be 0." };
    const out: ParsedAnswer = { ok: true, raw, form: 'fraction', value: n / d };
    if (isInt(n) && isInt(d)) {
      // Keep the sign on the numerator.
      out.num = d < 0 ? -n : n;
      out.den = Math.abs(d);
    }
    return out;
  }

  m = RE_RATIO.exec(s);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (b === 0) return { ...base, error: "The second number in a ratio can't be 0." };
    return { ok: true, raw, form: 'ratio', a, b, value: a / b };
  }

  m = RE_SCI.exec(s) ?? RE_E.exec(s);
  if (m) {
    const mantissa = m[1] === undefined ? 1 : Number(m[1]);
    const exponent = Number(m[2]);
    const v = mantissa * 10 ** exponent;
    if (Number.isFinite(v) && Math.abs(exponent) <= 300) return { ok: true, raw, form: 'sci', value: v, mantissa, exponent };
  }

  m = RE_ROOT.exec(s);
  if (m) {
    const k = m[1] === undefined ? 1 : m[1] === '-' ? -1 : Number(m[1]);
    const r = Number(m[2]);
    const d = m[3] === undefined ? 1 : Number(m[3]);
    if (r < 0) return { ...base, error: "A square root needs a number that isn't negative." };
    if (d === 0) return { ...base, error: "The bottom of a fraction can't be 0." };
    return { ok: true, raw, form: 'root', value: (k * Math.sqrt(r)) / d };
  }

  m = RE_PI.exec(s);
  if (m) {
    const k = m[1] === undefined ? 1 : m[1] === '-' ? -1 : Number(m[1]);
    const d = m[2] === undefined ? 1 : Number(m[2]);
    if (d === 0) return { ...base, error: "The bottom of a fraction can't be 0." };
    return { ok: true, raw, form: 'pi', value: (k * Math.PI) / d };
  }

  if (RE_NUMBER.test(s)) {
    const v = Number(s);
    if (!Number.isFinite(v)) return { ...base, error: HELP };
    return { ok: true, raw, form: isInt(v) && !s.includes('.') ? 'integer' : 'decimal', value: v };
  }

  return { ...base, error: HELP };
}

const PAIR_HELP = 'Type both numbers in order, like (2, 5).';
const SET_HELP = 'Type each answer with a comma between, like -3, 4.';

/** "(2, 5)", "2, 5", "x = 2, y = 5" (pair) · "-3, 4", "x = -3 or x = 4" (set). */
function parseList(raw: string, kind: 'pair' | 'set'): ParsedAnswer {
  const base: ParsedAnswer = { ok: false, raw };
  const s = normalise(raw, true).replace(/^\(\s*/, '').replace(/\s*\)$/, '');
  const named: Record<string, number> = {};
  const pieces = s.split(/\s*(?:,|;|\band\b|\bor\b|&)\s*/).filter((x) => x !== '');
  const values: number[] = [];
  for (const piece of pieces) {
    const nm = /^([a-z])\s*=\s*(.+)$/.exec(piece);
    const text = nm ? nm[2] : piece;
    const p = parseScalar(text, normalise(text));
    if (!p.ok || p.value === undefined || p.form === 'ratio') return { ...base, error: kind === 'pair' ? PAIR_HELP : SET_HELP };
    if (nm) named[nm[1]] = p.value;
    values.push(p.value);
  }
  if (kind === 'pair') {
    // "y = 5, x = 2" means (2, 5).
    if (named.x !== undefined && named.y !== undefined && Object.keys(named).length === 2) {
      return { ok: true, raw, form: 'pair', values: [named.x, named.y], value: named.x };
    }
    if (values.length !== 2) return { ...base, error: values.length < 2 ? 'Type both numbers, like (2, 5).' : PAIR_HELP };
    return { ok: true, raw, form: 'pair', values, value: values[0] };
  }
  if (values.length === 0) return { ...base, error: SET_HELP };
  return { ok: true, raw, form: 'list', values, value: values[0] };
}

/* ──────────────────────────────────────────────────────────────────────────
 * Number helpers (also used by problem generators)
 * ────────────────────────────────────────────────────────────────────────── */

export function gcd(a: number, b: number): number {
  a = Math.abs(Math.round(a));
  b = Math.abs(Math.round(b));
  while (b) [a, b] = [b, a % b];
  return a || 1;
}

/** Lowest terms, sign on the numerator, denominator > 0. */
export function simplify(num: number, den: number): [number, number] {
  if (den < 0) { num = -num; den = -den; }
  const g = gcd(num, den);
  return [num / g, den / g];
}

export function isLowestTerms(num: number, den: number): boolean {
  return gcd(num, den) === 1;
}

export function defaultTolerance(value: number): number {
  return 1e-9 * Math.max(1, Math.abs(value));
}

export function approxEqual(x: number, y: number, tol = defaultTolerance(y)): boolean {
  return Math.abs(x - y) <= tol;
}

/** True when the parsed answer has exactly the same VALUE as the spec (form ignored). */
export function sameValue(p: ParsedAnswer, spec: AnswerSpec): boolean {
  if (!p.ok || p.value === undefined) return false;
  // Exact integer comparison whenever both sides are integer fractions/ratios.
  if (p.num !== undefined && p.den !== undefined) {
    if (spec.num !== undefined && spec.den !== undefined) return p.num * spec.den === p.den * spec.num;
    if (spec.a !== undefined && spec.b !== undefined) return p.num * spec.b === p.den * spec.a;
  }
  if (p.a !== undefined && p.b !== undefined && isInt(p.a) && isInt(p.b)) {
    if (spec.a !== undefined && spec.b !== undefined) return p.a * spec.b === p.b * spec.a;
    if (spec.num !== undefined && spec.den !== undefined) return p.a * spec.den === p.b * spec.num;
  }
  return approxEqual(p.value, spec.value, spec.tolerance ?? defaultTolerance(spec.value));
}

/** The parsed answer's value as a fraction pair if it has one (fraction, mixed, or integer ratio). */
export function asPair(p: ParsedAnswer): [number, number] | null {
  if (p.num !== undefined && p.den !== undefined) return [p.num, p.den];
  if (p.a !== undefined && p.b !== undefined && isInt(p.a) && isInt(p.b)) return [p.a, p.b];
  if (p.form === 'integer' && p.value !== undefined) return [p.value, 1];
  return null;
}

/** True if the parsed value equals `target` (a number) within tolerance. */
export function valueIs(p: ParsedAnswer, target: number, tol = defaultTolerance(target)): boolean {
  return p.ok && p.value !== undefined && approxEqual(p.value, target, tol);
}

/* ──────────────────────────────────────────────────────────────────────────
 * Generic checker
 * ────────────────────────────────────────────────────────────────────────── */

/**
 * The generic verdict for a final answer. Problem templates call this AFTER
 * their own misconception checks found nothing. Rules:
 *  • number:   same value (within tolerance) → correct. A fraction or ratio with the same value is correct too.
 *  • fraction: same value as a fraction or exact decimal → correct, unless requireSimplest and the
 *              typed fraction isn't in lowest terms → almost (not-simplified). A rounded decimal
 *              that is close → almost (asks for a fraction). A ratio with the same value → almost.
 *  • ratio:    a:b equivalent → correct, unless requireSimplest and not lowest terms → almost
 *              (not-simplified). Reversed → wrong (ratio-order). A single number or fraction with
 *              the same value → almost (asks for the a:b form).
 *  • anything else → wrong (tag 'unknown').
 */
export function checkAnswer(p: ParsedAnswer, spec: AnswerSpec): Diagnosis {
  if (!p.ok || p.value === undefined) {
    return { correct: false, feedback: p.error ?? HELP };
  }
  if (spec.kind === 'choice') {
    return p.choice === spec.value ? { correct: true, feedback: 'Correct.' } : wrong();
  }
  if (spec.kind === 'pair') return checkPair(p, spec);
  if (spec.kind === 'set') return checkSet(p, spec);

  const same = sameValue(p, spec);

  if (spec.kind === 'number') {
    if (same) {
      if (spec.requireSci && !isSciForm(p)) {
        return {
          correct: false,
          almost: true,
          tag: 'sci-form',
          feedback: 'Right value. Now write it in scientific notation: a number from 1 up to (not including) 10, times a power of ten, like 4.2 × 10^5.',
        };
      }
      return { correct: true, feedback: 'Correct.' };
    }
    return wrong();
  }

  if (spec.kind === 'fraction') {
    if (same) {
      if (p.form === 'ratio') {
        return { correct: false, almost: true, feedback: `Right amount. Write it as a fraction with a slash, ${example(spec, 'like 1/3')}.` };
      }
      // "Lowest terms" is the skill being practised: an exact decimal skips it.
      if (spec.requireSimplest && p.form === 'decimal') {
        return { correct: false, almost: true, feedback: 'Right amount. Now write it as a fraction in lowest terms, with a slash.' };
      }
      const pair = asPair(p);
      if (spec.requireSimplest && pair && !isLowestTerms(pair[0], pair[1])) {
        return {
          correct: false,
          almost: true,
          tag: 'not-simplified',
          feedback: 'Right amount, but it can be simpler. Divide the top and the bottom by the same number until nothing else divides both.',
        };
      }
      return { correct: true, feedback: 'Correct.' };
    }
    // A rounded decimal of a fraction, like 0.33 for 1/3.
    if ((p.form === 'decimal' || p.form === 'integer') && Math.abs(p.value - spec.value) <= 0.006 * Math.max(1, Math.abs(spec.value))) {
      return { correct: false, almost: true, feedback: `Close. That decimal is rounded. Type it as a fraction so it is exact, ${example(spec, 'like 1/3')}.` };
    }
    return wrong();
  }

  // ratio
  if (same) {
    if (p.form !== 'ratio') {
      return { correct: false, almost: true, feedback: `Right size. Write it as a ratio with a colon, ${example(spec, 'like 3:1')}.` };
    }
    if (spec.requireSimplest && p.a !== undefined && p.b !== undefined && (!isInt(p.a) || !isInt(p.b) || !isLowestTerms(p.a, p.b))) {
      return {
        correct: false,
        almost: true,
        tag: 'not-simplified',
        feedback: 'Right ratio, but it can be simpler. Divide both numbers by the same number until nothing else divides both.',
      };
    }
    return { correct: true, feedback: 'Correct.' };
  }
  if (p.form === 'ratio' && p.a !== undefined && p.b !== undefined && spec.a !== undefined && spec.b !== undefined) {
    if (p.b !== 0 && approxEqual(p.b / p.a, spec.value)) {
      return {
        correct: false,
        tag: 'ratio-order',
        feedback: 'Those are the right numbers in the wrong order. The order matters: say it in words first, then write the numbers in that order.',
      };
    }
  }
  return wrong();
}

/** Written as m × 10^n with 1 ≤ |m| < 10. */
export function isSciForm(p: ParsedAnswer): boolean {
  if (p.form !== 'sci' || p.mantissa === undefined) return false;
  const a = Math.abs(p.mantissa);
  return a >= 1 && a < 10;
}

const tolFor = (spec: AnswerSpec, v: number): number => spec.tolerance ?? defaultTolerance(v);

function checkPair(p: ParsedAnswer, spec: AnswerSpec): Diagnosis {
  const v = p.values;
  if (!v || v.length !== 2 || spec.x === undefined || spec.y === undefined) return { correct: false, feedback: p.error ?? PAIR_HELP };
  if (approxEqual(v[0], spec.x, tolFor(spec, spec.x)) && approxEqual(v[1], spec.y, tolFor(spec, spec.y))) return { correct: true, feedback: 'Correct.' };
  if (spec.x !== spec.y && approxEqual(v[0], spec.y, tolFor(spec, spec.y)) && approxEqual(v[1], spec.x, tolFor(spec, spec.x))) {
    return { correct: false, tag: 'swapped-xy', feedback: 'Right numbers, wrong order. An ordered pair is always (x, y): across first, then up.' };
  }
  if (approxEqual(v[0], spec.x, tolFor(spec, spec.x)) || approxEqual(v[1], spec.y, tolFor(spec, spec.y))) {
    return { correct: false, tag: 'partial-solution', feedback: 'One of the two numbers is right. Check the other one by putting both back into the equations.' };
  }
  return wrong();
}

function checkSet(p: ParsedAnswer, spec: AnswerSpec): Diagnosis {
  const want = uniqueNums(spec.values ?? [spec.value], spec);
  const got = uniqueNums(p.values ?? (p.value !== undefined ? [p.value] : []), spec);
  if (!got.length) return { correct: false, feedback: p.error ?? SET_HELP };
  const has = (list: number[], x: number) => list.some((y) => approxEqual(x, y, tolFor(spec, y)));
  const hits = got.filter((x) => has(want, x)).length;
  if (hits === want.length && got.length === want.length) return { correct: true, feedback: 'Correct.' };
  if (hits === got.length && got.length < want.length) {
    return {
      correct: false,
      tag: 'partial-solution',
      feedback: want.length === 2 ? "That's one of them. There's a second answer: look for it too." : `That's ${got.length} of the ${want.length}. Look for the rest.`,
    };
  }
  return wrong();
}

function uniqueNums(xs: number[], spec: AnswerSpec): number[] {
  const out: number[] = [];
  for (const x of xs) if (Number.isFinite(x) && !out.some((y) => approxEqual(x, y, tolFor(spec, y)))) out.push(x);
  return out;
}

/** The problem's own input example ("like 2/5"), so a nudge never shows a fixed example that could be the answer. */
function example(spec: AnswerSpec, fallback: string): string {
  const ph = spec.placeholder?.replace(/\s+or a decimal$/, '').trim();
  return ph && /^like\s/.test(ph) ? ph : fallback;
}

function wrong(): Diagnosis {
  return { correct: false, tag: 'unknown', feedback: 'Not quite. Check each step again, or open a hint.' };
}

/* ──────────────────────────────────────────────────────────────────────────
 * Formatting helpers for TML (generators and lessons)
 * ────────────────────────────────────────────────────────────────────────── */

/** "1200" → "1,200" for prose. */
export function fmt(n: number): string {
  if (isInt(n)) return Math.round(n).toLocaleString('en-US');
  return Number(n.toFixed(2)).toLocaleString('en-US', { maximumFractionDigits: 2 });
}

/** LaTeX number: "1200" → "1{,}200" (keeps the comma from adding space in math). */
export function texNum(n: number): string {
  return fmt(n).replace(/,/g, '{,}');
}

/** LaTeX fraction (no dollar signs): \frac{12}{36} */
export function texFrac(num: number, den: number): string {
  return `\\frac{${texNum(num)}}{${texNum(den)}}`;
}

/** TML inline fraction: "$\frac{12}{36}$" */
export function frac(num: number, den: number): string {
  return `$${texFrac(num, den)}$`;
}

/** A number to `digits` significant figures for prose: 0.004512 → "0.00451", 123456 → "123,000". */
export function fmtSig(n: number, digits = 3): string {
  if (n === 0 || !Number.isFinite(n)) return fmt(n);
  const v = Number(n.toPrecision(digits));
  if (Math.abs(v) >= 0.01) return Math.abs(v) >= 1000 ? fmt(Math.round(v)) : String(v);
  return String(v);
}

/** Scientific notation as TeX: (4.5, 3) → "4.5 \times 10^{3}". */
export function sciTex(mantissa: number, exponent: number): string {
  return `${String(Number(mantissa.toPrecision(6)))} \times 10^{${exponent}}`;
}

/** Split a number into scientific notation: 45000 → [4.5, 4]. */
export function toSci(n: number): [number, number] {
  if (n === 0) return [0, 0];
  let e = Math.floor(Math.log10(Math.abs(n)));
  let m = n / 10 ** e;
  if (Math.abs(m) >= 10 - 1e-9) { m /= 10; e += 1; }
  return [Number(m.toPrecision(12)), e];
}

/** Plain-text ratio for prose: "3:1". */
export function ratioText(a: number, b: number): string {
  return `${fmt(a)}:${fmt(b)}`;
}
