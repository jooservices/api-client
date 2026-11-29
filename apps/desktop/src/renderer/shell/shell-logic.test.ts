import { describe, expect, it } from 'vitest';
import { tabCommand, type KeyLike } from './commands.js';
import { LIMITS, defaultSizes, resize } from './layout-sizes.js';
import {
  RECENTLY_CLOSED_LIMIT,
  answerClose,
  close,
  closeAll,
  closeOthers,
  closeToTheRight,
  describeTab,
  duplicate,
  edit,
  emptyTabs,
  externalChange,
  markSaved,
  openNew,
  openPreview,
  reopenClosed,
  reorder,
  resolveConflict,
  searchTabs,
  select,
  type TabState,
} from './tab-store.js';

const three = (): TabState => openNew(openNew(openNew(emptyTabs)));
const ids = (state: TabState): string[] => state.tabs.map((tab) => tab.id);
const element = (n: number): { elementId: string; title: string; method: string } => ({
  elementId: `e${String(n)}`,
  title: `Request ${String(n)}`,
  method: 'POST',
});

describe('opening tabs', () => {
  it('Given no tab, when a new tab is opened, then it is an empty GET request and becomes active', () => {
    const state = openNew(emptyTabs);
    expect(state.tabs).toHaveLength(1);
    expect(state.tabs[0]).toMatchObject({ title: 'Untitled Request', method: 'GET', preview: false, dirty: false });
    expect(state.activeId).toBe('tab-1');
  });

  it('Given sidebar items, when one is opened after another, then the italic preview tab is replaced, not added', () => {
    const first = openPreview(emptyTabs, element(1));
    const second = openPreview(first, element(2));
    expect(second.tabs).toHaveLength(1);
    expect(second.tabs[0]).toMatchObject({ elementId: 'e2', preview: true, title: 'Request 2', method: 'POST' });
    expect(second.activeId).toBe(first.activeId);
  });

  it('Given an element already open, when it is opened again, then its tab is selected', () => {
    const state = openNew(openPreview(emptyTabs, element(1)));
    expect(openPreview(state, element(1)).activeId).toBe('tab-1');
  });

  it('Given a permanent tab before the preview tab, when another element is opened, then only the preview tab is replaced', () => {
    const state = openPreview(openNew(emptyTabs), element(1));
    const next = openPreview(state, element(2));
    expect(next.tabs.map((tab) => tab.title)).toEqual(['Untitled Request', 'Request 2']);
  });

  it('Given a preview tab, when it is edited, then it becomes permanent and unsaved, and the next preview adds a tab', () => {
    const edited = edit(openPreview(emptyTabs, element(1)), 'tab-1');
    expect(edited.tabs[0]).toMatchObject({ preview: false, dirty: true });
    expect(openPreview(edited, element(2)).tabs).toHaveLength(2);
  });

  it('Given a preview tab with a conflict, when another element replaces it, then the marks are cleared', () => {
    const state = externalChange(edit(openPreview(emptyTabs, element(1)), 'tab-1'), 'e1');
    const preview = { ...state, tabs: state.tabs.map((tab) => ({ ...tab, preview: true })) };
    expect(openPreview(preview, element(2)).tabs[0]).toMatchObject({ dirty: false, conflict: false });
  });

  it('Given tabs, when an unknown id is selected, then nothing changes; a known id becomes active', () => {
    const state = three();
    expect(select(state, 'nope')).toBe(state);
    expect(select(state, 'tab-1').activeId).toBe('tab-1');
  });
});

