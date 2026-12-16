/* Keyboard guards for the session (docs/SPEC.md §10).
 *   Enter check · H next hint · Space continue · Esc closes the session's own panel ·
 *   1 / 2 "sure" / "guessed" on the confidence tap.
 * Nothing fires while an app-level overlay is open (body[data-overlay]); H and
 * Space never fire while typing in a field; Enter and Space never fire on a
 * control that handles them natively (buttons, links). */

export type SessionKey = 'enter' | 'space' | 'hint' | 'escape' | 'sure' | 'guess';

const NON_TEXT_INPUTS = new Set(['button', 'checkbox', 'radio', 'range', 'submit', 'reset', 'color', 'file', 'image']);

/** True when focus is in something the learner types into. */
export function isTypingTarget(t: EventTarget | null): boolean {
  if (!(t instanceof Element)) return false;
  if (t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement) return true;
  if (t instanceof HTMLInputElement) return !NON_TEXT_INPUTS.has(t.type);
  if ((t as HTMLElement).isContentEditable) return true;
  return t.closest('[contenteditable=""], [contenteditable="true"]') !== null;
}

/** True when the target already does something with Enter/Space (button, link, toggle). */
export function isActivatable(t: EventTarget | null): boolean {
  if (!(t instanceof Element)) return false;
  return (
    t.closest('button, a[href], summary, input, select, textarea, [role="button"], [role="link"], [role="switch"], [role="checkbox"], [role="tab"]') !==
    null
  );
}

/** An app-level overlay (command bar) is open: the session ignores every key. */
export function overlayOpen(): boolean {
  return typeof document !== 'undefined' && !!document.body && !!document.body.dataset.overlay;
}

/** Classify a keydown for the session, or null when the session must ignore it. */
export function sessionKey(ev: KeyboardEvent): SessionKey | null {
  if (overlayOpen()) return null;
  if (ev.defaultPrevented || ev.isComposing) return null;
  if (ev.metaKey || ev.ctrlKey || ev.altKey) return null;
  if (ev.key === 'Escape' || ev.key === 'Esc') return 'escape';
  const t = ev.target;
  // Enter in the answer field is handled by the field itself; H and Space are text there.
  if (isTypingTarget(t)) return null;
  if (ev.key === 'h' || ev.key === 'H') return ev.repeat ? null : 'hint';
  if (ev.repeat) return null;
  // The confidence tap focuses its own "Sure" button: 1 and 2 still answer it from there.
  if (ev.key === '1') return 'sure';
  if (ev.key === '2') return 'guess';
  if (isActivatable(t)) return null;
  if (ev.key === 'Enter') return 'enter';
  if (ev.key === ' ' || ev.key === 'Spacebar') return 'space';
  return null;
}
