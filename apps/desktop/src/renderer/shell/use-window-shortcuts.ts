import type { FooterHandler } from './footer-commands.js';
import type { Tab, TabState } from './tab-store.js';
import { defaultShortcuts, useShortcuts, type ShortcutConfig } from './use-shortcuts.js';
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
}

/** The keyboard shortcuts of the main window: the zoom, the actions of every command and the listener. */
export function useWindowShortcuts(input: MainShortcutInputs): void {
  const zoom = useZoom();
  const { active } = input;
  const onActive = (run: (tab: Tab) => void) => (): void => {
    if (active !== undefined) run(active);
  };
  useShortcuts(
    input.shortcuts ?? defaultShortcuts(),
    windowShortcuts({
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
    }),
  );
}
