import type { Router } from '@api-client/ipc';
import { InvalidPresetError, PresetNotFoundError, type HeaderPresets } from '@api-client/network';
import { presetsDeleteChannel, presetsListChannel, presetsSaveChannel } from '../shared/network-channels.js';

/** Registers the header preset channels; every call works on the presets of the profile of the running session. */
export function registerNetworkChannels(router: Router, presets: HeaderPresets, profileId: () => string): void {
  router.register(presetsListChannel, () => Promise.resolve({ presets: presets.list(profileId()) }));
  router.register(presetsSaveChannel, ({ id, name, headers }) => {
    try {
      const saved =
        id === undefined ? presets.create(profileId(), name, headers) : presets.update(profileId(), id, name, headers);
      return Promise.resolve({ ok: true as const, preset: { ...saved, headers: [...saved.headers] } });
    } catch (error) {
      if (error instanceof InvalidPresetError) return Promise.resolve({ ok: false as const, problem: error.problem });
      if (error instanceof PresetNotFoundError)
        return Promise.resolve({ ok: false as const, problem: 'NOT_FOUND' as const });
      throw error;
    }
  });
  router.register(presetsDeleteChannel, ({ id }) => {
    try {
      presets.remove(profileId(), id);
      return Promise.resolve({ removed: true });
    } catch (error) {
      if (error instanceof PresetNotFoundError) return Promise.resolve({ removed: false });
      throw error;
    }
  });
}
