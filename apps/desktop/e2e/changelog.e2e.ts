import { expect, test, type Page } from '@playwright/test';
import { guest, menuOf, newCollection } from './collections-helpers.js';
import { change, rows } from './database.js';
import { exit, killAll } from './launch.js';

test.afterEach(killAll);

const changelog = (page: Page): ReturnType<Page['getByRole']> => page.getByRole('region', { name: 'Changelog' });

async function addFolder(page: Page, collection: string, name: string): Promise<void> {
  await (await menuOf(page, collection)).getByRole('menuitem', { name: 'Add folder' }).click();
  const field = page.getByRole('textbox', { name: 'Name of New Folder' });
  await field.fill(name);
  await field.press('Enter');
  await expect(page.getByRole('treeitem', { name: new RegExp(name) })).toBeVisible();
}

async function deleteCollection(page: Page, name: string): Promise<void> {
  await (await menuOf(page, name)).getByRole('menuitem', { name: 'Delete' }).click();
  await expect(page.getByRole('treeitem', { name: new RegExp(name) })).toHaveCount(0);
}

test('Given changes to a collection, when its changelog is read, then each save lists time, profile and a diff that can be hidden', async () => {
  const { app, page } = await guest();
  await newCollection(page, 'Orders');
  await addFolder(page, 'Orders', 'Admin');
  const log = changelog(page);
  await expect(log.getByRole('listitem').filter({ hasText: 'Changed folder "Admin"' })).toBeVisible();
  await expect(log.getByRole('listitem').filter({ hasText: 'Changed collection "Orders"' })).toBeVisible();
  const first = log.getByRole('listitem').filter({ hasText: 'Created collection "New Collection"' });
  await expect(first).toContainText('Guest');
  await expect(first.locator('time')).toHaveAttribute('datetime', /^20\d\d-/);
  await first.getByRole('button', { name: 'Show changes' }).click();
  await expect(first.getByRole('list', { name: 'Changes' })).toContainText('created New Collection');
  await first.getByRole('button', { name: 'Hide changes' }).click();
  await expect(first.getByRole('list', { name: 'Changes' })).toHaveCount(0);
  await exit(app);
});

test('Given a changelog entry, when Revert to here is chosen, then the collection returns to that state as a new change', async () => {
  const { app, page, databasePath } = await guest();
  await newCollection(page, 'Orders');
  await addFolder(page, 'Orders', 'Admin');
  const log = changelog(page);
  await log
    .getByRole('listitem')
    .filter({ hasText: 'Created collection "New Collection"' })
    .getByRole('button', { name: 'Revert to here' })
    .click();
  await expect(page.getByRole('treeitem', { name: /Admin/ })).toHaveCount(0);
  await page.getByRole('treeitem', { name: /New Collection/ }).click();
  await expect(log.getByRole('listitem').first()).toContainText('Reverted to');
  expect(rows(databasePath, "SELECT count(*) AS n FROM collection_node WHERE name = 'Admin'")).toEqual([{ n: 0 }]);
  expect(rows(databasePath, 'SELECT count(*) AS n FROM changelog_entry')).toEqual([{ n: 5 }]);
  expect(rows(databasePath, 'SELECT count(*) AS n FROM undo_record')).toEqual([{ n: 5 }]);
  await exit(app);
});

test('Given a deleted collection, when the Trash is opened, then it is listed with its date, Recover restores it and Permanently delete removes it', async () => {
  const { app, page, databasePath } = await guest();
  await newCollection(page, 'Orders');
  await addFolder(page, 'Orders', 'Admin');
  await deleteCollection(page, 'Orders');
  await page.getByRole('button', { name: 'Trash' }).click();
  const trash = page.getByRole('region', { name: 'Trash' });
  const item = trash.getByRole('listitem').filter({ hasText: 'Orders' });
  await expect(item).toContainText('deleted');
  await expect(item.locator('time')).toHaveAttribute('datetime', /^20\d\d-/);
  await item.getByRole('button', { name: 'Recover' }).click();
  await expect(page.getByRole('treeitem', { name: /Orders/ })).toBeVisible();
  await expect(trash.getByText('The trash is empty.')).toBeVisible();
  expect(rows(databasePath, "SELECT count(*) AS n FROM collection_node WHERE name IN ('Orders', 'Admin')")).toEqual([
    { n: 2 },
  ]);
  await deleteCollection(page, 'Orders');
  await trash.getByRole('button', { name: 'Permanently delete' }).click();
  await trash.getByRole('button', { name: 'Confirm permanent delete' }).click();
  await expect(trash.getByText('The trash is empty.')).toBeVisible();
  expect(rows(databasePath, 'SELECT count(*) AS n FROM trash_item')).toEqual([{ n: 0 }]);
  await exit(app);
});

test('Given an item that has been in the trash longer than the retention period, when the Trash is opened, then it is purged', async () => {
  const { app, page, databasePath } = await guest();
  await newCollection(page, 'Old');
  await newCollection(page, 'Recent');
  await deleteCollection(page, 'Old');
  await deleteCollection(page, 'Recent');
  const forty = new Date(Date.now() - 40 * 86_400_000).toISOString();
  change(databasePath, "UPDATE trash_item SET deleted_at = ? WHERE name = 'Old'", forty);
  await page.getByRole('button', { name: 'Trash' }).click();
  const trash = page.getByRole('region', { name: 'Trash' });
  await expect(trash.getByRole('listitem')).toHaveCount(1);
  await expect(trash.getByRole('listitem')).toContainText('Recent');
  expect(rows(databasePath, 'SELECT name FROM trash_item')).toEqual([{ name: 'Recent' }]);
  await exit(app);
});
