import {
  SHORTCUT_COMMANDS,
  SHORTCUT_PREFIX,
  bindingOfEvent,
  bindingText,
  resolveBindings,
  shortcutProblem,
  type Binding,
  type ShortcutCommand,
  type ShortcutProblem,
} from '@api-client/settings';
import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { isMac } from '../../shell/platform.js';
import { SHORTCUT_COPY as copy } from './copy.js';
import type { UseAppSettings } from './use-app-settings.js';

/** Puts the focus in the capture box when it appears; React calls it with null when the box goes. */
function focusNode(node: HTMLInputElement | null): void {
  node?.focus();
}

const keyOf = (command: ShortcutCommand): string => `${SHORTCUT_PREFIX}${command.id}`;

const shown = (binding: Binding | undefined): string => (binding === undefined ? copy.notSet : bindingText(binding));

/** The reason a combination is refused, in words. */
function reasonOf(problem: ShortcutProblem, mac: boolean): string {
  if (problem.kind === 'NEEDS_MODIFIER') return mac ? copy.needsModifierMac : copy.needsModifier;
  if (problem.kind === 'SYSTEM') return copy.system;
  const other = SHORTCUT_COMMANDS.find((command) => command.id === problem.commandId);
  return copy.inUse(String(other?.label));
}

interface RowProps {
  readonly command: ShortcutCommand;
  readonly binding: Binding | undefined;
  readonly custom: boolean;
  readonly editing: boolean;
  readonly reason: string | undefined;
  readonly onEdit: () => void;
  readonly onCapture: (event: KeyboardEvent) => void;
  readonly onRemove: () => void;
  readonly onResetOne: () => void;
}

function Row({
  command,
  binding,
  custom,
  editing,
  reason,
  onEdit,
  onCapture,
  onRemove,
  onResetOne,
}: RowProps): ReactNode {
  return (
    <tr data-testid={`shortcut-${command.id}`}>
      <th scope="row">{command.label}</th>
      <td>
        {editing ? (
          <>
            <input
              aria-label={copy.capture(command.label)}
              placeholder={copy.capturePlaceholder}
              readOnly
              ref={focusNode}
              onKeyDown={onCapture}
            />
            {reason === undefined ? null : <p role="alert">{reason}</p>}
          </>
        ) : (
          <kbd>{shown(binding)}</kbd>
        )}
      </td>
      <td>
        <button type="button" aria-label={copy.edit(command.label)} onClick={onEdit}>
          {copy.editButton}
        </button>
        <button
          type="button"
          aria-label={copy.remove(command.label)}
          onClick={onRemove}
          disabled={binding === undefined}
        >
          {copy.removeButton}
        </button>
        <button type="button" aria-label={copy.resetOne(command.label)} onClick={onResetOne} disabled={!custom}>
          {copy.resetOneButton}
        </button>
      </td>
    </tr>
  );
}

/** Settings > Shortcuts: every command with its shortcut, searchable and editable, with Restore Defaults and the global toggle. */
export function ShortcutsTab({
  settings,
  mac = isMac(),
  only,
}: {
  readonly settings: UseAppSettings;
  readonly mac?: boolean;
  /** The commands that match the search of the settings window (as `shortcut.<id>` keys); undefined shows every command. */
  readonly only?: ReadonlySet<string> | undefined;
}): ReactNode {
  const { state, update, reset } = settings;
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<string | undefined>(undefined);
  const [reason, setReason] = useState<string | undefined>(undefined);
  if (state.status !== 'ready') return <p>{state.status === 'loading' ? copy.loading : copy.failed}</p>;
  const values = state.settings.values;
  const bindings = resolveBindings(values, mac);
  const needle = query.trim().toLowerCase();
  const rows = SHORTCUT_COMMANDS.filter(
    (command) =>
      (only === undefined || only.has(keyOf(command))) &&
      `${command.label} ${shown(bindings.get(command.id))}`.toLowerCase().includes(needle),
  );
  const finish = (): void => {
    setEditing(undefined);
    setReason(undefined);
  };
  const capture = (command: ShortcutCommand, event: KeyboardEvent): void => {
    event.preventDefault();
    event.stopPropagation();
    const pressed = bindingOfEvent(event.nativeEvent);
    if (pressed === undefined) return;
    if (pressed.key === 'Escape' && !(pressed.ctrl || pressed.meta || pressed.alt || pressed.shift)) {
      finish();
      return;
    }
    const problem = shortcutProblem(pressed, command.id, bindings, mac);
    if (problem !== undefined) {
      setReason(reasonOf(problem, mac));
      return;
    }
    void update(keyOf(command), bindingText(pressed)).then(() => {
      finish();
    });
  };
  return (
    <section aria-label={copy.title}>
      <label>
        <input
          type="checkbox"
          checked={values['shortcuts.enabled'] !== false}
          onChange={(event) => {
            void update('shortcuts.enabled', event.target.checked);
          }}
        />
        {copy.toggle}
      </label>
      <input
        type="search"
        aria-label={copy.search}
        placeholder={copy.search}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
        }}
      />
      <table>
        <thead>
          <tr>
            <th scope="col">{copy.command}</th>
            <th scope="col">{copy.shortcut}</th>
            <th scope="col">{copy.actions}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((command) => (
            <Row
              key={command.id}
              command={command}
              binding={bindings.get(command.id)}
              custom={(values[keyOf(command)] ?? '') !== ''}
              editing={editing === command.id}
              reason={editing === command.id ? reason : undefined}
              onEdit={() => {
                setEditing(command.id);
                setReason(undefined);
              }}
              onCapture={(event) => {
                capture(command, event);
              }}
              onRemove={() => {
                void update(keyOf(command), 'none');
              }}
              onResetOne={() => {
                void update(keyOf(command), '');
              }}
            />
          ))}
        </tbody>
      </table>
      {rows.length === 0 ? <p>{copy.noMatch}</p> : null}
      <button
        type="button"
        onClick={() => {
          void reset('shortcuts').then(() => {
            finish();
          });
        }}
      >
        {copy.restore}
      </button>
    </section>
  );
}
