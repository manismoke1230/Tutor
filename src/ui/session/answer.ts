/* The answer field: one big input with the unit after it, plus touch keys the
 * iPhone decimal pad lacks ("/", ":", "−", ","…). Enter submits.
 * Choice answers show one button per option instead: a tap (or the number key)
 * submits that option's index as the raw answer. */
import type { AnswerSpec } from '../../types';
import { h } from '../dom';
import { tml } from '../math';
import { reveal } from './util';

/** The touch keys for a spec (see AnswerSpec.keys). */
export function keysFor(spec: AnswerSpec): string[] {
  if (spec.keys) return spec.keys;
  switch (spec.kind) {
    case 'ratio':
      return [':'];
    case 'pair':
      return ['(', ',', ')', '−'];
    case 'set':
      return [',', '−'];
    case 'choice':
      return [];
    case 'number':
      return spec.requireSci ? ['×10^', '−'] : ['/', '−'];
    default:
      return ['/', '−'];
  }
}

const KEY_LABELS: Record<string, string> = {
  '/': 'Type a fraction slash',
  ':': 'Type a ratio colon',
  '−': 'Type a minus sign',
  ',': 'Type a comma',
  '(': 'Type an opening bracket',
  ')': 'Type a closing bracket',
  '√': 'Type a square root sign',
  'π': 'Type pi',
  '×10^': 'Type times ten to the power',
  '^': 'Type a power sign',
  '.': 'Type a decimal point',
};

const keySlug = (text: string): string =>
  ({ '/': 'slash', ':': 'colon', '−': 'minus', ',': 'comma', '(': 'open', ')': 'close', '√': 'root', 'π': 'pi', '×10^': 'sci', '^': 'power', '.': 'point' })[text] ?? 'key';

export interface AnswerFieldOptions {
  spec: AnswerSpec;
  onSubmit(raw: string): void;
  /** Fires on every edit (used to dim stale feedback). */
  onEdit?(): void;
  /** Accessible label for the input. */
  label?: string;
}

export interface AnswerField {
  el: HTMLElement;
  input: HTMLInputElement;
  setSpec(spec: AnswerSpec, label?: string): void;
  value(): string;
  set(value: string): void;
  focus(opts?: { select?: boolean }): void;
  blur(): void;
  setLocked(locked: boolean): void;
  showError(message: string | null): void;
  destroy(): void;
}

/** Choice answers: number keys 1–9 pick an option while the field is mounted and unlocked.
 *  Never while focus is in a text field or an app overlay is open. */
function choiceKeyHandler(pick: (i: number) => void, count: () => number, locked: () => boolean) {
  return (ev: KeyboardEvent) => {
    if (ev.defaultPrevented || ev.metaKey || ev.ctrlKey || ev.altKey || locked()) return;
    if (typeof document !== 'undefined' && document.body?.dataset.overlay === 'open') return;
    const t = ev.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    const n = Number(ev.key);
    if (!Number.isInteger(n) || n < 1 || n > count()) return;
    ev.preventDefault();
    pick(n - 1);
  };
}

/** Insert text at the caret (replacing any selection) and keep focus in the input. */
export function insertAtCaret(input: HTMLInputElement, text: string): void {
  const len = input.value.length;
  const start = input.selectionStart ?? len;
  const end = input.selectionEnd ?? len;
  try {
    input.setRangeText(text, start, end, 'end');
  } catch {
    input.value = input.value.slice(0, start) + text + input.value.slice(end);
  }
  input.dispatchEvent(new Event('input', { bubbles: true }));
  try {
    input.focus({ preventScroll: true });
  } catch {
    input.focus();
  }
}

let fieldSeq = 0;

function coarsePointer(): boolean {
  try {
    return typeof matchMedia === 'function' && matchMedia('(hover: none) and (pointer: coarse)').matches;
  } catch {
    return false;
  }
}

/** True when the element sits fully inside what is actually visible (above the keyboard). */
function inVisualViewport(el: Element): boolean {
  const vv = typeof window !== 'undefined' ? window.visualViewport : null;
  const r = el.getBoundingClientRect();
  const top = vv ? vv.offsetTop : 0;
  const height = vv ? vv.height : window.innerHeight;
  return r.top >= top && r.bottom <= top + height;
}

