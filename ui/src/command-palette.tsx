import { useState, type ReactNode } from 'react';
import { Dialog } from './dialog.js';
import { useI18n } from './i18n.js';

export interface PaletteCommand {
  readonly id: string;
  readonly title: string;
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
      <ul role="listbox" aria-label={t('palette.commands')} style={{ listStyle: 'none', padding: 0 }}>
        {found.map((command, index) => (
          <li key={command.id} role="presentation">
            <button
              type="button"
              role="option"
              aria-selected={index === selected}
              onClick={() => {
                choose(command);
              }}
            >
              {command.title}
            </button>
          </li>
        ))}
      </ul>
      {found.length === 0 ? <p role="status">{t('palette.empty')}</p> : null}
    </Dialog>
  );
}
