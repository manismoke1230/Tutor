/* App-level services the views share (owned by the shell).
 *
 * Views keep the plain `mount(ctx, container, params)` contract. Anything that
 * lives longer than one view (the persistent hero gear, the command bar, the
 * greeting picked for this visit, the spoken briefing) is reached through
 * shellOf(ctx). Every view degrades gracefully when it is mounted without a
 * shell (isolated tests, previews). */
import type { AppContext, Greeting, Settings } from '../../types';
import type { HeroLayer } from './hero-layer';

export interface BriefingText {
  lines: string[];
  spoken: string;
}

export interface ShellServices {
  /** The one persistent wireframe gear (boot and home dock it; other views hide it). */
  hero: HeroLayer | null;
  openCommandBar(): void;
  /** The greeting picked for this visit (stable from boot to home). */
  greeting(): Greeting;
  /** True once the greeting has risen letter by letter in this visit. */
  greetingShown: boolean;
  /** Today's briefing (text shown on screen and the line to speak). */
  briefing(): BriefingText;
  /** Speak the briefing (never blocks). Home shows it as a caption while it speaks. */
  speakBriefing(): void;
  /** Increments every time the briefing is spoken; home animates the caption when it changes. */
  briefingRun: number;
  /** Count readouts up only the first time home shows them in a visit. */
  readoutsShown: boolean;
  /** Turn the cursor light on (laptop home) or off. */
  setGlow(on: boolean): void;
  /** Apply a motion preference to the whole app immediately. */
  applyMotion(pref: Settings['motion']): void;
}

const registry = new WeakMap<AppContext, ShellServices>();

export function registerShell(ctx: AppContext, services: ShellServices): void {
  registry.set(ctx, services);
}

export function shellOf(ctx: AppContext): ShellServices | undefined {
  return registry.get(ctx);
}

/** Apply a motion preference to <html data-motion>. 'system' removes it (follow the device). */
export function applyMotionPreference(pref: Settings['motion']): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (pref === 'reduced' || pref === 'full') root.dataset.motion = pref;
  else delete root.dataset.motion;
}

/** True while the command bar (or any app-level overlay) is open. Keyboard handlers return early. */
export function overlayOpen(): boolean {
  return typeof document !== 'undefined' && !!document.body?.dataset.overlay;
}

/** True when keyboard focus is in a text field (never act on plain keys there). */
export function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const type = (target as HTMLInputElement).type;
    return !['button', 'checkbox', 'radio', 'submit', 'reset', 'range', 'color', 'file'].includes(type);
  }
  return false;
}
