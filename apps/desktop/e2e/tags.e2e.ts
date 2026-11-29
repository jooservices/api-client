import { expect, test } from '@playwright/test';
import { rows } from './database.js';
import { guest, newCollection } from './collections-helpers.js';
import { exit, killAll } from './launch.js';

test.afterEach(killAll);

test('Given a collection, when tags are added and removed on its Overview, then they are coloured chips saved with the collection', async () => {
  const { app, page, databasePath } = await guest();
  await newCollection(page, 'Orders');
  const group = page.getByRole('group', { name: 'Tags' });
  await group.getByRole('textbox', { name: 'Add tag' }).fill('Payments');
  await group.getByRole('textbox', { name: 'Add tag' }).press('Enter');
  await group.getByRole('textbox', { name: 'Add tag' }).fill('ops');
  await group.getByRole('textbox', { name: 'Add tag' }).press('Enter');
  await group.getByRole('textbox', { name: 'Add tag' }).fill('beta');
  await group.getByRole('textbox', { name: 'Add tag' }).press(',');
  await expect(group.locator('[data-tag]')).toHaveCount(3);
  const hues = await group
    .locator('[data-tag]')
    .evaluateAll((chips) => chips.map((chip) => chip.getAttribute('data-hue')));
  expect(new Set(hues).size).toBe(3);
  await group.getByRole('button', { name: 'Remove tag ops' }).click();
  await expect(group.locator('[data-tag]')).toHaveCount(2);
  const saved = rows(databasePath, "SELECT tags FROM collection_node WHERE name = 'Orders'") as { tags: string }[];
  expect(JSON.parse(saved[0]?.tags ?? '[]')).toEqual(['Payments', 'beta']);
  await exit(app);
});

test('Given collections with tags, when the sidebar is filtered by tag, then only the collections with it stay and clearing the filter brings the others back', async () => {
  const { app, page } = await guest();
  for (const [name, tag] of [
    ['Orders', 'payments'],
    ['Users', 'identity'],
  ] as const) {
    await newCollection(page, name);
    const field = page.getByRole('region', { name: `Collection ${name}` }).getByRole('textbox', { name: 'Add tag' });
    await field.fill(tag);
    await field.press('Enter');
    await expect(page.getByRole('region', { name: `Collection ${name}` }).locator('[data-tag]')).toHaveCount(1);
  }
  await expect(page.getByRole('treeitem')).toHaveCount(2);
  const filter = page.getByRole('group', { name: 'Filter by tag' });
  await filter.getByRole('button', { name: 'payments' }).click();
  await expect(page.getByRole('treeitem')).toHaveCount(1);
  await expect(page.getByRole('treeitem', { name: /Orders/ })).toBeVisible();
  await filter.getByRole('button', { name: 'Clear filter' }).click();
  await expect(page.getByRole('treeitem')).toHaveCount(2);
  await exit(app);
});

test('Given a collection, when its status is set, then Overview and the sidebar show it and it is saved with the collection', async () => {
  const { app, page, databasePath } = await guest();
  await newCollection(page, 'Orders');
  const status = page.getByRole('combobox', { name: 'Status' });
  await expect(status).toHaveValue('draft');
  await expect(page.getByRole('treeitem', { name: /Orders/ })).toContainText('Draft');
  for (const [value, label] of [
    ['in-review', 'In review'],
    ['stable', 'Stable'],
    ['deprecated', 'Deprecated'],
  ] as const) {
    await status.selectOption(value);
    await expect(page.getByRole('treeitem', { name: /Orders/ })).toContainText(label);
  }
  expect(rows(databasePath, "SELECT status FROM collection_node WHERE name = 'Orders'")).toEqual([
    { status: 'deprecated' },
  ]);
  await exit(app);
});
