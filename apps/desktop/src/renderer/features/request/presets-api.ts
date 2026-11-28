import { createClient, type Invoke } from '@api-client/ipc';
import { presetsDeleteChannel, presetsListChannel, presetsSaveChannel } from '../../../shared/network-channels.js';

interface PresetHeader {
  readonly key: string;
  readonly value: string;
}

export interface Preset {
  readonly id: string;
  readonly name: string;
  readonly headers: readonly PresetHeader[];
}

type SaveOutcome = { readonly ok: true; readonly preset: Preset } | { readonly ok: false; readonly problem: string };

/** The header presets of the profile, as plain functions. */
export interface PresetsApi {
  list(): Promise<Preset[]>;
  /** Creates a preset, or updates the one with `id`. */
  save(input: {
    readonly id?: string;
    readonly name: string;
    readonly headers: readonly PresetHeader[];
  }): Promise<SaveOutcome>;
  remove(id: string): Promise<boolean>;
}

export function createPresetsApi(invoke: Invoke): PresetsApi {
  const call = createClient(invoke);
  return {
    list: async () => (await call(presetsListChannel, {})).presets,
    save: (input) =>
      call(presetsSaveChannel, {
        ...(input.id === undefined ? {} : { id: input.id }),
        name: input.name,
        headers: [...input.headers],
      }),
    remove: async (id) => (await call(presetsDeleteChannel, { id })).removed,
  };
}
