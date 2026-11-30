import {
  SETTING_DEFINITIONS,
  defaults,
  definitionOf,
  problemWith,
  validateSetting,
  type SettingValue,
  type SettingsSnapshot,
  type SettingsTab,
} from '../domain/index.js';

/** What the settings of a profile are stored in. Values are JSON text, so a stored value of any type round-trips. */
export interface SettingsRepository {
  /** Every stored override of the profile: key and JSON text. */
  load(profileId: string): { readonly key: string; readonly value: string }[];
  save(profileId: string, key: string, value: string): void;
  remove(profileId: string, keys: readonly string[]): void;
}

export interface SettingChange {
  readonly profileId: string;
  readonly key: string;
  readonly value: SettingValue;
}

export type SettingListener = (change: SettingChange) => void;

/**
 * The settings of a profile or of a guest session: defaults, overrides stored with the profile, and change events for
 * the features that follow an option (editor, network, interface). An override that is no longer valid is ignored.
 */
export class SettingsService {
  private readonly listeners = new Set<SettingListener>();

  public constructor(private readonly repository: SettingsRepository) {}

  /** Every option with its value: the default unless the profile changed it. */
  public get(profileId: string): SettingsSnapshot {
    const values = defaults();
    for (const stored of this.repository.load(profileId)) {
      const definition = definitionOf(stored.key);
      const parsed = parse(stored.value);
      if (definition !== undefined && problemWith(definition, parsed) === undefined) {
        values[stored.key] = parsed as SettingValue;
      }
    }
    return values;
  }

  /** Changes one option; an invalid key or value is refused with `InvalidSettingError` and nothing is stored. */
  public update(profileId: string, key: string, value: unknown): SettingsSnapshot {
    const checked = validateSetting(key, value);
    this.repository.save(profileId, key, JSON.stringify(checked));
    this.emit({ profileId, key, value: checked });
    return this.get(profileId);
  }

  /** "Reset to defaults" of a tab: the options of the tab return to their defaults. */
  public resetTab(profileId: string, tab: SettingsTab): SettingsSnapshot {
    const definitions = SETTING_DEFINITIONS.filter((definition) => definition.tab === tab);
    this.repository.remove(
      profileId,
      definitions.map((definition) => definition.key),
    );
    for (const definition of definitions) {
      this.emit({ profileId, key: definition.key, value: definition.default });
    }
    return this.get(profileId);
  }

  /** Calls the listener after every change of a setting; the returned function stops it. */
  public subscribe(listener: SettingListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(change: SettingChange): void {
    for (const listener of this.listeners) listener(change);
  }
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
