// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DesktopApi } from './api';
import { applyDesktopIcon, drawTorqueIcon, installState, openInstalled, requestInstall } from './desktop';
import { type FakeClaude, installFakeClaude } from './testing/fake-claude';

let fake: FakeClaude | null = null;

/** jsdom has no 2D canvas: a recording stand-in. */
function stubCanvas(dataUrl = 'data:image/png;base64,iVBORw0KGgo=') {
  const ops: string[] = [];
  const ctx = new Proxy(
    {},
    {
      get: (_t, prop) => (typeof prop === 'string' ? (...args: unknown[]) => void ops.push(`${prop}(${args.length})`) : undefined),
      set: (_t, prop) => {
        ops.push(`set ${String(prop)}`);
        return true;
      },
    },
  );
  const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ctx as never);
  const toDataURL = vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(() => dataUrl);
  return { ops, getContext, toDataURL };
}

/** A desktop namespace whose install calls are mocks (answers typed loosely, to feed odd values). */
function desktop(app?: DesktopApi['app']) {
  const install = {
    state: vi.fn<() => Promise<string>>(async () => 'available'),
    request: vi.fn<() => Promise<string>>(async () => 'installed'),
    open: vi.fn<() => Promise<string>>(async () => 'opened'),
  };
  return app ? { install, app } : { install };
}

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  fake?.uninstall();
  fake = null;
  vi.restoreAllMocks();
});

describe('install', () => {
  it('is unavailable outside an artifact', async () => {
    await expect(installState()).resolves.toBe('unavailable');
    await expect(requestInstall()).resolves.toBe('unavailable');
    await expect(openInstalled()).resolves.toBe('unavailable');
    await expect(applyDesktopIcon()).resolves.toBeUndefined();
  });

  it('is unavailable when the capability is absent', async () => {
    fake = installFakeClaude({});
    await expect(installState()).resolves.toBe('unavailable');
    await expect(requestInstall()).resolves.toBe('unavailable');
    await expect(openInstalled()).resolves.toBe('unavailable');
  });

  it('passes the platform state through and maps anything else to unavailable', async () => {
    const d = desktop();
    fake = installFakeClaude({ desktop: d });
    await expect(installState()).resolves.toBe('available');
    d.install.state.mockResolvedValueOnce('installed');
    await expect(installState()).resolves.toBe('installed');
    d.install.state.mockResolvedValueOnce('maybe');
    await expect(installState()).resolves.toBe('unavailable');
    d.install.state.mockRejectedValueOnce({ code: 'unavailable' });
    await expect(installState()).resolves.toBe('unavailable');
    d.install.state.mockImplementationOnce(() => {
      throw new Error('sync throw');
    });
    await expect(installState()).resolves.toBe('unavailable');
  });

  it('calls request() synchronously from the click once the namespace is known', async () => {
    const d = desktop();
    fake = installFakeClaude({ desktop: d });
    await installState(); // the settings row only shows after this answered
    const p = requestInstall();
    expect(d.install.request).toHaveBeenCalledTimes(1); // inside the click's own task
    await expect(p).resolves.toBe('installed');
  });

  it('never rejects: EPERM (no gesture) and odd answers become failed', async () => {
    const d = desktop();
    d.install.request.mockImplementation(async () => {
      throw Object.assign(new Error('needs a click'), { code: 'EPERM' });
    });
    fake = installFakeClaude({ desktop: d });
    await expect(requestInstall()).resolves.toBe('failed');
    d.install.request.mockResolvedValueOnce('cancelled');
    await expect(requestInstall()).resolves.toBe('cancelled');
    d.install.request.mockResolvedValueOnce('later');
    await expect(requestInstall()).resolves.toBe('failed');
  });

  it('opens the installed app, or reports unavailable when open() is missing', async () => {
    const d = desktop();
    fake = installFakeClaude({ desktop: d });
    await expect(openInstalled()).resolves.toBe('opened');
    fake.uninstall();
    fake = installFakeClaude({ desktop: { install: { state: async () => 'installed', request: async () => 'installed' } } });
    await expect(openInstalled()).resolves.toBe('unavailable');
  });
});

describe('desktop icon', () => {
  it('draws a 256 px PNG and hands it to the Dock in the installed app', async () => {
    const canvas = stubCanvas();
    const setIcon = vi.fn(async () => ({ written: true }));
    fake = installFakeClaude({ desktop: desktop({ dock: { setIcon } }) });
    await applyDesktopIcon();
    expect(setIcon).toHaveBeenCalledWith('data:image/png;base64,iVBORw0KGgo=');
    expect(canvas.toDataURL).toHaveBeenCalledWith('image/png');
    expect(canvas.ops).toContain('set fillStyle');
    expect(canvas.ops).toContain('set strokeStyle');
    expect(canvas.ops.filter((op) => op.startsWith('stroke('))).toHaveLength(2); // gear outline + hub
  });

  it('does nothing outside the installed app window (no dock), and survives a failing setIcon', async () => {
    const canvas = stubCanvas();
    fake = installFakeClaude({ desktop: desktop() });
    await applyDesktopIcon();
    expect(canvas.getContext).not.toHaveBeenCalled();
    fake.uninstall();
    const setIcon = vi.fn(async () => {
      throw { code: 'invalid_argument', message: 'bad png' };
    });
    fake = installFakeClaude({ desktop: desktop({ dock: { setIcon } }) });
    await expect(applyDesktopIcon()).resolves.toBeUndefined();
    expect(setIcon).toHaveBeenCalledTimes(1);
  });

  it('gives up without a 2D canvas or when the PNG would be too large', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => null);
    expect(drawTorqueIcon(256)).toBeNull();
    vi.restoreAllMocks();
    stubCanvas(`data:image/png;base64,${'A'.repeat(400_000)}`);
    expect(drawTorqueIcon(256)).toBeNull();
  });
});
