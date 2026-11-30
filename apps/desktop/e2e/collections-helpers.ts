import { expect, type Page } from '@playwright/test';
import { launch, type Launched } from './launch.js';

/** A window with a guest session and the sidebar open. */
export async function guest(): Promise<Launched> {
  const launched = await launch();
  await launched.page.getByRole('button', { name: 'Continue as guest' }).click();
  await expect(launched.page.getByRole('navigation', { name: 'Sidebar' })).toBeVisible();
  return launched;
}

/** Opens the trash drawer from the Tools menu of the footer. */
export async function openTrash(page: Page): Promise<void> {
  await page.getByRole('contentinfo').getByRole('button', { name: 'Tools' }).click();
  await page.getByRole('menuitem', { name: 'Trash' }).click();
}

/** Creates a collection with the inline name field and waits for its page. */
export async function newCollection(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'New collection' }).click();
  const field = page.getByRole('textbox', { name: 'Name of New Collection' });
  await field.fill(name);
  await field.press('Enter');
  await expect(page.getByRole('region', { name: `Collection ${name}` })).toBeVisible();
}

/** Saves the open unsaved request with Ctrl+S into the collection, under the name. */
export async function saveInto(page: Page, place: string, name: string): Promise<void> {
  await page.getByRole('textbox', { name: 'Request URL' }).press('ControlOrMeta+s');
  const dialog = page.getByRole('dialog', { name: 'Save request' });
  await dialog.getByRole('textbox', { name: 'Request name' }).fill(name);
  await dialog.getByRole('searchbox', { name: 'Search places' }).fill(place);
  await dialog.getByRole('radio', { name: place }).check();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toBeHidden();
}

/** Opens the context menu of the first tree row with the name. */
export async function menuOf(page: Page, name: string): Promise<ReturnType<Page['getByRole']>> {
  await page
    .getByRole('treeitem', { name: new RegExp(name) })
    .first()
    .press('ContextMenu');
  return page.getByRole('menu', { name: `Actions for ${name}` });
}

/** Adds a folder to the collection with the inline name field and waits until it is in the tree. */
export async function addFolder(page: Page, collection: string, name: string): Promise<void> {
  await (await menuOf(page, collection)).getByRole('menuitem', { name: 'Add folder' }).click();
  const field = page.getByRole('textbox', { name: 'Name of New Folder' });
  await field.fill(name);
  await field.press('Enter');
  await expect(page.getByRole('treeitem', { name: new RegExp(name) })).toBeVisible();
}
