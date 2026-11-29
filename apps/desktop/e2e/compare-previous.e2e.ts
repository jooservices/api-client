import { expect, test, type Page } from '@playwright/test';
import { exit, launchGuest } from './launch.js';
import { listen } from './local-server.js';

/**
 * A local server whose answer changes with every call: the body, the ETag header (volatile) and a version header
 * (not volatile) all carry the call number; the second call answers 201.
 */
function server(): ReturnType<typeof listen> {
  let calls = 0;
  return listen((_request, response) => {
    calls += 1;
    response.statusCode = calls === 1 ? 200 : 201;
    response.setHeader('content-type', 'application/json');
    response.setHeader('etag', `"v${String(calls)}"`);
    response.setHeader('x-version', String(calls));
    response.end(JSON.stringify({ name: 'item', count: calls, tags: ['a', 'b'] }));
  });
}

async function send(page: Page, url: string, status: RegExp): Promise<void> {
  await page.getByRole('textbox', { name: 'Request URL' }).fill(url);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText(status);
}

const FIRST = /^200 OK/;
const SECOND = /^201 Created/;

test('Given a request sent twice with responses saved in history, when Compare with previous is used, then the previous and the current body are side by side with removed and added lines marked', async () => {
  const local = await server();
  const { app, page } = await launchGuest();
  await send(page, `${local.base}/items`, FIRST);
  await send(page, `${local.base}/items`, SECOND);
  await page.getByRole('button', { name: 'Compare with previous' }).click();
  const dialog = page.getByRole('dialog', { name: 'Compare with previous response' });
  const table = dialog.getByRole('table', { name: 'Body differences' });
  await expect(table.locator('[data-kind="removed"] [data-side="previous"]')).toContainText('"count": 1');
  await expect(table.locator('[data-kind="removed"] [data-side="current"]')).toHaveText('');
  await expect(table.locator('[data-kind="added"] [data-side="current"]')).toContainText('"count": 2');
  await expect(table.locator('[data-kind="added"] [data-side="previous"]')).toHaveText('');
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toBeHidden();
  local.close();
  await exit(app);
});

test('Given the comparison, when it is read, then a summary shows the removed and added lines and the change of status and time, and volatile headers are ignored until the option is switched', async () => {
  const local = await server();
  const { app, page } = await launchGuest();
  await send(page, `${local.base}/items`, FIRST);
  await send(page, `${local.base}/items`, SECOND);
  await page.getByRole('button', { name: 'Compare with previous' }).click();
  const dialog = page.getByRole('dialog', { name: 'Compare with previous response' });
  const summary = dialog.getByRole('region', { name: 'Summary' });
  await expect(summary).toContainText('1 removed, 1 added');
  await expect(summary).toContainText('200 OK → 201 Created (changed)');
  await expect(summary).toContainText(/\d+ ms → \d+ ms \([+-]?\d+ ms\)/);
  const differences = dialog.getByRole('region', { name: 'Response differences' });
  await expect(differences.getByRole('rowheader', { name: 'Response header x-version' })).toBeVisible();
  await expect(differences.getByRole('rowheader', { name: 'Response header etag' })).toHaveCount(0);
  await dialog.getByRole('checkbox', { name: 'Ignore volatile headers' }).uncheck();
  await expect(differences.getByRole('rowheader', { name: 'Response header etag' })).toBeVisible();
  local.close();
  await exit(app);
});

test('Given a request with no previous response, when Compare with previous is used, then a message names the setting "Save responses in history"', async () => {
  const local = await server();
  const { app, page } = await launchGuest();
  await send(page, `${local.base}/items`, FIRST);
  await page.getByRole('button', { name: 'Compare with previous' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nothing to compare' });
  await expect(dialog).toContainText('"Save responses in history"');
  local.close();
  await exit(app);
});

test('Given saving responses in history is switched off, when a request is sent twice and compared, then the message names the setting', async () => {
  const local = await server();
  const { app, page } = await launchGuest();
  await page.getByRole('tab', { name: 'History', exact: true }).click();
  const history = page.getByRole('region', { name: 'History', exact: true });
  await history.getByRole('button', { name: 'Settings', exact: true }).click();
  await history.getByRole('checkbox', { name: 'Save responses in history' }).uncheck();
  await history.getByRole('button', { name: 'Save settings' }).click();
  await send(page, `${local.base}/items`, FIRST);
  await send(page, `${local.base}/items`, SECOND);
  await page.getByRole('button', { name: 'Compare with previous' }).click();
  await expect(page.getByRole('dialog', { name: 'Nothing to compare' })).toContainText('"Save responses in history"');
  local.close();
  await exit(app);
});
