import { newHttpRequest, withName } from '@api-client/requests';
import { describe, expect, it } from 'vitest';
import { layoutOf, parseLayout, restoreWindow, serializeLayout } from './layout.js';
import * as store from './tab-store.js';

const draft = withName(newHttpRequest(), 'Edited');

/** A clean tab of element e1, an edited tab of element e2 and an edited new tab; the new tab is active. */
function state(): { tabs: store.TabState; drafts: Record<string, ReturnType<typeof newHttpRequest>> } {
  const tabs = store.restoreTabs(
    [
      { title: 'List', method: 'GET', elementId: 'e1', dirty: false },
      { title: 'Create', method: 'POST', elementId: 'e2', dirty: true },
      { title: 'Untitled Request', method: 'GET', dirty: true },
    ],
    2,
  );
  return { tabs, drafts: { 'tab-2': draft, 'tab-3': draft } };
}

describe('layout of the window', () => {
  it('Given an unsaved edit with an authorization draft, when the layout is made, then the secret is not part of it', () => {
    const { tabs, drafts } = state();
    const secret = { ...draft, auth: { type: 'bearer', fields: { token: 'top-secret' } } };
    const layout = layoutOf(tabs, { ...drafts, 'tab-3': secret }, 'w1', true);
    expect(serializeLayout(layout, 'w1')).not.toContain('top-secret');
    expect(layout.tabs[2]?.request).toMatchObject({ name: 'Edited' });
  });

  it('Given the tabs with unsaved edits, when kept with their drafts, then every tab is listed with its edit and the active one is marked', () => {
    const { tabs, drafts } = state();
    const layout = layoutOf(tabs, drafts, 'w1', true);
    expect(layout).toMatchObject({ version: 1, workspaceId: 'w1', activeIndex: 2 });
    expect(layout.tabs.map((tab) => [tab.title, tab.elementId, tab.dirty])).toEqual([
      ['List', 'e1', false],
      ['Create', 'e2', true],
      ['Untitled Request', undefined, true],
    ]);
    expect(layout.tabs[2]?.request).toEqual(draft);
  });

  it('Given the unsaved edits are not kept, when the layout is made, then edited tabs of an element stay clean and edited new tabs are dropped', () => {
    const { tabs, drafts } = state();
    const base = store.openPreview(store.emptyTabs, { elementId: 'e2', title: 'Create', method: 'POST' });
    const edited = store.edit(base, 'tab-1');
    const layout = layoutOf(edited, { 'tab-1': draft }, undefined, false);
    expect(layout.tabs).toEqual([{ title: 'Create', method: 'POST', elementId: 'e2', dirty: false }]);
    const dropped = layoutOf(tabs, drafts, undefined, false);
    expect(dropped.tabs.map((tab) => tab.title)).toEqual(['List', 'Create']);
    expect(dropped.activeIndex).toBe(0);
    expect('workspaceId' in dropped).toBe(false);
  });

  it('Given a tab with unsaved edits but no draft, when kept, then the tab is listed without a request', () => {
    const tabs = store.edit(store.openNew(store.emptyTabs), 'tab-1');
    expect(layoutOf(tabs, {}, undefined, true).tabs).toEqual([
      { title: 'Untitled Request', method: 'GET', dirty: true },
    ]);
  });

  it('Given a layout, when serialized and read again, then the same layout comes back with or without a workspace', () => {
    const { tabs, drafts } = state();
    const layout = layoutOf(tabs, drafts, undefined, true);
    expect(parseLayout(serializeLayout(layout, undefined))?.tabs).toHaveLength(3);
    expect(parseLayout(serializeLayout(layout, 'w9'))?.workspaceId).toBe('w9');
  });

  it('Given text that is missing, not JSON or not a layout, when read, then nothing is returned', () => {
    expect(parseLayout(undefined)).toBeUndefined();
    expect(parseLayout('{not json')).toBeUndefined();
    expect(parseLayout('{"version":2,"tabs":[]}')).toBeUndefined();
  });

  it('Given a layout, when the window is restored, then the tabs come back with the active one and the unsaved edits keyed by the new tab ids', () => {
    const { tabs, drafts } = state();
    const restored = restoreWindow(layoutOf(tabs, drafts, undefined, true));
    expect(restored.tabs.tabs).toHaveLength(3);
    expect(restored.tabs.activeId).toBe(restored.tabs.tabs[2]?.id);
    expect(Object.keys(restored.drafts)).toHaveLength(2);
    expect(restored.tabs.tabs.filter((tab) => tab.dirty)).toHaveLength(2);
  });

  it('Given a layout without tabs or with an active index out of range, when restored, then a new tab opens or the last tab is active', () => {
    expect(restoreWindow({ version: 1, activeIndex: 0, tabs: [] }).tabs.tabs).toHaveLength(1);
    const last = restoreWindow({
      version: 1,
      activeIndex: 7,
      tabs: [
        { title: 'A', method: 'GET', dirty: false },
        { title: 'B', method: 'GET', dirty: false },
      ],
    });
    expect(last.tabs.tabs.find((tab) => tab.id === last.tabs.activeId)?.title).toBe('B');
  });
});
