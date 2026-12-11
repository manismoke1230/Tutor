/* The on-screen calculator (a simple four-function + √ + x² + π calculator in the HUD style).
 * Contract: openCalculator() shows it beside `anchor` (or as a sheet on phones) and returns a
 * close function. It never fills in an answer; the learner copies the number by hand.
 * (Stub: being built.) */

export interface CalculatorOptions {
  /** Shown in the title bar, e.g. "Calculator". */
  title?: string;
  onClose?: () => void;
}

export function openCalculator(_anchor: HTMLElement, opts: CalculatorOptions = {}): () => void {
  return () => opts.onClose?.();
}