describe('closing tabs', () => {
  it('Given a saved tab, when it is closed, then it goes to the recently closed list and a neighbour becomes active', () => {
    const state = close(three(), 'tab-3');
    expect(ids(state)).toEqual(['tab-1', 'tab-2']);
    expect(state.activeId).toBe('tab-2');
    expect(state.recentlyClosed.map((tab) => tab.id)).toEqual(['tab-3']);
  });

  it('Given an inactive tab, when it is closed, then the active tab stays', () => {
    const state = close(three(), 'tab-1');
    expect(state.activeId).toBe('tab-3');
  });

  it('Given the last tab, when it is closed, then no tab is active', () => {
    expect(close(openNew(emptyTabs), 'tab-1').activeId).toBeUndefined();
  });

  it('Given an unknown tab, when it is closed, then nothing changes', () => {
    const state = three();
    expect(close(state, 'nope')).toBe(state);
  });

  it('Given a tab with unsaved edits, when it is closed, then it asks and Cancel keeps it', () => {
    const asked = close(edit(three(), 'tab-2'), 'tab-2');
    expect(asked.pendingClose).toBe('tab-2');
    expect(asked.activeId).toBe('tab-2');
    const cancelled = answerClose(asked, 'cancel');
    expect(cancelled.pendingClose).toBeUndefined();
    expect(ids(cancelled)).toHaveLength(3);
  });

  it("Given the question, when Save is chosen, then the tab closes and is remembered; Don't save closes it without remembering", () => {
    const asked = close(edit(three(), 'tab-2'), 'tab-2');
    const saved = answerClose(asked, 'save');
    expect(ids(saved)).toEqual(['tab-1', 'tab-3']);
    expect(saved.recentlyClosed).toHaveLength(1);
    expect(saved.recentlyClosed[0]).toMatchObject({ dirty: false });
    const discarded = answerClose(asked, 'discard');
    expect(ids(discarded)).toEqual(['tab-1', 'tab-3']);
    expect(discarded.recentlyClosed).toHaveLength(0);
  });

  it('Given no pending question, when an answer arrives, then nothing changes', () => {
    const state = three();
    expect(answerClose(state, 'save')).toBe(state);
  });

  it('Given a tab with unsaved edits, when Force Close is used, then it closes without asking and is not remembered', () => {
    const state = close(edit(three(), 'tab-2'), 'tab-2', true);
    expect(ids(state)).toEqual(['tab-1', 'tab-3']);
    expect(state.pendingClose).toBeUndefined();
    expect(state.recentlyClosed).toHaveLength(0);
  });

  it('Given several tabs, when Close others, Close to the right and Close all run, then the right tabs remain', () => {
    expect(ids(closeOthers(three(), 'tab-2'))).toEqual(['tab-2']);
    expect(ids(closeToTheRight(three(), 'tab-1'))).toEqual(['tab-1']);
    expect(ids(closeAll(three()))).toEqual([]);
  });

  it('Given unsaved tabs, when Force Close All runs, then every tab closes; Close All stops at the first question', () => {
    const unsaved = edit(three(), 'tab-2');
    expect(ids(closeAll(unsaved, true))).toEqual([]);
    expect(closeAll(unsaved).pendingClose).toBe('tab-2');
    expect(ids(closeOthers(unsaved, 'tab-1', true))).toEqual(['tab-1']);
  });

  it('Given more closed tabs than the limit, when tabs are closed, then only the newest are kept', () => {
    let state = emptyTabs;
    for (let i = 0; i < RECENTLY_CLOSED_LIMIT + 3; i += 1) state = close(openNew(state), `tab-${String(i + 1)}`);
    expect(state.recentlyClosed).toHaveLength(RECENTLY_CLOSED_LIMIT);
    expect(state.recentlyClosed[0]?.id).toBe(`tab-${String(RECENTLY_CLOSED_LIMIT + 3)}`);
  });
});

describe('recently closed, duplicate and order', () => {
  it('Given closed tabs, when one is reopened, then it returns at the end with a new id and leaves the list', () => {
    const closed = close(close(three(), 'tab-3'), 'tab-2');
    const reopened = reopenClosed(closed);
    expect(reopened.tabs.at(-1)).toMatchObject({ title: 'Untitled Request', id: 'tab-4' });
    expect(reopened.activeId).toBe('tab-4');
    expect(reopened.recentlyClosed.map((tab) => tab.id)).toEqual(['tab-3']);
    expect(reopenClosed(closed, 1).recentlyClosed.map((tab) => tab.id)).toEqual(['tab-2']);
  });

  it('Given nothing closed, when reopen is asked, then nothing changes', () => {
    const state = three();
    expect(reopenClosed(state)).toBe(state);
  });

  it('Given a tab, when it is duplicated, then the copy follows it and keeps its title, method and unsaved state', () => {
    const state = duplicate(edit(three(), 'tab-1'), 'tab-1');
    expect(ids(state)).toEqual(['tab-1', 'tab-4', 'tab-2', 'tab-3']);
    expect(state.tabs[1]).toMatchObject({ dirty: true, method: 'GET', elementId: undefined });
    expect(state.activeId).toBe('tab-4');
  });

  it('Given an unknown tab, when it is duplicated, then nothing changes', () => {
    const state = three();
    expect(duplicate(state, 'nope')).toBe(state);
  });

  it('Given tabs, when one is dragged onto another, then the order changes; impossible drags change nothing', () => {
    expect(ids(reorder(three(), 'tab-1', 'tab-3'))).toEqual(['tab-2', 'tab-3', 'tab-1']);
    expect(ids(reorder(three(), 'tab-3', 'tab-1'))).toEqual(['tab-3', 'tab-1', 'tab-2']);
    const state = three();
    expect(reorder(state, 'tab-1', 'tab-1')).toBe(state);
    expect(reorder(state, 'nope', 'tab-1')).toBe(state);
    expect(reorder(state, 'tab-1', 'nope')).toBe(state);
  });

  it('Given tabs, when searched, then method and title are matched without case and an empty query lists all', () => {
    const state = openPreview(openNew(emptyTabs), element(7));
    expect(searchTabs(state, 'request 7').map((tab) => tab.id)).toEqual(['tab-2']);
    expect(searchTabs(state, 'post').map((tab) => tab.id)).toEqual(['tab-2']);
    expect(searchTabs(state, '  ')).toHaveLength(2);
  });
});

