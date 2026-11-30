import { startCorpusServer, type CorpusServer } from '@api-client/testing';
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { echoServer } from './echo-server.js';
import { exit, guestWindow, urlBox } from './launch.js';

async function withWindow(
  run: (server: CorpusServer, page: Page, app: ElectronApplication) => Promise<void>,
): Promise<void> {
  const server = await startCorpusServer();
  const { app, page } = await guestWindow();
  try {
    await run(server, page, app);
  } finally {
    await server.close();
    await exit(app);
  }
}

const notice = (page: Page): ReturnType<Page['getByRole']> => page.getByRole('status', { name: 'Undefined variables' });
const dialog = (page: Page): ReturnType<Page['getByRole']> => page.getByRole('dialog', { name: 'Create variable' });

async function send(page: Page, url: string): Promise<void> {
  await urlBox(page).fill(url);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByText(/^\d{3} /).first()).toBeVisible();
}

async function createGlobal(page: Page, name: string, value: string): Promise<void> {
  const form = dialog(page);
  await form.getByRole('textbox', { name: 'Name' }).fill(name);
  await form.getByRole('textbox', { name: 'Value' }).fill(value);
  await form.getByRole('combobox', { name: 'Scope' }).selectOption('global');
  await form.getByRole('button', { name: 'Create' }).click();
  await expect(form).toBeHidden();
}

test('Given a name that has no value, when the request is sent, then it is flagged under the URL and in the Console and it is sent as written', async () => {
  await withWindow(async (server, page) => {
    await urlBox(page).fill(`${server.baseUrl}/echo?q={{missing}}`);
    await expect(notice(page)).toContainText('{{missing}} has no value and is sent as written.');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByText(/^\d{3} /).first()).toBeVisible();
    await page.getByRole('contentinfo').getByRole('button', { name: 'Console' }).click();
    const entry = page.getByRole('region', { name: 'Console' }).getByRole('group').first();
    await entry.locator('summary').click();
    await expect(entry).toContainText('Undefined variable {{missing}}: it was sent as written.');
    await expect(entry.getByRole('region', { name: 'Raw request' })).toContainText('{{missing}}');
  });
});

test('Given a name typed that does not exist, when Create is chosen, then the variable is made in the chosen scope, the notice goes and the value is sent', async () => {
  await withWindow(async (server, page) => {
    await urlBox(page).fill(`${server.baseUrl}/echo/{{newName}}`);
    await expect(notice(page)).toContainText('{{newName}}');
    await page.getByRole('button', { name: 'Create variable newName' }).click();
    await expect(dialog(page).getByRole('textbox', { name: 'Name' })).toHaveValue('newName');
    await expect(dialog(page).getByRole('combobox', { name: 'Scope' })).toBeVisible();
    await createGlobal(page, 'newName', 'resolved-value');
    await expect(notice(page)).toBeHidden();
    await send(page, `${server.baseUrl}/echo/{{newName}}`);
    await expect(page.getByText(/"path":\s*"\/echo\/resolved-value"/).first()).toBeVisible();
  });
});

test('Given text selected in a response, when Set as variable is chosen, then a variable with that text is created and used', async () => {
  await withWindow(async (server, page) => {
    await send(page, `${server.baseUrl}/echo`);
    const button = page.getByRole('button', { name: 'Set as variable' });
    await expect(button).toBeDisabled();
    await page.locator('.cm-line', { hasText: '"path"' }).first().selectText();
    await expect(button).toBeEnabled();
    await button.click();
    const value = await dialog(page).getByRole('textbox', { name: 'Value' }).inputValue();
    expect(value).toContain('"path"');
    await createGlobal(page, 'picked', 'chosen');
    await urlBox(page).fill(`${server.baseUrl}/echo/{{picked}}`);
    await expect(notice(page)).toBeHidden();
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByText(/"path":\s*"\/echo\/chosen"/).first()).toBeVisible();
  });
});

test('TC-P03-S04-03: Given {{$randomEmail}} in a body, when sent twice, then two different valid emails reach the echo server', async () => {
  const server = await echoServer();
  const { app, page } = await guestWindow();
  try {
    await page.getByRole('button', { name: 'HTTP method' }).click();
    await page.getByRole('menuitem', { name: 'POST', exact: true }).click();
    await urlBox(page).fill(`${server.base}/users`);
    await page.getByRole('tab', { name: /^Body/ }).click();
    await page.getByRole('radio', { name: 'raw' }).check();
    await page.getByLabel('Raw language').selectOption('json');
    await page.getByRole('textbox', { name: 'Raw body' }).click();
    await page.keyboard.insertText('{"email":"{{$randomEmail}}"}');
    await expect(notice(page)).toBeHidden();

    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByRole('status').first()).toContainText('200 OK');
    const first = JSON.parse(server.last().bytes.toString('utf8')) as { email: string };

    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByRole('status').first()).toContainText('200 OK');
    const second = JSON.parse(server.last().bytes.toString('utf8')) as { email: string };

    expect(first.email).toMatch(/^[^\s@]+@[^\s@]+\.[^\s@]+$/);
    expect(second.email).toMatch(/^[^\s@]+@[^\s@]+\.[^\s@]+$/);
    expect(first.email).not.toBe(second.email);
  } finally {
    server.close();
    await exit(app);
  }
});
