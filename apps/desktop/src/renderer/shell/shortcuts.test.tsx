// @vitest-environment jsdom
import { resolveBindings } from '@api-client/settings';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppSettingsApi } from '../features/settings/api.js';
import { useShortcutConfig } from '../features/settings/use-shortcut-config.js';
import { MainWindow } from './main-window.js';
import { isMac } from './platform.js';
import * as store from './tab-store.js';
import { defaultShortcuts, useShortcuts } from './use-shortcuts.js';
import { useZoom } from './use-zoom.js';
import { windowShortcuts } from './window-shortcuts.js';

afterEach(() => {
  cleanup();
  document.documentElement.style.zoom = '';
});

const press = (init: KeyboardEventInit): void => {
  fireEvent.keyDown(window, init);
};

describe('platform', () => {
  it('Given platform names, when checked, then only names that start with Mac are macOS', () => {
    expect(isMac('MacIntel')).toBe(true);
    expect(isMac('Win32')).toBe(false);
    expect(isMac('Linux x86_64')).toBe(false);
    expect(isMac()).toBe(false);
  });
});

describe('selecting the next and previous tab', () => {
  const three = store.openNew(store.openNew(store.openNew(store.emptyTabs)));

  it('Given three tabs, when moving by one, then the selection wraps in both directions', () => {
    expect(store.selectAdjacent(three, 1).activeId).toBe('tab-1');
    expect(store.selectAdjacent(store.selectAdjacent(three, 1), -1).activeId).toBe('tab-3');
    expect(store.selectAdjacent(store.select(three, 'tab-1'), -1).activeId).toBe('tab-3');
    expect(store.selectAdjacent(store.select(three, 'tab-2'), 1).activeId).toBe('tab-3');
  });

  it('Given no active tab, when moving, then nothing changes', () => {
    expect(store.selectAdjacent(store.emptyTabs, 1)).toBe(store.emptyTabs);
  });
});

describe('the keyboard listener', () => {
  it('Given a bound key, when pressed, then its action runs and the press is consumed; unbound keys and commands without an action do nothing', () => {
    const run = vi.fn();
    renderHook(() => {
      useShortcuts(defaultShortcuts(false), { sendRequest: run });
    });
    const consumed = !fireEvent.keyDown(window, { key: 'Enter', ctrlKey: true, cancelable: true });
    press({ key: 'x', ctrlKey: true });
    const ignored = fireEvent.keyDown(window, { key: 't', ctrlKey: true, cancelable: true });
    expect(run).toHaveBeenCalledOnce();
    expect(consumed).toBe(true);
    expect(ignored).toBe(true);
  });

  it('Given the global toggle off, when keys are pressed, then no shortcut works; turning it on makes them work', () => {
    const run = vi.fn();
    const bindings = resolveBindings({}, false);
    const { rerender } = renderHook(
      ({ enabled }) => {
        useShortcuts({ enabled, bindings }, { sendRequest: run });
      },
      { initialProps: { enabled: false } },
    );
    press({ key: 'Enter', ctrlKey: true });
    expect(run).not.toHaveBeenCalled();
    rerender({ enabled: true });
    press({ key: 'Enter', ctrlKey: true });
    expect(run).toHaveBeenCalledOnce();
  });

  it('Given a user binding, when the config changes, then the new binding runs the action and the old one does not', () => {
    const run = vi.fn();
    const { rerender } = renderHook(
      ({ values }) => {
        useShortcuts({ enabled: true, bindings: resolveBindings(values, false) }, { sendRequest: run });
      },
      { initialProps: { values: {} } },
    );
    rerender({ values: { 'shortcut.sendRequest': 'Ctrl+Alt+Enter' } });
    press({ key: 'Enter', ctrlKey: true });
    press({ key: 'Enter', ctrlKey: true, altKey: true });
    expect(run).toHaveBeenCalledOnce();
  });
});

