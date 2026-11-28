import { expect, test, type Page } from '@playwright/test';
import { rows } from './database.js';
import { exit, launch } from './launch.js';

async function guest(): Promise<Awaited<ReturnType<typeof launch>>> {
  const launched = await launch();
  await launched.page.getByRole('button', { name: 'Continue as guest' }).click();
  await expect(launched.page.getByRole('region', { name: 'Workspace details' })).toBeVisible();
  return launched;
}

async function create(page: Page, name: string, template: string, description = ''): Promise<void> {
  await page.getByRole('button', { name: 'Workspaces', exact: true }).click();
  await page.getByRole('button', { name: 'Create workspace' }).click();
  const dialog = page.getByRole('dialog', { name: 'Create workspace' });
  await dialog.getByLabel('Name').fill(name);
  await dialog.getByLabel('Description (optional)').fill(description);
  await dialog.getByLabel('Template').selectOption({ label: template });
  await dialog.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByRole('heading', { name, level: 2 })).toBeVisible();
}

async function choose(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'Workspaces', exact: true }).click();
  await page
    .getByRole('region', { name: 'All workspaces' })
    .getByRole('button', { name: new RegExp(name) })
    .click();
  await expect(page.getByRole('heading', { name, level: 2 })).toBeVisible();
}

test('Given the Workspaces menu, when it opens, then recent and all workspaces are listed with a filter and Create workspace asks for name, description and a template', async () => {
  const { app, page, databasePath } = await guest();
  await expect(page.getByRole('heading', { name: 'My Workspace', level: 2 })).toBeVisible();
  await page.getByRole('button', { name: 'Workspaces', exact: true }).click();
  const menu = page.getByRole('group', { name: 'Workspaces menu' });
  await expect(
    menu.getByRole('region', { name: 'Recent' }).getByRole('button', { name: 'My Workspace' }),
  ).toBeVisible();
  await expect(
    menu.getByRole('region', { name: 'All workspaces' }).getByRole('button', { name: 'My Workspace' }),
  ).toBeVisible();
  await menu.getByLabel('Filter workspaces').fill('nothing matches');
  await expect(menu.getByRole('region', { name: 'All workspaces' }).getByRole('button')).toHaveCount(0);
  await menu.getByLabel('Filter workspaces').fill('');
  await menu.getByRole('button', { name: 'Create workspace' }).click();
  const dialog = page.getByRole('dialog', { name: 'Create workspace' });
  await expect(dialog.getByRole('option')).toHaveText(['Blank', 'API testing', 'API design', 'Mock-first']);
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await create(page, 'Checkout', 'API testing', 'The checkout API');
  await expect(page.getByLabel('Element counts')).toHaveText('1 collection, 1 environment');
  expect(rows(databasePath, "SELECT name, description, template FROM workspace WHERE name = 'Checkout'")).toEqual([
    { name: 'Checkout', description: 'The checkout API', template: 'api-testing' },
  ]);
  await exit(app);
});

test('Given a workspace, when it is renamed, described, favourited, tagged, duplicated and deleted, then each works and the only workspace cannot be deleted', async () => {
  const { app, page, databasePath } = await guest();
  const details = page.getByRole('region', { name: 'Workspace details' });
  await details.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Delete workspace' }).click();
  await expect(page.getByRole('alert').first()).toContainText('at least one workspace');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await details.getByLabel('Workspace name').fill('Main');
  await details.getByRole('button', { name: 'Rename' }).click();
  await expect(page.getByRole('heading', { name: 'Main', level: 2 })).toBeVisible();
  await details.getByLabel('Description').fill('Everything');
  await details.getByRole('button', { name: 'Save description' }).click();
  await details.getByRole('button', { name: 'Favourite' }).click();
  await expect(details.getByRole('button', { name: 'Favourite' })).toHaveAttribute('aria-pressed', 'true');
  await details.getByLabel('Tags (comma separated)').fill('api, web');
  await details.getByRole('button', { name: 'Save tags' }).click();
  await expect
    .poll(() => rows(databasePath, "SELECT description, favourite, tags FROM workspace WHERE name = 'Main'"))
    .toEqual([{ description: 'Everything', favourite: 1, tags: '["api","web"]' }]);
  await details.getByRole('button', { name: 'Duplicate' }).click();
  await expect(page.getByRole('heading', { name: 'Main copy', level: 2 })).toBeVisible();
  await details.getByRole('button', { name: 'Delete' }).click();
  const confirm = page.getByRole('dialog', { name: 'Delete workspace' });
  await confirm.getByLabel('Workspace name').fill('wrong');
  await confirm.getByRole('button', { name: 'Delete workspace' }).click();
  await expect(confirm.getByRole('alert')).toContainText('Type the name');
  await confirm.getByLabel('Workspace name').fill('Main copy');
  await confirm.getByRole('button', { name: 'Delete workspace' }).click();
  await expect(confirm).toBeHidden();
  expect(rows(databasePath, 'SELECT name FROM workspace')).toEqual([{ name: 'Main' }]);
  await exit(app);
});

