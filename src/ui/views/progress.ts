/* #progress: Progress. (Stub: being built.) */
import type { AppContext } from '../../types';
import { h } from '../dom';
import { titleBlock, viewBar } from './chrome';

export function mount(ctx: AppContext, container: HTMLElement, _params: Record<string, string>): () => void {
  const root = h('div', { class: 'screen' }, h('div', { class: 'nb-inner' }, viewBar(ctx), titleBlock('Map', 'Progress', 'Every skill, your solo rate over the weeks, and how ready you are for the big test.')));
  container.append(root);
  return () => root.remove();
}
