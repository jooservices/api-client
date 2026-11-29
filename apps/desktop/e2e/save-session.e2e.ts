import { expect, test, type Page } from '@playwright/test';
import { SLOW, createProfile } from './accounts.js';
import { rows } from './database.js';
import { exit, killAll, launch } from './launch.js';

test.afterEach(killAll);

const PASSWORD = 'correct horse battery staple';

async function newCollection(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'New collection' }).click();
  const field = page.getByRole('textbox', { name: 'Name of New Collection' });
  await field.fill(name);
  await field.press('Enter');
  await expect(page.getByRole('region', { name: `Collection ${name}` })).toBeVisible();
}

async function guestWithCollections(page: Page, names: readonly string[]): Promise<void> {
  await page.getByRole('button', { name: 'Continue as guest' }).click();
  await expect(page.getByRole('navigation', { name: 'Sidebar' })).toBeVisible();
  for (const name of names) await newCollection(page, name);
}

const tree = (page: Page): ReturnType<Page['getByRole']> => page.getByRole('tree');

test('Given a guest session with collections, when the guest creates a profile from the banner, then everything is in the new profile and no guest session is left', async () => {
  const { app, page, databasePath } = await launch();
  await guestWithCollections(page, ['Orders', 'Users']);
  await page.getByRole('button', { name: 'Create profile' }).click();
  await page.getByLabel('Display name').fill('Ann');
  await page.getByLabel('Username').fill('ann');
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByLabel('Confirm password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create profile' }).click();
  await page.getByTestId('recovery-key').waitFor(SLOW);
  await page.getByLabel('I saved my recovery key').check();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(tree(page).getByRole('treeitem', { name: /Orders/ })).toBeVisible();
  await expect(tree(page).getByRole('treeitem', { name: /Users/ })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Guest session' })).toBeHidden();
  expect(rows(databasePath, 'SELECT count(*) AS n FROM profile WHERE is_temporary = 1')).toEqual([{ n: 0 }]);
  expect(rows(databasePath, "SELECT count(*) AS n FROM collection_node WHERE kind = 'collection'")).toEqual([{ n: 2 }]);
  await exit(app);
});

test('Given a guest and an existing profile with a clashing collection, when the guest signs in to save, then counts and conflicts are shown and keep both resolves the clash', async () => {
  const { app, page, databasePath } = await launch();
  await createProfile(page, 'ann', PASSWORD);
  await newCollection(page, 'Orders');
  await page.getByRole('button', { name: 'Profile menu' }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await guestWithCollections(page, ['Orders', 'Extra']);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Password').fill('wrong password here');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('Wrong password.')).toBeVisible(SLOW);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Continue' }).click();
  const summary = page.getByRole('list', { name: 'What will be saved' });
  await expect(summary).toContainText('2 collections', SLOW);
  await page.getByRole('radio').nth(1).check();
  await expect(page.getByText('2 elements already exist in the profile.')).toBeVisible();
  await page.getByLabel('Choice for collection Orders').selectOption('keep-both');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(tree(page).getByRole('treeitem', { name: /Orders \(guest\)/ })).toBeVisible(SLOW);
  await expect(tree(page).getByRole('treeitem', { name: /Extra/ })).toBeVisible();
  expect(rows(databasePath, 'SELECT count(*) AS n FROM profile WHERE is_temporary = 1')).toEqual([{ n: 0 }]);
  await exit(app);
});

test('Given the review, when Cancel is chosen, then the guest session goes on unchanged', async () => {
  const { app, page, databasePath } = await launch();
  await createProfile(page, 'ann', PASSWORD);
  await page.getByRole('button', { name: 'Profile menu' }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await guestWithCollections(page, ['Orders']);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('heading', { name: 'Save the guest session' }).waitFor(SLOW);
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('region', { name: 'Guest session' })).toBeVisible();
  expect(rows(databasePath, 'SELECT count(*) AS n FROM profile WHERE is_temporary = 1')).toEqual([{ n: 1 }]);
  await exit(app);
});
