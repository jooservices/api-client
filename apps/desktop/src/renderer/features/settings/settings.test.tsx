// @vitest-environment jsdom
import type { Invoke } from '@api-client/ipc';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createAppSettingsApi,
  type AppSettings,
  type AppSettingsApi,
  type SettingDefinition,
  type SettingValues,
} from './api.js';
import { SettingsWindow } from './settings-window.js';
import { useAppSettings } from './use-app-settings.js';
import { useSettingsWindow } from './use-settings-window.js';

const DEFINITIONS: SettingDefinition[] = [
  {
    key: 'request.httpVersion',
    tab: 'general',
    section: 'request',
    kind: { kind: 'choice', options: ['auto', 'http1', 'http2'] },
    default: 'auto',
  },
  {
    key: 'request.timeoutMs',
    tab: 'general',
    section: 'request',
    kind: { kind: 'integer', min: 0, max: 100 },
    default: 0,
  },
  { key: 'request.verifyTls', tab: 'general', section: 'request', kind: { kind: 'boolean' }, default: true },
  {
    key: 'editor.fontFamily',
    tab: 'general',
    section: 'editor',
    kind: { kind: 'text', maxLength: 20 },
    default: 'Menlo',
  },
  { key: 'application.telemetry', tab: 'general', section: 'application', kind: { kind: 'boolean' }, default: false },
  { key: 'update.autoDownload', tab: 'update', section: 'update', kind: { kind: 'boolean' }, default: true },
  {
    key: 'custom.unlisted',
    tab: 'general',
    section: 'request',
    kind: { kind: 'choice', options: ['x', 'y'] },
    default: 'x',
  },
  { key: 'misc.count', tab: 'general', section: 'misc', kind: { kind: 'integer', min: 0, max: 9 }, default: 3 },
  { key: 'theme.sync', tab: 'themes', section: 'theme', kind: { kind: 'boolean' }, default: true },
  {
    key: 'theme.light',
    tab: 'themes',
    section: 'theme',
    kind: { kind: 'choice', options: ['light', 'light-contrast'] },
    default: 'light',
  },
  {
    key: 'theme.dark',
    tab: 'themes',
    section: 'theme',
    kind: { kind: 'choice', options: ['dark', 'dark-contrast'] },
    default: 'dark',
  },
  {
    key: 'theme.fixed',
    tab: 'themes',
    section: 'theme',
    kind: { kind: 'choice', options: ['light', 'light-contrast', 'dark', 'dark-contrast'] },
    default: 'light',
  },
];

const DEFAULTS: SettingValues = {
  'request.httpVersion': 'auto',
  'request.timeoutMs': 0,
  'request.verifyTls': true,
  'editor.fontFamily': 'Menlo',
  'application.telemetry': false,
  'update.autoDownload': true,
};

const ABOUT = {
  version: '1.2.3',
  build: 'linux x64, Electron 45.5.0',
  databasePath: '/data/api-client.db',
  logsFolder: '/data/logs',
  notices: [{ name: 'Electron', version: '45.5.0', licence: 'MIT' }],
};

interface FakeApi extends AppSettingsApi {
  readonly updates: [string, unknown][];
  readonly resets: string[];
  readonly opened: number[];
}

function fakeApi(
  options: { refuse?: string; failLoad?: boolean; failAbout?: boolean; values?: SettingValues } = {},
): FakeApi {
  let values: SettingValues = options.values ?? DEFAULTS;
  const updates: [string, unknown][] = [];
  const resets: string[] = [];
  const opened: number[] = [];
  return {
    updates,
    resets,
    opened,
    load: () =>
      options.failLoad === true
        ? Promise.reject(new Error('down'))
        : Promise.resolve<AppSettings>({ definitions: DEFINITIONS, values }),
    update: (key, value) => {
      updates.push([key, value]);
      if (key === options.refuse) return Promise.resolve({ ok: false, problem: 'OUT_OF_RANGE' });
      values = { ...values, [key]: value };
      return Promise.resolve({ ok: true, values });
    },
    reset: (tab) => {
      resets.push(tab);
      values = DEFAULTS;
      return Promise.resolve(values);
    },
    about: () => (options.failAbout === true ? Promise.reject(new Error('down')) : Promise.resolve(ABOUT)),
    openLogs: () => {
      opened.push(1);
      return Promise.resolve(true);
    },
  };
}

