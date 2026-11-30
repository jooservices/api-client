export interface Tab {
  readonly id: string;
  readonly title: string;
  readonly method: string;
  readonly elementId: string | undefined;
  /** A preview tab (italic) is replaced by the next preview and becomes permanent on edit. */
  readonly preview: boolean;
  readonly dirty: boolean;
  /** The element was changed elsewhere while this tab has unsaved edits. */
  readonly conflict: boolean;
}

export interface TabState {
  readonly tabs: readonly Tab[];
  readonly activeId: string | undefined;
  /** Tabs closed without unsaved edits, newest first. */
  readonly recentlyClosed: readonly Tab[];
  /** A close that waits for Save / Don't save / Cancel. */
  readonly pendingClose: string | undefined;
  readonly nextId: number;
}

export const RECENTLY_CLOSED_LIMIT = 25;

export const emptyTabs: TabState = {
  tabs: [],
  activeId: undefined,
  recentlyClosed: [],
  pendingClose: undefined,
  nextId: 1,
};

export interface ElementRef {
  readonly elementId: string;
  readonly title: string;
  readonly method: string;
}

function created(state: TabState, fields: Partial<Tab>): TabState {
  const tab: Tab = {
    id: `tab-${String(state.nextId)}`,
    title: 'Untitled Request',
    method: 'GET',
    elementId: undefined,
    preview: false,
    dirty: false,
    conflict: false,
    ...fields,
  };
  return { ...state, tabs: [...state.tabs, tab], activeId: tab.id, nextId: state.nextId + 1 };
}

export interface RestoredTab {
  readonly title: string;
  readonly method: string;
  readonly elementId?: string | undefined;
  readonly dirty: boolean;
}

/** The tabs a profile had open: the tab at `activeIndex` is selected; with no tabs a new empty one opens. */
export function restoreTabs(tabs: readonly RestoredTab[], activeIndex: number): TabState {
  const restored = tabs.reduce((state, tab) => created(state, tab), emptyTabs);
  const active = restored.tabs[activeIndex] ?? restored.tabs.at(-1);
  return active === undefined ? openNew(emptyTabs) : { ...restored, activeId: active.id };
}

/** A new empty HTTP request tab (the + button, Ctrl/Cmd+T). */
export function openNew(state: TabState): TabState {
  return created(state, {});
}

/** Opening an element from the sidebar: an open tab is selected, otherwise the preview tab is replaced or created. */
export function openPreview(state: TabState, element: ElementRef): TabState {
  const open = state.tabs.find((tab) => tab.elementId === element.elementId);
  if (open !== undefined) return { ...state, activeId: open.id };
  const preview = state.tabs.find((tab) => tab.preview);
  const fields = { title: element.title, method: element.method, elementId: element.elementId, preview: true };
  if (preview === undefined) return created(state, fields);
  const replaced: Tab = { ...preview, ...fields, dirty: false, conflict: false };
  return { ...state, tabs: state.tabs.map((tab) => (tab.id === preview.id ? replaced : tab)), activeId: preview.id };
}

export function select(state: TabState, id: string): TabState {
  return state.tabs.some((tab) => tab.id === id) ? { ...state, activeId: id } : state;
}

const update = (state: TabState, id: string, change: Partial<Tab>): TabState => ({
  ...state,
  tabs: state.tabs.map((tab) => (tab.id === id ? { ...tab, ...change } : tab)),
});

/** The tab follows its request: the title and the method change, nothing else. */
export function describeTab(state: TabState, id: string, fields: { title: string; method: string }): TabState {
  return update(state, id, fields);
}

/** An edit makes the tab permanent and marks it unsaved. */
export function edit(state: TabState, id: string): TabState {
  return update(state, id, { preview: false, dirty: true });
}

/** A request that was saved becomes the element of the tab: the tab shows its name and method and is no longer a preview. */
export function bindElement(state: TabState, id: string, element: ElementRef): TabState {
  return update(state, id, {
    elementId: element.elementId,
    title: element.title,
    method: element.method,
    preview: false,
    dirty: false,
    conflict: false,
  });
}

export function markSaved(state: TabState, id: string): TabState {
  return update(state, id, { dirty: false, conflict: false });
}

function remove(state: TabState, closing: Tab, remember: boolean): TabState {
  const id = closing.id;
  const index = state.tabs.indexOf(closing);
  const tabs = state.tabs.filter((tab) => tab.id !== id);
  const neighbour = tabs[Math.min(index, tabs.length - 1)];
  return {
    ...state,
    tabs,
    activeId: state.activeId === id ? neighbour?.id : state.activeId,
    recentlyClosed: remember
      ? [{ ...closing, dirty: false, conflict: false }, ...state.recentlyClosed].slice(0, RECENTLY_CLOSED_LIMIT)
      : state.recentlyClosed,
    pendingClose: state.pendingClose === id ? undefined : state.pendingClose,
  };
}

