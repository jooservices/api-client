import { useI18n } from '@api-client/ui';
import type { ReactNode } from 'react';
import type { SettingDefinition, SettingValues, SettingsTab } from './api.js';
import { settingsSections } from './copy.js';
import { OptionControl } from './option-control.js';
import type { WorkingDirectoryAccess } from './working-directory-control.js';
import type { UseAppSettings } from './use-app-settings.js';

const sectionsOf = (definitions: readonly SettingDefinition[]): string[] => [
  ...new Set(definitions.map((definition) => definition.section)),
];

/** The options of one tab, grouped by section, with "Reset to defaults" for the whole tab. */
export function OptionsTab({
  tab,
  settings,
  title,
  visible = () => true,
  only,
  workingDirectory,
}: {
  readonly tab: SettingsTab;
  readonly settings: UseAppSettings;
  readonly title: string;
  /** Hides options that do not apply to the values now chosen (the fixed theme while the system sync is on). */
  readonly visible?: (definition: SettingDefinition, values: SettingValues) => boolean;
  /** The options that match the search of the window; undefined shows every option. */
  readonly only?: ReadonlySet<string> | undefined;
  /** How the working directory option reaches the machine; without it the option is a plain text box. */
  readonly workingDirectory?: WorkingDirectoryAccess | undefined;
}): ReactNode {
  const { t } = useI18n();
  const { state, update, reset } = settings;
  if (state.status !== 'ready')
    return <p>{state.status === 'loading' ? t('appSettings.options.loading') : t('appSettings.options.failed')}</p>;
  const values = state.settings.values;
  const definitions = state.settings.definitions.filter(
    (definition) =>
      definition.tab === tab && visible(definition, values) && (only === undefined || only.has(definition.key)),
  );
  const sections = settingsSections(t);
  return (
    <section aria-label={title}>
      {sectionsOf(definitions).map((section) => (
        <fieldset key={section}>
          <legend>{sections[section] ?? section}</legend>
          {definitions
            .filter((definition) => definition.section === section)
            .map((definition) => (
              <OptionControl
                key={definition.key}
                definition={definition}
                workingDirectory={workingDirectory}
                value={values[definition.key] ?? definition.default}
                onChange={(value) => update(definition.key, value)}
              />
            ))}
        </fieldset>
      ))}
      {state.problem === undefined ? null : <p role="alert">{t('appSettings.options.invalid')}</p>}
      <button
        type="button"
        onClick={() => {
          void reset(tab);
        }}
      >
        {t('appSettings.options.reset')}
      </button>
    </section>
  );
}