test('Given the overview, when it shows, then it has the pinned readme, documents can be created and pinned, and the settings are saved', async () => {
  const { app, page, databasePath } = await guest();
  const overview = page.getByRole('region', { name: 'Workspace overview' });
  await expect(
    overview.getByRole('article', { name: 'Pinned document' }).getByRole('heading', { name: 'Welcome' }),
  ).toBeVisible();
  const documents = page.getByRole('region', { name: 'Documents' });
  await documents.getByLabel('New document title').fill('Runbook');
  await documents.getByRole('button', { name: 'Create document' }).click();
  await documents.getByRole('button', { name: 'Runbook' }).click();
  const editor = documents.getByRole('region', { name: 'Document Runbook' });
  await editor.getByLabel('Document text (Markdown)').fill('## Steps\n\n1. **Deploy**\n2. Check');
  await expect(editor.getByRole('region', { name: 'Preview' }).locator('strong')).toHaveText('Deploy');
  await editor.getByRole('button', { name: 'Save document' }).click();
  await editor.getByRole('button', { name: 'Pin' }).click();
  await expect(
    overview.getByRole('article', { name: 'Pinned document' }).getByRole('heading', { name: 'Runbook' }),
  ).toBeVisible();
  const settings = page.getByRole('region', { name: 'Workspace settings' });
  await settings.getByLabel('Default environment').fill('Staging');
  await settings.getByLabel('Theme colour').fill('#aa0000');
  await settings.getByRole('button', { name: 'Save settings' }).click();
  await expect
    .poll(() => rows(databasePath, 'SELECT default_environment AS env, theme_color AS color FROM workspace'))
    .toEqual([{ env: 'Staging', color: '#aa0000' }]);
  await exit(app);
});

test('Given elements, when some are copied and then moved to another workspace, then the target has them', async () => {
  const { app, page, databasePath } = await guest();
  await create(page, 'Source', 'API testing');
  await create(page, 'Target', 'Blank');
  await choose(page, 'Source');
  const group = page.getByRole('group', { name: 'Move or copy elements' });
  await group.getByLabel('Target workspace').selectOption({ label: 'Target' });
  await page.getByRole('checkbox', { name: /Tests/ }).check();
  await group.getByRole('button', { name: 'Copy selected' }).click();
  await expect
    .poll(() =>
      rows(
        databasePath,
        "SELECT count(*) AS n FROM workspace_element e JOIN workspace w ON w.id = e.workspace_id WHERE w.name = 'Target'",
      ),
    )
    .toEqual([{ n: 1 }]);
  await page.getByRole('checkbox', { name: /Tests/ }).uncheck();
  await page.getByRole('checkbox', { name: /Local/ }).check();
  await group.getByRole('button', { name: 'Move selected' }).click();
  await expect(page.getByLabel('Element counts')).toHaveText('1 collection');
  await choose(page, 'Target');
  await expect(page.getByLabel('Element counts')).toHaveText('1 collection, 1 environment');
  await exit(app);
});
