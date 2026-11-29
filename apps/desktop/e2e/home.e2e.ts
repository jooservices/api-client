import { expect, test } from '@playwright/test';
import { guest, newCollection } from './collections-helpers.js';
import { exit, killAll } from './launch.js';

test.afterEach(killAll);

test('Given recent work, when Home is opened, then it lists the recent elements, the workspace and the quick actions, and a recent request opens in a tab', async () => {
  const { app, page } = await guest();
  await newCollection(page, 'Orders');
  await page.getByRole('button', { name: 'Add a request' }).click();
  await page.getByRole('button', { name: 'Home' }).click();
  const home = page.getByRole('region', { name: 'Home' });
  await expect(home).toBeVisible();
  const recent = home.getByRole('list', { name: 'Recent elements' });
  await expect(recent.getByRole('button')).toHaveCount(2);
  await expect(recent.getByRole('button', { name: 'Orders' })).toBeVisible();
  await expect(home.getByRole('region', { name: 'Workspaces' })).toContainText('My Workspace');
  for (const name of ['New request', 'New collection', 'Import']) {
    await expect(home.getByRole('region', { name: 'Quick actions' }).getByRole('button', { name })).toBeVisible();
  }
  await expect(home.getByRole('button', { name: 'Import' })).toBeDisabled();
  await recent.getByRole('button', { name: /^GET / }).click();
  await expect(home).toBeHidden();
  await expect(page.getByRole('textbox', { name: 'Request URL' })).toBeVisible();
  await exit(app);
});

test('Given Home, when the quick actions are used, then New request opens a tab and New collection creates a collection; without runs or alerts no such section shows', async () => {
  const { app, page } = await guest();
  await page.getByRole('button', { name: 'Home' }).click();
  const home = page.getByRole('region', { name: 'Home' });
  await expect(home.getByText('Nothing here yet. Create a request or a collection to start.')).toBeVisible();
  await expect(home.getByRole('region', { name: 'Recent runs' })).toHaveCount(0);
  await expect(home.getByRole('region', { name: 'Needs your attention' })).toHaveCount(0);
  const tabs = page.getByRole('tablist', { name: 'Open requests' }).getByRole('tab');
  const before = await tabs.count();
  await home.getByRole('region', { name: 'Quick actions' }).getByRole('button', { name: 'New request' }).click();
  await expect(home).toBeHidden();
  await expect(tabs).toHaveCount(before + 1);
  await page.getByRole('button', { name: 'Home' }).click();
  await page.getByRole('region', { name: 'Quick actions' }).getByRole('button', { name: 'New collection' }).click();
  await expect(page.getByRole('textbox', { name: 'Name of New Collection' })).toBeVisible();
  await exit(app);
});
