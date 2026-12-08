import {
  SETTING_DEFINITIONS,
  SHORTCUT_COMMANDS,
  SHORTCUT_PREFIX,
  SettingsIndex,
  type SettingDefinition,
  type SettingText,
} from '@api-client/settings';
import { SHORTCUT_COPY, settingsLabels, settingsSections, settingsTabs, type Translate } from './copy.js';

/** The words shown for one option: its label, hint, choices and section; a shortcut row shows the name of its command. */
function textOf(
  definition: SettingDefinition,
  labels: ReturnType<typeof settingsLabels>,
  sections: ReturnType<typeof settingsSections>,
): SettingText {
  const section = sections[definition.section] ?? definition.section;
  if (definition.key === 'shortcuts.enabled') return { label: SHORTCUT_COPY.toggle, hint: '', choices: [], section };
  if (definition.key.startsWith(SHORTCUT_PREFIX)) {
    const command = SHORTCUT_COMMANDS.find((entry) => `${SHORTCUT_PREFIX}${entry.id}` === definition.key);
    return { label: command?.label ?? definition.key, hint: '', choices: [], section: SHORTCUT_COPY.title };
  }
  const label = labels[definition.key];
  return {
    label: label?.label ?? definition.key,
    hint: label?.hint ?? '',
    choices: Object.values(label?.choices ?? {}),
    section,
  };
}

/** The index of the settings window in the language of the interface: every tab title and every option the user can read. */
export function settingsIndex(t: Translate): SettingsIndex {
  const labels = settingsLabels(t);
  const sections = settingsSections(t);
  return new SettingsIndex(SETTING_DEFINITIONS, (definition) => textOf(definition, labels, sections), settingsTabs(t));
}
