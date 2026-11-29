import { useI18n } from '@api-client/ui';
import type { ReactNode } from 'react';
import type { SettingDefinition, SettingsTab } from './api.js';
import { settingsSections } from './copy.js';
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
  const { t } = useI18n();
  const { state, update, reset } = settings;
  if (state.status !== 'ready')
    return <p>{state.status === 'loading' ? t('appSettings.options.loading') : t('appSettings.options.failed')}</p>;
  const definitions = state.settings.definitions.filter((definition) => definition.tab === tab);
  const sections = settingsSections(t);
  const values = state.settings.values;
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
