import { expect, test, type Page } from '@playwright/test';
import { expectNoSeriousViolations } from './axe.js';
import { rows } from './database.js';
import { discardAndQuit, launch } from './launch.js';
import { listen } from './local-server.js';

async function guestWindow(): Promise<Awaited<ReturnType<typeof launch>>> {
  const launched = await launch();
  await launched.page.getByRole('button', { name: 'Continue as guest' }).click();
  await launched.page.getByRole('tab', { name: /Untitled Request/ }).waitFor();
  return launched;
}

async function send(page: Page, url: string): Promise<void> {
  await page.getByRole('textbox', { name: 'Request URL' }).fill(url);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('200 OK');
}

const openManager = async (page: Page): Promise<ReturnType<Page['getByRole']>> => {
  await page.getByRole('contentinfo').getByRole('button', { name: 'Cookies' }).click();
  const manager = page.getByRole('dialog', { name: 'Manage Cookies' });
  await expect(manager).toBeVisible();
  return manager;
};

test('Given a server that sets cookies, when Manage Cookies is used, then the domain lists its cookies as chips and a cookie can be added, edited as raw text, deleted, and a domain deleted whole', async () => {
  let received: string | undefined;
  const server = await listen((request, response) => {
    received = request.headers.cookie;
    if (request.url === '/set') response.setHeader('set-cookie', ['sid=abc; Path=/', 'theme=dark; Path=/; HttpOnly']);
    response.end('ok');
  });
  const { app, page, databasePath } = await guestWindow();
  await send(page, `${server.base}/set`);
  await send(page, `${server.base}/again`);
  expect(received).toBe('sid=abc; theme=dark');
  expect(rows(databasePath, 'SELECT name FROM cookie ORDER BY name')).toEqual([{ name: 'sid' }, { name: 'theme' }]);

  const manager = await openManager(page);
  await expect(manager.getByRole('heading', { name: '127.0.0.1 (2)' })).toBeVisible();
  const chips = manager.getByRole('list', { name: '127.0.0.1' }).getByRole('button');
  await expect(chips).toHaveText(['sid', 'theme']);

  await manager.getByLabel('Domain', { exact: true }).fill('Example.com');
  await manager.getByRole('button', { name: 'Add domain' }).click();
  await expect(manager.getByRole('heading', { name: 'example.com (0)' })).toBeVisible();
  const addTo = manager.getByRole('listitem').filter({ has: page.getByRole('heading', { name: /^example\.com/ }) });
  await addTo.getByRole('button', { name: '+ Add Cookie' }).click();
  await manager.getByLabel(/^Cookie \(/).fill('token=1; Path=/; Secure');
  await manager.getByRole('button', { name: 'Save cookie' }).click();
  await expect(manager.getByRole('heading', { name: 'example.com (1)' })).toBeVisible();

  await manager.getByRole('button', { name: 'Edit cookie token' }).click();
  await expect(manager.getByLabel(/^Cookie \(/)).toHaveValue('token=1; Path=/; Secure');
  await manager.getByLabel(/^Cookie \(/).fill('token=2; Path=/; HttpOnly');
  await manager.getByRole('button', { name: 'Save cookie' }).click();
  await expect(manager.getByLabel(/^Cookie \(/)).toHaveCount(0);
  expect(rows(databasePath, "SELECT value, http_only, secure FROM cookie WHERE name = 'token'")).toEqual([
    { value: '2', http_only: 1, secure: 0 },
  ]);

  await manager.getByRole('button', { name: 'Edit cookie token' }).click();
  await manager.getByRole('button', { name: 'Delete cookie' }).click();
  await expect(manager.getByRole('heading', { name: 'example.com (0)' })).toBeVisible();

  await manager.getByRole('button', { name: 'Delete all for 127.0.0.1' }).click();
  await expect(manager.getByRole('heading', { name: /^127\.0\.0\.1/ })).toHaveCount(0);
  expect(rows(databasePath, 'SELECT name FROM cookie')).toEqual([]);

  await manager.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Manage Cookies' })).toHaveCount(0);
  server.close();
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close());
  await discardAndQuit(app, page);
});

test('Given the domain allowlist, when a domain is allowed, then it is listed and kept, and removing it stops the access', async () => {
  const { app, page, databasePath } = await guestWindow();
  const manager = await openManager(page);
  await expectNoSeriousViolations(page, 'Manage Cookies');
  const allowlist = manager.getByRole('region', { name: 'Domain allowlist' });
  await allowlist.getByLabel('Allowed domain').fill('Example.com');
  await allowlist.getByRole('button', { name: 'Allow domain' }).click();
  await expect(allowlist.getByRole('list')).toContainText('example.com');
  expect(rows(databasePath, 'SELECT domain FROM cookie_allowed_domain')).toEqual([{ domain: 'example.com' }]);
  await allowlist.getByLabel('Allowed domain').fill('not a host');
  await allowlist.getByRole('button', { name: 'Allow domain' }).click();
  await expect(allowlist.getByRole('alert')).toHaveText('The domain is not a valid host name.');
  await allowlist.getByRole('button', { name: 'Remove example.com from the allowlist' }).click();
  await expect(allowlist.getByText('No domain is allowed yet.')).toBeVisible();
  expect(rows(databasePath, 'SELECT domain FROM cookie_allowed_domain')).toEqual([]);
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close());
  await discardAndQuit(app, page);
});