describe('zoom', () => {
  it('Given the zoom commands, when used, then the window size changes in steps of ten percent within the limits of 50 to 200 percent and resets', () => {
    const { result } = renderHook(() => useZoom());
    expect(document.documentElement.style.zoom).toBe('1');
    act(() => {
      result.current.zoomIn();
    });
    expect(document.documentElement.style.zoom).toBe('1.1');
    act(() => {
      result.current.zoomOut();
      result.current.zoomOut();
    });
    expect(document.documentElement.style.zoom).toBe('0.9');
    for (let step = 0; step < 10; step += 1) {
      act(() => {
        result.current.zoomOut();
      });
    }
    expect(document.documentElement.style.zoom).toBe('0.5');
    for (let step = 0; step < 30; step += 1) {
      act(() => {
        result.current.zoomIn();
      });
    }
    expect(document.documentElement.style.zoom).toBe('2');
    act(() => {
      result.current.reset();
    });
    expect(document.documentElement.style.zoom).toBe('1');
  });
});

describe('the actions of the main window', () => {
  const inputs = (apply: (change: (s: store.TabState) => store.TabState) => void) => ({
    apply,
    send: vi.fn(),
    save: vi.fn(),
    saveAs: vi.fn(),
    searchTabs: vi.fn(),
    openPalette: vi.fn(),
    toggleSidebar: vi.fn(),
    zoom: { zoomIn: vi.fn(), zoomOut: vi.fn(), reset: vi.fn() },
    toggleConsole: vi.fn(),
    openSettings: vi.fn(),
    newCollection: vi.fn(),
  });

  it('Given the tab commands, when they run, then each changes the tabs and closing with no tab does nothing', () => {
    let state = store.openNew(store.emptyTabs);
    const actions = windowShortcuts(
      inputs((change) => {
        state = change(state);
      }),
    );
    actions['newTab']?.();
    expect(state.tabs).toHaveLength(2);
    actions['previousTab']?.();
    expect(state.activeId).toBe('tab-1');
    actions['nextTab']?.();
    expect(state.activeId).toBe('tab-2');
    actions['closeTab']?.();
    expect(state.tabs).toHaveLength(1);
    actions['reopenClosedTab']?.();
    expect(state.tabs).toHaveLength(2);
    actions['forceCloseTab']?.();
    actions['forceCloseTab']?.();
    actions['closeTab']?.();
    expect(state.tabs).toHaveLength(0);
  });

  it('Given the other commands, when they run, then each calls its handler', () => {
    const given = inputs(() => undefined);
    const actions = windowShortcuts(given);
    for (const [id, handler] of [
      ['sendRequest', given.send],
      ['saveRequest', given.save],
      ['saveRequestAs', given.saveAs],
      ['searchTabs', given.searchTabs],
      ['openPalette', given.openPalette],
      ['toggleSidebar', given.toggleSidebar],
      ['zoomIn', given.zoom.zoomIn],
      ['zoomOut', given.zoom.zoomOut],
      ['zoomReset', given.zoom.reset],
      ['toggleConsole', given.toggleConsole],
      ['openSettings', given.openSettings],
      ['newCollection', given.newCollection],
    ] as const) {
      actions[id]?.();
      expect(handler).toHaveBeenCalledOnce();
    }
  });
});