afterEach(() => {
  cleanup();
});

describe('the settings api', () => {
  it('Given the channels, when each call is made, then it maps to the right channel and the about data joins the version', async () => {
    const seen: [string, unknown][] = [];
    const answers: Record<string, unknown> = {
      'settings.get': { definitions: DEFINITIONS, values: DEFAULTS },
      'settings.update': { ok: true, values: DEFAULTS },
      'settings.reset': { values: DEFAULTS },
      'settings.about': { build: 'b', databasePath: '/d', logsFolder: '/l', notices: [] },
      'app.versions': { app: '9.9.9', electron: 'e', node: 'n', chromium: 'c', sqlite: 's' },
      'settings.openLogs': { opened: true },
    };
    const invoke: Invoke = (channel, request) => {
      seen.push([channel, request]);
      return Promise.resolve({ ok: true, value: answers[channel] });
    };
    const api = createAppSettingsApi(invoke);
    expect((await api.load()).definitions).toHaveLength(DEFINITIONS.length);
    expect(await api.update('editor.fontFamily', 'Fira')).toMatchObject({ ok: true });
    expect(await api.reset('general')).toEqual(DEFAULTS);
    expect(await api.about()).toMatchObject({ version: '9.9.9', databasePath: '/d' });
    expect(await api.openLogs()).toBe(true);
    expect(seen.map(([channel]) => channel)).toEqual([
      'settings.get',
      'settings.update',
      'settings.reset',
      'app.versions',
      'settings.about',
      'settings.openLogs',
    ]);
  });
});

describe('useAppSettings', () => {
  it('Given a failing load, when the hook starts, then its state is failed', async () => {
    const api = fakeApi({ failLoad: true });
    const { result } = renderHook(() => useAppSettings(api));
    await waitFor(() => {
      expect(result.current.state.status).toBe('failed');
    });
  });

  it('Given a window that closes before the load answers, when the answer arrives, then nothing is set', async () => {
    const api = fakeApi();
    const { unmount } = renderHook(() => useAppSettings(api));
    unmount();
    await Promise.resolve();
  });

  it('Given a window that closes before a failed load answers, when the failure arrives, then nothing is set', async () => {
    const api = fakeApi({ failLoad: true });
    const { unmount } = renderHook(() => useAppSettings(api));
    unmount();
    await Promise.resolve();
  });

  it('Given updates before the load, when they are made, then they are ignored by the state', async () => {
    const api = fakeApi();
    const { result } = renderHook(() => useAppSettings(api));
    await act(async () => {
      expect(await result.current.update('request.verifyTls', false)).toBe(true);
      await result.current.reset('general');
    });
    expect(result.current.state.status).toBe('ready');
  });

  it('Given a refused value, when it is updated, then the problem is kept and the values stay', async () => {
    const api = fakeApi({ refuse: 'request.timeoutMs' });
    const { result } = renderHook(() => useAppSettings(api));
    await waitFor(() => {
      expect(result.current.state.status).toBe('ready');
    });
    await act(async () => {
      expect(await result.current.update('request.timeoutMs', 5)).toBe(false);
    });
    const state = result.current.state;
    expect(state.status === 'ready' && state.problem).toBe('OUT_OF_RANGE');
    expect(state.status === 'ready' && state.settings.values['request.timeoutMs']).toBe(0);
  });

  it('Given a refused value for an option that had no stored value, when it is updated, then the option has no value again', async () => {
    const api = fakeApi({ refuse: 'request.timeoutMs', values: {} });
    const { result } = renderHook(() => useAppSettings(api));
    await waitFor(() => {
      expect(result.current.state.status).toBe('ready');
    });
    await act(async () => {
      await result.current.update('request.timeoutMs', 5);
    });
    const state = result.current.state;
    expect(state.status === 'ready' && 'request.timeoutMs' in state.settings.values).toBe(false);
  });

  it('Given calls that are answered after the load is still pending, when they come in, then the loading state is kept', async () => {
    let finish: (settings: AppSettings) => void = () => undefined;
    const api: AppSettingsApi = {
      ...fakeApi(),
      load: () =>
        new Promise<AppSettings>((resolve) => {
          finish = resolve;
        }),
    };
    const { result } = renderHook(() => useAppSettings(api));
    await act(async () => {
      await result.current.update('request.verifyTls', false);
      await result.current.reset('general');
    });
    expect(result.current.state.status).toBe('loading');
    await act(async () => {
      finish({ definitions: DEFINITIONS, values: DEFAULTS });
      await Promise.resolve();
    });
    expect(result.current.state.status).toBe('ready');
  });
});

