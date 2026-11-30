import { expect, test, type Page } from '@playwright/test';
import { rows } from './database.js';
import { echoServer } from './echo-server.js';
import { discardAndQuit, exit, launch } from './launch.js';

async function guestWindow(): Promise<Awaited<ReturnType<typeof launch>>> {
  const launched = await launch();
  await launched.page.getByRole('button', { name: 'Continue as guest' }).click();
  await launched.page.getByRole('tab', { name: /Untitled Request/ }).waitFor();
  return launched;
}

const headersTab = (page: Page): ReturnType<Page['getByRole']> => page.getByRole('tab', { name: /^Headers/ });

test('Given the Headers tab, when a key is typed, then standard names and the values of Content-Type are offered', async () => {
  const { app, page } = await guestWindow();
  await headersTab(page).click();
  const options = page.locator('.cm-tooltip-autocomplete [role="option"]');
  await page.getByLabel('Key 1').click();
  await page.keyboard.type('Content-T');
  await expect(options.filter({ hasText: 'Content-Type' })).toHaveCount(1);
  await page.keyboard.press('Escape');
  await page.getByLabel('Key 1').fill('Content-Type');
  await page.getByLabel('Value 1').click();
  await page.keyboard.press('Control+Space');
  await expect(options.filter({ hasText: 'application/json' })).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('tab', { name: 'Headers (1)' })).toBeVisible();
  await exit(app);
});

test('Given the hidden headers, when they are shown, then each generated header lists its origin on hover', async () => {
  const { app, page } = await guestWindow();
  await headersTab(page).click();
  await page.getByLabel('Hidden headers').check();
  const table = page.getByRole('table', { name: 'Hidden headers' });
  for (const name of ['User-Agent', 'Accept', 'Accept-Encoding', 'Connection', 'Host', 'Cache-Control']) {
    await expect(table.getByRole('cell', { name, exact: true })).toBeVisible();
  }
  await expect(table.locator('td[title^="Set by"]').first()).toHaveAttribute('title', /^Set by /);
  await exit(app);
});

test('Given a preset of three headers, a switched-off generated header and an override, when the request is sent, then the server receives exactly those headers and the guest presets go with the session', async () => {
  const local = await echoServer();
  const { app, page, databasePath } = await guestWindow();
  await page.getByRole('textbox', { name: 'Request URL' }).fill(`${local.base}/echo`);
  await headersTab(page).click();
  await page.getByRole('button', { name: 'Presets' }).click();
  await page.getByRole('menuitem', { name: 'Manage Presets' }).click();
  await page.getByLabel('Preset name').fill('Three');
  await page.getByLabel('Preset headers (one key:value per line)').fill('X-One:1\nX-Two:2\nX-Three:3');
  await page.getByRole('button', { name: 'Create preset' }).click();
  await expect(page.getByRole('list', { name: 'Presets' })).toContainText('Three (3 headers)');
  expect(rows(databasePath, 'SELECT name FROM header_preset')).toEqual([{ name: 'Three' }]);
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('button', { name: 'Presets' }).click();
  await page.getByRole('menuitem', { name: 'Apply Three' }).click();
  await expect(page.getByRole('tab', { name: 'Headers (3)' })).toBeVisible();

  await page.getByLabel('Hidden headers').check();
  await page.getByLabel('Send Accept', { exact: true }).uncheck();
  await page.getByLabel('Key 4').fill('user-agent');
  await page.getByLabel('Value 4').fill('mine');
  const agent = page.getByRole('row').filter({ hasText: 'Overridden by your header' });
  await expect(agent).toContainText('User-Agent');
  await expect(page.getByRole('list', { name: 'Overridden headers' })).toContainText('your value wins');

  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('200 OK');
  const sent = Object.fromEntries(Object.entries(local.last().headers).map(([name, value]) => [name, String(value)]));
  expect(sent['user-agent']).toBe('mine');
  expect(sent['x-one']).toBe('1');
  expect(sent['x-three']).toBe('3');
  expect(sent['accept']).toBeUndefined();
  expect(sent['host']).toBe(new URL(local.base).host);
  expect(sent['cache-control']).toBe('no-cache');

  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close());
  await discardAndQuit(app, page);
  expect(rows(databasePath, 'SELECT count(*) AS n FROM header_preset')).toEqual([{ n: 0 }]);
  local.close();
});
