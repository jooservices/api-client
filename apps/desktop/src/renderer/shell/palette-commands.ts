import { bindingText, SHORTCUT_COMMANDS, type Binding } from '@api-client/settings';
import type { PaletteCommand } from '@api-client/ui';
import type { FooterCommand } from './footer-commands.js';
import type { ShortcutActions } from './use-shortcuts.js';

/** The footer items that are also a command with a shortcut: the palette lists them once, with the shortcut. */
const FOOTER_SHORTCUTS: Readonly<Record<string, string>> = {
  console: 'toggleConsole',
  settings: 'openSettings',
  'find-and-replace': 'findAndReplace',
};

/**
 * Every command the window can run: the ones with a shortcut first, as the Shortcuts tab lists them and with the shortcut
 * the user has now, then the footer items that have none. A command the window cannot run is not listed.
 */
export function paletteCommands(
  actions: ShortcutActions,
  bindings: ReadonlyMap<string, Binding>,
  footer: readonly FooterCommand[],
): PaletteCommand[] {
  const shortcut = (id: string): string | undefined => {
    const binding = bindings.get(id);
    return binding === undefined ? undefined : bindingText(binding);
  };
  const withShortcut = SHORTCUT_COMMANDS.flatMap((command) => {
    const run = actions[command.id];
    return run === undefined ? [] : [{ id: command.id, title: command.label, shortcut: shortcut(command.id), run }];
  });
  const listed = new Set(withShortcut.map((command) => command.id));
  const others = footer
    .filter((command) => !listed.has(FOOTER_SHORTCUTS[command.id] ?? command.id))
    .map(({ id, title, run }) => ({ id, title, shortcut: undefined, run }));
  return [...withShortcut, ...others];
}
