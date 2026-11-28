import { expect, test, type Page } from '@playwright/test';
import { rows } from './database.js';
import { exit, killAll, launch } from './launch.js';

test.afterEach(killAll);

async function guest(): Promise<Awaited<ReturnType<typeof launch>>> {
  const launched = await launch();
  await launched.page.getByRole('button', { name: 'Continue as guest' }).click();
  await expect(launched.page.getByRole('navigation', { name: 'Sidebar' })).toBeVisible();
  return launched;
}

async function newCollection(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'New collection' }).click();
  const field = page.getByRole('textbox', { name: 'Name of New Collection' });
  await field.fill(name);
  await field.press('Enter');
  await expect(page.getByRole('region', { name: `Collection ${name}` })).toBeVisible();
}

async function menuOf(page: Page, name: string): Promise<ReturnType<Page['getByRole']>> {
  await page
    .getByRole('treeitem', { name: new RegExp(name) })
    .first()
    .press('ContextMenu');
  return page.getByRole('menu', { name: `Actions for ${name}` });
}

test('Given New collection, when a name is typed inline, then the collection opens with its tabs and an empty collection offers Add a request', async () => {
  const { app, page, databasePath } = await guest();
  await newCollection(page, 'Orders');
  const tabs = page.getByRole('tablist', { name: 'Collection tabs' });
  await expect(tabs.getByRole('tab')).toHaveText([
    'Overview',
    'Authorization',
    'Scripts',
    'Variables',
    'Runs',
    'Settings',
  ]);
  for (const tab of ['Authorization', 'Scripts', 'Variables', 'Runs', 'Settings']) {
    await tabs.getByRole('tab', { name: tab }).click();
    await expect(page.getByRole('tabpanel', { name: tab })).toBeVisible();
  }
  await tabs.getByRole('tab', { name: 'Overview' }).click();
  await expect(page.getByRole('button', { name: 'Add a request' })).toBeVisible();
  expect(rows(databasePath, "SELECT kind, name FROM collection_node WHERE name = 'Orders'")).toEqual([
    { kind: 'collection', name: 'Orders' },
  ]);
  await exit(app);
});

test('Given a collection, when its context menu is opened, then the actions that exist are offered and Add folder nests folders to any depth', async () => {
  const { app, page } = await guest();
  await newCollection(page, 'Orders');
  const menu = await menuOf(page, 'Orders');
  for (const item of ['Rename', 'Duplicate', 'Delete', 'Add request', 'Add folder']) {
    await expect(menu.getByRole('menuitem', { name: item })).toBeVisible();
  }
  await expect(menu.getByRole('menuitem', { name: 'Run' })).toHaveCount(0);
  await menu.getByRole('menuitem', { name: 'Add folder' }).click();
  const folder = page.getByRole('textbox', { name: 'Name of New Folder' });
  await folder.fill('Admin');
  await folder.press('Enter');
  await page.getByRole('treeitem', { name: /Admin/ }).click();
  await expect(page.getByRole('region', { name: 'Folder Admin' })).toBeVisible();
  const inner = await menuOf(page, 'Admin');
  await inner.getByRole('menuitem', { name: 'Add folder' }).click();
  const deeper = page.getByRole('textbox', { name: 'Name of New Folder' });
  await deeper.fill('Deep');
  await deeper.press('Enter');
  await page.getByRole('treeitem', { name: /Deep/ }).click();
  await expect(page.getByRole('region', { name: 'Folder Deep' })).toBeVisible();
  await exit(app);
});

test('Given requests in a collection, when it is sorted, collapsed and expanded and a request is moved with the keyboard, then the order changes', async () => {
  const { app, page, databasePath } = await guest();
  await newCollection(page, 'Orders');
  for (const name of ['Zebra', 'Apple']) {
    const menu = await menuOf(page, 'Orders');
    await menu.getByRole('menuitem', { name: 'Add request' }).click();
    const field = page.getByRole('textbox', { name: /^Name of / });
    await field.fill(name);
    await field.press('Enter');
  }
  await page.getByRole('button', { name: 'Expand all' }).click();
  await page.getByRole('button', { name: 'Sort' }).click();
  await page.getByRole('menuitem', { name: 'Sort by name' }).click();
  await expect(page.getByRole('treeitem')).toHaveText([/Orders/, /Apple/, /Zebra/]);
  await page.getByRole('treeitem', { name: /Zebra/ }).press('Alt+ArrowUp');
  await expect(page.getByRole('treeitem')).toHaveText([/Orders/, /Zebra/, /Apple/]);
  await page.getByRole('button', { name: 'Collapse all' }).click();
  await expect(page.getByRole('treeitem')).toHaveCount(1);
  await page.getByRole('button', { name: 'Expand Orders' }).click();
  await expect(page.getByRole('treeitem')).toHaveCount(3);
  expect(rows(databasePath, "SELECT count(*) AS n FROM collection_node WHERE kind = 'request'")).toEqual([{ n: 2 }]);
  await exit(app);
});

test('Given a collection with a description, when its Overview is read, then it shows details, tags, status and recent runs', async () => {
  const { app, page } = await guest();
  await newCollection(page, 'Orders');
  const description = page
    .getByRole('region', { name: 'Collection Orders' })
    .getByRole('textbox', { name: 'Description' });
  await description.fill('The order API');
  await description.blur();
  const details = page.getByRole('region', { name: 'Collection Orders' }).getByLabel('Details');
  for (const label of ['Created', 'Modified', 'Requests', 'ID', 'Tags', 'Status']) {
    await expect(details).toContainText(label);
  }
  await expect(page.getByRole('heading', { name: 'Recent runs' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'View complete documentation' })).toBeDisabled();
  await exit(app);
});

interface Api {
  invoke(channel: string, request: unknown): Promise<{ ok: boolean; value?: unknown }>;
}

test('Given a collection of 1,000 requests, when it is expanded, then it renders in under 100 ms and only the rows in view', async () => {
  const { app, page } = await guest();
  await newCollection(page, 'Big');
  await page.evaluate(async () => {
    const api = (window as unknown as { apiClient: Api }).apiClient;
    const workspaces = (await api.invoke('workspaces.list', { filter: '' })) as { value: { all: { id: string }[] } };
    const workspaceId = workspaces.value.all[0]?.id ?? '';
    const tree = (await api.invoke('collections.tree', { workspaceId })) as {
      value: { nodes: { id: string; name: string }[] };
    };
    const parentId = tree.value.nodes.find((node) => node.name === 'Big')?.id ?? '';
    for (let i = 0; i < 1000; i += 1) {
      await api.invoke('collections.change', { action: 'addRequest', parentId, name: `Request ${String(i)}` });
    }
  });
  await page.reload();
  await page.waitForSelector('[role="tree"]');
  const elapsed = await page.evaluate(async () => {
    const button = [...document.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === 'Expand Big');
    const started = performance.now();
    button?.click();
    await new Promise((resolve) =>
      requestAnimationFrame(() => {
        resolve(undefined);
      }),
    );
    return performance.now() - started;
  });
  expect(elapsed).toBeLessThan(100);
  expect(await page.getByRole('treeitem').count()).toBeLessThan(60);
  await exit(app);
});
