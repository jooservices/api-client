import { expect, test, type Page } from '@playwright/test';
import { addFolder, guest, menuOf, newCollection, saveInto } from './collections-helpers.js';
import { exit, killAll } from './launch.js';

test.afterEach(killAll);

const note = (page: Page): ReturnType<Page['getByRole']> => page.getByRole('status').filter({ hasText: 'Deleted' });

async function remove(page: Page, name: string): Promise<void> {
  await (await menuOf(page, name)).getByRole('menuitem', { name: 'Delete' }).click();
  await expect(page.getByRole('treeitem', { name: new RegExp(name) })).toHaveCount(0);
}

test('Given a collection with a folder and a request, when it is deleted and Undo is chosen, then it returns with its children in their order', async () => {
  const { app, page } = await guest();
  await newCollection(page, 'Orders');
  await page.getByRole('tab', { name: /Untitled Request/ }).click();
  await saveInto(page, 'Orders', 'Get a');
  await addFolder(page, 'Orders', 'Admin');
  const order = async (): Promise<string[]> =>
    (await page.getByRole('treeitem').allTextContents()).map((text) => text.replace(/\s+/g, ' ').trim());
  const before = await order();
  await remove(page, 'Orders');
  await expect(note(page)).toContainText('Deleted "Orders"');
  await note(page).getByRole('button', { name: 'Undo' }).click();
  await expect(note(page)).toHaveCount(0);
  await expect(page.getByRole('treeitem', { name: /Orders/ })).toBeVisible();
  await expect(page.getByRole('treeitem', { name: /Get a/ })).toBeVisible();
  await expect(page.getByRole('treeitem', { name: /Admin/ })).toBeVisible();
  expect(await order()).toEqual(before);
  await exit(app);
});

test('Given a deleted request, when the message goes away after 8 seconds, then the request is not in the tree and the changelog of its collection lists the delete', async () => {
  const { app, page } = await guest();
  await newCollection(page, 'Orders');
  await page.getByRole('tab', { name: /Untitled Request/ }).click();
  await saveInto(page, 'Orders', 'Get a');
  await remove(page, 'Get a');
  await expect(note(page)).toContainText('Deleted "Get a"');
  await expect(note(page)).toBeVisible({ timeout: 6000 });
  await expect(note(page)).toBeHidden({ timeout: 12000 });
  await expect(page.getByRole('treeitem', { name: /Get a/ })).toHaveCount(0);
  await page.getByRole('treeitem', { name: /Orders/ }).click();
  const log = page.getByRole('region', { name: 'Changelog' });
  await expect(log.getByRole('listitem').filter({ hasText: 'Deleted request "Get a"' })).toBeVisible();
  await exit(app);
});

test('Given a deleted collection, when the message goes away, then it can be recovered from the Trash', async () => {
  const { app, page } = await guest();
  await newCollection(page, 'Orders');
  await remove(page, 'Orders');
  await expect(note(page)).toBeHidden({ timeout: 12000 });
  await page.getByRole('button', { name: 'Trash' }).click();
  const trash = page.getByRole('region', { name: 'Trash' });
  await trash.getByRole('listitem').filter({ hasText: 'Orders' }).getByRole('button', { name: 'Recover' }).click();
  await expect(page.getByRole('treeitem', { name: /Orders/ })).toBeVisible();
  await exit(app);
});
