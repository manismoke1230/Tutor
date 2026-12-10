/* The answer field: one big input with the unit after it, plus "/" and ":"
 * touch chips (the iPhone decimal pad has neither). Enter submits. */
import type { AnswerSpec } from '../../types';
import { h } from '../dom';
import { reveal } from './util';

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
        'data-ss': `chip-${text === '/' ? 'slash' : 'colon'}`,
        on: {
          // Keep focus (and the phone keyboard) in the input.
          pointerdown: (ev) => ev.preventDefault(),
          mousedown: (ev) => ev.preventDefault(),
          click: () => {
            if (!input.readOnly) insertAtCaret(input, text);
          },
        },
      },
      text,
    );
    return b;
  };

  const field = h('div', { class: 'field ss-field' }, srLabel, input, unit);
  const chips = h('div', { class: 'ss-chips' }, chip('/', 'Type a fraction slash'), chip(':', 'Type a ratio colon'));
  const el = h('div', { class: 'ss-answer' }, h('div', { class: 'ss-answer-row' }, field, chips), error);

  const setSpec = (spec: AnswerSpec, label?: string) => {
    input.placeholder = spec.placeholder ?? (spec.kind === 'fraction' ? 'like 3/4' : spec.kind === 'ratio' ? 'like 3:1' : 'your answer');
    unit.textContent = spec.unit ?? '';
    unit.hidden = !spec.unit;
    srLabel.textContent = label ?? opts.label ?? (spec.unit ? `Your answer, in ${spec.unit}` : 'Your answer');
  };
  setSpec(opts.spec);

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
    value: () => input.value,
    set: (value: string) => {
      input.value = value;
    },
    focus: (o = {}) => {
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
    setLocked: (locked: boolean) => {
      input.readOnly = locked;
      el.classList.toggle('is-locked', locked);
      input.tabIndex = locked ? -1 : 0;
    },
    showError,
    destroy: () => {
      if (focusTimer !== undefined) clearTimeout(focusTimer);
    },
  };
}
