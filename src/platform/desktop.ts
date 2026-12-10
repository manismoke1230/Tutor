/* Wraps the artifact `desktop` capability's install API (install Torque as a
 * desktop app from the Claude desktop app) and the installed app's Dock icon.
 * Outside the Claude desktop app the state is always 'unavailable' and the
 * settings row stays hidden. Nothing here ever rejects. */
import type { DesktopApi, DesktopInstallApi } from './api';
import { capability, errorText, peekCapability, useCapability } from './claude';

export type InstallState = 'available' | 'installed' | 'unavailable';

function installApi(d: DesktopApi | null | undefined): DesktopInstallApi | null {
  const inst = d?.install;
  return inst && typeof inst.state === 'function' ? inst : null;
}

/**
 * The desktop namespace without an await when it is already known, so a
 * request made from a click reaches the platform inside the click's own task.
 */
function desktopNow(): DesktopApi | null | undefined {
  return peekCapability<DesktopApi>('desktop');
}

/** Whether the "Install as app" / "Open app" row should show. Never rejects. */
export async function installState(): Promise<InstallState> {
  try {
    const inst = installApi(await useCapability<DesktopApi>('desktop'));
    if (!inst) return 'unavailable';
    const s = await inst.state();
    return s === 'available' || s === 'installed' ? s : 'unavailable';
  } catch (err) {
    console.warn('[torque] desktop install state unavailable', errorText(err));
    return 'unavailable';
  }
}

/** Ask Claude to install Torque. MUST be called straight from a click or key press. Never rejects. */
export async function requestInstall(): Promise<'installed' | 'cancelled' | 'unavailable' | 'failed'> {
  try {
    const known = desktopNow();
    // Synchronous up to request() when the namespace is known (the usual case:
    // the button only shows after installState() answered).
    const inst = installApi(known !== undefined ? known : await useCapability<DesktopApi>('desktop'));
    if (!inst || typeof inst.request !== 'function') return 'unavailable';
    const r = await inst.request();
    return r === 'installed' || r === 'cancelled' || r === 'unavailable' || r === 'failed' ? r : 'failed';
  } catch (err) {
    console.warn('[torque] desktop install request failed', errorText(err));
    return 'failed';
  }
}

/** Open the installed app (when installState() is 'installed'). Needs a click. Never rejects. */
export async function openInstalled(): Promise<'opened' | 'cancelled' | 'unavailable' | 'failed'> {
  try {
    const known = desktopNow();
    const inst = installApi(known !== undefined ? known : await useCapability<DesktopApi>('desktop'));
    if (!inst || typeof inst.open !== 'function') return 'unavailable';
    const r = await inst.open();
    return r === 'opened' || r === 'cancelled' || r === 'unavailable' || r === 'failed' ? r : 'failed';
  } catch (err) {
    console.warn('[torque] desktop open failed', errorText(err));
    return 'failed';
  }
}

/**
 * In the installed desktop app's own window, give it Torque's icon: a black
 * rounded square with a thin white gear outline. No-op everywhere else (the
 * namespace there holds only `install`). Call once while the page loads; it
 * waits for the capability in the background. Never rejects.
 */
export async function applyDesktopIcon(): Promise<void> {
  try {
    const dock = (await capability<DesktopApi>('desktop'))?.app?.dock;
    if (!dock || typeof dock.setIcon !== 'function') return;
    const png = drawTorqueIcon(256);
    if (!png) return;
    await dock.setIcon(png);
  } catch (err) {
    console.warn('[torque] desktop icon not set', errorText(err));
  }
}

/** PNG data: URL of the app icon at `size` px, or null where no 2D canvas is available. */
export function drawTorqueIcon(size = 256): string | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    ctx = null;
  }
  if (!ctx) return null;

  const k = size / 256;
  ctx.clearRect(0, 0, size, size);

  // Body: rounded square on Apple's icon grid (~80% of the canvas). Claude uses
  // the image as drawn and does not round corners itself.
  const inset = 24 * k;
  const side = size - inset * 2;
  roundedRect(ctx, inset, inset, side, side, 46 * k);
  ctx.fillStyle = '#000000';
  ctx.fill();

  // Gear outline, centered: 12 trapezoid teeth and a hub.
  const cx = size / 2;
  const cy = size / 2;
  const teeth = 12;
  const rOuter = 62 * k;
  const rRoot = 50 * k;
  const step = (Math.PI * 2) / teeth;
  const tipHalf = step * 0.2;
  const baseHalf = step * 0.29;
  ctx.beginPath();
  let prevEnd = 0;
  let firstStart = 0;
  for (let i = 0; i < teeth; i++) {
    const a = i * step - Math.PI / 2;
    const a0 = a - baseHalf;
    const a1 = a - tipHalf;
    const a2 = a + tipHalf;
    const a3 = a + baseHalf;
    if (i === 0) {
      firstStart = a0;
      ctx.moveTo(cx + rRoot * Math.cos(a0), cy + rRoot * Math.sin(a0));
    } else {
      ctx.arc(cx, cy, rRoot, prevEnd, a0);
    }
    ctx.lineTo(cx + rOuter * Math.cos(a1), cy + rOuter * Math.sin(a1));
    ctx.arc(cx, cy, rOuter, a1, a2);
    ctx.lineTo(cx + rRoot * Math.cos(a3), cy + rRoot * Math.sin(a3));
    prevEnd = a3;
  }
  ctx.arc(cx, cy, rRoot, prevEnd, firstStart + Math.PI * 2);
  ctx.closePath();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5 * k;
  ctx.lineJoin = 'round';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 17 * k, 0, Math.PI * 2);
  ctx.stroke();

  try {
    const url = canvas.toDataURL('image/png');
    if (typeof url !== 'string' || !url.startsWith('data:image/png')) return null;
    // Base64 length × 3/4 ≈ bytes; the platform caps the PNG under 256 KB.
    if (url.length * 0.75 >= 256 * 1024) return null;
    return url;
  } catch {
    return null;
  }
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}
