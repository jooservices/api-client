import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  lock: true,
  listeners: new Map<string, () => void>(),
  protocolHandler: undefined as ((request: { url: string }) => Promise<Response>) | undefined,
  ipcHandler: undefined as
    ((event: { senderFrame?: { url: string } }, channel: string, request: unknown) => Promise<unknown>) | undefined,
  permissionRequest: undefined as ((a: unknown, b: unknown, callback: (allowed: boolean) => void) => void) | undefined,
  permissionCheck: undefined as (() => boolean) | undefined,
  windowEvents: new Map<string, () => void>(),
  loadedUrl: '',
  sent: [] as string[],
  closeHandler: undefined as ((event: { preventDefault(): void }) => void) | undefined,
  openHandler: undefined as ((details: { url: string }) => unknown) | undefined,
  options: undefined as { webPreferences: unknown } | undefined,
  minimized: false,
  menuTemplate: undefined as { role?: string; submenu?: { click: () => void }[] }[] | undefined,
  shown: [] as unknown[],
  external: [] as string[],
  quit: 0,
  restored: 0,
  focused: 0,
  appPath: '/nowhere',
}));

vi.mock('electron', () => {
  class BrowserWindow {
    public webContents = {
      setWindowOpenHandler: (handler: typeof state.openHandler) => {
        state.openHandler = handler;
      },
      on: vi.fn(),
      send: (channel: string) => {
        state.sent.push(channel);
      },
    };
    public constructor(options: { webPreferences: unknown }) {
      state.options = options;
    }
    public on(event: string, listener: (event: { preventDefault(): void }) => void): void {
      state.closeHandler = listener;
    }
    public once(event: string, listener: () => void): void {
      state.windowEvents.set(event, listener);
    }
    public show(): void {
      state.shown.push('window');
    }
    public loadURL(url: string): Promise<void> {
      state.loadedUrl = url;
      return Promise.resolve();
    }
    public isMinimized(): boolean {
      return state.minimized;
    }
    public restore(): void {
      state.restored += 1;
    }
    public focus(): void {
      state.focused += 1;
    }
  }
  return {
    app: {
      requestSingleInstanceLock: () => state.lock,
      quit: () => {
        state.quit += 1;
      },
      whenReady: () => Promise.resolve(),
      getVersion: () => '9.9.9',
      getAppPath: () => state.appPath,
      on: (event: string, listener: () => void) => state.listeners.set(event, listener),
    },
    BrowserWindow,
    dialog: {
      showMessageBox: (options: unknown) => {
        state.shown.push(options);
        return Promise.resolve({ response: 0 });
      },
    },
    ipcMain: { handle: (_name: string, handler: typeof state.ipcHandler) => (state.ipcHandler = handler) },
    Menu: {
      buildFromTemplate: (template: unknown) => template,
      setApplicationMenu: (menu: typeof state.menuTemplate) => {
        state.menuTemplate = menu;
      },
    },
    protocol: {
      registerSchemesAsPrivileged: vi.fn(),
      handle: (_scheme: string, handler: typeof state.protocolHandler) => (state.protocolHandler = handler),
    },
    session: {
      defaultSession: {
        setPermissionRequestHandler: (handler: typeof state.permissionRequest) => (state.permissionRequest = handler),
        setPermissionCheckHandler: (handler: typeof state.permissionCheck) => (state.permissionCheck = handler),
      },
    },
    shell: {
      openExternal: (url: string) => {
        state.external.push(url);
        return Promise.resolve();
      },
    },
  };
});

const { start } = await import('./start.js');

function ipcCall(channel: string, request: unknown = {}): Promise<unknown> {
  if (state.ipcHandler === undefined) throw new Error('No ipc handler is registered.');
  return state.ipcHandler({ senderFrame: { url: 'app://bundle/index.html' } }, channel, request);
}

function fresh(): string {
  state.lock = true;
  state.listeners.clear();
  state.windowEvents.clear();
  state.shown = [];
  state.external = [];
  state.quit = 0;
  state.restored = 0;
  state.focused = 0;
  state.minimized = false;
  delete process.env['ELECTRON_RENDERER_URL'];
  process.env['APICLIENT_DB'] = join(mkdtempSync(join(tmpdir(), 'apic-db-')), 'app.db');
  state.sent = [];
  const root = mkdtempSync(join(tmpdir(), 'apic-app-'));
  state.appPath = root;
  return root;
}

