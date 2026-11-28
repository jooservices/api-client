import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { aboutText } from './about.js';
import { APP_ORIGIN, resolveAppFile } from './app-protocol.js';
import { contentSecurityPolicy } from './csp.js';
import { buildMenuTemplate } from './menu.js';
import { guardNavigation, isSafeExternalUrl, type Guardable } from './navigation.js';
import { hardenedWebPreferences } from './web-preferences.js';

describe('content security policy', () => {
  it('Given the packaged app, when built, then nothing may connect and no inline script runs', () => {
    const csp = contentSecurityPolicy(false);
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("connect-src 'none'");
  });

  it('Given the development server, when built, then the local server and its socket may be reached', () => {
    expect(contentSecurityPolicy(true)).toContain('ws://localhost:*');
  });
});

describe('web preferences', () => {
  it('Given a preload path, when built, then isolation and the sandbox are on and node integration is off', () => {
    expect(hardenedWebPreferences('/p.cjs')).toEqual({
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      preload: '/p.cjs',
    });
  });
});

describe('navigation', () => {
  it('Given urls, when checked, then only https is safe to open externally', () => {
    expect(isSafeExternalUrl('https://example.com/a')).toBe(true);
    expect(
      ['http://example.com', 'file:///etc/passwd', 'javascript:alert(1)', 'not a url'].some(isSafeExternalUrl),
    ).toBe(false);
  });

  it('Given a guarded window, when it opens a window or navigates, then both are denied and only https links reach the system browser', () => {
    let openHandler: ((details: { url: string }) => { action: 'deny' }) | undefined;
    let navigate: ((event: { preventDefault(): void }, url: string) => void) | undefined;
    const contents: Guardable = {
      setWindowOpenHandler: (handler) => {
        openHandler = handler;
      },
      on: (_event, listener) => {
        navigate = listener;
      },
    };
    const opened: string[] = [];
    guardNavigation(contents, (url) => opened.push(url));
    expect(openHandler?.({ url: 'https://a.test' })).toEqual({ action: 'deny' });
    expect(openHandler?.({ url: 'http://b.test' })).toEqual({ action: 'deny' });
    const prevent = vi.fn();
    navigate?.({ preventDefault: prevent }, 'https://c.test');
    navigate?.({ preventDefault: prevent }, 'file:///x');
    expect(prevent).toHaveBeenCalledTimes(2);
    expect(opened).toEqual(['https://a.test', 'https://c.test']);
  });
});

describe('app protocol', () => {
  const root = '/app/out/renderer';

  it('Given the bundle origin, when resolved, then the root maps to index.html and files stay inside the folder', () => {
    expect(resolveAppFile(root, `${APP_ORIGIN}/`)).toBe(join(root, 'index.html'));
    expect(resolveAppFile(root, `${APP_ORIGIN}/assets/a.js`)).toBe(join(root, 'assets', 'a.js'));
  });

  it('Given dot segments, the URL parser keeps the file inside the folder', () => {
    expect(resolveAppFile(root, `${APP_ORIGIN}/../secret`)).toBe(join(root, 'secret'));
  });

  it('Given a path that escapes the folder, a wrong host or a wrong scheme, when resolved, then nothing is served', () => {
    expect(resolveAppFile(root, `${APP_ORIGIN}/..%2f..%2fetc/passwd`)).toBeUndefined();
    expect(resolveAppFile(root, 'app://other/index.html')).toBeUndefined();
    expect(resolveAppFile(root, 'https://bundle/index.html')).toBeUndefined();
  });
});

describe('about and menu', () => {
  it('Given the versions, when formatted, then each runtime is on its own line', () => {
    expect(aboutText({ app: '1.0.0', electron: '45.5.0', node: '24.22.3', chromium: '150', sqlite: '3.50.0' })).toBe(
      'API Client 1.0.0\nElectron 45.5.0\nNode.js 24.22.3\nChromium 150\nSQLite 3.50.0',
    );
  });

  it('Given the menu template, when About is clicked, then the callback runs', () => {
    const showAbout = vi.fn();
    const help = buildMenuTemplate(showAbout).find((item) => item.role === 'help');
    const about = (help?.submenu as { click?: () => void }[])[0];
    about?.click?.();
    expect(showAbout).toHaveBeenCalledOnce();
  });
});
