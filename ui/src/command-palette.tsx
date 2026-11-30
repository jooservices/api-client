import { useState, type ReactNode } from 'react';
import { Dialog } from './dialog.js';
import { useI18n } from './i18n.js';

export interface PaletteCommand {
  readonly id: string;
  readonly title: string;
  /** The shortcut that runs the command, as text (`Ctrl+Shift+P`); none when it has no shortcut. */
  readonly shortcut?: string | undefined;
  readonly run: () => void;
}

/** The commands whose title contains the text, ignoring case; every command when the text is empty. */
export function matchCommands(commands: readonly PaletteCommand[], text: string): PaletteCommand[] {
  const needle = text.trim().toLowerCase();
  return commands.filter((command) => command.title.toLowerCase().includes(needle));
}

/** The index after an arrow key press, wrapping around the list. */
export function moveSelection(current: number, key: string, length: number): number {
  if (length === 0) return 0;
  if (key === 'ArrowDown') return (current + 1) % length;
  return (current - 1 + length) % length;
}

export interface CommandResultsProps {
  readonly commands: readonly PaletteCommand[];
  readonly selected: number;
  readonly onChoose: (command: PaletteCommand) => void;
}

/** The commands as a list of options with their shortcuts, or a note when none matches. */
export function CommandResults({ commands, selected, onChoose }: CommandResultsProps): ReactNode {
  const { t } = useI18n();
  return (
    <>
      <ul role="listbox" aria-label={t('palette.commands')} style={{ listStyle: 'none', padding: 0 }}>
        {commands.map((command, index) => (
          <li key={command.id} role="presentation">
            <button
              type="button"
              role="option"
              aria-selected={index === selected}
              onClick={() => {
                onChoose(command);
              }}
            >
              {command.title}
              {command.shortcut === undefined ? null : (
                <kbd style={{ marginLeft: 'var(--space-3)' }}>{command.shortcut}</kbd>
              )}
            </button>
          </li>
        ))}
      </ul>
      {commands.length === 0 ? <p role="status">{t('palette.empty')}</p> : null}
    </>
  );
}

export interface CommandPaletteProps {
  readonly commands: readonly PaletteCommand[];
  readonly onClose: () => void;
}

/** A search box over commands: type to filter, arrows to move, Enter to run, Escape to close. */
export function CommandPalette({ commands, onClose }: CommandPaletteProps): ReactNode {
  const { t } = useI18n();
  const [text, setText] = useState('');
  const [selected, setSelected] = useState(0);
  const found = matchCommands(commands, text);
  const choose = (command: PaletteCommand | undefined): void => {
    if (command === undefined) return;
    onClose();
    command.run();
  };
  return (
    <Dialog title={t('palette.title')} onEscape={onClose}>
      <input
        aria-label={t('palette.search')}
        value={text}
        data-autofocus
        onChange={(event) => {
          setText(event.target.value);
          setSelected(0);
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            setSelected(moveSelection(selected, event.key, found.length));
          } else if (event.key === 'Enter') {
            choose(found[selected]);
          }
        }}
      />
      <CommandResults commands={found} selected={selected} onChoose={choose} />
    </Dialog>
  );
}
