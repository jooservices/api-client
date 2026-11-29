import { expect, type Page } from '@playwright/test';
import { launch, type Launched } from './launch.js';

/** A window with a guest session and the sidebar open. */
export async function guest(): Promise<Launched> {
  const launched = await launch();
  await launched.page.getByRole('button', { name: 'Continue as guest' }).click();
  await expect(launched.page.getByRole('navigation', { name: 'Sidebar' })).toBeVisible();
  return launched;
}

/** Creates a collection with the inline name field and waits for its page. */
export async function newCollection(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'New collection' }).click();
  const field = page.getByRole('textbox', { name: 'Name of New Collection' });
  await field.fill(name);
  await field.press('Enter');
  await expect(page.getByRole('region', { name: `Collection ${name}` })).toBeVisible();
}

/** Opens the context menu of the first tree row with the name. */
export async function menuOf(page: Page, name: string): Promise<ReturnType<Page['getByRole']>> {
  await page
    .getByRole('treeitem', { name: new RegExp(name) })
    .first()
    .press('ContextMenu');
  return page.getByRole('menu', { name: `Actions for ${name}` });
}
