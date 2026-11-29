// @vitest-environment jsdom
import { newHttpRequest } from '@api-client/requests';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { SavedApi } from '../features/request/saved-api.js';
import * as store from './tab-store.js';
import { useSavedRequests, type SaveSupport } from './use-saved-requests.js';

const tab: store.Tab = {
  id: 'tab-1',
  title: 'Untitled Request',
  method: 'GET',
  elementId: undefined,
  preview: false,
  dirty: false,
  conflict: false,
};
const state: store.TabState = { ...store.emptyTabs, tabs: [tab], activeId: tab.id };

const inputs = (support: SaveSupport | undefined) => ({
  support,
  state,
  apply: vi.fn(),
  drafts: {},
  requestOf: () => newHttpRequest(),
  loadDraft: vi.fn(),
});

describe('saved requests without support', () => {
  it('Given a window that cannot save, when the hook is used, then save, save as and documentation do nothing and there is no path', () => {
    const { result } = renderHook(() => useSavedRequests(inputs(undefined)));
    result.current.save(tab);
    expect(result.current.dialog).toBeNull();
    expect(result.current.breadcrumb(undefined)).toEqual([]);
    expect(result.current.breadcrumb('x')).toEqual([]);
    expect(result.current.details('x')).toBeUndefined();
    result.current.setDescription('x', 'text');
    expect(result.current.autosave).toBe(false);
  });
});

describe('saved requests with support', () => {
  const api: SavedApi = {
    read: () => Promise.resolve({ ok: false, message: 'missing' }),
    save: () => Promise.resolve({ ok: false, message: 'no' }),
    update: () => Promise.resolve({ ok: false, message: 'no' }),
  };
  const support: SaveSupport = {
    api,
    nodes: [],
    onSaved: () => Promise.resolve(),
    createContainer: () => Promise.resolve(undefined),
    onDescription: () => Promise.resolve(),
  };

  it('Given a request that was not read, when its documentation is set, then nothing is stored', () => {
    const onDescription = vi.fn(() => Promise.resolve());
    const { result } = renderHook(() => useSavedRequests(inputs({ ...support, onDescription })));
    result.current.setDescription('unknown', 'text');
    expect(onDescription).not.toHaveBeenCalled();
  });
});
