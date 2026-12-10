import temml from 'temml';
import 'temml/dist/Temml-Local.css';
import type { TML } from '../types';

/* Renders TML (see src/types.ts) into DOM nodes:
 *   $...$     → inline MathML via temml
 *   **...**   → <strong>
 * Everything else is inserted as plain text, never parsed as HTML. */

/** Render LaTeX to a MathML element inside a span. Bad TeX shows as plain text, never throws. */
export function renderTex(tex: string, display = false): HTMLElement {
  const span = document.createElement('span');
  span.className = display ? 'math math-display' : 'math';
  try {
    temml.render(tex, span, { displayMode: display, throwOnError: true });
  } catch {
    span.textContent = tex;
    span.classList.add('math-error');
  }
  return span;
}

/** Render a TML string into a fragment. */
export function renderTML(text: TML): DocumentFragment {
  const frag = document.createDocumentFragment();
  // Split on $...$ (an escaped \$ is a literal dollar sign).
  const parts = splitMath(text);
  for (const part of parts) {
    if (part.math) frag.appendChild(renderTex(part.value, false));
    else appendBold(frag, part.value.replace(/\\\$/g, '$'));
  }
  return frag;
}

/** Render TML into a new element of the given tag. */
export function tml(text: TML, tag: keyof HTMLElementTagNameMap = 'span', className?: string): HTMLElement {
  const el = document.createElement(tag);
  if (className) el.className = className;
  el.appendChild(renderTML(text));
  return el;
}

/** Plain text version of TML (for TTS, aria-labels, titles). Math becomes readable words. */
export function tmlToPlain(text: TML): string {
  return splitMath(text)
    .map((p) => (p.math ? texToWords(p.value) : p.value.replace(/\*\*/g, '').replace(/\\\$/g, '$')))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

interface Part { math: boolean; value: string }

export function splitMath(text: string): Part[] {
  const out: Part[] = [];
  let buf = '';
  let inMath = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\\' && text[i + 1] === '$') {
      buf += '\\$'; // literal dollar: valid TeX inside math, unescaped later in text
      i++;
      continue;
    }
    if (c === '$') {
      if (buf) out.push({ math: inMath, value: buf });
      buf = '';
      inMath = !inMath;
      continue;
    }
    buf += c;
  }
  // An unclosed "$" is shown as plain text, dollar sign included.
  if (inMath) out.push({ math: false, value: '$' + buf });
  else if (buf) out.push({ math: false, value: buf });
  return out;
}

function appendBold(frag: DocumentFragment, text: string) {
  const pieces = text.split('**');
  pieces.forEach((piece, i) => {
    if (!piece) return;
    if (i % 2 === 1) {
      const b = document.createElement('strong');
      b.textContent = piece;
      frag.appendChild(b);
    } else {
      frag.appendChild(document.createTextNode(piece));
    }
  });
}

/** Very small TeX → words, good enough for speech and labels. */
export function texToWords(tex: string): string {
  return tex
    .replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, ' $1 over $2 ')
    .replace(/\\times/g, ' times ')
    .replace(/\\div/g, ' divided by ')
    .replace(/\\cdot/g, ' times ')
    .replace(/\\approx/g, ' about ')
    .replace(/\\to/g, ' to ')
    .replace(/\\text\{([^{}]*)\}/g, ' $1 ')
    .replace(/\\sqrt\{([^{}]*)\}/g, ' square root of $1 ')
    .replace(/\^\{?2\}?/g, ' squared ')
    .replace(/\{,\}/g, ',')
    .replace(/[{}\\]/g, ' ')
    .replace(/=/g, ' equals ')
    .replace(/:/g, ' to ')
    .replace(/\s+/g, ' ')
    .trim();
}
