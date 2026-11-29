import { useEffect, useRef } from 'react';
import { tabCommand, type TabCommand } from './commands.js';
import * as store from './tab-store.js';

export interface ShortcutActions {
  readonly apply: (change: (s: store.TabState) => store.TabState) => void;
  readonly search: () => void;
  readonly send: () => void;
  readonly save: () => void;
  readonly palette: () => void;
}

/** Runs the command of a key press (tabs, search, Send); the handlers used are always the latest ones. */
function runCommand(command: TabCommand, actions: ShortcutActions): void {
  if (command === 'searchTabs') actions.search();
  else if (command === 'sendRequest') actions.send();
  else if (command === 'saveRequest') actions.save();
  else if (command === 'openPalette') actions.palette();
  else if (command === 'newTab') actions.apply(store.openNew);
  else if (command === 'reopenClosedTab') actions.apply((s) => store.reopenClosed(s));
  else actions.apply((s) => (s.activeId === undefined ? s : store.close(s, s.activeId, command === 'forceCloseTab')));
}

/** Listens for the keyboard shortcuts of the window while it is mounted. */
export function useShortcuts(actions: ShortcutActions): void {
  const latest = useRef(actions);
  useEffect(() => {
    latest.current = actions;
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      const command = tabCommand(event);
      if (command === undefined) return;
      event.preventDefault();
      runCommand(command, latest.current);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, []);
}
