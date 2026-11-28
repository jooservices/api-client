import { join } from 'node:path';
import type { SessionService } from '@api-client/profiles';
import { BrowserWindow, shell } from 'electron';
import { CLOSE_REQUESTED_EVENT } from '../shared/channels.js';
import { APP_ORIGIN } from './app-protocol.js';
import { guardNavigation } from './navigation.js';
import { hardenedWebPreferences } from './web-preferences.js';

/** The main window. Closing it while a guest session is active asks the renderer what to do with the session. */
export function createWindow(devUrl: string | undefined, root: string, session: SessionService): BrowserWindow {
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
  window.on('close', (event) => {
    if (session.snapshot().state !== 'guest') return;
    event.preventDefault();
    window.webContents.send(CLOSE_REQUESTED_EVENT);
  });
  void window.loadURL(devUrl ?? `${APP_ORIGIN}/index.html`);
  return window;
}
