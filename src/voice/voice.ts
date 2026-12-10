/* STUB — owned by the Platform workstream. `createVoice` is the contract. Silent. */
import type { Store, Voice, VoiceName } from '../types';

export function createVoice(store: Store): Voice {
  const listeners = new Set<(s: 'speaking' | 'idle') => void>();
  return {
    available: false,
    enabled: () => store.getMeta().settings.voice,
    setEnabled: (on: boolean) => store.setMeta({ settings: { ...store.getMeta().settings, voice: on } }),
    setVoiceName: (name: VoiceName) => store.setMeta({ settings: { ...store.getMeta().settings, voiceName: name } }),
    speak: async () => {},
    stop: () => {},
    onState: (cb) => { listeners.add(cb); return () => listeners.delete(cb); },
  };
}