/** Close: a tab with unsaved edits waits for the user's answer; Force Close never asks. */
export function close(state: TabState, id: string, force = false): TabState {
  const tab = state.tabs.find((candidate) => candidate.id === id);
  if (tab === undefined) return state;
  if (tab.dirty && !force) return { ...state, pendingClose: id, activeId: id };
  return remove(state, tab, !tab.dirty);
}

export type CloseAnswer = 'save' | 'discard' | 'cancel';

/** The answer to Save / Don't save / Cancel for the pending close. */
export function answerClose(state: TabState, answer: CloseAnswer): TabState {
  const pending = state.tabs.find((tab) => tab.id === state.pendingClose);
  if (pending === undefined) return state;
  if (answer === 'cancel') return { ...state, pendingClose: undefined };
  return remove(state, pending, answer === 'save');
}

function closeMany(state: TabState, ids: readonly string[], force: boolean): TabState {
  return ids.reduce((current, id) => close(current, id, force), state);
}

export function closeOthers(state: TabState, keepId: string, force = false): TabState {
  return closeMany(
    state,
    state.tabs.filter((tab) => tab.id !== keepId).map((tab) => tab.id),
    force,
  );
}

export function closeToTheRight(state: TabState, id: string): TabState {
  const index = state.tabs.findIndex((tab) => tab.id === id);
  return closeMany(
    state,
    state.tabs.slice(index + 1).map((tab) => tab.id),
    false,
  );
}

export function closeAll(state: TabState, force = false): TabState {
  return closeMany(
    state,
    state.tabs.map((tab) => tab.id),
    force,
  );
}

/** A copy of the tab right after it, not tied to the element; it keeps the title, method and unsaved state. */
export function duplicate(state: TabState, id: string): TabState {
  const index = state.tabs.findIndex((tab) => tab.id === id);
  const source = state.tabs[index];
  if (source === undefined) return state;
  const copy: Tab = {
    ...source,
    id: `tab-${String(state.nextId)}`,
    elementId: undefined,
    preview: false,
    conflict: false,
  };
  const tabs = [...state.tabs];
  tabs.splice(index + 1, 0, copy);
  return { ...state, tabs, activeId: copy.id, nextId: state.nextId + 1 };
}

/** Restores the most recently closed tab (or the one at `index`) at the end of the row. */
export function reopenClosed(state: TabState, index = 0): TabState {
  const tab = state.recentlyClosed[index];
  if (tab === undefined) return state;
  const rest = state.recentlyClosed.filter((_, position) => position !== index);
  return created({ ...state, recentlyClosed: rest }, { ...tab, id: `tab-${String(state.nextId)}` });
}

export function reorder(state: TabState, from: string, to: string): TabState {
  const source = state.tabs.findIndex((tab) => tab.id === from);
  const target = state.tabs.findIndex((tab) => tab.id === to);
  const moving = state.tabs[source];
  if (moving === undefined || target === -1 || source === target) return state;
  const tabs = state.tabs.filter((tab) => tab.id !== from);
  tabs.splice(target, 0, moving);
  return { ...state, tabs };
}

/** The element changed elsewhere: a tab with unsaved edits shows the conflict marker. */
export function externalChange(state: TabState, elementId: string): TabState {
  return {
    ...state,
    tabs: state.tabs.map((tab) => (tab.elementId === elementId && tab.dirty ? { ...tab, conflict: true } : tab)),
  };
}

export type ConflictChoice = 'keepMine' | 'takeTheirs';

/** Keep mine keeps the edits and clears the marker; take theirs drops the edits. */
export function resolveConflict(state: TabState, id: string, choice: ConflictChoice): TabState {
  return update(state, id, choice === 'keepMine' ? { conflict: false } : { conflict: false, dirty: false });
}

/** The tab `step` places after the active one (negative steps go back), wrapping around; no active tab, no change. */
export function selectAdjacent(state: TabState, step: number): TabState {
  const index = state.tabs.findIndex((tab) => tab.id === state.activeId);
  if (index < 0) return state;
  return select(state, String(state.tabs.at((index + step) % state.tabs.length)?.id));
}

/** Open tabs whose method or title contains the query, in tab order. */
export function searchTabs(state: TabState, query: string): readonly Tab[] {
  const needle = query.trim().toLowerCase();
  return state.tabs.filter((tab) => `${tab.method} ${tab.title}`.toLowerCase().includes(needle));
}