export function createAnswerField(opts: AnswerFieldOptions): AnswerField {
  const id = `ss-answer-${++fieldSeq}`;
  const errorId = `${id}-error`;
  const input = h('input', {
    id,
    class: 'ss-input',
    type: 'text',
    inputmode: 'decimal',
    autocomplete: 'off',
    autocorrect: 'off',
    autocapitalize: 'off',
    spellcheck: 'false',
    enterkeyhint: 'done',
    'aria-describedby': errorId,
    'data-ss': 'input',
  });
  const srLabel = h('label', { class: 'sr-only', for: id });
  const unit = h('span', { class: 'unit ss-unit', 'aria-hidden': 'true' });
  const error = h('p', { class: 'ss-error', id: errorId, role: 'status', 'aria-live': 'polite' });

  const chip = (text: string, label: string) => {
    const b = h(
      'button',
      {
        type: 'button',
        class: 'ss-chip',
        tabindex: '-1',
        'aria-label': label,
        'data-ss': `chip-${keySlug(text)}`,
        on: {
          // Keep focus (and the phone keyboard) in the input.
          pointerdown: (ev) => ev.preventDefault(),
          mousedown: (ev) => ev.preventDefault(),
          click: () => {
            if (!input.readOnly) insertAtCaret(input, text === '×10^' ? ' × 10^' : text);
          },
        },
      },
      text,
    );
    return b;
  };

  const field = h('div', { class: 'field ss-field' }, srLabel, input, unit);
  const chips = h('div', { class: 'ss-chips' });
  const row = h('div', { class: 'ss-answer-row' }, field, chips);
  const choiceList = h('div', { class: 'ss-choices', role: 'group', 'data-ss': 'choices', hidden: true });
  const el = h('div', { class: 'ss-answer' }, row, choiceList, error);

  let current: AnswerSpec = opts.spec;
  let locked = false;
  let picked: number | null = null;
  let choiceButtons: HTMLButtonElement[] = [];

  const markPicked = () => {
    choiceButtons.forEach((b, i) => {
      b.setAttribute('aria-pressed', picked === i ? 'true' : 'false');
      b.classList.toggle('is-picked', picked === i);
    });
  };
  const pick = (i: number) => {
    if (locked || current.kind !== 'choice' || i < 0 || i >= choiceButtons.length) return;
    picked = i;
    markPicked();
    if (error.textContent) showError(null);
    opts.onEdit?.();
    opts.onSubmit(String(i));
  };

  const setSpec = (spec: AnswerSpec, label?: string) => {
    current = spec;
    const isChoice = spec.kind === 'choice';
    row.hidden = isChoice;
    choiceList.hidden = !isChoice;
    picked = null;
    choiceList.replaceChildren();
    choiceButtons = [];
    if (isChoice) {
      choiceList.setAttribute('aria-label', label ?? opts.label ?? 'Pick one');
      (spec.choices ?? []).forEach((text, i) => {
        const b = h(
          'button',
          { type: 'button', class: 'ss-choice', 'aria-pressed': 'false', 'data-ss': `choice-${i}`, on: { click: () => pick(i) } },
          h('span', { class: 'ss-choice-key', 'aria-hidden': 'true' }, String(i + 1)),
          tml(text, 'span', 'ss-choice-text'),
        ) as HTMLButtonElement;
        choiceButtons.push(b);
        choiceList.append(b);
      });
    }
    chips.replaceChildren(...keysFor(spec).map((k) => chip(k, KEY_LABELS[k] ?? `Type ${k}`)));
    input.inputMode = spec.kind === 'pair' || spec.kind === 'set' ? 'text' : 'decimal';
    input.placeholder =
      spec.placeholder ??
      (spec.kind === 'fraction' ? 'like 3/4' : spec.kind === 'ratio' ? 'like 3:1' : spec.kind === 'pair' ? 'like (1, 2)' : spec.kind === 'set' ? 'like -1, 2' : 'your answer');
    unit.textContent = spec.unit ?? '';
    unit.hidden = !spec.unit;
    srLabel.textContent = label ?? opts.label ?? (spec.unit ? `Your answer (${spec.unit})` : 'Your answer');
  };
  setSpec(opts.spec);

  const onKey = choiceKeyHandler(pick, () => choiceButtons.length, () => locked || current.kind !== 'choice');
  if (typeof document !== 'undefined') document.addEventListener('keydown', onKey);

  const showError = (message: string | null) => {
    error.textContent = message ?? '';
    el.classList.toggle('has-error', !!message);
    input.setAttribute('aria-invalid', message ? 'true' : 'false');
  };

  input.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter' || ev.isComposing) return;
    // Prevent the default so no keypress lands on a button that takes focus next.
    ev.preventDefault();
    if (ev.repeat || input.readOnly) return;
    opts.onSubmit(input.value);
  });
  input.addEventListener('input', () => {
    if (error.textContent) showError(null);
    opts.onEdit?.();
  });

  // Phones: once the keyboard has opened, make sure the field is still in sight.
  // Desktop never scrolls on focus; the reader stays at the prompt.
  let focusTimer: ReturnType<typeof setTimeout> | undefined;
  input.addEventListener('focus', () => {
    if (!coarsePointer()) return;
    if (focusTimer !== undefined) clearTimeout(focusTimer);
    focusTimer = setTimeout(() => {
      if (!inVisualViewport(el)) reveal(el, 'nearest');
    }, 360);
  });

  return {
    el,
    input,
    setSpec,
    value: () => (current.kind === 'choice' ? (picked === null ? '' : String(picked)) : input.value),
    set: (value: string) => {
      if (current.kind === 'choice') {
        const i = Number(value);
        picked = value !== '' && Number.isInteger(i) ? i : null;
        markPicked();
        return;
      }
      input.value = value;
    },
    focus: (o = {}) => {
      if (current.kind === 'choice') {
        const target = choiceButtons[picked ?? 0];
        try {
          target?.focus({ preventScroll: true });
        } catch {
          target?.focus();
        }
        return;
      }
      try {
        input.focus({ preventScroll: true });
      } catch {
        input.focus();
      }
      if (o.select) {
        try {
          input.select();
        } catch {
          /* ignore */
        }
      }
    },
    blur: () => input.blur(),
    setLocked: (on: boolean) => {
      locked = on;
      input.readOnly = on;
      el.classList.toggle('is-locked', on);
      input.tabIndex = on ? -1 : 0;
      for (const b of choiceButtons) b.disabled = on;
    },
    showError,
    destroy: () => {
      if (focusTimer !== undefined) clearTimeout(focusTimer);
      if (typeof document !== 'undefined') document.removeEventListener('keydown', onKey);
    },
  };
}
