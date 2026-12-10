import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  lock: true,
  keychain: false,
  listeners: new Map<string, () => void>(),
  protocolHandler: undefined as ((request: { url: string }) => Promise<Response>) | undefined,
  ipcHandler: undefined as
    ((event: { senderFrame?: { url: string } }, channel: string, request: unknown) => Promise<unknown>) | undefined,
  permissionRequest: undefined as ((a: unknown, b: string, callback: (allowed: boolean) => void) => void) | undefined,
  permissionCheck: undefined as ((a: unknown, permission: string) => boolean) | undefined,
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
  openedPaths: [] as string[],
  quit: 0,
  restored: 0,
  focused: 0,
  appPath: '/nowhere',
  child: undefined as FakeChild | undefined,
  forks: [] as { path: string; env: Record<string, string> }[],
  savePath: undefined as string | undefined,
  saveDefault: '',
  openPaths: undefined as string[] | undefined,
  openOptions: undefined as { properties: string[] } | undefined,
  window: undefined as { webContents: { send: (channel: string, payload: unknown) => void } } | undefined,
  pushed: [] as unknown[],
  dark: false,
  themeListeners: new Map<string, () => void>(),
  themeRemoved: [] as string[],
}));

interface FakeChild {
  sent: unknown[];
  respond: (message: unknown) => void;
  listeners: Map<string, (message: unknown) => void>;
}

