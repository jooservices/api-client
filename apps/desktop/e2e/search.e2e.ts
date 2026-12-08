import { expect, test, type Page } from '@playwright/test';
import { guest, newCollection, saveInto } from './collections-helpers.js';
import { expectNoSeriousViolations } from './axe.js';
import { change, rows } from './database.js';
import { exit, fieldText, killAll, urlBox } from './launch.js';

test.afterEach(killAll);

const mod = process.platform === 'darwin' ? 'Meta' : 'Control';

/** A collection Orders with two saved requests, one with a description-worthy name and one found only by its URL. */
async function seeded(page: Page): Promise<void> {
  await newCollection(page, 'Orders');
  await page.getByRole('tab', { name: /Untitled Request/ }).click();
  await urlBox(page).fill('https://staging.example.test/orders');
  await saveInto(page, 'Orders', 'List orders');
  await page.keyboard.press('ControlOrMeta+T');
  await urlBox(page).fill('https://staging.example.test/invoices');
  await saveInto(page, 'Orders', 'Create invoice');
}

test('Given saved elements, when Ctrl or Cmd and K is pressed, then the results are grouped by kind, found by name and by URL, and the arrows and Enter open one', async () => {
  const { app, page } = await guest();
  await seeded(page);
  await page.keyboard.press('ControlOrMeta+K');
  const box = page.getByRole('searchbox', { name: 'Search elements' });
  await expect(box).toBeFocused();
  await box.fill('order');
  await expect(page.getByRole('group', { name: 'Collections' }).getByRole('option', { name: 'Orders' })).toBeVisible();
  await expect(
    page.getByRole('group', { name: 'Requests' }).getByRole('option', { name: /List orders/ }),
  ).toBeVisible();
  await box.fill('invoices');
  const byUrl = page.getByRole('group', { name: 'Requests' }).getByRole('option', { name: /Create invoice/ });
  await expect(byUrl).toContainText('URL');
  await box.fill('o');
  await expect(page.getByRole('option')).not.toHaveCount(0);
  await box.fill('order');
  await expect(page.getByRole('option', { selected: true })).toContainText('Orders');
  await expectNoSeriousViolations(page, 'Search box');
  await box.press('ArrowDown');
  await expect(page.getByRole('option', { selected: true })).toContainText('List orders');
  await box.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Search' })).toBeHidden();
  await expect.poll(() => fieldText(urlBox(page))).toBe('https://staging.example.test/orders');
  await exit(app);
});

test('Given the options of the box, when Bodies is ticked, then a text that is only in a body is found; without it nothing is', async () => {
  const { app, page } = await guest();
  await newCollection(page, 'Orders');
  await page.getByRole('tab', { name: /Untitled Request/ }).click();
  await urlBox(page).fill('https://example.test/post');
  await page.getByRole('tab', { name: /^Body/ }).click();
  await page.getByRole('radio', { name: 'raw' }).check();
  await page.getByRole('textbox', { name: 'Raw body' }).click();
  await page.keyboard.type('zebracorn');
  await saveInto(page, 'Orders', 'Post it');
  await page.keyboard.press('ControlOrMeta+K');
  const box = page.getByRole('searchbox', { name: 'Search elements' });
  await box.fill('zebracorn');
  await expect(page.getByText('Nothing found.')).toBeVisible();
  await page.getByLabel('Bodies').check();
  await expect(page.getByRole('option', { name: /Post it/ })).toContainText('zebracorn');
  await exit(app);
});

test('Given the search box or Ctrl or Cmd and Shift and P, when the commands are asked for, then every command is listed with its shortcut and the chosen one runs', async () => {
  const { app, page } = await guest();
  await page.keyboard.press('ControlOrMeta+Shift+P');
  const palette = page.getByRole('dialog', { name: 'Command palette' });
  await expect(palette.getByRole('option', { name: /^New tab/ })).toContainText(mod === 'Meta' ? 'Cmd+T' : 'Ctrl+T');
  await expect(palette.getByRole('option', { name: /^Find and replace/ })).toBeVisible();
  await expect(palette.getByRole('option', { name: /^Search/ }).first()).toBeVisible();
  await palette.getByRole('textbox', { name: 'Search commands' }).fill('new tab');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('tab', { name: /Untitled Request/ })).toHaveCount(2);
  await page.keyboard.press('ControlOrMeta+K');
  const box = page.getByRole('searchbox', { name: 'Search elements' });
  await box.fill('> new tab');
  await expect(page.getByRole('listbox', { name: 'Commands' }).getByRole('option')).toHaveCount(1);
  await box.press('Enter');
  await expect(page.getByRole('tab', { name: /Untitled Request/ })).toHaveCount(3);
  await exit(app);
});

