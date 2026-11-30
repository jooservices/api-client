import { startCorpusServer, type CorpusServer } from '@api-client/testing';
import { expect, test, type Page } from '@playwright/test';
import { guest, menuOf, newCollection, saveInto } from './collections-helpers.js';
import { rows } from './database.js';
import { exit, killAll, urlBox, type Launched, fieldText } from './launch.js';

test.afterEach(killAll);

/** A guest window with a collection, a saved request that points at the local server, and the open request tab. */
async function withSavedRequest(
  run: (launched: Launched, server: CorpusServer, page: Page) => Promise<void>,
): Promise<void> {
  const server = await startCorpusServer();
  const launched = await guest();
  const { page } = launched;
  try {
    await newCollection(page, 'Orders');
    await page.getByRole('tab', { name: /Untitled Request/ }).click();
    await urlBox(page).fill(`${server.baseUrl}/echo?x=1`);
    await saveInto(page, 'Orders', 'List orders');
    await expect(page.getByRole('region', { name: 'Examples' })).toBeVisible();
    await run(launched, server, page);
  } finally {
    await server.close();
    await exit(launched.app);
  }
}

/** Sends the open request and chooses Save Response > Save as example. */
async function sendAndSaveAsExample(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByText('200 OK', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Save response' }).click();
  await page.getByRole('menuitem', { name: 'Save as example' }).click();
}

const exampleRows = (databasePath: string): unknown[] =>
  rows(databasePath, 'SELECT name, status, body_format AS format FROM request_example ORDER BY created_at, id');

test('Given a response, when Save Response > Save as example is chosen, then an example with the request and the response is created under the request', async () => {
  await withSavedRequest(async ({ databasePath }, _server, page) => {
    await sendAndSaveAsExample(page);
    await expect(page.getByText('Saved as example "Example 200".')).toBeVisible();
    const panel = page.getByRole('region', { name: 'Examples' });
    await expect(panel.getByText('Example 200')).toBeVisible();
    expect(exampleRows(databasePath)).toEqual([{ name: 'Example 200', status: 200, format: 'json' }]);
    const stored = rows(databasePath, 'SELECT request, body FROM request_example') as {
      request: string;
      body: string;
    }[];
    expect(stored[0]?.request).toContain('/echo?x=1');
    expect(stored[0]?.body).toContain('"path":"/echo"');
  });
});

test('Given a request that is not saved, when Save as example is chosen, then the user is asked to save the request first', async () => {
  const server = await startCorpusServer();
  const { app, page, databasePath } = await guest();
  try {
    await urlBox(page).fill(`${server.baseUrl}/echo`);
    await sendAndSaveAsExample(page);
    await expect(page.getByText('Save the request first, then save the response as an example.')).toBeVisible();
    expect(exampleRows(databasePath)).toEqual([]);
  } finally {
    await server.close();
    await exit(app);
  }
});

test('Given Add example, when the example is edited and saved, then it keeps its request, status code, headers, body and format', async () => {
  await withSavedRequest(async ({ databasePath }, server, page) => {
    await page.getByRole('button', { name: 'Add example' }).click();
    const dialog = page.getByRole('dialog', { name: 'Add example' });
    await expect
      .poll(() => fieldText(dialog.getByRole('textbox', { name: 'Request URL' })))
      .toBe(`${server.baseUrl}/echo?x=1`);
    await dialog.getByRole('textbox', { name: 'Example name' }).fill('Created order');
    await dialog.getByRole('textbox', { name: 'Example description' }).fill('A new order was created');
    await dialog.getByRole('textbox', { name: 'Request URL' }).fill(`${server.baseUrl}/orders`);
    await dialog.getByRole('textbox', { name: 'Status code' }).fill('201');
    await dialog.getByRole('textbox', { name: 'Status text' }).fill('Created');
    const headers = dialog.getByRole('region', { name: 'Response headers' });
    await headers.getByRole('textbox', { name: 'Key 1' }).fill('X-Order');
    await headers.getByRole('textbox', { name: 'Value 1' }).fill('42');
    await dialog.getByRole('combobox', { name: 'Body format' }).selectOption('xml');
    await dialog.getByRole('textbox', { name: 'Response body' }).fill('<order id="42"/>');
    await dialog.getByRole('button', { name: 'Save example' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('region', { name: 'Examples' }).getByText('Created order')).toBeVisible();
    const stored = rows(
      databasePath,
      'SELECT name, description, request, status, status_text AS text, headers, body, body_format AS format FROM request_example',
    ) as Record<string, unknown>[];
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      name: 'Created order',
      description: 'A new order was created',
      status: 201,
      text: 'Created',
      body: '<order id="42"/>',
      format: 'xml',
    });
    expect(JSON.parse(String(stored[0]?.['headers']))).toEqual([{ key: 'X-Order', value: '42' }]);
    expect(String(stored[0]?.['request'])).toContain('/orders');
  });
});

