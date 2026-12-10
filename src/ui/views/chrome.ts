/* Shared chrome for the secondary screens (library, notebook, settings, lab):
 * a quiet bar with "Home" on the left and the command ring on the right, and
 * a catalogue-style title block. */
import type { AppContext } from '../../types';
import { h, isApple, isTouch } from '../dom';
import * as motion from '../motion';
import { chevronLeft, reticleIcon } from './icons';
import { shellOf } from './shell';

export function viewBar(ctx: AppContext): HTMLElement {
  const back = h(
    'button',
    { class: 'app-back', type: 'button', 'aria-label': 'Back to home', on: { click: () => ctx.navigate('home') } },
    chevronLeft(18),
    h('span', null, 'Home'),
  );
  motion.press(back);
  const apple = isApple();
  const ring = h(
    'button',
    {
      class: 'app-ring-btn',
      type: 'button',
      'aria-label': 'Open command bar',
      title: `Command bar (${apple ? '⌘K' : 'Ctrl K'})`,
      on: { click: () => shellOf(ctx)?.openCommandBar() },
    },
    isTouch() ? reticleIcon(18) : h('span', { class: 'app-ring-keys' }, apple ? '⌘K' : 'Ctrl K'),
  );
  motion.press(ring);
  return h('header', { class: 'app-bar' }, back, h('span', { class: 'app-wordmark app-bar-mark' }, 'Torque'), ring);
}

export function titleBlock(label: string, title: string, lead?: string): HTMLElement {
  return h(
    'div',
    { class: 'app-title' },
    h('p', { class: 'label app-title-label' }, label),
    h('h1', { class: 'app-h1', tabindex: '-1' }, title),
    lead ? h('p', { class: 'app-lead' }, lead) : null,
  );
}

/** Rise a screen's direct sections in with the soft list stagger. */
export function arrive(els: (Element | null | undefined)[], delay = 40): void {
  const list = els.filter((e): e is Element => !!e);
  void motion.rise(list, { delay, stagger: 45, distance: 12, duration: 700 });
}
