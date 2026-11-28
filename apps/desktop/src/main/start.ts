import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { app, dialog, Menu, protocol, session } from 'electron';
import { aboutText } from './about.js';
import { APP_SCHEME, resolveAppFile } from './app-protocol.js';
import { createCustomMethods, createSession, createWorkspaces } from './composition.js';
import { contentSecurityPolicy } from './csp.js';
import { registerIpc, versions } from './ipc.js';
import { buildMenuTemplate } from './menu.js';
import { createWindow } from './window.js';

const MIME: Readonly<Record<string, string>> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
};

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
  const sessions = await createSession(process.env);
  registerIpc(devUrl, sessions, createCustomMethods(process.env), createWorkspaces(process.env));
  const showAbout = (): void => {
    void dialog.showMessageBox({ type: 'info', title: 'About API Client', message: aboutText(versions()) });
  };
  Menu.setApplicationMenu(Menu.buildFromTemplate(buildMenuTemplate(showAbout)));
  const window = createWindow(devUrl, root, services.session);
  app.on('second-instance', () => {
    if (window.isMinimized()) window.restore();
    window.focus();
  });
  app.on('window-all-closed', () => {
    app.quit();
  });
}
