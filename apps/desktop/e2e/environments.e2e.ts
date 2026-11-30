import { startCorpusServer } from '@api-client/testing';
import { expect, test, type Page } from '@playwright/test';
import { guest, newCollection, saveInto } from './collections-helpers.js';
import { rows } from './database.js';
import { exit, killAll, urlBox } from './launch.js';

test.afterEach(killAll);

const selector = (page: Page): ReturnType<Page['getByRole']> => page.getByRole('group', { name: 'Environment' });

async function pick(page: Page, name: string): Promise<void> {
  await selector(page).getByRole('button').first().click();
  await page.getByRole('listbox', { name: 'Environments' }).getByRole('option', { name, exact: true }).click();
}

/** Makes an environment in the sidebar panel and gives it one variable; the editor is left open. */
async function makeEnvironment(page: Page, name: string, variable: string, value: string): Promise<void> {
  await page.getByRole('tab', { name: 'Environments' }).click();
  const panel = page.getByRole('region', { name: 'Environments' });
  await panel.getByRole('textbox', { name: 'New environment name' }).fill(name);
  await panel.getByRole('button', { name: 'Create environment' }).click();
  const editor = page.getByRole('dialog', { name: `Environment ${name}` });
  await editor.getByRole('button', { name: 'Add variable' }).click();
  await editor.getByRole('textbox', { name: 'Variable 1' }).fill(variable);
  await editor.getByRole('textbox', { name: `Initial value ${variable}` }).fill(value);
  await editor.getByRole('textbox', { name: `Current value ${variable}` }).fill(value);
  await editor.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(editor.getByRole('status')).toBeHidden();
}

async function closeEditor(page: Page): Promise<void> {
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
}

test('Given the Environments panel, when an environment is made, coloured, duplicated, renamed and deleted, then each change is kept in the database and shown', async () => {
  const { app, page, databasePath } = await guest();
  await makeEnvironment(page, 'Staging', 'host', 'staging.test');
  const editor = page.getByRole('dialog', { name: 'Environment Staging' });
  await editor.getByRole('combobox', { name: 'Colour' }).selectOption('green');
  await expect
    .poll(() => rows(databasePath, 'SELECT name, color FROM environment'))
    .toEqual([{ name: 'Staging', color: 'green' }]);
  const name = editor.getByRole('textbox', { name: 'Name' });
  await name.fill('Stage');
  await name.blur();
  await expect(page.getByRole('dialog', { name: 'Environment Stage' })).toBeVisible();
  await closeEditor(page);
  const panel = page.getByRole('region', { name: 'Environments' });
  await panel.getByRole('button', { name: 'Duplicate Stage' }).click();
  await expect(panel.getByRole('button', { name: 'Edit Stage copy' })).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Import' })).toBeDisabled();
  await panel.getByRole('button', { name: 'Delete Stage copy' }).click();
  await panel.getByRole('button', { name: 'Confirm delete Stage copy' }).click();
  await expect(panel.getByRole('button', { name: 'Edit Stage copy' })).toBeHidden();
  await expect
    .poll(() => rows(databasePath, 'SELECT name FROM environment ORDER BY name'))
    .toEqual([{ name: 'Stage' }]);
  await exit(app);
});

test('Given a selected environment with a colour, when it is active, then the workbench border shows it and its variables fill the request that is sent', async () => {
  const server = await startCorpusServer();
  const { app, page } = await guest();
  try {
    await makeEnvironment(page, 'Local', 'host', server.baseUrl);
    await page
      .getByRole('dialog', { name: 'Environment Local' })
      .getByRole('combobox', { name: 'Colour' })
      .selectOption('blue');
    await closeEditor(page);
    await expect(page.locator('[data-environment-color="none"]')).toBeVisible();
    await pick(page, 'Local');
    await expect(page.locator('[data-environment-color="#1a73e8"]')).toBeVisible();
    await urlBox(page).fill('{{host}}/echo/from-env');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByText(/"path":\s*"\/echo\/from-env"/).first()).toBeVisible();
  } finally {
    await server.close();
    await exit(app);
  }
});

test('Given a collection that pins an environment, when a request of it is sent with another environment selected, then the pinned one is used and the selector says so', async () => {
  const server = await startCorpusServer();
  const { app, page, databasePath } = await guest();
  try {
    await makeEnvironment(page, 'Prod', 'host', server.baseUrl);
    await closeEditor(page);
    await makeEnvironment(page, 'Broken', 'host', 'http://127.0.0.1:1');
    await closeEditor(page);
    await page.getByRole('tab', { name: 'Collections' }).click();
    await newCollection(page, 'Orders');
    await urlBox(page).fill('{{host}}/echo/pinned');
    await saveInto(page, 'Orders', 'Ping');
    await page
      .getByRole('treeitem', { name: /Orders/ })
      .first()
      .click();
    await page.getByRole('region', { name: 'Collection Orders' }).getByRole('tab', { name: 'Variables' }).click();
    await page.getByRole('combobox', { name: 'Pinned environment' }).selectOption({ label: 'Prod' });
    await expect.poll(() => rows(databasePath, 'SELECT is_default FROM environment_pin')).toEqual([{ is_default: 0 }]);
    await pick(page, 'Broken');
    await page.getByRole('tab', { name: /Ping/ }).click();
    await expect(selector(page)).toContainText('Prod');
    await expect(selector(page)).toContainText('(pinned)');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByText(/"path":\s*"\/echo\/pinned"/).first()).toBeVisible();
  } finally {
    await server.close();
    await exit(app);
  }
});

test('Given the globals and the quick look, when a global is set and edited in place, then it is kept and persist all and reset all move its values', async () => {
  const { app, page, databasePath } = await guest();
  await page.getByRole('contentinfo').getByRole('button', { name: 'Tools' }).click();
  await page.getByRole('menuitem', { name: 'Globals' }).click();
  const globals = page.getByRole('dialog', { name: 'Globals' });
  await globals.getByRole('button', { name: 'Add variable' }).click();
  await globals.getByRole('textbox', { name: 'Variable 1' }).fill('token');
  await globals.getByRole('textbox', { name: 'Initial value token' }).fill('one');
  await globals.getByRole('textbox', { name: 'Current value token' }).fill('two');
  await globals.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(globals.getByRole('status')).toBeHidden();
  await globals.getByRole('button', { name: 'Persist all' }).click();
  await expect(globals.getByRole('textbox', { name: 'Initial value token' })).toHaveValue('two');
  await globals.getByRole('textbox', { name: 'Current value token' }).fill('three');
  await globals.getByRole('button', { name: 'Save', exact: true }).click();
  await globals.getByRole('button', { name: 'Reset all' }).click();
  await expect(globals.getByRole('textbox', { name: 'Current value token' })).toHaveValue('two');
  await closeEditor(page);
  await selector(page).getByRole('button', { name: 'Quick look' }).click();
  const look = page.getByRole('dialog', { name: 'Environment quick look' });
  await expect(look.getByText('No environment is active.')).toBeVisible();
  const field = look.getByRole('textbox', { name: 'Globals token' });
  await field.fill('inline');
  await field.blur();
  await expect
    .poll(() => JSON.stringify(rows(databasePath, "SELECT variables FROM scope_variable WHERE scope = 'global'")))
    .toContain('currentValue');
  await expect
    .poll(() => JSON.stringify(rows(databasePath, "SELECT variables FROM scope_variable WHERE scope = 'global'")))
    .toContain('inline');
  await exit(app);
});