describe('start', () => {
  beforeEach(() => {
    fresh();
  });

  it('Given another instance holds the lock, when started, then the app quits and nothing else is set up', async () => {
    state.lock = false;
    await start();
    expect(state.quit).toBe(1);
    expect(state.windowEvents.size).toBe(0);
  });

  it('Given the packaged app, when started, then it loads the bundle origin with hardened preferences and shows the window when ready', async () => {
    await start();
    expect(state.loadedUrl).toBe('app://bundle/index.html');
    expect(state.options?.webPreferences).toMatchObject({
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    });
    state.windowEvents.get('ready-to-show')?.();
    expect(state.shown).toContain('window');
  });

  it('Given a link opened from the window, when it is https, then the system browser opens it', async () => {
    await start();
    state.openHandler?.({ url: 'https://docs.example.com' });
    expect(state.external).toEqual(['https://docs.example.com']);
  });

  it('Given the development server variable, when started, then the window loads that url', async () => {
    process.env['ELECTRON_RENDERER_URL'] = 'http://localhost:5173';
    await start();
    expect(state.loadedUrl).toBe('http://localhost:5173');
  });

  it('Given permission requests, when asked, then every one is denied', async () => {
    await start();
    const answers: boolean[] = [];
    state.permissionRequest?.(undefined, 'media', (allowed) => answers.push(allowed));
    expect(answers).toEqual([false]);
    expect(state.permissionCheck?.()).toBe(false);
  });

  it('Given the app protocol, when a bundled file is requested, then it is served with its type and the policy', async () => {
    const root = fresh();
    await start();
    const renderer = join(root, 'out', 'renderer');
    mkdirSync(renderer, { recursive: true });
    writeFileSync(join(renderer, 'index.html'), '<p>x</p>');
    writeFileSync(join(renderer, 'data.bin'), 'b');
    const ok = await state.protocolHandler?.({ url: 'app://bundle/index.html' });
    expect(ok?.status).toBe(200);
    expect(ok?.headers.get('content-type')).toBe('text/html');
    expect(ok?.headers.get('content-security-policy')).toContain("default-src 'none'");
    expect((await state.protocolHandler?.({ url: 'app://bundle/data.bin' }))?.headers.get('content-type')).toBe(
      'application/octet-stream',
    );
  });

  it('Given the app protocol, when a missing file or an escaping path is requested, then it answers 404', async () => {
    fresh();
    await start();
    expect((await state.protocolHandler?.({ url: 'app://bundle/missing.js' }))?.status).toBe(404);
    expect((await state.protocolHandler?.({ url: 'app://bundle/..%2f..%2fx' }))?.status).toBe(404);
  });

  it('Given an ipc call, when it comes from the bundle and when it comes from elsewhere, then the first answers and the second is refused', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await start();
    const trusted = await state.ipcHandler?.({ senderFrame: { url: 'app://bundle/index.html' } }, 'app.versions', {});
    expect(trusted).toMatchObject({ ok: true, value: { app: '9.9.9', electron: process.versions.electron } });
    expect(await state.ipcHandler?.({ senderFrame: { url: 'https://evil.test' } }, 'app.versions', {})).toEqual({
      ok: false,
      code: 'FORBIDDEN',
    });
    expect(await state.ipcHandler?.({}, 'app.versions', {})).toEqual({ ok: false, code: 'FORBIDDEN' });
    expect(errors).toHaveBeenCalled();
  });

  it('Given the development server, when its page calls ipc, then it is trusted', async () => {
    process.env['ELECTRON_RENDERER_URL'] = 'http://localhost:5173';
    await start();
    const reply = await state.ipcHandler?.({ senderFrame: { url: 'http://localhost:5173/' } }, 'app.versions', {});
    expect(reply).toMatchObject({ ok: true });
  });

  it('Given the menu, when About is chosen, then a dialog shows the versions', async () => {
    await start();
    const help = state.menuTemplate?.find((item) => item.role === 'help');
    help?.submenu?.[0]?.click();
    expect(JSON.stringify(state.shown)).toContain('Electron');
  });

  it('Given a second instance, when it starts, then the window is restored if minimized and focused', async () => {
    await start();
    state.minimized = true;
    state.listeners.get('second-instance')?.();
    state.minimized = false;
    state.listeners.get('second-instance')?.();
    expect(state.restored).toBe(1);
    expect(state.focused).toBe(2);
  });

  it('Given all windows closed, when the event fires, then the app quits', async () => {
    await start();
    state.listeners.get('window-all-closed')?.();
    expect(state.quit).toBe(1);
  });

  it('Given the session is a guest, when the window is closed, then the close is stopped and the renderer is asked; otherwise it goes through', async () => {
    await start();
    const prevent = vi.fn();
    state.closeHandler?.({ preventDefault: prevent });
    expect(prevent).not.toHaveBeenCalled();
    await state.ipcHandler?.({ senderFrame: { url: 'app://bundle/index.html' } }, 'session.startGuest', {});
    state.closeHandler?.({ preventDefault: prevent });
    expect(prevent).toHaveBeenCalledOnce();
    expect(state.sent).toEqual(['app.closeRequested']);
  });

  it('Given the session channels, when called from the bundle, then the guest session starts, is read back and is discarded with a quit', async () => {
    vi.useFakeTimers({ toFake: ['setImmediate'] });
    await start();
    const call = ipcCall;
    expect(await call('session.get')).toMatchObject({ ok: true, value: { state: 'start', abandoned: 0 } });
    expect(await call('session.startGuest')).toMatchObject({
      ok: true,
      value: { state: 'guest', profile: { isTemporary: true } },
    });
    expect(await call('session.discardAndQuit')).toMatchObject({ ok: true, value: { state: 'start' } });
    vi.runAllTimers();
    expect(state.quit).toBe(1);
    vi.useRealTimers();
  });

  it('Given an abandoned session in the database, when the app starts, then it is offered; recovering and declining both work through ipc', async () => {
    await start();
    const call = ipcCall;
    await call('session.startGuest');
    const path = process.env['APICLIENT_DB'];
    state.ipcHandler = undefined;
    await new Promise((resolve) => setTimeout(resolve, 5));
    process.env['APICLIENT_DB'] = path;
    await start();
    expect(await call('session.get')).toMatchObject({ ok: true, value: { state: 'start', abandoned: 1 } });
    expect(await call('session.recover')).toMatchObject({ ok: true, value: { state: 'guest', abandoned: 0 } });
    await start();
    expect(await call('session.declineRecovery')).toMatchObject({ ok: true, value: { abandoned: 0 } });
  });

  it('Given the profile channels, when a form is checked and a profile is created, then the reasons come back, the profile is listed and the session is signed in', async () => {
    await start();
    const form = { displayName: 'Ann', username: 'ann', password: 'correct horse battery' };
    expect(await ipcCall('profiles.list')).toEqual({ ok: true, value: { profiles: [] } });
    expect(await ipcCall('profiles.check', { ...form, password: 'x' })).toMatchObject({
      ok: true,
      value: { errors: { password: 'Use at least 8 characters.' } },
    });
    const created = await ipcCall('profiles.create', { ...form, staySignedIn: false });
    expect(created).toMatchObject({
      ok: true,
      value: { ok: true, snapshot: { state: 'signedIn', profile: { username: 'ann', isDefault: true } } },
    });
    expect(await ipcCall('profiles.create', { ...form, password: 'x', staySignedIn: false })).toMatchObject({
      ok: false,
    });
    expect(await ipcCall('profiles.list')).toMatchObject({ ok: true, value: { profiles: [{ username: 'ann' }] } });
  });

  it('Given the request method channels, when a guest remembers custom methods, then they are listed per profile; without a session the call fails', async () => {
    await start();
    expect(await ipcCall('request.methods.list')).toMatchObject({ ok: false, code: 'HANDLER_FAILED' });
    await ipcCall('session.startGuest');
    expect(await ipcCall('request.methods.list')).toEqual({ ok: true, value: { methods: [] } });
    expect(await ipcCall('request.methods.remember', { method: 'PURGE' })).toEqual({
      ok: true,
      value: { methods: ['PURGE'] },
    });
    expect(await ipcCall('request.methods.remember', { method: 'GET' })).toEqual({
      ok: true,
      value: { methods: ['PURGE'] },
    });
    expect(await ipcCall('request.methods.remember', { method: 'not valid' })).toMatchObject({ ok: false });
    expect(await ipcCall('request.methods.list')).toEqual({ ok: true, value: { methods: ['PURGE'] } });
  });

  it('Given a guest session, when the workspaces are listed, then the default workspace of its profile is returned; without a session the call fails', async () => {
    await start();
    expect(await ipcCall('workspaces.list', { filter: '' })).toEqual({ ok: false, code: 'HANDLER_FAILED' });
    await ipcCall('session.startGuest');
    expect(await ipcCall('workspaces.list', { filter: '' })).toMatchObject({
      ok: true,
      value: { all: [{ name: 'My Workspace' }] },
    });
  });
});
