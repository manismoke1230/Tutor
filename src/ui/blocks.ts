/* Shared renderer for lesson content blocks (src/types.ts `Block`).
 * Used by lessons (session), the engineer's corner, and the mistakes notebook.
 * Owned by the integrator. Styles: .blocks in src/ui/styles/base.css. */
import type { Block } from '../types';
import { h } from './dom';
import { renderTML, renderTex } from './math';
import { mountFigure, type FigureHandle, type FigureOptions } from '../viz';

export interface BlocksHandle {
  el: HTMLElement;
  /** Replay figure draw-ins (e.g. when a collapsed section opens). */
  replay(): void;
  /** Stop figure animations and remove the blocks. */
  destroy(): void;
}

export interface BlocksOptions {
  /** Figure size for figure blocks (default 'inline'). */
  figureSize?: FigureOptions['size'];
  drawIn?: boolean;
  reducedMotion?: boolean;
  /** Extra class on the wrapper. */
  className?: string;
}

/** Render blocks into `container` (appends one .blocks element). Never throws on bad content. */
export function renderBlocks(container: HTMLElement, blocks: Block[], opts: BlocksOptions = {}): BlocksHandle {
  const root = h('div', { class: opts.className ? `blocks ${opts.className}` : 'blocks' });
  const pending: { holder: HTMLElement; block: Extract<Block, { kind: 'figure' }> }[] = [];
  for (const b of blocks) {
    switch (b.kind) {
      case 'p':
        root.append(h('p', { class: 'block-p' }, renderTML(b.text)));
        break;
      case 'math':
        root.append(h('div', { class: 'block-math' }, renderTex(b.tex, true)));
        break;
      case 'note':
        root.append(
          h('aside', { class: 'block-note' }, h('span', { class: 'label block-note-label' }, b.label), h('p', null, renderTML(b.text))),
        );
        break;
      case 'list':
        root.append(h('ul', { class: 'block-list' }, b.items.map((it) => h('li', null, renderTML(it)))));
        break;
      case 'figure': {
        const holder = h('div', { class: 'block-figure-art' });
        root.append(h('figure', { class: 'block-figure' }, holder, h('figcaption', { class: 'label' }, renderTML(b.caption))));
        pending.push({ holder, block: b });
        break;
      }
    }
  }
  // Mount figures after the wrapper is in the document, so renderers can measure and draw in.
  container.append(root);
  const figs: FigureHandle[] = [];
  for (const { holder, block } of pending) {
    try {
      figs.push(mountFigure(holder, block.figure, { size: opts.figureSize ?? 'inline', drawIn: opts.drawIn, reducedMotion: opts.reducedMotion }));
    } catch {
      holder.textContent = '';
    }
  }
  return {
    el: root,
    replay: () => figs.forEach((f) => f.replay()),
    destroy: () => {
      figs.forEach((f) => f.destroy());
      root.remove();
    },
  };
}
