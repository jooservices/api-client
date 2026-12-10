import { copyFile, readFile, rm } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { app, BrowserWindow, dialog, Menu, protocol, session, shell, utilityProcess } from 'electron';
import { EXECUTION_EVENT } from '../shared/execution-channels.js';
import { aboutText } from './about.js';
import { bodyFileWriter } from './body-files.js';
import { APP_SCHEME, resolveAppFile } from './app-protocol.js';
import {
  createCollections,
  createCustomMethods,
  createEmbeddedFiles,
  createHistory,
  createCertificates,
  createProxyCredentials,
  createCookies,
  createHeaderPresets,
  createManageProfile,
  createSession,
  createSettings,
  createWorkspaces,
  databasePath,
} from './composition.js';
import { contentSecurityPolicy } from './csp.js';
import { isPermissionAllowed } from './permissions.js';
import type { ExecutionHost } from './execution-ipc.js';
import { ExecutorClient } from './executor/client.js';
import { registerIpc, versions } from './ipc.js';
import { diskArchiveFiles } from './manage-profile-ipc.js';
import { SafeStorageKeychain } from './keychain.js';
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

/** The window side of request execution: progress events, the save dialog and the file copy. */
function executionHost(bodyDir: string): ExecutionHost {
  return {
    emit: (requestId, event) => {
      for (const window of BrowserWindow.getAllWindows())
        window.webContents.send(EXECUTION_EVENT, { requestId, event });
    },
    chooseSavePath: async (suggestedName) => {
      const chosen = await dialog.showSaveDialog({ defaultPath: suggestedName });
      return chosen.canceled ? undefined : chosen.filePath;
    },
    copyFile,
    readFile,
    writeBodyFile: bodyFileWriter(bodyDir),
    boundary: () => `----APIClientBoundary${randomBytes(12).toString('hex')}`,
    chooseFiles: async (multiple) => {
      const chosen = await dialog.showOpenDialog({
        properties: ['openFile', ...(multiple ? ['multiSelections' as const] : [])],
      });
      return chosen.canceled ? [] : chosen.filePaths;
    },
    chooseDirectory: async () => {
      const chosen = await dialog.showOpenDialog({ properties: ['openDirectory', 'createDirectory'] });
      return chosen.canceled ? undefined : chosen.filePaths[0];
    },
  };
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
  session.defaultSession.setPermissionRequestHandler((_contents, permission, callback) => {
    callback(isPermissionAllowed(permission));
  });
  session.defaultSession.setPermissionCheckHandler((_contents, permission) => isPermissionAllowed(permission));
  registerAppProtocol(root, contentSecurityPolicy(devUrl !== undefined));
  const sessions = await createSession(process.env, new SafeStorageKeychain());
  await sessions.resumeStaySignedIn();
  const bodies = join(app.getPath('temp'), 'api-client-bodies');
  const host = executionHost(bodies);
  const executor = new ExecutorClient(() =>
    utilityProcess.fork(join(app.getAppPath(), 'out', 'main', 'executor.js'), [], {
      env: { ...process.env, EXECUTOR_BODY_DIR: bodies },
    }),
  );
  registerIpc(
    devUrl,
    sessions,
    createCustomMethods(process.env),
    createWorkspaces(process.env),
    createHeaderPresets(process.env),
    { executor, host },
    createCollections(process.env),
    createHistory(process.env),
    {
      manage: createManageProfile(process.env),
      files: diskArchiveFiles(host.chooseSavePath.bind(host)),
      settings: createSettings(process.env),
      fileServices: {
        embedded: createEmbeddedFiles(process.env),
        defaultDirectory: join(app.getPath('documents'), 'API Client'),
      },
      cookies: createCookies(process.env),
      certificates: createCertificates(process.env),
      proxyCredentials: createProxyCredentials(process.env),
      systemProxy: session.defaultSession.resolveProxy.bind(session.defaultSession),
      about: {
        build: `${process.platform} ${process.arch}, Electron ${process.versions.electron}`,
        databasePath: databasePath(process.env),
        logsFolder: app.getPath('logs'),
        openFolder: (path) => shell.openPath(path),
      },
    },
  );
  app.on('will-quit', () => {
    executor.stop();
    void rm(bodies, { recursive: true, force: true });
  });
  const showAbout = (): void => {
    void dialog.showMessageBox({ type: 'info', title: 'About API Client', message: aboutText(versions()) });
  };
  Menu.setApplicationMenu(Menu.buildFromTemplate(buildMenuTemplate(showAbout)));
  const window = createWindow(devUrl, root, sessions);
  app.on('second-instance', () => {
    if (window.isMinimized()) window.restore();
    window.focus();
  });
  app.on('window-all-closed', () => {
    app.quit();
  });
}
