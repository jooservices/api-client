import { spawnSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { exit, launch } from './launch.js';

test('Given the development build, when it starts, then one window shows the shell regions and Help > About lists the versions', async () => {
  const { app, page } = await launch();
  expect(app.windows()).toHaveLength(1);
  await page.getByRole('button', { name: 'Continue as guest' }).click();
  await expect(page.getByRole('banner')).toContainText('API Client');
  await expect(page.getByRole('navigation', { name: 'Sidebar' })).toBeVisible();
  await expect(page.getByRole('main')).toBeVisible();
  await expect(page.getByRole('contentinfo')).toContainText('Guest session');
  const about = await app.evaluate(async ({ dialog, Menu }) => {
    let message = '';
    dialog.showMessageBox = ((options: { message: string }) => {
      message = options.message;
      return Promise.resolve({ response: 0, checkboxChecked: false });
    }) as typeof dialog.showMessageBox;
    const help = Menu.getApplicationMenu()?.items.find((item) => item.role === 'help');
    help?.submenu?.items[0]?.click();
    await new Promise((resolve) => setTimeout(resolve, 100));
    return message;
  });
  expect(about).toContain('Electron 45.5.0');
  expect(about).toMatch(/Node\.js 24\.\d+\.\d+/);
  expect(about).toMatch(/Chromium \d+/);
  expect(about).toMatch(/SQLite \d+\.\d+/);
  await exit(app);
});

test('Given the renderer, when its web preferences are inspected, then it is isolated and sandboxed and navigation is denied', async () => {
  const { app, page } = await launch();
  const preferences = await app.evaluate(({ BrowserWindow }) =>
    (
      BrowserWindow.getAllWindows()[0]?.webContents as unknown as
        { getLastWebPreferences(): Record<string, unknown> } | undefined
    )?.getLastWebPreferences(),
  );
  expect(preferences).toMatchObject({
    contextIsolation: true,
    sandbox: true,
    nodeIntegration: false,
    webSecurity: true,
  });
  expect(await page.evaluate(() => typeof (globalThis as { require?: unknown }).require)).toBe('undefined');
  await app.evaluate(({ shell }) => {
    shell.openExternal = () => Promise.resolve();
  });
  await page.evaluate(() => window.open('https://example.com'));
  await page.evaluate(() => {
    window.location.href = 'https://example.com';
  });
  await page.waitForTimeout(500);
  expect(app.windows()).toHaveLength(1);
  expect(page.url()).toMatch(/^app:\/\/bundle\//);
  const csp = await page.evaluate(() =>
    document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content'),
  );
  expect(csp).toContain("default-src 'none'");
  await exit(app);
});

test('Given a second launch, when it starts, then the single-instance lock makes it exit and the first window keeps running', async () => {
  const { app, userData } = await launch();
  const electronBinary = app.process().spawnfile;
  const second = spawnSync(electronBinary, [`--user-data-dir=${userData}`, '--no-sandbox'], { timeout: 30_000 });
  expect(second.status).toBe(0);
  expect(app.windows()).toHaveLength(1);
  await exit(app);
});

test('Given the app at rest, when its network is observed for one minute, then no request leaves the app', async () => {
  const { app, page } = await launch();
  await app.evaluate(({ session }) => {
    const seen: string[] = [];
    (globalThis as { __requests?: string[] }).__requests = seen;
    session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
      if (!details.url.startsWith('app://') && !details.url.startsWith('devtools://')) seen.push(details.url);
      callback({});
    });
  });
  await page.waitForTimeout(60_000);
  const requests = await app.evaluate(() => (globalThis as { __requests?: string[] }).__requests ?? []);
  expect(requests).toEqual([]);
  await exit(app);
});
