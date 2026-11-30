import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startCorpusServer, type CorpusServer } from '@api-client/testing';
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { exit, guestWindow, urlBox } from './launch.js';

async function send(page: Page, url: string): Promise<void> {
  await urlBox(page).fill(url);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByText('200 OK', { exact: true })).toBeVisible();
}

async function withServer(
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

const clipboard = (app: ElectronApplication): Promise<string> =>
  app.evaluate(({ clipboard: board }) => board.readText());

test('Given a response, when the Headers tab is opened, then a key and value table shows the count and explains a header on hover and Copy all copies them', async () => {
  await withServer(async (server, page, app) => {
    await send(page, `${server.baseUrl}/echo`);
    await page.getByRole('tab', { name: /^Headers \(\d+\)$/ }).click();
    const table = page.getByRole('table', { name: 'Response headers' });
    await expect(table.getByRole('rowheader', { name: 'content-type', exact: false })).toBeVisible();
    await expect(table.getByRole('rowheader', { name: /content-type/i })).toHaveAttribute('title', /media type/);
    await expect(page.getByText(/^\d+ headers$/)).toBeVisible();
    await page.getByRole('button', { name: 'Copy all' }).click();
    await expect.poll(() => clipboard(app)).toMatch(/content-type: application\/json/i);
  });
});

test('Given a response that sets a cookie, when the Cookies tab is opened, then its attributes show; a response without cookies says No Cookies', async () => {
  await withServer(async (server, page) => {
    await send(page, `${server.baseUrl}/cookie`);
    await page.getByRole('tab', { name: 'Cookies (1)' }).click();
    const row = page.getByRole('table', { name: 'Response cookies' }).getByRole('row').nth(1);
    await expect(row).toContainText('session');
    await expect(row).toContainText('abc123');
    await expect(row).toContainText('127.0.0.1');
    await expect(page.getByText('1 cookies')).toBeVisible();
    await send(page, `${server.baseUrl}/echo`);
    await page.getByRole('tab', { name: 'Cookies (0)' }).click();
    await expect(page.getByText('No Cookies')).toBeVisible();
  });
});

test('Given Save Response, when Save response to file is chosen, then the body is saved as it is with a suggested extension', async () => {
  await withServer(async (server, page, app) => {
    const target = join(mkdtempSync(join(tmpdir(), 'apic-save-')), 'saved.json');
    await app.evaluate(({ dialog }, filePath) => {
      (globalThis as { __suggested?: string }).__suggested = '';
      dialog.showSaveDialog = ((options: { defaultPath: string }) => {
        (globalThis as { __suggested?: string }).__suggested = options.defaultPath;
        return Promise.resolve({ canceled: false, filePath });
      }) as typeof dialog.showSaveDialog;
    }, target);
    await send(page, `${server.baseUrl}/echo`);
    await page.getByRole('button', { name: 'Save response' }).click();
    await page.getByRole('menuitem', { name: 'Save response to file' }).click();
    await expect.poll(() => readFileSync(target, 'utf8')).toContain('"method":"GET"');
    expect(await app.evaluate(() => (globalThis as { __suggested?: string }).__suggested)).toBe('response.json');
  });
});

test('Given Copy, when the raw HTTP message is chosen, then the status line, headers and body are copied', async () => {
  await withServer(async (server, page, app) => {
    await send(page, `${server.baseUrl}/echo`);
    await page.getByRole('button', { name: 'Copy response' }).click();
    await page.getByRole('menuitem', { name: 'Copy raw HTTP message' }).click();
    await expect
      .poll(() => clipboard(app))
      .toMatch(/^HTTP\/1\.1 200 OK\r\n.*content-type: application\/json.*\r\n\r\n\{/is);
  });
});

test('Given a response, when Clear response is clicked, then the pane is empty again', async () => {
  await withServer(async (server, page) => {
    await send(page, `${server.baseUrl}/echo`);
    await page.getByRole('button', { name: 'Clear response' }).click();
    await expect(page.getByText('Enter the URL and click Send to get a response')).toBeVisible();
  });
});

test('Given a tab with a response, when another tab is opened and the first is chosen again, then its last response is still there; the option to keep it with the request exists', async () => {
  await withServer(async (server, page) => {
    await send(page, `${server.baseUrl}/echo`);
    await page.keyboard.press('ControlOrMeta+t');
    await expect(page.getByText('Enter the URL and click Send to get a response')).toBeVisible();
    await page
      .getByRole('tab', { name: /Untitled Request/ })
      .first()
      .click();
    await expect(page.getByText('200 OK', { exact: true })).toBeVisible();
    await expect(page.getByRole('checkbox', { name: 'Save the last response with the request' })).not.toBeChecked();
  });
});
