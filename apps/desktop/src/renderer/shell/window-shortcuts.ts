import * as store from './tab-store.js';
import type { ShortcutActions } from './use-shortcuts.js';
import type { Zoom } from './use-zoom.js';

export interface WindowShortcutInputs {
  readonly apply: (change: (s: store.TabState) => store.TabState) => void;
  readonly send: () => void;
  readonly save: () => void;
  readonly saveAs: () => void;
  readonly searchTabs: () => void;
  readonly openPalette: () => void;
  readonly toggleSidebar: () => void;
  readonly zoom: Zoom;
  /** Absent when the window cannot do it, so the shortcut does nothing. */
  readonly toggleConsole: (() => void) | undefined;
  readonly openSettings: (() => void) | undefined;
  readonly newCollection: (() => void) | undefined;
  /** The search box and the find and replace panel; absent when the window has no search. */
  readonly search?: (() => void) | undefined;
  readonly findAndReplace?: (() => void) | undefined;
}

/** What each shortcut command does in the main window. Commands of epics that are not delivered have no action. */
export function windowShortcuts(input: WindowShortcutInputs): ShortcutActions {
  const { apply } = input;
  return {
    newTab: () => {
      apply(store.openNew);
    },
    closeTab: () => {
      apply((s) => store.close(s, String(s.activeId), false));
    },
    forceCloseTab: () => {
      apply((s) => store.close(s, String(s.activeId), true));
    },
    reopenClosedTab: () => {
      apply((s) => store.reopenClosed(s));
    },
    nextTab: () => {
      apply((s) => store.selectAdjacent(s, 1));
    },
    previousTab: () => {
      apply((s) => store.selectAdjacent(s, -1));
    },
    sendRequest: input.send,
    saveRequest: input.save,
    saveRequestAs: input.saveAs,
    searchTabs: input.searchTabs,
    openPalette: input.openPalette,
    toggleSidebar: input.toggleSidebar,
    zoomIn: input.zoom.zoomIn,
    zoomOut: input.zoom.zoomOut,
    zoomReset: input.zoom.reset,
    toggleConsole: input.toggleConsole,
    openSettings: input.openSettings,
    newCollection: input.newCollection,
    search: input.search,
    findAndReplace: input.findAndReplace,
  };
}
