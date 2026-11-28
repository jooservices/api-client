import { mkdtempSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { exit, launch } from './launch.js';

/** A local server: `/hello` answers at once, `/slow` after 10 seconds. */
async function server(): Promise<{ base: string; close: () => void }> {
  const http = createServer((request, response) => {
    response.setHeader('content-type', 'text/plain');
    if (request.url === '/slow') setTimeout(() => response.end('late'), 10_000);
    else response.end('hello from the server');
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

async function guestWindow(): Promise<Awaited<ReturnType<typeof launch>>> {
  const launched = await launch();
  await launched.page.getByRole('button', { name: 'Continue as guest' }).click();
  await launched.page.getByRole('tab', { name: /Untitled Request/ }).waitFor();
  return launched;
}

const urlBox = (page: Page): ReturnType<Page['getByRole']> => page.getByRole('textbox', { name: 'Request URL' });

test('Given a request in flight, when Send is clicked, then it becomes Cancel and cancelling shows "Request cancelled"', async () => {
  const local = await server();
  const { app, page } = await guestWindow();
  await urlBox(page).fill(`${local.base}/slow`);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Sending…');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('status')).toHaveText('Request cancelled');
  await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeVisible();
  local.close();
  await exit(app);
});

test('Given Send, when the server answers, then the status line shows the status, time and size', async () => {
  const local = await server();
  const { app, page } = await guestWindow();
  await urlBox(page).fill(`${local.base}/hello`);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText(/^200 OK · \d+ ms · 21 B$/);
  local.close();
  await exit(app);
});

test('Given Send and Download, when the response arrives, then a save dialog stores the body to the chosen file', async () => {
  const local = await server();
  const { app, page } = await guestWindow();
  const target = join(mkdtempSync(join(tmpdir(), 'apic-save-')), 'body.txt');
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = () => Promise.resolve({ canceled: false, filePath });
  }, target);
  await urlBox(page).fill(`${local.base}/hello`);
  await page.getByRole('button', { name: 'Send options' }).click();
  await page.getByRole('menuitem', { name: 'Send and Download' }).click();
  await expect(page.getByRole('status')).toHaveText(/^200 OK/);
  await expect.poll(() => readFileSync(target, 'utf8')).toBe('hello from the server');
  local.close();
  await exit(app);
});

test('Given Ctrl+Enter and two tabs, when both requests are sent, then both are in flight at the same time', async () => {
  const local = await server();
  const { app, page } = await guestWindow();
  await urlBox(page).fill(`${local.base}/slow`);
  await urlBox(page).press('Control+Enter');
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeVisible();
  await page.keyboard.press('Control+t');
  await urlBox(page).fill(`${local.base}/hello`);
  await urlBox(page).press('Control+Enter');
  await expect(page.getByRole('status')).toHaveText(/^200 OK/);
  await page
    .getByRole('tab', { name: /Untitled Request/ })
    .first()
    .click();
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeVisible();
  local.close();
  await exit(app);
});

test('Given a host that does not exist and a refused port, when Send is clicked, then the pane shows the typed error', async () => {
  const local = await server();
  const refused = local.base;
  local.close();
  const { app, page } = await guestWindow();
  await urlBox(page).fill(`${refused}/hello`);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('The connection was refused');
  await urlBox(page).fill('http://no-such-host.invalid/');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByRole('status')).toContainText(/host name could not be found/);
  await exit(app);
});
