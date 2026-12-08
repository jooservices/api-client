import {
  SETTING_DEFINITIONS,
  SHORTCUT_COMMANDS,
  SHORTCUT_PREFIX,
  SettingsIndex,
  type SettingDefinition,
  type SettingText,
} from '@api-client/settings';
import { SHORTCUT_COPY, settingsLabels, settingsSections, settingsTabs, type Translate } from './copy.js';

/** The words of a row of the Shortcuts tab: the switch of the tab, or the name of the command the row binds. */
function shortcutText(key: string, section: string): SettingText | undefined {
  if (key === 'shortcuts.enabled') return { label: SHORTCUT_COPY.toggle, hint: '', choices: [], section };
  if (!key.startsWith(SHORTCUT_PREFIX)) return undefined;
  const command = SHORTCUT_COMMANDS.find((entry) => `${SHORTCUT_PREFIX}${entry.id}` === key);
  return { label: command?.label ?? key, hint: '', choices: [], section: SHORTCUT_COPY.title };
}

/** The words shown for one option: its label, hint, choices and section; a shortcut row shows the name of its command. */
function textOf(
  definition: SettingDefinition,
  labels: ReturnType<typeof settingsLabels>,
  sections: ReturnType<typeof settingsSections>,
): SettingText {
  const section = sections[definition.section] ?? definition.section;
  const label = labels[definition.key];
  return (
    shortcutText(definition.key, section) ?? {
      label: label?.label ?? definition.key,
      hint: label?.hint ?? '',
      choices: Object.values(label?.choices ?? {}),
      section,
    }
  );
}

/** The words of every option in the language of the interface. */
export function settingsTextOf(t: Translate): (definition: SettingDefinition) => SettingText {
  const labels = settingsLabels(t);
  const sections = settingsSections(t);
  return (definition) => textOf(definition, labels, sections);
}

/** The index of the settings window in the language of the interface: every tab title and every option the user can read. */
export function settingsIndex(t: Translate): SettingsIndex {
  return new SettingsIndex(SETTING_DEFINITIONS, settingsTextOf(t), settingsTabs(t));
}
