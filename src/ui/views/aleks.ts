/* #aleks: ALEKS practice. (Stub: being built.) */
import type { AppContext } from '../../types';
import { h } from '../dom';
import { titleBlock, viewBar } from './chrome';

export function mount(ctx: AppContext, container: HTMLElement, _params: Record<string, string>): () => void {
  const root = h('div', { class: 'screen' }, h('div', { class: 'nb-inner' }, viewBar(ctx), titleBlock('The big test', 'ALEKS practice', 'Mixed sets in the style of the ALEKS placement test.')));
  container.append(root);
  return () => root.remove();
}
