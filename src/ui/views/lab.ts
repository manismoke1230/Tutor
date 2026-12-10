/* #lab — the gear lab: an interactive gear pair to predict, then drag.
 * Laptop: the title and the rule sit in a narrow column beside the figure.
 * Phone: one column. The rule stays out of sight until a prediction is made,
 * so it never gives the answer away. */
import type { AppContext, FigureSpec } from '../../types';
import { h } from '../dom';
import * as motion from '../motion';
import { mountFigure, type FigureHandle } from '../../viz';
import { renderTex } from '../math';
import { arrive, titleBlock, viewBar } from './chrome';

const SPEC: FigureSpec = { kind: 'gear-lab', driverTeeth: 12, drivenTeeth: 36, driverRpm: 300, minTeeth: 8, maxTeeth: 60 };

const FORMULA = '\\displaystyle \\text{wheel} = \\text{motor} \\times \\frac{\\text{driver}}{\\text{driven}}';

export function mount(ctx: AppContext, container: HTMLElement, _params: Record<string, string>): () => void {
  const title = titleBlock('Lab · Fig. 1', 'Gear lab', 'Predict first, then drag. A 12-tooth motor gear drives a 36-tooth wheel at 300 RPM.');
  const stage = h('div', { class: 'lab-stage' });
  const note = h(
    'aside',
    { class: 'block-note lab-note', hidden: true },
    h('span', { class: 'label block-note-label' }, 'The rule'),
    h('p', null, "Gear ratio = driven teeth : driver teeth. The wheel turns at the motor's speed times driver over driven:"),
    h('p', { class: 'lab-formula' }, renderTex(FORMULA, false)),
    h('p', null, 'Its push changes by the same ratio, the other way round.'),
  );
  const side = h('div', { class: 'lab-side' }, title, note);
  const root = h('div', { class: 'lab screen' }, h('div', { class: 'lab-inner' }, viewBar(ctx), h('div', { class: 'lab-grid' }, side, stage)));
  container.append(root);

  let shown = false;
  const showRule = (animate: boolean) => {
    if (shown) return;
    shown = true;
    note.hidden = false;
    if (animate) void motion.rise(note, { distance: 10, duration: 640 });
  };

  let fig: FigureHandle | null = null;
  try {
    fig = mountFigure(stage, SPEC, { size: 'hero', reducedMotion: ctx.reducedMotion() });
  } catch (err) {
    console.warn('[torque] gear lab could not mount:', err);
    stage.append(h('p', { class: 'app-empty-text' }, 'The gear lab is warming up. Try again in a moment.'));
    showRule(false);
  }

  // The figure's prediction is a pair of buttons; the first press reveals the rule.
  const onStageClick = (e: Event) => {
    const t = e.target;
    if (t instanceof Element && t.closest('button')) showRule(true);
  };
  stage.addEventListener('click', onStageClick);

  arrive([title, stage]);

  return () => {
    stage.removeEventListener('click', onStageClick);
    try {
      fig?.destroy();
    } catch {
      /* ignore */
    }
    root.remove();
  };
}