describe('conflicts and saving', () => {
  it('Given an element changed elsewhere, when the tab has unsaved edits, then it gets the conflict marker; clean tabs do not', () => {
    const base = openNew(openPreview(emptyTabs, element(1)));
    expect(externalChange(base, 'e1').tabs[0]?.conflict).toBe(false);
    const dirty = externalChange(edit(base, 'tab-1'), 'e1');
    expect(dirty.tabs[0]?.conflict).toBe(true);
    expect(dirty.tabs[1]?.conflict).toBe(false);
  });

  it('Given a conflict, when keep mine is chosen the edits stay and when take theirs is chosen they are dropped', () => {
    const conflict = externalChange(edit(openPreview(emptyTabs, element(1)), 'tab-1'), 'e1');
    expect(resolveConflict(conflict, 'tab-1', 'keepMine').tabs[0]).toMatchObject({ conflict: false, dirty: true });
    expect(resolveConflict(conflict, 'tab-1', 'takeTheirs').tabs[0]).toMatchObject({ conflict: false, dirty: false });
  });

  it('Given an unsaved tab, when it is marked saved, then the marks clear', () => {
    const state = markSaved(externalChange(edit(openPreview(emptyTabs, element(1)), 'tab-1'), 'e1'), 'tab-1');
    expect(state.tabs[0]).toMatchObject({ dirty: false, conflict: false });
  });
});

describe('pane sizes and shortcuts', () => {
  it('Given a drag, when the size changes, then it stays within the limits of the pane', () => {
    expect(resize(defaultSizes, 'leftSidebar', 40).leftSidebar).toBe(320);
    expect(resize(defaultSizes, 'leftSidebar', -1000).leftSidebar).toBe(LIMITS.leftSidebar.min);
    expect(resize(defaultSizes, 'rightRail', 1000).rightRail).toBe(LIMITS.rightRail.max);
    expect(resize(defaultSizes, 'rightRail', 10).leftSidebar).toBe(defaultSizes.leftSidebar);
  });

  const key = (overrides: Partial<KeyLike>): KeyLike => ({
    key: 't',
    ctrlKey: true,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    ...overrides,
  });

  it('Given key presses, when mapped, then Ctrl or Cmd plus T, W, Alt+W, Shift+T and Shift+A give the tab commands', () => {
    expect(tabCommand(key({}))).toBe('newTab');
    expect(tabCommand(key({ ctrlKey: false, metaKey: true }))).toBe('newTab');
    expect(tabCommand(key({ key: 'w' }))).toBe('closeTab');
    expect(tabCommand(key({ key: 'w', altKey: true }))).toBe('forceCloseTab');
    expect(tabCommand(key({ key: 'T', shiftKey: true }))).toBe('reopenClosedTab');
    expect(tabCommand(key({ key: 'a', shiftKey: true }))).toBe('searchTabs');
    expect(tabCommand(key({ key: 'P', shiftKey: true }))).toBe('openPalette');
    expect(tabCommand(key({ key: 'p' }))).toBeUndefined();
    expect(tabCommand(key({ key: 'p', shiftKey: true, altKey: true }))).toBeUndefined();
    expect(tabCommand(key({ key: 'Enter' }))).toBe('sendRequest');
    expect(tabCommand(key({ key: 'Enter', ctrlKey: false, metaKey: true }))).toBe('sendRequest');
  });

  it('Given keys without Ctrl or Cmd or without a command, when mapped, then there is no command', () => {
    expect(tabCommand(key({ ctrlKey: false }))).toBeUndefined();
    expect(tabCommand(key({ key: 'a' }))).toBeUndefined();
    expect(tabCommand(key({ key: 'x' }))).toBeUndefined();
  });
});

describe('tab follows its request', () => {
  it('Given a tab, when it is described, then its title and method change and nothing else', () => {
    const state = openNew(emptyTabs);
    const id = state.activeId ?? '';
    const next = describeTab(state, id, { title: 'List users', method: 'DELETE' });
    expect(next.tabs[0]).toMatchObject({ title: 'List users', method: 'DELETE', dirty: false, preview: false });
  });
});
