// @vitest-environment jsdom
import type { Invoke } from '@api-client/ipc';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createAppSettingsApi,
  type AppSettings,
  type AppSettingsApi,
  type EmbeddedFileInfo,
  type SettingDefinition,
  type SettingValues,
} from './api.js';
import type { CertificatesApi } from '../certificates/api.js';
import type { ProxyApi } from '../proxy/api.js';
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
  {
    key: 'workingDirectory.path',
    tab: 'general',
    section: 'workingDirectory',
    kind: { kind: 'text', maxLength: 1024 },
    default: '',
  },
  {
    key: 'workingDirectory.readOutside',
    tab: 'general',
    section: 'workingDirectory',
    kind: { kind: 'boolean' },
    default: false,
  },
  { key: 'certificates.caEnabled', tab: 'certificates', section: 'ca', kind: { kind: 'boolean' }, default: false },
  {
    key: 'certificates.caPath',
    tab: 'certificates',
    section: 'ca',
    kind: { kind: 'text', maxLength: 1024 },
    default: '',
  },
  { key: 'proxy.useSystem', tab: 'proxy', section: 'system', kind: { kind: 'boolean' }, default: true },
  { key: 'proxy.customEnabled', tab: 'proxy', section: 'custom', kind: { kind: 'boolean' }, default: false },
  { key: 'proxy.host', tab: 'proxy', section: 'custom', kind: { kind: 'text', maxLength: 253 }, default: '' },
  { key: 'proxy.authEnabled', tab: 'proxy', section: 'auth', kind: { kind: 'boolean' }, default: false },
  { key: 'proxy.username', tab: 'proxy', section: 'auth', kind: { kind: 'text', maxLength: 256 }, default: '' },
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
  options: {
    refuse?: string;
    failLoad?: boolean;
    failAbout?: boolean;
    values?: SettingValues;
    embedded?: readonly EmbeddedFileInfo[];
  } = {},
): FakeApi {
  let values: SettingValues = options.values ?? DEFAULTS;
  const updates: [string, unknown][] = [];
  const resets: string[] = [];
  const opened: number[] = [];
  let embedded: readonly EmbeddedFileInfo[] = options.embedded ?? [];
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
    defaultWorkingDirectory: () => Promise.resolve('/home/ann/Documents/API Client'),
    chooseWorkingDirectory: () => Promise.resolve('/home/ann/projects'),
    embeddedFiles: () => Promise.resolve(embedded),
    renameEmbedded: (id, name) => {
      if (name.includes('/')) return Promise.resolve({ ok: false, problem: 'A file name cannot contain a slash.' });
      embedded = embedded.map((file) => (file.id === id ? { ...file, name } : file));
      return Promise.resolve({ ok: true, files: embedded });
    },
    removeEmbedded: (id) => {
      embedded = embedded.filter((file) => file.id !== id);
      return Promise.resolve(embedded);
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
      'files.defaults': { workingDirectory: '/home/ann/Documents/API Client' },
      'files.chooseDirectory': { path: '/home/ann/projects' },
      'files.listEmbedded': { files: [] },
      'files.renameEmbedded': { ok: true, files: [] },
      'files.removeEmbedded': { files: [] },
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
    expect(await api.defaultWorkingDirectory()).toBe('/home/ann/Documents/API Client');
    expect(await api.chooseWorkingDirectory()).toBe('/home/ann/projects');
    expect(await api.embeddedFiles()).toEqual([]);
    expect(await api.renameEmbedded('e1', 'new.csv')).toEqual({ ok: true, files: [] });
    expect(await api.removeEmbedded('e1')).toEqual([]);
    expect(seen.map(([channel]) => channel)).toEqual([
      'settings.get',
      'settings.update',
      'settings.reset',
      'app.versions',
      'settings.about',
      'settings.openLogs',
      'files.defaults',
      'files.chooseDirectory',
      'files.listEmbedded',
      'files.renameEmbedded',
      'files.removeEmbedded',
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

  it('Given the Certificates tab, when it is opened, then the CA options are shown with their defaults and a change applies at once', async () => {
    const api = fakeApi();
    open(api);
    fireEvent.click(screen.getByRole('tab', { name: 'Certificates' }));
    const toggle = await screen.findByRole<HTMLInputElement>('checkbox', { name: 'CA certificates' });
    expect(toggle.checked).toBe(false);
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'CA certificates file (PEM)' }).value).toBe('');
    fireEvent.click(toggle);
    await waitFor(() => {
      expect(api.updates).toContainEqual(['certificates.caEnabled', true]);
    });
    expect(screen.queryByText('Client certificates')).toBeNull();
  });

  it('Given the client certificates api, when the Certificates tab is opened, then the list of client certificates is shown under the CA options', async () => {
    const certificates: CertificatesApi = {
      list: () => Promise.resolve([]),
      save: () => Promise.reject(new Error('unused')),
      remove: () => Promise.resolve(true),
      chooseFile: () => Promise.resolve(undefined),
    };
    render(<SettingsWindow api={fakeApi()} onClose={vi.fn()} certificates={certificates} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Certificates' }));
    expect(await screen.findByText('No client certificate yet.')).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'CA certificates' })).toBeTruthy();
  });

  it('Given the Proxy tab, when it is opened, then the system options show and the custom proxy options wait for it to be turned on', async () => {
    open();
    fireEvent.click(screen.getByRole('tab', { name: 'Proxy' }));
    expect(await screen.findByRole('checkbox', { name: 'Use system proxy' })).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: 'Proxy server' })).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Use a custom proxy' }));
    expect(await screen.findByRole('textbox', { name: 'Proxy server' })).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: 'User name' })).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name: 'The proxy needs authentication' }));
    expect(await screen.findByRole('textbox', { name: 'User name' })).toBeTruthy();
  });

  describe('the proxy password', () => {
    const authenticated = (): AppSettingsApi =>
      fakeApi({ values: { ...DEFAULTS, 'proxy.customEnabled': true, 'proxy.authEnabled': true } });

    const proxyApi = (has: boolean, accepted = true): ProxyApi & { readonly stored: string[]; cleared: number } => {
      const stored: string[] = [];
      let present = has;
      const api = {
        stored,
        cleared: 0,
        hasPassword: () => Promise.resolve(present),
        setPassword: (password: string) => {
          stored.push(password);
          present = accepted;
          return Promise.resolve(accepted);
        },
        clearPassword: () => {
          api.cleared += 1;
          present = false;
          return Promise.resolve();
        },
      };
      return api;
    };

    const openProxy = async (api: AppSettingsApi, proxy: ProxyApi | undefined): Promise<void> => {
      render(<SettingsWindow api={api} onClose={vi.fn()} proxy={proxy} />);
      fireEvent.click(screen.getByRole('tab', { name: 'Proxy' }));
      await screen.findByRole('checkbox', { name: 'Use system proxy' });
    };

    it('Given authentication on a custom proxy and a stored password, when the tab opens, then it says a password is stored and offers to remove it', async () => {
      const proxy = proxyApi(true);
      await openProxy(authenticated(), proxy);
      expect(await screen.findByText('A password is stored.')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Remove password' }));
      expect(await screen.findByText('No password is stored.')).toBeTruthy();
      expect(proxy.cleared).toBe(1);
    });

    it('Given a password typed, when it is saved, then it is sent once, the box is emptied and the state says it is stored', async () => {
      const proxy = proxyApi(false);
      await openProxy(authenticated(), proxy);
      expect(await screen.findByText('No password is stored.')).toBeTruthy();
      expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Save password' }).disabled).toBe(true);
      const box = screen.getByLabelText<HTMLInputElement>('Proxy password');
      fireEvent.change(box, { target: { value: 'hunter2' } });
      fireEvent.click(screen.getByRole('button', { name: 'Save password' }));
      expect(await screen.findByText('A password is stored.')).toBeTruthy();
      expect(proxy.stored).toEqual(['hunter2']);
      expect(box.value).toBe('');
    });

    it('Given a password the main process refuses, when it is saved, then the refusal is shown and the state is unchanged', async () => {
      const proxy = proxyApi(false, false);
      await openProxy(authenticated(), proxy);
      await screen.findByText('No password is stored.');
      fireEvent.change(screen.getByLabelText('Proxy password'), { target: { value: 'x' } });
      fireEvent.click(screen.getByRole('button', { name: 'Save password' }));
      expect((await screen.findByRole('alert')).textContent).toContain('could not be saved');
      expect(screen.getByText('No password is stored.')).toBeTruthy();
    });

    it('Given the window closes while the state is loading, when the answer arrives, then nothing is set', async () => {
      let answer: (has: boolean) => void = () => undefined;
      const proxy: ProxyApi = {
        hasPassword: () =>
          new Promise<boolean>((resolve) => {
            answer = resolve;
          }),
        setPassword: () => Promise.resolve(true),
        clearPassword: () => Promise.resolve(),
      };
      render(<SettingsWindow api={authenticated()} onClose={vi.fn()} proxy={proxy} />);
      fireEvent.click(screen.getByRole('tab', { name: 'Proxy' }));
      expect(await screen.findByText('Loading the proxy password state')).toBeTruthy();
      cleanup();
      answer(true);
    });

    it('Given no authentication or no proxy api, when the tab opens, then there is no password section', async () => {
      await openProxy(fakeApi(), proxyApi(false));
      expect(screen.queryByLabelText('Proxy password')).toBeNull();
      cleanup();
      await openProxy(authenticated(), undefined);
      expect(screen.queryByLabelText('Proxy password')).toBeNull();
    });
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

describe('the working directory and the test data files', () => {
  const CSV = { id: 'e1', name: 'users.csv', size: 12, createdAt: '2026-12-09T00:00:00.000Z' };
  const open = (api: AppSettingsApi): void => {
    render(<SettingsWindow api={api} onClose={vi.fn()} />);
  };

  it('Given the working directory is empty, when General opens, then the operating system default is shown', async () => {
    open(fakeApi());
    expect(await screen.findByText('Working directory in use: /home/ann/Documents/API Client')).toBeTruthy();
    expect(
      screen.getByRole<HTMLInputElement>('checkbox', { name: 'Read files outside the working directory' }).checked,
    ).toBe(false);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Use the default folder' }).disabled).toBe(true);
  });

  it('Given Browse, when a folder is chosen, then it becomes the working directory and the default can be restored', async () => {
    const api = fakeApi();
    open(api);
    fireEvent.click(await screen.findByRole('button', { name: 'Browse' }));
    expect(await screen.findByText('Working directory in use: /home/ann/projects')).toBeTruthy();
    expect(api.updates).toContainEqual(['workingDirectory.path', '/home/ann/projects']);
    fireEvent.click(screen.getByRole('button', { name: 'Use the default folder' }));
    expect(await screen.findByText('Working directory in use: /home/ann/Documents/API Client')).toBeTruthy();
  });

  it('Given Browse and a cancelled dialog, when it closes, then nothing changes', async () => {
    const api = { ...fakeApi(), chooseWorkingDirectory: () => Promise.resolve(undefined) };
    open(api);
    fireEvent.click(await screen.findByRole('button', { name: 'Browse' }));
    await Promise.resolve();
    expect(api.updates).toEqual([]);
  });

  it('Given a default that cannot be read, when General opens, then the option still renders', async () => {
    const api = { ...fakeApi(), defaultWorkingDirectory: () => Promise.reject(new Error('down')) };
    open(api);
    expect(await screen.findByRole('button', { name: 'Browse' })).toBeTruthy();
  });

  it('Given the Data tab, when it opens, then the embedded files are listed as test data files', async () => {
    open(fakeApi({ embedded: [CSV] }));
    fireEvent.click(screen.getByRole('tab', { name: 'Data' }));
    expect(await screen.findByText('users.csv')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Test data files' })).toBeTruthy();
    expect(screen.getByText('12 bytes')).toBeTruthy();
  });

  it('Given no embedded file or a failing list, when the Data tab opens, then it says so', async () => {
    open(fakeApi());
    fireEvent.click(screen.getByRole('tab', { name: 'Data' }));
    expect(await screen.findByText(/No test data files yet/)).toBeTruthy();
    cleanup();
    open({ ...fakeApi(), embeddedFiles: () => Promise.reject(new Error('down')) });
    fireEvent.click(screen.getByRole('tab', { name: 'Data' }));
    expect(await screen.findByText(/No test data files yet/)).toBeTruthy();
  });

  it('Given a file, when it is renamed, then the list shows the new name; a refused name keeps the box open', async () => {
    open(fakeApi({ embedded: [CSV] }));
    fireEvent.click(screen.getByRole('tab', { name: 'Data' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Rename users.csv' }));
    const box = screen.getByRole('textbox', { name: 'New name for users.csv' });
    fireEvent.change(box, { target: { value: 'a/b.csv' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    fireEvent.change(box, { target: { value: 'people.csv' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(await screen.findByText('people.csv')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('Given a rename in progress, when it is cancelled or another key is pressed, then the row goes back to its name', async () => {
    open(fakeApi({ embedded: [CSV] }));
    fireEvent.click(screen.getByRole('tab', { name: 'Data' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Rename users.csv' }));
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'New name for users.csv' }), { key: 'a' });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('users.csv')).toBeTruthy();
  });

  it('Given a file, when it is deleted, then it leaves the list', async () => {
    open(fakeApi({ embedded: [CSV] }));
    fireEvent.click(screen.getByRole('tab', { name: 'Data' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Delete users.csv' }));
    expect(await screen.findByText(/No test data files yet/)).toBeTruthy();
  });

  it('Given a window closed before the list or the default folder answer, when the answers come late, then nothing is set', async () => {
    let listed: (files: readonly EmbeddedFileInfo[]) => void = () => undefined;
    let failed: (reason: Error) => void = () => undefined;
    let defaulted: (path: string) => void = () => undefined;
    const late = <T,>(capture: (resolve: (value: T) => void, reject: (reason: Error) => void) => void): Promise<T> =>
      new Promise<T>((resolve, reject) => {
        capture(resolve, reject);
      });
    const api = {
      ...fakeApi(),
      embeddedFiles: () =>
        late<readonly EmbeddedFileInfo[]>((resolve) => {
          listed = resolve;
        }),
      defaultWorkingDirectory: () =>
        late<string>((resolve) => {
          defaulted = resolve;
        }),
    };
    const view = render(<SettingsWindow api={api} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Data' }));
    await screen.findByRole('heading', { name: 'Test data files' });
    view.unmount();
    await act(async () => {
      listed([CSV]);
      defaulted('/x');
      await Promise.resolve();
    });
    const failing = {
      ...fakeApi(),
      embeddedFiles: () =>
        late<readonly EmbeddedFileInfo[]>((_resolve, reject) => {
          failed = reject;
        }),
    };
    const second = render(<SettingsWindow api={failing} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Data' }));
    await screen.findByRole('heading', { name: 'Test data files' });
    second.unmount();
    await act(async () => {
      failed(new Error('down'));
      await Promise.resolve();
    });
  });

  it('Given the Data tab closed before the list arrives, when the answer comes, then nothing is set', async () => {
    open(fakeApi({ embedded: [CSV] }));
    fireEvent.click(screen.getByRole('tab', { name: 'Data' }));
    fireEvent.click(screen.getByRole('tab', { name: 'About' }));
    await Promise.resolve();
  });
});
