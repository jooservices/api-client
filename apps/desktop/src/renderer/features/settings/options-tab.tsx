import type { ReactNode } from 'react';
import type { SettingDefinition, SettingsTab } from './api.js';
import { SECTIONS } from './copy.js';
import { OptionControl } from './option-control.js';
import type { UseAppSettings } from './use-app-settings.js';

const sectionsOf = (definitions: readonly SettingDefinition[]): string[] => [
  ...new Set(definitions.map((definition) => definition.section)),
];

/** The options of one tab, grouped by section, with "Reset to defaults" for the whole tab. */
export function OptionsTab({
  tab,
  settings,
  title,
}: {
  readonly tab: SettingsTab;
  readonly settings: UseAppSettings;
  readonly title: string;
}): ReactNode {
  const { state, update, reset } = settings;
  if (state.status !== 'ready')
    return <p>{state.status === 'loading' ? 'Loading settings' : 'Settings could not be loaded.'}</p>;
  const definitions = state.settings.definitions.filter((definition) => definition.tab === tab);
  const values = state.settings.values;
  return (
    <section aria-label={title}>
      {sectionsOf(definitions).map((section) => (
        <fieldset key={section}>
          <legend>{SECTIONS[section] ?? section}</legend>
          {definitions
            .filter((definition) => definition.section === section)
            .map((definition) => (
              <OptionControl
                key={definition.key}
                definition={definition}
                value={values[definition.key] ?? definition.default}
                onChange={(value) => update(definition.key, value)}
              />
            ))}
        </fieldset>
      ))}
      {state.problem === undefined ? null : <p role="alert">That value is not allowed.</p>}
      <button
        type="button"
        onClick={() => {
          void reset(tab);
        }}
      >
        Reset to defaults
      </button>
    </section>
  );
}