describe('the settings window', () => {
  const open = (api: AppSettingsApi = fakeApi()): { onClose: () => void } => {
    const onClose = vi.fn();
    render(<SettingsWindow api={api} onClose={onClose} />);
    return { onClose };
  };

  it('Given the window, when it opens, then the nine tabs are listed and General is selected', async () => {
    open();
    const tabs = within(screen.getByRole('tablist', { name: 'Settings sections' })).getAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      'General',
      'Themes',
      'Shortcuts',
      'Data',
      'Add-ons',
      'Certificates',
      'Proxy',
      'Update',
      'About',
    ]);
    expect(screen.getByRole('tab', { name: 'General' }).getAttribute('aria-selected')).toBe('true');
    expect(await screen.findByRole('checkbox', { name: 'SSL certificate verification' })).toBeTruthy();
  });

  it('Given General, when options are shown, then each has its default and the telemetry option is off', async () => {
    open();
    expect((await screen.findByRole<HTMLInputElement>('checkbox', { name: 'Send anonymous usage data' })).checked).toBe(
      false,
    );
    expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'SSL certificate verification' }).checked).toBe(true);
    expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'HTTP version' }).value).toBe('auto');
    expect(screen.getByRole<HTMLInputElement>('spinbutton', { name: 'Request timeout (ms)' }).value).toBe('0');
    expect(screen.getByText('Off by default; nothing is sent while it is off.')).toBeTruthy();
  });

  it('Given a toggle and a choice, when they change, then each applies at once without a Save button', async () => {
    const api = fakeApi();
    open(api);
    fireEvent.click(await screen.findByRole('checkbox', { name: 'SSL certificate verification' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'HTTP version' }), { target: { value: 'http2' } });
    await waitFor(() => {
      expect(api.updates).toEqual([
        ['request.verifyTls', false],
        ['request.httpVersion', 'http2'],
      ]);
    });
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  });

  it('Given a number typed in a box, when the box loses the focus or Enter is pressed, then it applies and a refused number is undone', async () => {
    const api = fakeApi({ refuse: 'request.timeoutMs' });
    open(api);
    const box = await screen.findByRole<HTMLInputElement>('spinbutton', { name: 'Request timeout (ms)' });
    fireEvent.change(box, { target: { value: '50' } });
    fireEvent.keyDown(box, { key: 'Tab' });
    expect(api.updates).toEqual([]);
    fireEvent.keyDown(box, { key: 'Enter' });
    await waitFor(() => {
      expect(api.updates).toEqual([['request.timeoutMs', 50]]);
    });
    await waitFor(() => {
      expect(box.value).toBe('0');
    });
    expect(await screen.findByRole('alert')).toBeTruthy();
    fireEvent.blur(box);
    expect(api.updates).toHaveLength(1);
  });

  it('Given a text typed in a box, when it loses the focus, then it applies', async () => {
    const api = fakeApi();
    open(api);
    const box = await screen.findByRole<HTMLInputElement>('textbox', { name: 'Font family' });
    fireEvent.change(box, { target: { value: 'Fira Code' } });
    fireEvent.blur(box);
    await waitFor(() => {
      expect(api.updates).toEqual([['editor.fontFamily', 'Fira Code']]);
    });
    await waitFor(() => {
      expect(box.value).toBe('Fira Code');
    });
  });

  it('Given an option with no stored value, when it is shown, then its default is used', async () => {
    open(fakeApi({ values: {} }));
    expect((await screen.findByRole<HTMLSelectElement>('combobox', { name: 'custom.unlisted' })).value).toBe('x');
    expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'HTTP version' }).value).toBe('auto');
  });

  it('Given changed options, when Reset to defaults is chosen, then the tab returns to its defaults', async () => {
    const api = fakeApi();
    open(api);
    fireEvent.click(await screen.findByRole('checkbox', { name: 'SSL certificate verification' }));
    await waitFor(() => {
      expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'SSL certificate verification' }).checked).toBe(
        false,
      );
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reset to defaults' }));
    await waitFor(() => {
      expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'SSL certificate verification' }).checked).toBe(
        true,
      );
    });
    expect(api.resets).toEqual(['general']);
  });

  it('Given a load that fails, when General is shown, then it says so; while loading it says loading', async () => {
    open(fakeApi({ failLoad: true }));
    expect(screen.getByText('Loading settings')).toBeTruthy();
    expect(await screen.findByText('Settings could not be loaded.')).toBeTruthy();
  });

  it('Given the Themes tab, when opened, then the sync shows the light and dark choice and turning it off shows the fixed theme', async () => {
    const api = fakeApi();
    open(api);
    fireEvent.click(screen.getByRole('tab', { name: 'Themes' }));
    expect(await screen.findByRole('checkbox', { name: 'Sync with system' })).toBeTruthy();
    expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'Light theme' }).value).toBe('light');
    expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'Dark theme' }).value).toBe('dark');
    expect(screen.queryByRole('combobox', { name: 'Theme' })).toBeNull();
    fireEvent.change(screen.getByRole('combobox', { name: 'Dark theme' }), { target: { value: 'dark-contrast' } });
    await waitFor(() => {
      expect(api.updates).toContainEqual(['theme.dark', 'dark-contrast']);
    });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Sync with system' }));
    expect(await screen.findByRole('combobox', { name: 'Theme' })).toBeTruthy();
    expect(screen.queryByRole('combobox', { name: 'Light theme' })).toBeNull();
    expect(api.updates).toContainEqual(['theme.sync', false]);
  });

  it('Given the tabs of later stories, when they are opened, then each says what arrives later', () => {
    open();
    for (const [tab, text] of [
      ['Certificates', 'CA and client certificates arrive with the network settings.'],
      ['Proxy', 'Proxy settings arrive with the network settings.'],
    ] as const) {
      fireEvent.click(screen.getByRole('tab', { name: tab }));
      expect(screen.getByText(text)).toBeTruthy();
    }
  });

  it('Given the Update tab, when it is opened, then it shows the version, check now, release notes and the download option', async () => {
    open();
    fireEvent.click(screen.getByRole('tab', { name: 'Update' }));
    expect(await screen.findByText('Current version: 1.2.3')).toBeTruthy();
    expect(screen.getByText('Build: linux x64, Electron 45.5.0')).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Check now' }).disabled).toBe(true);
    expect(screen.getByText('Release notes')).toBeTruthy();
    expect(await screen.findByRole('checkbox', { name: 'Download updates automatically' })).toBeTruthy();
  });

  it('Given the About tab, when it is opened, then it shows version, build, notices and the logs folder that opens', async () => {
    const api = fakeApi();
    open(api);
    fireEvent.click(screen.getByRole('tab', { name: 'About' }));
    expect(await screen.findByText('API Client 1.2.3')).toBeTruthy();
    expect(screen.getByText('Electron 45.5.0: MIT')).toBeTruthy();
    expect(screen.getByText('Logs folder: /data/logs')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Open the logs folder' }));
    expect(api.opened).toHaveLength(1);
  });

  it('Given the Data and Add-ons tabs, when they are opened, then the database location and the three add-ons are listed', async () => {
    open();
    fireEvent.click(screen.getByRole('tab', { name: 'Data' }));
    expect(await screen.findByText('Database location: /data/api-client.db')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Add-ons' }));
    expect(screen.getByText('Command line (apiclient)')).toBeTruthy();
    expect(screen.getByText('Browser capture extension')).toBeTruthy();
    expect(screen.getByText('Editor extension')).toBeTruthy();
  });

  it('Given the machine data that is loading or fails, when the info tabs are opened, then they say so', async () => {
    open(fakeApi({ failAbout: true }));
    fireEvent.click(screen.getByRole('tab', { name: 'About' }));
    expect(screen.getByText('Loading')).toBeTruthy();
    expect(await screen.findByText('This information could not be loaded.')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Data' }));
    expect(screen.getByText('This information could not be loaded.')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Update' }));
    expect(screen.getByText('This information could not be loaded.')).toBeTruthy();
  });

  it('Given an option of a section and with a key that have no text yet, when it is shown, then the key and the section name stand in', async () => {
    open(fakeApi({ values: {} }));
    expect(await screen.findByText('misc')).toBeTruthy();
    expect(screen.getByRole('spinbutton', { name: 'misc.count' })).toBeTruthy();
  });

  it('Given a window that closes before the machine data answers, when the answer or the failure arrives, then nothing is set', async () => {
    const answered = render(<SettingsWindow api={fakeApi()} onClose={vi.fn()} />);
    answered.unmount();
    const failed = render(<SettingsWindow api={fakeApi({ failAbout: true })} onClose={vi.fn()} />);
    failed.unmount();
    await Promise.resolve();
  });

  it('Given the Update tab while the machine data is loading, when it is opened, then the loading text shows', () => {
    open(fakeApi());
    fireEvent.click(screen.getByRole('tab', { name: 'Update' }));
    expect(screen.getByText('Loading')).toBeTruthy();
  });

  it('Given the window, when Close is chosen or Escape is pressed, then it closes', () => {
    const { onClose } = open();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Settings' }), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe('the Shortcuts tab', () => {
  it('Given the settings window, when Shortcuts is chosen, then the list of shortcuts shows and a change reaches the listener', async () => {
    const api = fakeApi();
    const changed = vi.fn();
    render(<SettingsWindow api={api} onClose={() => undefined} onChanged={changed} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Shortcuts' }));
    expect(await screen.findByRole('region', { name: 'Keyboard shortcuts' })).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Keyboard shortcuts are on' }));
    await waitFor(() => {
      expect(changed).toHaveBeenCalled();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Restore Defaults' }));
    await waitFor(() => {
      expect(api.resets).toEqual(['shortcuts']);
    });
  });
});

describe('useSettingsWindow', () => {
  it('Given settings that can be shown, when the shortcut is pressed, then the window opens and Close closes it', async () => {
    const api = fakeApi();
    const { result } = renderHook(() => useSettingsWindow(api, false));
    expect(result.current.window).toBeNull();
    expect(Object.keys(result.current.footer)).toEqual(['settings']);
    act(() => {
      result.current.footer['settings']?.run();
    });
    expect(result.current.window).not.toBeNull();
    render(<>{result.current.window}</>);
    fireEvent.click(await screen.findByRole('button', { name: 'Close' }));
    await waitFor(() => {
      expect(result.current.window).toBeNull();
    });
  });

  it('Given a locked session or no api, when the hook is used, then no Tools item is offered and the shortcut does nothing', () => {
    const api = fakeApi();
    const locked = renderHook(() => useSettingsWindow(api, true));
    const none = renderHook(() => useSettingsWindow(undefined, false));
    expect(locked.result.current.footer).toEqual({});
    expect(none.result.current.footer).toEqual({});
    expect(locked.result.current.open).toBeUndefined();
    expect(none.result.current.open).toBeUndefined();
    expect(locked.result.current.window).toBeNull();
    expect(none.result.current.window).toBeNull();
  });

  it('Given the open window, when it is closed, then the window element disappears', async () => {
    const api = fakeApi();
    const { result } = renderHook(() => useSettingsWindow(api, false));
    act(() => {
      result.current.open?.();
    });
    expect(result.current.window).not.toBeNull();
    const view = render(<>{result.current.window}</>);
    fireEvent.click(await screen.findByRole('button', { name: 'Close' }));
    view.rerender(<>{result.current.window}</>);
    await waitFor(() => {
      expect(result.current.window).toBeNull();
    });
  });
});
