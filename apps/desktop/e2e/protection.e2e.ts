import { expect, test, type Locator, type Page } from '@playwright/test';
import { guest } from './collections-helpers.js';
import { rows } from './database.js';
import { echoServer } from './echo-server.js';
import { closeEditor, makeEnvironment, pick } from './environment-helpers.js';
import { exit, killAll, urlBox } from './launch.js';

test.afterEach(killAll);

const send = (page: Page): Promise<void> => page.getByRole('button', { name: 'Send', exact: true }).click();

async function chooseMethod(page: Page, method: string): Promise<void> {
  await page.getByRole('button', { name: 'HTTP method' }).click();
  await page.getByRole('menuitem', { name: method, exact: true }).click();
}

const toggle = (editor: Locator): Locator => editor.getByRole('checkbox', { name: /Protected environment/ });

/** A protected environment "Prod" whose host variable is the local server, made and left closed. */
async function protectedEnvironment(page: Page, databasePath: string, host: string): Promise<void> {
  await makeEnvironment(page, 'Prod', 'host', host);
  const editor = page.getByRole('dialog', { name: 'Environment Prod' });
  await toggle(editor).click();
  await expect(toggle(editor)).toBeChecked();
  await expect.poll(() => rows(databasePath, 'SELECT protected FROM environment')).toEqual([{ protected: 1 }]);
  await closeEditor(page);
}

const question = (page: Page): ReturnType<Page['getByRole']> =>
  page.getByRole('dialog', { name: 'Send a request that writes data?' });

test('Given an environment marked protected, when it is active, then it shows a red accent, the window has a red frame and a bar, and unmarking removes them', async () => {
  const server = await echoServer();
  const { app, page, databasePath } = await guest();
  try {
    await protectedEnvironment(page, databasePath, server.base);
    await expect(page.getByRole('status', { name: 'Protected environment' })).toBeHidden();
    await pick(page, 'Prod');
    const bar = page.getByRole('status', { name: 'Protected environment' });
    await expect(bar).toContainText('Prod');
    await expect(page.locator('[data-environment-protected="true"]')).toHaveCSS('border-top-color', 'rgb(217, 48, 37)');
    await expect(page.getByRole('group', { name: 'Environment' })).toContainText('Protected');
    await page.getByRole('tab', { name: 'Environments' }).click();
    await page.getByRole('button', { name: 'Edit Prod' }).click();
    const editor = page.getByRole('dialog', { name: 'Environment Prod' });
    await toggle(editor).click();
    await expect(toggle(editor)).not.toBeChecked();
    await expect(bar).toBeHidden();
    await expect(page.locator('[data-environment-protected="false"]')).toBeVisible();
  } finally {
    server.close();
    await exit(app);
  }
});

test('Given a protected environment, when a POST is sent, then a dialog names method, URL and environment, cancelling sends nothing and confirming sends', async () => {
  const server = await echoServer();
  const { app, page, databasePath } = await guest();
  try {
    await protectedEnvironment(page, databasePath, server.base);
    await pick(page, 'Prod');
    await chooseMethod(page, 'POST');
    await urlBox(page).fill('{{host}}/orders');
    await send(page);
    const dialog = question(page);
    await expect(dialog).toContainText('POST');
    await expect(dialog).toContainText('{{host}}/orders');
    await expect(dialog).toContainText('Prod');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    await page.waitForTimeout(500);
    expect(Object.keys(server.last().headers)).toEqual([]);
    await send(page);
    await question(page).getByRole('button', { name: 'Send', exact: true }).click();
    await expect.poll(() => server.last().headers.host).toBeDefined();
    await expect(page.getByText(/200 OK/).first()).toBeVisible();
  } finally {
    server.close();
    await exit(app);
  }
});

test('Given "do not ask again for this request today", when the same request is sent again, then it is sent without a question; a read never asks', async () => {
  const server = await echoServer();
  const { app, page, databasePath } = await guest();
  try {
    await protectedEnvironment(page, databasePath, server.base);
    await pick(page, 'Prod');
    await chooseMethod(page, 'DELETE');
    await urlBox(page).fill('{{host}}/orders/1');
    await send(page);
    const dialog = question(page);
    await dialog.getByRole('checkbox', { name: 'Do not ask again for this request today' }).check();
    await dialog.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByText(/200 OK/).first()).toBeVisible();
    await send(page);
    await expect(question(page)).toBeHidden();
    await expect(page.getByText(/200 OK/).first()).toBeVisible();
    await chooseMethod(page, 'GET');
    await send(page);
    await expect(question(page)).toBeHidden();
    await expect(page.getByText(/200 OK/).first()).toBeVisible();
  } finally {
    server.close();
    await exit(app);
  }
});
