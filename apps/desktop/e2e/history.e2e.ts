import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test, type Page } from '@playwright/test';
import { rows } from './database.js';
import { exit, launch, fieldText } from './launch.js';

/** A local server: `/ok` answers 200 with the path, `/missing` answers 404; both echo the query. */
async function server(): Promise<{ base: string; close: () => void }> {
  const http = createServer((request, response) => {
    response.setHeader('content-type', 'text/plain');
    response.statusCode = request.url?.startsWith('/missing') === true ? 404 : 200;
    response.end(`answer for ${String(request.url)}`);
  });
  await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve));
  return {
    base: `http://127.0.0.1:${String((http.address() as AddressInfo).port)}`,
    close: () => {
      http.closeAllConnections();
      http.close();
    },
  };
}

const urlBox = (page: Page): ReturnType<Page['getByRole']> => page.getByRole('textbox', { name: 'Request URL' });

async function guestWindow(): Promise<Awaited<ReturnType<typeof launch>>> {
  const launched = await launch();
  await launched.page.getByRole('button', { name: 'Continue as guest' }).click();
  await launched.page.getByRole('tab', { name: /Untitled Request/ }).waitFor();
  return launched;
}

async function send(page: Page, url: string): Promise<void> {
  await urlBox(page).fill(url);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText(/\d{3} .* · \d+ ms/);
}

const panel = (page: Page): ReturnType<Page['getByRole']> => page.getByRole('region', { name: 'History', exact: true });

async function openHistory(page: Page): Promise<void> {
  await page.getByRole('tab', { name: 'History', exact: true }).click();
}

test('Given sent requests, when History is opened, then entries are grouped under Today, newest first, with method, URL and status', async () => {
  const local = await server();
  const { app, page } = await guestWindow();
  await send(page, `${local.base}/ok?first`);
  await send(page, `${local.base}/missing`);
  await openHistory(page);
  await expect(page.getByLabel('Today')).toBeVisible();
  const list = page.getByRole('list', { name: 'History entries' });
  await expect(list.getByTitle(`${local.base}/missing`)).toContainText('404');
  await expect(list.getByTitle(`${local.base}/ok?first`)).toContainText('200');
  const titles = await list
    .locator('button[title^="http"]')
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('title')));
  expect(titles).toEqual([`${local.base}/missing`, `${local.base}/ok?first`]);
  local.close();
  await exit(app);
});

test('Given an entry, when it is clicked, then it opens in a new tab with the request as sent and its stored response', async () => {
  const local = await server();
  const { app, page } = await guestWindow();
  await send(page, `${local.base}/ok?keep=1`);
  await openHistory(page);
  await page.getByTitle(`${local.base}/ok?keep=1`).click();
  await expect
    .poll(() => fieldText(page.getByRole('textbox', { name: 'Request URL' })))
    .toBe(`${local.base}/ok?keep=1`);
  await expect(page.getByRole('status')).toHaveText(/^200 OK/);
  await expect(page.getByText('answer for /ok?keep=1').first()).toBeVisible();
  local.close();
  await exit(app);
});

test('Given filters, when text, method and status are chosen, then the list narrows; Reset filters brings everything back', async () => {
  const local = await server();
  const { app, page } = await guestWindow();
  await send(page, `${local.base}/ok`);
  await send(page, `${local.base}/missing`);
  await openHistory(page);
  await panel(page).getByLabel('Filter history', { exact: true }).fill('missing');
  await expect(page.getByRole('list', { name: 'History entries' }).locator('button[title^="http"]')).toHaveCount(1);
  await page.getByRole('button', { name: 'Reset filters' }).click();
  await panel(page).getByLabel('Status', { exact: true }).selectOption('4xx');
  await expect(page.getByRole('list', { name: 'History entries' }).locator('button[title^="http"]')).toHaveCount(1);
  await panel(page).getByLabel('Method', { exact: true }).selectOption('POST');
  await expect(page.getByText('No request matches the filters.')).toBeVisible();
  local.close();
  await exit(app);
});

test('Given two entries, when they are selected and compared, then the request and response differences are shown', async () => {
  const local = await server();
  const { app, page } = await guestWindow();
  await send(page, `${local.base}/ok`);
  await send(page, `${local.base}/missing`);
  await openHistory(page);
  await page.getByLabel(`Select GET ${local.base}/ok`).check();
  await page.getByLabel(`Select GET ${local.base}/missing`).check();
  await page.getByRole('button', { name: 'Compare', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Compare history entries' });
  await expect(dialog.getByRole('row', { name: /^URL/ })).toContainText('Different');
  await expect(dialog.getByRole('row', { name: /^Status/ })).toContainText('Different');
  await expect(dialog.getByLabel('Body differences')).toContainText('answer for');
  await dialog.getByRole('button', { name: 'Close' }).click();
  local.close();
  await exit(app);
});

test('Given selected entries and Clear all, when they are used, then the chosen entries go and the history empties', async () => {
  const local = await server();
  const { app, page, databasePath } = await guestWindow();
  await send(page, `${local.base}/ok?a`);
  await send(page, `${local.base}/ok?b`);
  await send(page, `${local.base}/ok?c`);
  await openHistory(page);
  await page.getByLabel(`Select GET ${local.base}/ok?a`).check();
  await page.getByRole('button', { name: 'Delete selected' }).click();
  await expect(page.getByRole('list', { name: 'History entries' }).locator('button[title^="http"]')).toHaveCount(2);
  await page.getByRole('button', { name: `Delete GET ${local.base}/ok?b` }).click();
  await expect(page.getByRole('list', { name: 'History entries' }).locator('button[title^="http"]')).toHaveCount(1);
  await page.getByRole('button', { name: 'Clear all' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Clear all' }).click();
  await expect(page.getByText('No requests sent yet.')).toBeVisible();
  expect(rows(databasePath, 'SELECT count(*) AS n FROM history_entry')).toEqual([{ n: 0 }]);
  local.close();
  await exit(app);
});

test('Given the settings with a maximum of one entry, when more requests are sent, then the older entries are pruned', async () => {
  const local = await server();
  const { app, page, databasePath } = await guestWindow();
  await openHistory(page);
  await panel(page).getByRole('button', { name: 'Settings', exact: true }).click();
  await panel(page).getByLabel('Maximum entries', { exact: true }).fill('1');
  await panel(page).getByRole('button', { name: 'Save settings' }).click();
  await send(page, `${local.base}/ok?one`);
  await send(page, `${local.base}/ok?two`);
  await expect(page.getByRole('list', { name: 'History entries' }).locator('button[title^="http"]')).toHaveCount(1);
  await expect(page.getByTitle(`${local.base}/ok?two`)).toBeVisible();
  expect(rows(databasePath, 'SELECT count(*) AS n FROM history_entry')).toEqual([{ n: 1 }]);
  local.close();
  await exit(app);
});
