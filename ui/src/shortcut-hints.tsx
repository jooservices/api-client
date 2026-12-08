import { createContext, useContext, type ReactNode } from 'react';

/** The shortcut text of each command that has one now, by command id (for example `sendRequest` to `Ctrl+Enter`). */
export type ShortcutHints = ReadonlyMap<string, string>;

const NO_HINTS: ShortcutHints = new Map();
const HintsContext = createContext<ShortcutHints>(NO_HINTS);

/** The tooltip of a button: its name and the shortcut of the command it runs; undefined when the command has none. */
export function commandTitle(hints: ShortcutHints, commandId: string, label: string): string | undefined {
  const hint = hints.get(commandId);
  return hint === undefined ? undefined : `${label} (${hint})`;
}

/** Supplies the shortcuts from the command registry to every button of the subtree (BR FR-UX-01-10). */
export function ShortcutHintsProvider({
  hints,
  children,
}: {
  readonly hints: ShortcutHints;
  readonly children: ReactNode;
}): ReactNode {
  return <HintsContext.Provider value={hints}>{children}</HintsContext.Provider>;
}

/** The tooltip of a button that runs a command, with the shortcut the user has now; undefined shows no tooltip. */
export function useCommandTitle(commandId: string, label: string): string | undefined {
  return commandTitle(useContext(HintsContext), commandId, label);
}
