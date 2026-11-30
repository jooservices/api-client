import { commandOfEvent, resolveBindings, type Binding } from '@api-client/settings';
import { useEffect, useRef } from 'react';
import { isMac } from './platform.js';

export interface ShortcutConfig {
  /** The global toggle of Settings > Shortcuts: with it off no shortcut works. */
  readonly enabled: boolean;
  readonly bindings: ReadonlyMap<string, Binding>;
}

/** The shortcuts before the settings are loaded, and for windows without settings: the defaults of the system. */
export function defaultShortcuts(mac: boolean = isMac()): ShortcutConfig {
  return { enabled: true, bindings: resolveBindings({}, mac) };
}

/** What each command does in this window, by command id; a command without an action does nothing. */
export type ShortcutActions = Readonly<Partial<Record<string, () => void>>>;

/** Listens for the keyboard shortcuts of the window while it is mounted; the latest config and actions always apply. */
export function useShortcuts(config: ShortcutConfig, actions: ShortcutActions): void {
  const latest = useRef({ config, actions });
  useEffect(() => {
    latest.current = { config, actions };
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      const { config: current, actions: handlers } = latest.current;
      if (!current.enabled) return;
      const id = commandOfEvent(event, current.bindings);
      const run = id === undefined ? undefined : handlers[id];
      if (run === undefined) return;
      event.preventDefault();
      run();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, []);
}
