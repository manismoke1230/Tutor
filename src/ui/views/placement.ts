/* #placement: Placement check. (Stub: being built.) */
import type { AppContext } from '../../types';
import { h } from '../dom';
import { titleBlock, viewBar } from './chrome';

export function mount(ctx: AppContext, container: HTMLElement, _params: Record<string, string>): () => void {
  const root = h('div', { class: 'screen' }, h('div', { class: 'nb-inner' }, viewBar(ctx), titleBlock('Check', 'Placement check', 'A calm 20-minute check of what you already know, so known skills start as review.')));
  container.append(root);
  return () => root.remove();
}
