/* STUB — owned by the Platform workstream. Signatures are the contract.
 * Wraps the artifact `desktop` capability's install API (install Torque as a
 * desktop app from the Claude desktop app). Outside the Claude desktop app the
 * state is always 'unavailable' and the settings row stays hidden. */

export type InstallState = 'available' | 'installed' | 'unavailable';

/** Whether the "Install as app" / "Open app" row should show. Never rejects. */
export async function installState(): Promise<InstallState> {
  return 'unavailable';
}

/** Ask Claude to install Torque. MUST be called straight from a click or key press. Never rejects. */
export async function requestInstall(): Promise<'installed' | 'cancelled' | 'unavailable' | 'failed'> {
  return 'unavailable';
}

/** Open the installed app (when installState() is 'installed'). Needs a click. Never rejects. */
export async function openInstalled(): Promise<'opened' | 'cancelled' | 'unavailable' | 'failed'> {
  return 'unavailable';
}