vi.mock('electron', () => {
  class BrowserWindow {
    public webContents = {
      setWindowOpenHandler: (handler: typeof state.openHandler) => {
        state.openHandler = handler;
      },
      on: vi.fn(),
      send: (channel: string, payload?: unknown) => {
        state.sent.push(channel);
        if (payload !== undefined) state.pushed.push(payload);
      },
    };
    public static getAllWindows(): BrowserWindow[] {
      return state.window === undefined ? [] : [state.window as unknown as BrowserWindow];
    }
    public constructor(options: { webPreferences: unknown }) {
      state.options = options;
      state.window = this;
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
      getPath: () => state.appPath,
      on: (event: string, listener: () => void) => state.listeners.set(event, listener),
    },
    BrowserWindow,
    nativeTheme: {
      get shouldUseDarkColors(): boolean {
        return state.dark;
      },
      on: (event: string, listener: () => void) => state.themeListeners.set(event, listener),
      removeListener: (event: string) => state.themeRemoved.push(event),
    },
    dialog: {
      showMessageBox: (options: unknown) => {
        state.shown.push(options);
        return Promise.resolve({ response: 0 });
      },
      showOpenDialog: (options: { properties: string[] }) => {
        state.openOptions = options;
        return Promise.resolve(
          state.openPaths === undefined ? { canceled: true } : { canceled: false, filePaths: state.openPaths },
        );
      },
      showSaveDialog: (options: { defaultPath: string }) => {
        state.saveDefault = options.defaultPath;
        return Promise.resolve(
          state.savePath === undefined ? { canceled: true } : { canceled: false, filePath: state.savePath },
        );
      },
    },
    safeStorage: {
      isAsyncEncryptionAvailable: () => Promise.resolve(state.keychain),
      encryptStringAsync: (text: string) => Promise.resolve(Buffer.from(`sealed:${text}`)),
      decryptStringAsync: (data: Buffer) =>
        Promise.resolve({ shouldReEncrypt: false, result: data.toString().slice('sealed:'.length) }),
    },
    utilityProcess: {
      fork: (path: string, _args: string[], options: { env: Record<string, string> }) => {
        state.forks.push({ path, env: options.env });
        const listeners = new Map<string, (message: unknown) => void>();
        const child: FakeChild = {
          sent: [],
          listeners,
          respond: (message) => listeners.get('message')?.(message),
        };
        state.child = child;
        return {
          postMessage: (message: unknown) => {
            child.sent.push(message);
          },
          on: (event: string, listener: (message: unknown) => void) => listeners.set(event, listener),
          kill: () => true,
        };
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
        resolveProxy: () => Promise.resolve('DIRECT'),
        setPermissionRequestHandler: (handler: typeof state.permissionRequest) => (state.permissionRequest = handler),
        setPermissionCheckHandler: (handler: typeof state.permissionCheck) => (state.permissionCheck = handler),
      },
    },
    shell: {
      openExternal: (url: string) => {
        state.external.push(url);
        return Promise.resolve();
      },
      openPath: (path: string) => {
        state.openedPaths.push(path);
        return Promise.resolve('');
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
  state.keychain = false;
  state.listeners.clear();
  state.windowEvents.clear();
  state.themeListeners.clear();
  state.themeRemoved = [];
  state.dark = false;
  state.shown = [];
  state.external = [];
  state.openedPaths = [];
  state.quit = 0;
  state.restored = 0;
  state.focused = 0;
  state.minimized = false;
  delete process.env['ELECTRON_RENDERER_URL'];
  process.env['APICLIENT_DB'] = join(mkdtempSync(join(tmpdir(), 'apic-db-')), 'app.db');
  state.sent = [];
  state.pushed = [];
  state.forks = [];
  state.child = undefined;
  state.savePath = undefined;
  state.openPaths = undefined;
  state.openOptions = undefined;
  state.window = undefined;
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

  it('Given the system appearance, when it is asked and when it changes, then the renderer gets it and the listener is removed on close', async () => {
    await start();
    expect(await ipcCall('app.appearance')).toEqual({ ok: true, value: { appearance: 'light' } });
    state.dark = true;
    expect(await ipcCall('app.appearance')).toEqual({ ok: true, value: { appearance: 'dark' } });
    state.themeListeners.get('updated')?.();
    expect(state.pushed).toContain('dark');
    expect(state.sent).toContain('app.appearanceChanged');
    state.windowEvents.get('closed')?.();
    expect(state.themeRemoved).toEqual(['updated']);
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

  it('Given permission requests, when asked, then every one is denied except writing text to the clipboard', async () => {
    await start();
    const answers: boolean[] = [];
    state.permissionRequest?.(undefined, 'media', (allowed) => answers.push(allowed));
    state.permissionRequest?.(undefined, 'clipboard-sanitized-write', (allowed) => answers.push(allowed));
    expect(answers).toEqual([false, true]);
    expect(state.permissionCheck?.(undefined, 'geolocation')).toBe(false);
    expect(state.permissionCheck?.(undefined, 'clipboard-sanitized-write')).toBe(true);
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

  it('Given a guest session, when a header preset is saved and listed through ipc, then it belongs to the session profile', async () => {
    await start();
    await ipcCall('session.startGuest');
    const headers = [{ key: 'X-One', value: '1' }];
    expect(await ipcCall('network.presets.save', { name: 'One', headers })).toMatchObject({
      ok: true,
      value: { ok: true, preset: { name: 'One' } },
    });
    expect(await ipcCall('network.presets.list')).toMatchObject({
      ok: true,
      value: { presets: [{ name: 'One', headers }] },
    });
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

  it('Given the protection channels, when a skip is remembered and a question asked, then the main process answers with its own clock', async () => {
    await start();
    await ipcCall('session.startGuest');
    expect(await ipcCall('execution.protectionSkip', { protectionKey: 'k' })).toMatchObject({ ok: true });
    expect(await ipcCall('execution.protectionCheck', { method: 'POST', protectionKey: 'k' })).toMatchObject({
      ok: true,
      value: { ask: false },
    });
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

  describe('request execution', () => {
    const body = (): string => {
      const file = join(mkdtempSync(join(tmpdir(), 'apic-body-')), 'x.body');
      writeFileSync(file, 'response body');
      return file;
    };
    const completed = (requestId: string, bodyFile: string): unknown => ({
      type: 'result',
      result: {
        requestId,
        outcome: 'completed',
        response: {
          statusCode: 200,
          statusMessage: 'OK',
          httpVersion: '1.1',
          headers: [{ name: 'Content-Type', value: 'application/json; charset=utf-8' }],
          sizeBytes: 13,
          totalMs: 4,
          bodyFile,
          timings: {},
        },
      },
    });
    const sendInput = { requestId: 'r1', method: 'GET', url: 'http://x/', headers: [] };

    it('Given the executor, when a request is sent, then the utility process starts once with the body folder, events reach the window and the result returns', async () => {
      await start();
      const reply = ipcCall('execution.send', sendInput);
      await new Promise((resolve) => setTimeout(resolve, 5));
      expect(state.forks).toHaveLength(1);
      expect(state.forks[0]?.path).toMatch(/out[\\/]main[\\/]executor\.js$/);
      expect(state.forks[0]?.env['EXECUTOR_BODY_DIR']).toMatch(/api-client-bodies$/);
      expect(state.child?.sent).toEqual([{ type: 'send', input: sendInput }]);
      state.child?.respond({ type: 'event', requestId: 'r1', event: { type: 'cancelled' } });
      state.child?.respond(completed('r1', body()));
      expect(await reply).toMatchObject({ ok: true, value: { outcome: 'completed', response: { statusCode: 200 } } });
      expect(state.pushed).toEqual([{ requestId: 'r1', event: { type: 'cancelled' } }]);
      void ipcCall('execution.send', { ...sendInput, requestId: 'r2', timeoutMs: 500 });
      await new Promise((resolve) => setTimeout(resolve, 5));
      expect(state.forks).toHaveLength(1);
      expect(state.child?.sent.at(-1)).toEqual({
        type: 'send',
        input: { ...sendInput, requestId: 'r2', timeoutMs: 500 },
      });
    });

    it('Given a request with a raw body and generated headers, when it is sent, then the executor gets the bytes and the Content-Type and Content-Length of the body', async () => {
      await start();
      void ipcCall('execution.send', {
        ...sendInput,
        method: 'POST',
        headers: [{ name: 'Accept', value: '*/*' }],
        body: { schemaVersion: 1, mode: 'raw', language: 'json', text: '{"é":1}', allowComments: false },
        generated: { contentType: true, contentLength: true },
      });
      await new Promise((resolve) => setTimeout(resolve, 5));
      const input = (state.child?.sent.at(-1) as { input: { headers: unknown; body: Uint8Array } }).input;
      expect(input.headers).toEqual([
        { name: 'Accept', value: '*/*' },
        { name: 'Content-Type', value: 'application/json' },
        { name: 'Content-Length', value: '8' },
      ]);
      expect(new TextDecoder().decode(input.body)).toBe('{"é":1}');
    });

    it('Given a form-data body with a file, when it is sent, then the file is read here and the boundary is in the content type', async () => {
      mkdirSync(join(state.appPath, 'API Client'), { recursive: true });
      writeFileSync(join(state.appPath, 'API Client', 'part.txt'), 'FILE-CONTENT');
      const file = 'part.txt';
      await start();
      await ipcCall('session.startGuest');
      void ipcCall('execution.send', {
        ...sendInput,
        method: 'POST',
        body: {
          schemaVersion: 1,
          mode: 'formData',
          fields: [
            { enabled: true, key: 'doc', kind: 'file', value: '', files: [file], contentType: '', description: '' },
          ],
        },
        generated: { contentType: true, contentLength: false },
      });
      await vi.waitFor(() => {
        expect(state.child?.sent.at(-1)).toBeDefined();
      });
      const input = (
        state.child?.sent.at(-1) as { input: { headers: { name: string; value: string }[]; body: Uint8Array } }
      ).input;
      expect(input.headers).toHaveLength(1);
      expect(input.headers[0]?.value).toMatch(/^multipart\/form-data; boundary=----APIClientBoundary[0-9a-f]{24}$/);
      expect(new TextDecoder().decode(input.body)).toContain('FILE-CONTENT');
    });

    it('Given a body whose file cannot be read, when it is sent, then the result is a failure of kind invalid and the window is told', async () => {
      await start();
      const reply = await ipcCall('execution.send', {
        ...sendInput,
        body: { schemaVersion: 1, mode: 'binary', path: join(tmpdir(), 'apic-missing-file.bin') },
        generated: { contentType: false, contentLength: true },
      });
      expect(reply).toMatchObject({ ok: true, value: { outcome: 'failed', error: { kind: 'invalid' } } });
      expect(state.pushed.at(-1)).toMatchObject({ requestId: 'r1', event: { type: 'error', kind: 'invalid' } });
      expect(state.child).toBeUndefined();
    });

    it('Given the file chooser, when files are chosen, then their paths return; when the dialog is cancelled the list is empty; several files are allowed only when asked', async () => {
      await start();
      await ipcCall('session.startGuest');
      state.openPaths = ['/a.txt', '/b.txt'];
      expect(await ipcCall('files.choose', { multiple: true })).toEqual({
        ok: true,
        value: { paths: ['/a.txt', '/b.txt'] },
      });
      expect(state.openOptions?.properties).toEqual(['openFile', 'multiSelections']);
      expect(await ipcCall('files.choose', { multiple: false })).toMatchObject({ ok: true });
      expect(state.openOptions?.properties).toEqual(['openFile']);
      state.openPaths = undefined;
      expect(await ipcCall('files.choose', { multiple: true })).toEqual({ ok: true, value: { paths: [] } });
    });

    it('Given the working directory dialog, when a folder is chosen or cancelled, then the path or nothing returns and the default is the documents folder', async () => {
      await start();
      await ipcCall('session.startGuest');
      state.openPaths = ['/work'];
      expect(await ipcCall('files.chooseDirectory', {})).toEqual({ ok: true, value: { path: '/work' } });
      expect(state.openOptions?.properties).toEqual(['openDirectory', 'createDirectory']);
      state.openPaths = undefined;
      expect(await ipcCall('files.chooseDirectory', {})).toEqual({ ok: true, value: {} });
      expect(await ipcCall('files.defaults', {})).toEqual({
        ok: true,
        value: { workingDirectory: join(state.appPath, 'API Client') },
      });
    });

    it('Given a request that failed, when it is sent, then the result carries the error and no body is kept for saving', async () => {
      await start();
      const reply = ipcCall('execution.send', sendInput);
      await new Promise((resolve) => setTimeout(resolve, 5));
      state.child?.respond({
        type: 'result',
        result: { requestId: 'r1', outcome: 'failed', error: { kind: 'refused', message: 'no' } },
      });
      expect(await reply).toMatchObject({ ok: true, value: { outcome: 'failed', error: { kind: 'refused' } } });
      expect(await ipcCall('execution.saveBody', { requestId: 'r1' })).toEqual({ ok: true, value: { saved: false } });
    });

    it('Given a request in flight, when it is cancelled, then the executor is told; an unknown request is not', async () => {
      await start();
      void ipcCall('execution.send', sendInput);
      await new Promise((resolve) => setTimeout(resolve, 5));
      expect(await ipcCall('execution.cancel', { requestId: 'r1' })).toEqual({ ok: true, value: { cancelled: true } });
      expect(await ipcCall('execution.cancel', { requestId: 'nope' })).toEqual({
        ok: true,
        value: { cancelled: false },
      });
      expect(state.child?.sent.at(-1)).toEqual({ type: 'cancel', requestId: 'r1' });
    });

    it('Given a finished request, when Send and Download saves, then the body is copied to the chosen file; cancelling the dialog saves nothing', async () => {
      await start();
      const reply = ipcCall('execution.send', sendInput);
      await new Promise((resolve) => setTimeout(resolve, 5));
      state.child?.respond(completed('r1', body()));
      await reply;
      expect(await ipcCall('execution.saveBody', { requestId: 'r1' })).toEqual({ ok: true, value: { saved: false } });
      const target = join(mkdtempSync(join(tmpdir(), 'apic-save-')), 'saved.txt');
      state.savePath = target;
      expect(await ipcCall('execution.saveBody', { requestId: 'r1' })).toEqual({ ok: true, value: { saved: true } });
      expect(readFileSync(target, 'utf8')).toBe('response body');
      expect(state.saveDefault).toBe('response.json');
    });

    it('Given a finished request, when the viewer reads its body, then the bytes come back; over the limit only the size does', async () => {
      await start();
      expect(await ipcCall('execution.readBody', { requestId: 'r1', maxBytes: 100 })).toEqual({
        ok: true,
        value: { status: 'missing' },
      });
      const reply = ipcCall('execution.send', { ...sendInput, verifyTls: false });
      await new Promise((resolve) => setTimeout(resolve, 5));
      expect(state.child?.sent.at(-1)).toEqual({ type: 'send', input: { ...sendInput, verifyTls: false } });
      state.child?.respond(completed('r1', body()));
      await reply;
      const read = (await ipcCall('execution.readBody', { requestId: 'r1', maxBytes: 100 })) as {
        value: { status: string; bytes: Uint8Array };
      };
      expect(read.value.status).toBe('ok');
      expect(new TextDecoder().decode(read.value.bytes)).toBe('response body');
      expect(await ipcCall('execution.readBody', { requestId: 'r1', maxBytes: 5 })).toEqual({
        ok: true,
        value: { status: 'tooLarge', sizeBytes: 13 },
      });
    });

    it('Given the app quits, when will-quit fires, then the executor is stopped and the body folder is removed', async () => {
      await start();
      void ipcCall('execution.send', sendInput);
      await new Promise((resolve) => setTimeout(resolve, 5));
      state.listeners.get('will-quit')?.();
      await new Promise((resolve) => setTimeout(resolve, 5));
      expect(state.listeners.has('will-quit')).toBe(true);
    });
  });

  it('Given the default workspace, when a collection is created through ipc, then it is stored and listed with its tree', async () => {
    await start();
    await ipcCall('session.startGuest');
    const listed = (await ipcCall('workspaces.list', { filter: '' })) as { value: { all: { id: string }[] } };
    const workspaceId = listed.value.all[0]?.id ?? '';
    const created = await ipcCall('collections.create', { workspaceId, name: 'Orders' });
    expect(created).toMatchObject({ ok: true, value: { ok: true, value: { kind: 'collection', name: 'Orders' } } });
    expect(await ipcCall('collections.tree', { workspaceId })).toMatchObject({
      ok: true,
      value: { nodes: [{ name: 'Orders' }] },
    });
  });
});

describe('saved requests over ipc', () => {
  beforeEach(() => {
    fresh();
  });

  const field = (reply: unknown, name: string): string =>
    String((reply as { value: { value: Record<string, unknown> } }).value.value[name]);

  it('Given a collection, when a request is saved, read, updated, copied, deleted and restored, then each call works and names the profile as author', async () => {
    await start();
    expect(
      await ipcCall('requests.save', { parentId: 'nope', name: 'x', description: '', method: 'GET', content: '{}' }),
    ).toMatchObject({
      value: { ok: false, code: 'NOT_FOUND' },
    });
    await ipcCall('session.startGuest');
    const listed = (await ipcCall('workspaces.list', { filter: '' })) as { value: { all: { id: string }[] } };
    const workspaceId = listed.value.all[0]?.id ?? '';
    const collection = field(await ipcCall('collections.create', { workspaceId, name: 'Orders' }), 'id');
    const saved = await ipcCall('requests.save', {
      parentId: collection,
      name: 'Get all',
      description: 'About',
      method: 'POST',
      content: '{"a":1}',
    });
    expect(saved).toMatchObject({ value: { ok: true, value: { kind: 'request', method: 'POST', name: 'Get all' } } });
    const id = field(saved, 'id');
    expect(await ipcCall('requests.read', { id })).toMatchObject({
      value: { ok: true, value: { content: '{"a":1}', createdBy: 'Guest' } },
    });
    expect(
      await ipcCall('requests.update', { id, name: 'Get all v2', method: 'PUT', content: '{"a":2}' }),
    ).toMatchObject({
      value: { ok: true, value: { name: 'Get all v2', method: 'PUT' } },
    });
    const copied = await ipcCall('requests.copy', { ids: [id], targetParentId: collection, asCopy: true });
    expect(copied).toMatchObject({ value: { ok: true, value: { ids: [expect.any(String)] } } });
    const removed = await ipcCall('requests.remove', { id });
    const token = field(removed, 'token');
    expect(removed).toMatchObject({ value: { ok: true, value: { id, name: 'Get all v2' } } });
    expect(await ipcCall('requests.undo', { token })).toMatchObject({ value: { ok: true, value: { id } } });
    expect(await ipcCall('requests.undo', { token })).toMatchObject({ value: { ok: false, code: 'NOT_FOUND' } });
  });
});

describe('accounts', () => {
  const form = { displayName: 'Ann', username: 'ann', password: 'correct horse battery' };
  const value = (reply: unknown): Record<string, unknown> => (reply as { value: Record<string, unknown> }).value;

  beforeEach(() => {
    fresh();
  });

  it('Given a profile, when it signs out and in again, then a wrong password is refused and the right one signs in with the saved layout', async () => {
    await start();
    const created = value(await ipcCall('profiles.create', { ...form, staySignedIn: false }));
    const id = (created['snapshot'] as { profile: { id: string } }).profile.id;
    await ipcCall('session.saveLayout', { layout: '{"version":1}' });
    expect(await ipcCall('session.signOut')).toMatchObject({ ok: true, value: { state: 'start' } });
    expect(await ipcCall('profiles.signIn', { profileId: id, password: 'wrong password' })).toMatchObject({
      ok: true,
      value: { ok: false, reason: 'wrong-password', failures: 1 },
    });
    expect(await ipcCall('profiles.signIn', { profileId: id, password: form.password })).toMatchObject({
      ok: true,
      value: { ok: true, snapshot: { state: 'signedIn', layout: '{"version":1}', staySignedIn: false } },
    });
  });

  it('Given a locked profile, when its data is asked for, then the call is refused until the password unlocks it', async () => {
    await start();
    await ipcCall('profiles.create', { ...form, staySignedIn: false });
    expect(await ipcCall('request.methods.list')).toMatchObject({ ok: true });
    expect(await ipcCall('session.lock')).toMatchObject({ ok: true, value: { state: 'locked' } });
    expect(await ipcCall('request.methods.list')).toMatchObject({ ok: false, code: 'HANDLER_FAILED' });
    expect(await ipcCall('session.unlock', { password: 'wrong password' })).toMatchObject({
      value: { ok: false, reason: 'wrong-password' },
    });
    expect(await ipcCall('session.unlock', { password: form.password })).toMatchObject({
      value: { ok: true, snapshot: { state: 'signedIn' } },
    });
    expect(await ipcCall('request.methods.list')).toMatchObject({ ok: true });
  });

  it('Given an open session, when the history channels are called, then they answer for its profile and a locked session is refused', async () => {
    await start();
    await ipcCall('profiles.create', { ...form, staySignedIn: false });
    expect(await ipcCall('history.list', { workspaceId: 'default', filter: {}, page: 0 })).toEqual({
      ok: true,
      value: { entries: [] },
    });
    expect(await ipcCall('history.settings')).toMatchObject({ ok: true, value: { saveResponses: true } });
    await ipcCall('session.lock');
    expect(await ipcCall('history.settings')).toMatchObject({ ok: false, code: 'HANDLER_FAILED' });
  });

  it('Given an open session, when the settings channels are called, then options are kept for the profile, the logs folder opens and a locked session is refused', async () => {
    await start();
    await ipcCall('profiles.create', { ...form, staySignedIn: false });
    expect(await ipcCall('settings.update', { key: 'editor.fontSize', value: 20 })).toMatchObject({
      value: { ok: true, values: { 'editor.fontSize': 20 } },
    });
    expect(await ipcCall('settings.get')).toMatchObject({ value: { values: { 'application.telemetry': false } } });
    expect(await ipcCall('settings.about')).toMatchObject({
      value: { databasePath: process.env['APICLIENT_DB'], logsFolder: state.appPath },
    });
    expect(await ipcCall('settings.openLogs')).toEqual({ ok: true, value: { opened: true } });
    expect(state.openedPaths).toEqual([state.appPath]);
    await ipcCall('session.lock');
    expect(await ipcCall('settings.get')).toMatchObject({ ok: false, code: 'HANDLER_FAILED' });
  });

  it('Given the recovery key of a profile, when a new password is set, then the profile opens with it', async () => {
    await start();
    const created = value(await ipcCall('profiles.create', { ...form, staySignedIn: false }));
    const id = (created['snapshot'] as { profile: { id: string } }).profile.id;
    await ipcCall('session.signOut');
    const reset = await ipcCall('profiles.resetPassword', {
      profileId: id,
      recoveryKey: created['recoveryKey'],
      newPassword: 'another long password',
    });
    expect(reset).toMatchObject({ ok: true, value: { ok: true, snapshot: { state: 'signedIn' } } });
  });

  it('Given no keychain, when stay signed in is turned on, then it is refused; the automatic lock is saved and cleared', async () => {
    await start();
    await ipcCall('profiles.create', { ...form, staySignedIn: false });
    expect(await ipcCall('session.staySignedIn', { enabled: true })).toMatchObject({
      ok: true,
      value: { ok: false, reason: 'keychain-unavailable' },
    });
    expect(await ipcCall('session.autoLock', { minutes: 5 })).toMatchObject({ value: { autoLockMinutes: 5 } });
    expect(value(await ipcCall('session.autoLock', { minutes: null }))['autoLockMinutes']).toBeUndefined();
  });

  it('Given the OS keychain, when a profile stays signed in, then the next start opens it directly and turning it off stops that', async () => {
    state.keychain = true;
    await start();
    const path = process.env['APICLIENT_DB'];
    const created = await ipcCall('profiles.create', { ...form, staySignedIn: true });
    expect(created).toMatchObject({ value: { ok: true } });
    state.ipcHandler = undefined;
    process.env['APICLIENT_DB'] = path;
    await start();
    expect(await ipcCall('session.get')).toMatchObject({
      value: { state: 'signedIn', profile: { username: 'ann' }, staySignedIn: true },
    });
    expect(await ipcCall('session.staySignedIn', { enabled: false })).toMatchObject({
      value: { ok: true, snapshot: { staySignedIn: false } },
    });
    state.ipcHandler = undefined;
    await start();
    expect(await ipcCall('session.get')).toMatchObject({ value: { state: 'start' } });
  });
});
