import { expect, test } from '@playwright/test';
import { SLOW, createProfile } from './accounts.js';
import { rows } from './database.js';
import { guest, menuOf, newCollection, saveInto } from './collections-helpers.js';
import { exit, killAll, launch, urlBox, fieldText } from './launch.js';

test.afterEach(killAll);

test('Given an unsaved request, when Ctrl+S is pressed and a place is chosen, then it is saved there and the tab and the sidebar show it', async () => {
  const { app, page, databasePath } = await guest();
  await newCollection(page, 'Orders');
  await page.getByRole('tab', { name: /Untitled Request/ }).click();
  await urlBox(page).fill('https://example.com/orders');
  await saveInto(page, 'Orders', 'List orders');
  await expect(page.getByRole('navigation', { name: 'Request path' })).toHaveText('Orders / List orders');
  await expect(page.getByRole('tab', { name: /List orders/ })).toBeVisible();
  await expect(page.getByRole('treeitem', { name: /List orders/ })).toBeVisible();
  expect(rows(databasePath, "SELECT name, method FROM collection_node WHERE kind = 'request'")).toEqual([
    { name: 'List orders', method: 'GET' },
  ]);
  expect(rows(databasePath, 'SELECT count(*) AS n FROM request_content')).toEqual([{ n: 1 }]);
  await exit(app);
});

test('Given a saved request, when the app is reopened on it, then the saved content comes back; Save keeps editing in place', async () => {
  const { app, page, databasePath } = await guest();
  await newCollection(page, 'Orders');
  await page.getByRole('tab', { name: /Untitled Request/ }).click();
  await urlBox(page).fill('https://example.com/a');
  await saveInto(page, 'Orders', 'Get a');
  await urlBox(page).fill('https://example.com/b');
  await urlBox(page).press('ControlOrMeta+s');
  await expect(page.getByRole('dialog', { name: 'Save request' })).toBeHidden();
  await expect
    .poll(() => JSON.stringify(rows(databasePath, 'SELECT content FROM request_content')))
    .toContain('https://example.com/b');
  await page.getByRole('button', { name: 'Close Get a' }).click();
  await page.getByRole('treeitem', { name: /Get a/ }).click();
  await expect.poll(() => fieldText(urlBox(page))).toBe('https://example.com/b');
  await exit(app);
});

test('Given a request in the tree, when it is copied and pasted, deleted and restored, then each works from the context menu', async () => {
  const { app, page } = await guest();
  await newCollection(page, 'Orders');
  await page.getByRole('tab', { name: /Untitled Request/ }).click();
  await saveInto(page, 'Orders', 'Get a');
  await (await menuOf(page, 'Get a')).getByRole('menuitem', { name: 'Copy', exact: true }).click();
  await (await menuOf(page, 'Orders')).getByRole('menuitem', { name: 'Paste', exact: true }).click();
  await expect(page.getByRole('treeitem', { name: /Get a copy/ })).toBeVisible();
  await (await menuOf(page, 'Orders')).getByRole('menuitem', { name: 'Paste as copy' }).click();
  await expect(page.getByRole('treeitem', { name: /Get a copy 2/ })).toBeVisible();
  await (await menuOf(page, 'Get a copy 2')).getByRole('menuitem', { name: 'Delete' }).click();
  await expect(page.getByRole('treeitem', { name: /Get a copy 2/ })).toBeHidden();
  await page.getByRole('status').getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('treeitem', { name: /Get a copy 2/ })).toBeVisible();
  await exit(app);
});

test('Given a saved request, when its documentation and information are opened, then the Markdown is saved and the information is shown', async () => {
  const { app, page } = await guest();
  await newCollection(page, 'Orders');
  await page.getByRole('tab', { name: /Untitled Request/ }).click();
  await saveInto(page, 'Orders', 'Get a');
  const details = page.getByRole('region', { name: 'Request details' });
  await details.locator('summary', { hasText: 'Documentation' }).click();
  await details.getByRole('button', { name: 'Edit documentation' }).click();
  await details.getByRole('textbox', { name: 'Documentation text' }).fill('# About orders');
  await details.getByRole('button', { name: 'Save documentation' }).click();
  await expect(details.getByRole('heading', { name: 'About orders' })).toBeVisible();
  await details.locator('summary', { hasText: 'Info' }).click();
  await expect(details.getByText('Created by')).toBeVisible();
  await expect(details.getByText('Guest', { exact: true })).toBeVisible();
  await exit(app);
});

test('Given Autosave on, when a saved request is edited, then it is stored by itself; with it off the unsaved mark stays', async () => {
  const { app, page, databasePath } = await guest();
  await newCollection(page, 'Orders');
  await page.getByRole('tab', { name: /Untitled Request/ }).click();
  await saveInto(page, 'Orders', 'Get a');
  await urlBox(page).fill('https://example.com/manual');
  await page.waitForTimeout(2500);
  await expect(page.getByLabel('Unsaved changes')).toBeVisible();
  await page.getByRole('checkbox', { name: 'Autosave' }).check();
  await urlBox(page).fill('https://example.com/auto');
  await expect
    .poll(() => JSON.stringify(rows(databasePath, 'SELECT content FROM request_content')))
    .toContain('https://example.com/auto');
  await expect(page.getByLabel('Unsaved changes')).toBeHidden();
  await exit(app);
});

test('Given unsaved edits of a profile, when the app crashes, then they are restored on the next sign-in', async () => {
  const first = await launch();
  await createProfile(first.page, 'ann', 'correct horse battery staple');
  await urlBox(first.page).fill('https://example.com/unsaved');
  await first.page.evaluate(() => {
    window.dispatchEvent(new Event('blur'));
  });
  await expect
    .poll(() => JSON.stringify(rows(first.databasePath, 'SELECT layout FROM profile')))
    .toContain('https://example.com/unsaved');
  const exited = first.app.waitForEvent('close');
  await first.app
    .evaluate(() => {
      process.crash();
    })
    .catch(() => undefined);
  await exited;
  const second = await launch(first);
  await second.page.getByRole('button', { name: 'Sign in' }).click();
  await second.page.getByLabel('Password').fill('correct horse battery staple');
  await second.page.getByRole('button', { name: 'Sign in' }).click();
  await expect.poll(() => fieldText(urlBox(second.page)), SLOW).toBe('https://example.com/unsaved');
  await exit(second.app);
});
