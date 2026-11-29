import { startCorpusServer, type CorpusServer } from '@api-client/testing';
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { exit, guestWindow, urlBox } from './launch.js';

const SECRET = 'Bearer very-secret-token-4711';

async function send(page: Page, url: string): Promise<void> {
  await urlBox(page).fill(url);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByText(/^\d{3} /).first()).toBeVisible();
}

async function withConsole(
  run: (server: CorpusServer, page: Page, app: ElectronApplication) => Promise<void>,
): Promise<void> {
  const server = await startCorpusServer();
  const { app, page } = await guestWindow();
  try {
    await run(server, page, app);
  } finally {
    await server.close();
    await exit(app);
  }
}

const consoleButton = (page: Page): ReturnType<Page['getByRole']> =>
  page.getByRole('contentinfo').getByRole('button', { name: 'Console' });
const drawer = (page: Page): ReturnType<Page['getByRole']> => page.getByRole('region', { name: 'Console' });

async function addSecretHeader(page: Page): Promise<void> {
  await page.getByRole('tab', { name: /^Headers/ }).click();
  await page.getByLabel('Key 1').fill('Authorization');
  await page.getByLabel('Value 1').fill(SECRET);
}

test('Given the Console button, when a request was sent, then a drawer lists it with method, address, status and time and expands to the details', async () => {
  await withConsole(async (server, page) => {
    await send(page, `${server.baseUrl}/echo?x=1`);
    await consoleButton(page).click();
    const entry = drawer(page).getByRole('group').first();
    await expect(entry).toContainText('GET');
    await expect(entry).toContainText(`${server.baseUrl}/echo?x=1`);
    await expect(entry).toContainText('200 OK');
    await expect(entry).toContainText(/\d+ ms/);
    await entry.locator('summary').click();
    for (const name of [
      'Network details',
      'Request headers',
      'Request body',
      'Response headers',
      'Response body',
      'Raw request',
    ]) {
      await expect(entry.getByRole('region', { name })).toBeVisible();
    }
    await expect(entry.getByRole('region', { name: 'Raw request' })).toContainText('GET /echo?x=1 HTTP/1.1');
    await expect(entry.getByRole('region', { name: 'Response body' })).toContainText(/"path":\s*"\/echo"/);
    await consoleButton(page).click();
    await expect(drawer(page)).toBeHidden();
  });
});

test('Given a request with a secret header, when the console shows it, then the value is masked and Show raw values reveals it only after the warning', async () => {
  await withConsole(async (server, page) => {
    await addSecretHeader(page);
    await send(page, `${server.baseUrl}/echo`);
    await consoleButton(page).click();
    const entry = drawer(page).getByRole('group').first();
    await entry.locator('summary').click();
    await expect(entry.getByRole('region', { name: 'Request headers' })).toContainText('***');
    await expect(drawer(page)).not.toContainText('very-secret-token-4711');
    await drawer(page).getByRole('button', { name: 'Show raw values' }).click();
    const warning = page.getByRole('dialog', { name: 'Show raw values?' });
    await expect(warning).toContainText('secrets');
    await warning.getByRole('button', { name: 'Cancel' }).click();
    await expect(drawer(page)).not.toContainText('very-secret-token-4711');
    await drawer(page).getByRole('button', { name: 'Show raw values' }).click();
    await warning.getByRole('button', { name: 'Show raw values' }).click();
    await expect(entry.getByRole('region', { name: 'Raw request' })).toContainText(`Authorization: ${SECRET}`);
    await drawer(page).getByRole('button', { name: 'Hide raw values' }).click();
    await expect(drawer(page)).not.toContainText('very-secret-token-4711');
  });
});

test('Given several requests, when the filters, search, timestamps, hide network and Clear are used, then the console follows', async () => {
  await withConsole(async (server, page, app) => {
    await send(page, `${server.baseUrl}/echo`);
    await send(page, `${server.baseUrl}/missing-page`);
    await consoleButton(page).click();
    const entries = drawer(page).getByRole('group');
    await expect(entries).toHaveCount(2);
    await drawer(page).getByLabel('Search the console').fill('/echo');
    await expect(entries).toHaveCount(1);
    await drawer(page).getByLabel('Search the console').fill('');
    await drawer(page).getByLabel(/Level/).selectOption('info');
    await expect(entries).toHaveCount(2);
    await drawer(page).getByLabel(/Type/).selectOption('log');
    await expect(drawer(page).getByText('No requests yet.')).toBeVisible();
    await drawer(page).getByLabel(/Type/).selectOption('all');
    await drawer(page).getByLabel('Timestamps').uncheck();
    await expect(entries.first()).not.toContainText(/\d\d:\d\d:\d\d\.\d{3}/);
    await drawer(page).getByLabel('Hide network').check();
    await expect(drawer(page).getByText('No requests yet.')).toBeVisible();
    await drawer(page).getByLabel('Hide network').uncheck();
    await drawer(page).getByRole('button', { name: 'Copy' }).click();
    await expect.poll(() => app.evaluate(({ clipboard }) => clipboard.readText())).toContain('/echo');
    await drawer(page).getByRole('button', { name: 'Clear' }).click();
    await expect(drawer(page).getByText('No requests yet.')).toBeVisible();
  });
});