describe('the shortcuts of the window', () => {
  it('Given the defaults, when the shortcuts of FR-APP-05-5 are pressed, then the window does what they say', () => {
    const settings = vi.fn();
    const collection = vi.fn();
    render(<MainWindow banner={null} onOpenSettings={settings} onCreateCollection={collection} />);
    expect(screen.getAllByRole('tab', { name: /Untitled Request/ })).toHaveLength(1);
    press({ key: 't', ctrlKey: true });
    expect(screen.getAllByRole('tab', { name: /Untitled Request/ })).toHaveLength(2);
    press({ key: 'Tab', ctrlKey: true });
    press({ key: 'Tab', ctrlKey: true, shiftKey: true });
    press({ key: 'w', ctrlKey: true });
    expect(screen.getAllByRole('tab', { name: /Untitled Request/ })).toHaveLength(1);
    press({ key: 'T', ctrlKey: true, shiftKey: true });
    expect(screen.getAllByRole('tab', { name: /Untitled Request/ })).toHaveLength(2);
    press({ key: ',', ctrlKey: true });
    expect(settings).toHaveBeenCalledOnce();
    press({ key: 'n', code: 'KeyN', ctrlKey: true, altKey: true });
    expect(collection).toHaveBeenCalledOnce();
    press({ key: '\\', ctrlKey: true });
    expect(screen.queryByRole('tablist', { name: 'Element types' })).toBeNull();
    press({ key: '\\', ctrlKey: true });
    expect(screen.getByRole('tablist', { name: 'Element types' })).toBeTruthy();
    press({ key: '=', ctrlKey: true });
    expect(document.documentElement.style.zoom).toBe('1.1');
    press({ key: '-', ctrlKey: true });
    press({ key: '0', ctrlKey: true });
    expect(document.documentElement.style.zoom).toBe('1');
  });

  it('Given no tab, when Save as, Save or Send are pressed, then nothing happens', () => {
    render(<MainWindow banner={null} />);
    press({ key: 'w', ctrlKey: true });
    press({ key: 's', ctrlKey: true, shiftKey: true });
    press({ key: 's', ctrlKey: true });
    press({ key: 'Enter', ctrlKey: true });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('Given the global toggle off, when the shortcuts are pressed, then nothing happens', () => {
    render(<MainWindow banner={null} shortcuts={{ enabled: false, bindings: resolveBindings({}, false) }} />);
    press({ key: 't', ctrlKey: true });
    expect(screen.getAllByRole('tab', { name: /Untitled Request/ })).toHaveLength(1);
  });

  it('Given a window without settings, console or collections, when their shortcuts are pressed, then nothing happens', () => {
    render(<MainWindow banner={null} />);
    press({ key: ',', ctrlKey: true });
    press({ key: 'c', code: 'KeyC', ctrlKey: true, altKey: true });
    press({ key: 'n', code: 'KeyN', ctrlKey: true, altKey: true });
    expect(screen.getAllByRole('tab', { name: /Untitled Request/ })).toHaveLength(1);
  });
});

describe('the shortcuts read from the settings', () => {
  const api = (values: Record<string, unknown>, failing = false): AppSettingsApi =>
    ({
      load: () => (failing ? Promise.reject(new Error('down')) : Promise.resolve({ definitions: [], values })),
    }) as unknown as AppSettingsApi;

  it('Given no settings, when read, then the defaults of the system are used', () => {
    const { result } = renderHook(() => useShortcutConfig(undefined, false));
    expect(result.current.config.enabled).toBe(true);
    expect(result.current.config.bindings.size).toBeGreaterThan(10);
  });

  it('Given settings with a changed binding and the toggle off, when loaded and read again, then the config follows them', async () => {
    const values: Record<string, unknown> = { 'shortcuts.enabled': false, 'shortcut.sendRequest': 'Ctrl+Alt+Enter' };
    const { result } = renderHook(() => useShortcutConfig(api(values), false));
    await waitFor(() => {
      expect(result.current.config.enabled).toBe(false);
    });
    expect(result.current.config.bindings.get('sendRequest')?.alt).toBe(true);
    values['shortcuts.enabled'] = true;
    act(() => {
      result.current.refresh();
    });
    await waitFor(() => {
      expect(result.current.config.enabled).toBe(true);
    });
  });

  it('Given settings that cannot be loaded, when read, then the defaults stay', async () => {
    const failing = api({}, true);
    const { result } = renderHook(() => useShortcutConfig(failing, false));
    await act(async () => {
      await Promise.resolve();
    });
    expect(result.current.config.enabled).toBe(true);
  });

  it('Given an unmounted hook, when the settings arrive late, then nothing is updated', async () => {
    const values: Record<string, unknown> = { 'shortcuts.enabled': false };
    const { result, unmount } = renderHook(() => useShortcutConfig(api(values), false));
    unmount();
    await act(async () => {
      await Promise.resolve();
    });
    expect(result.current.config.enabled).toBe(true);
  });
});