test('Given requests with a text in their URLs, when it is found and replaced, then the preview groups by element and field, a request with unsaved edits is skipped and Undo restores everything', async () => {
  const { app, page, databasePath } = await guest();
  await seeded(page);
  await page.keyboard.press('ControlOrMeta+T');
  await urlBox(page).fill('https://staging.example.test/draft');
  await saveInto(page, 'Orders', 'Draft call');
  await urlBox(page).fill('https://staging.example.test/draft-edited');
  await page.keyboard.press('ControlOrMeta+Shift+F');
  const dialog = page.getByRole('dialog', { name: 'Find and replace' });
  await dialog.getByRole('textbox', { name: 'Find' }).fill('staging');
  await dialog.getByRole('textbox', { name: 'Replace with' }).fill('production');
  await expect(dialog.getByText('2 matches in 2 elements.')).toBeVisible();
  await expectNoSeriousViolations(page, 'Find and replace');
  await expect(dialog.getByRole('region', { name: 'List orders' })).toContainText('URL');
  await expect(dialog.getByRole('note')).toContainText('Draft call');
  await dialog.getByLabel('Replace in Create invoice URL').uncheck();
  await dialog.getByRole('button', { name: 'Replace selected' }).click();
  await expect(dialog.getByText('Replaced 1 in 1 elements.')).toBeVisible();
  const stored = (): string => JSON.stringify(rows(databasePath, 'SELECT content FROM request_content'));
  expect(stored()).toContain('production.example.test/orders');
  expect(stored()).toContain('staging.example.test/invoices');
  expect(stored()).not.toContain('production.example.test/draft');
  await dialog.getByRole('button', { name: 'Undo' }).click();
  await expect(dialog.getByText('The replace was undone.')).toBeVisible();
  expect(stored()).not.toContain('production.example.test');
  await exit(app);
});

test('Given a regular expression with a scope, when Replace all runs, then every match inside the scope changes in one change', async () => {
  const { app, page, databasePath } = await guest();
  await seeded(page);
  await page.keyboard.press('ControlOrMeta+Shift+F');
  const dialog = page.getByRole('dialog', { name: 'Find and replace' });
  await dialog.getByRole('textbox', { name: 'Find' }).fill('staging\\.(\\w+)\\.test');
  await dialog.getByRole('textbox', { name: 'Replace with' }).fill('prod.$1.test');
  await dialog.getByLabel('Regular expression').check();
  await dialog.getByLabel('Scope').selectOption({ label: 'Orders' });
  await dialog.getByLabel('Requests').check();
  await expect(dialog.getByText('2 matches in 2 elements.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Replace all' }).click();
  await expect(dialog.getByText('Replaced 2 in 2 elements.')).toBeVisible();
  const content = JSON.stringify(rows(databasePath, 'SELECT content FROM request_content'));
  expect(content).toContain('prod.example.test/orders');
  expect(content).toContain('prod.example.test/invoices');
  await dialog.getByRole('button', { name: 'Close' }).click();
  await exit(app);
});

test('Given an editor, when Ctrl or Cmd and F is pressed, then it searches by regular expression and moves to the next and the previous match', async () => {
  const { app, page } = await guest();
  await page.getByRole('tab', { name: /^Body/ }).click();
  await page.getByRole('radio', { name: 'raw' }).check();
  const editor = page.getByRole('textbox', { name: 'Raw body' });
  await editor.click();
  await page.keyboard.type('alpha 1 beta 22 gamma 333');
  await page.keyboard.press('ControlOrMeta+F');
  const panel = page.locator('.cm-search');
  await expect(panel).toBeVisible();
  await panel.locator('input[name="re"]').check();
  await panel.locator('input[name="search"]').pressSequentially('\\d+');
  const current = page.locator('.cm-searchMatch-selected');
  await expect(page.locator('.cm-searchMatch')).toHaveCount(3);
  await panel.locator('button[name="next"]').click();
  await expect(current).toHaveText('1');
  await panel.locator('button[name="next"]').click();
  await expect(current).toHaveText('22');
  await panel.locator('button[name="prev"]').click();
  await expect(current).toHaveText('1');
  await exit(app);
});

test('Given 10,000 elements, when the box is used, then the results come at once from the index', async () => {
  const { app, page, databasePath } = await guest();
  await newCollection(page, 'Orders');
  const [workspace] = rows(databasePath, 'SELECT id FROM workspace') as { id: string }[];
  const [collection] = rows(databasePath, "SELECT id FROM collection_node WHERE name = 'Orders'") as { id: string }[];
  change(
    databasePath,
    `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 10000)
     INSERT INTO collection_node (id, workspace_id, parent_id, kind, name, position, description, tags, status, method, protocol, created_at, modified_at)
     SELECT 'seed-' || i, ?, ?, 'request', 'Seeded request ' || i, i, '', '[]', 'draft', 'GET', 'http', '2026-11-30T10:00:00.000Z', '2026-11-30T10:00:00.000Z' FROM n`,
    workspace?.id,
    collection?.id,
  );
  await page.keyboard.press('ControlOrMeta+K');
  const box = page.getByRole('searchbox', { name: 'Search elements' });
  const started = Date.now();
  await box.fill('seeded request 9999');
  await expect(page.getByRole('option', { name: /Seeded request 9999/ })).toBeVisible();
  expect(Date.now() - started).toBeLessThan(2000);
  await exit(app);
});
