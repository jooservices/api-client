import { validatePreset, type HeaderPreset, type PresetHeader } from '../domain/index.js';

/** Presets of one profile; a guest session's presets disappear with its profile. */
export interface HeaderPresetRepository {
  list(profileId: string): HeaderPreset[];
  insert(profileId: string, preset: HeaderPreset): void;
  update(profileId: string, preset: HeaderPreset): boolean;
  remove(profileId: string, id: string): boolean;
}

export interface IdGenerator {
  next(): string;
}

export class PresetNotFoundError extends Error {
  public constructor(public readonly id: string) {
    super(`There is no header preset "${id}".`);
    this.name = 'PresetNotFoundError';
  }
}

/** Create, read, update and delete the header presets of a profile (Presets > Manage Presets). */
export class HeaderPresets {
  public constructor(
    private readonly repository: HeaderPresetRepository,
    private readonly ids: IdGenerator,
  ) {}

  public list(profileId: string): HeaderPreset[] {
    return this.repository.list(profileId);
  }

  public create(profileId: string, name: string, headers: readonly PresetHeader[]): HeaderPreset {
    const taken = this.repository.list(profileId).map((preset) => preset.name);
    const preset = { id: this.ids.next(), ...validatePreset(name, headers, taken) };
    this.repository.insert(profileId, preset);
    return preset;
  }

  public update(profileId: string, id: string, name: string, headers: readonly PresetHeader[]): HeaderPreset {
    const taken = this.repository
      .list(profileId)
      .filter((preset) => preset.id !== id)
      .map((preset) => preset.name);
    const preset = { id, ...validatePreset(name, headers, taken) };
    if (!this.repository.update(profileId, preset)) throw new PresetNotFoundError(id);
    return preset;
  }

  public remove(profileId: string, id: string): void {
    if (!this.repository.remove(profileId, id)) throw new PresetNotFoundError(id);
  }
}
