import type { FooterHandler } from './footer-commands.js';
import type { Tab, TabState } from './tab-store.js';
import { defaultShortcuts, useShortcuts, type ShortcutActions, type ShortcutConfig } from './use-shortcuts.js';
import { useZoom } from './use-zoom.js';
import { windowShortcuts } from './window-shortcuts.js';

export interface MainShortcutInputs {
  /** The shortcuts of the window; the defaults of the system when absent. */
  readonly shortcuts: ShortcutConfig | undefined;
  readonly apply: (change: (s: TabState) => TabState) => void;
  /** The active tab; the commands of a tab do nothing without one. */
  readonly active: Tab | undefined;
  readonly send: (tab: Tab) => void;
  readonly save: (tab: Tab) => void;
  readonly saveAs: (tab: Tab) => void;
  readonly searchTabs: () => void;
  readonly openPalette: () => void;
  readonly toggleSidebar: () => void;
  readonly console: FooterHandler | undefined;
  readonly openSettings: (() => void) | undefined;
  readonly newCollection: (() => void) | undefined;
  readonly search?: (() => void) | undefined;
  readonly findAndReplace?: (() => void) | undefined;
}

export interface MainShortcuts {
  readonly config: ShortcutConfig;
  /** What each command does in the window; the command palette runs the same actions. */
  readonly actions: ShortcutActions;
}

/** The keyboard shortcuts of the main window: the zoom, the actions of every command and the listener. */
export function useWindowShortcuts(input: MainShortcutInputs): MainShortcuts {
  const zoom = useZoom();
  const { active } = input;
  const onActive = (run: (tab: Tab) => void) => (): void => {
    if (active !== undefined) run(active);
  };
  const config = input.shortcuts ?? defaultShortcuts();
  const actions = windowShortcuts({
    apply: input.apply,
    send: onActive(input.send),
    save: onActive(input.save),
    saveAs: onActive(input.saveAs),
    searchTabs: input.searchTabs,
    openPalette: input.openPalette,
    toggleSidebar: input.toggleSidebar,
    zoom,
    toggleConsole: input.console?.run,
    openSettings: input.openSettings,
    newCollection: input.newCollection,
    search: input.search,
    findAndReplace: input.findAndReplace,
  });
  useShortcuts(config, actions);
  return { config, actions };
}