test('Given an example with an invalid status code, when it is saved, then the refusal is shown and the example is not stored', async () => {
  await withSavedRequest(async ({ databasePath }, _server, page) => {
    await page.getByRole('button', { name: 'Add example' }).click();
    const dialog = page.getByRole('dialog', { name: 'Add example' });
    await dialog.getByRole('textbox', { name: 'Status code' }).fill('99');
    await dialog.getByRole('button', { name: 'Save example' }).click();
    await expect(dialog.getByRole('alert')).toContainText('whole number from 100 to 599');
    expect(exampleRows(databasePath)).toEqual([]);
  });
});

test('Given an example, when it is edited, renamed, duplicated and deleted, then each change is stored', async () => {
  await withSavedRequest(async ({ databasePath }, _server, page) => {
    await sendAndSaveAsExample(page);
    const panel = page.getByRole('region', { name: 'Examples' });
    await expect(panel.getByText('Example 200')).toBeVisible();
    await panel.getByRole('button', { name: 'Edit Example 200' }).click();
    const dialog = page.getByRole('dialog', { name: 'Edit example' });
    await dialog.getByRole('textbox', { name: 'Example description' }).fill('The happy path');
    await dialog.getByRole('textbox', { name: 'Status code' }).fill('202');
    await dialog.getByRole('button', { name: 'Save example' }).click();
    await expect(dialog).toBeHidden();
    await expect(panel.getByText('The happy path')).toBeVisible();
    await panel.getByRole('button', { name: 'Rename Example 200' }).click();
    await panel.getByRole('textbox', { name: 'New example name' }).fill('Accepted');
    await panel.getByRole('button', { name: 'Save name' }).click();
    await expect(panel.getByText('Accepted', { exact: true })).toBeVisible();
    await panel.getByRole('button', { name: 'Duplicate Accepted' }).click();
    await expect(panel.getByText('Accepted copy')).toBeVisible();
    expect(exampleRows(databasePath)).toEqual([
      { name: 'Accepted', status: 202, format: 'json' },
      { name: 'Accepted copy', status: 202, format: 'json' },
    ]);
    await panel.getByRole('button', { name: 'Delete Accepted copy' }).click();
    await expect(panel.getByText('Accepted copy')).toBeHidden();
    expect(exampleRows(databasePath)).toEqual([{ name: 'Accepted', status: 202, format: 'json' }]);
  });
});

test('Given an example, when Try is chosen, then its request opens in a new tab and is sent', async () => {
  await withSavedRequest(async (_launched, server, page) => {
    await page.getByRole('button', { name: 'Add example' }).click();
    const dialog = page.getByRole('dialog', { name: 'Add example' });
    await dialog.getByRole('textbox', { name: 'Example name' }).fill('Try me');
    await dialog.getByRole('textbox', { name: 'Request URL' }).fill(`${server.baseUrl}/echo?from=example`);
    await dialog.getByRole('button', { name: 'Save example' }).click();
    await expect(dialog).toBeHidden();
    await page.getByRole('button', { name: 'Try Try me' }).click();
    await expect(page.getByRole('tab', { name: /Try me/ })).toBeVisible();
    await expect.poll(() => fieldText(urlBox(page))).toBe(`${server.baseUrl}/echo?from=example`);
    await expect(page.getByText('200 OK', { exact: true })).toBeVisible();
  });
});

test('Given a request with examples, when it is deleted and the delete is undone, then the examples come back', async () => {
  await withSavedRequest(async ({ databasePath }, _server, page) => {
    await page.getByRole('button', { name: 'Add example' }).click();
    const dialog = page.getByRole('dialog', { name: 'Add example' });
    await dialog.getByRole('button', { name: 'Save example' }).click();
    await expect(dialog).toBeHidden();
    expect(exampleRows(databasePath)).toHaveLength(1);
    await (await menuOf(page, 'List orders')).getByRole('menuitem', { name: 'Delete' }).click();
    await expect(page.getByRole('treeitem', { name: /List orders/ })).toBeHidden();
    expect(exampleRows(databasePath)).toEqual([]);
    await page.getByRole('status').getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByRole('treeitem', { name: /List orders/ })).toBeVisible();
    expect(exampleRows(databasePath)).toHaveLength(1);
  });
});
