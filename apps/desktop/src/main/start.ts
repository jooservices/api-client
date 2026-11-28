import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Router } from '@api-client/ipc';
import { sqliteVersion } from '@api-client/storage';
import { app, BrowserWindow, dialog, ipcMain, Menu, protocol, session, shell } from 'electron';
import { versionsChannel } from '../shared/channels.js';
import { aboutText, type Versions } from './about.js';
import { APP_ORIGIN, APP_SCHEME, resolveAppFile } from './app-protocol.js';
import { contentSecurityPolicy } from './csp.js';
import { buildMenuTemplate } from './menu.js';
import { guardNavigation } from './navigation.js';
import { hardenedWebPreferences } from './web-preferences.js';

const MIME: Readonly<Record<string, string>> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
};

function versions(): Versions {
  return {
    app: app.getVersion(),
    electron: process.versions.electron,
    node: process.versions.node,
    chromium: process.versions.chrome,
    sqlite: sqliteVersion(),
  };
}

function registerAppProtocol(root: string, csp: string): void {
  protocol.handle(APP_SCHEME, async (request) => {
    const file = resolveAppFile(root, request.url);
    if (file === undefined) return new Response('Not found', { status: 404 });
    try {
      const extension = file.slice(file.lastIndexOf('.'));
      return new Response(await readFile(file), {
        headers: { 'content-type': MIME[extension] ?? 'application/octet-stream', 'content-security-policy': csp },
      });
    } catch {
      return new Response('Not found', { status: 404 });
    }
  });
}

function registerIpc(devOrigin: string | undefined): void {
  const router = new Router({
    isTrustedSender: (sender) =>
      typeof sender === 'string' && (sender.startsWith(APP_ORIGIN) || sender.startsWith(devOrigin ?? APP_ORIGIN)),
    onRejected: (channel, code) => {
      console.error(`ipc rejected ${channel}: ${code}`);
    },
  });
  router.register(versionsChannel, () => Promise.resolve(versions()));
  ipcMain.handle('ipc', (event, channel: string, request: unknown) =>
    router.handle(channel, event.senderFrame?.url ?? '', request),
  );
}

function createWindow(devUrl: string | undefined, root: string): BrowserWindow {
  const window = new BrowserWindow({
    width: 1280,
    height: 800,
    show: false,
    webPreferences: hardenedWebPreferences(join(root, '..', 'preload', 'index.cjs')),
  });
  guardNavigation(window.webContents, (url) => {
    void shell.openExternal(url);
  });
  window.once('ready-to-show', () => {
    window.show();
  });
  void window.loadURL(devUrl ?? `${APP_ORIGIN}/index.html`);
  return window;
}

/** The composition root of the main process. */
export async function start(): Promise<void> {
  if (!app.requestSingleInstanceLock()) {
    app.quit();
    return;
  }
  protocol.registerSchemesAsPrivileged([
    { scheme: APP_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } },
  ]);
  await app.whenReady();
  const devUrl = process.env['ELECTRON_RENDERER_URL'];
  const root = join(app.getAppPath(), 'out', 'renderer');
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => {
    callback(false);
  });
  session.defaultSession.setPermissionCheckHandler(() => false);
  registerAppProtocol(root, contentSecurityPolicy(devUrl !== undefined));
  registerIpc(devUrl);
  const showAbout = (): void => {
    void dialog.showMessageBox({ type: 'info', title: 'About API Client', message: aboutText(versions()) });
  };
  Menu.setApplicationMenu(Menu.buildFromTemplate(buildMenuTemplate(showAbout)));
  const window = createWindow(devUrl, root);
  app.on('second-instance', () => {
    if (window.isMinimized()) window.restore();
    window.focus();
  });
  app.on('window-all-closed', () => {
    app.quit();
  });
}
