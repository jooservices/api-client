import { expect, test, type Page } from '@playwright/test';
import { expectNoSeriousViolations } from './axe.js';
import { guest } from './collections-helpers.js';
import { closeEditor, makeEnvironment, pick } from './environment-helpers.js';
import { exit, killAll, urlBox } from './launch.js';
import { listen } from './local-server.js';

test.afterEach(killAll);

const openCode = async (page: Page): Promise<void> => {
  await page.getByRole('button', { name: 'Code', exact: true }).click();
  await expect(page.getByLabel('Language')).toBeVisible();
};

const snippet = (page: Page): ReturnType<Page['getByRole']> => page.getByRole('textbox', { name: 'Code snippet' });

test('Given the Code panel, when a language is chosen and the request changes, then the snippet follows and the 35 targets are offered', async () => {
  const { app, page } = await guest();
  try {
    await openCode(page);
    await expect(page.getByLabel('Language').getByRole('option')).toHaveCount(35);
    await urlBox(page).fill('https://api.example.test/orders');
    await expect(snippet(page)).toContainText('curl');
    await expect(snippet(page)).toContainText('https://api.example.test/orders');
    // The headers the client makes by itself are not part of the request.
    await expect(snippet(page)).not.toContainText('User-Agent');
    await page.getByLabel('Language').selectOption('python:Requests');
    await expect(snippet(page)).toContainText('requests.request');
    await urlBox(page).fill('https://api.example.test/changed');
    await expect(snippet(page)).toContainText('https://api.example.test/changed');
    await page.getByLabel('Language').selectOption('apiclient:CLI');
    await expect(snippet(page)).toContainText('apiclient request');
    await expectNoSeriousViolations(page, 'Code panel');
  } finally {
    await exit(app);
  }
});

test('Given a variable and stored cookies, when the snippet is shown, then it uses the current values and includes the cookies of the domain until the setting is switched off', async () => {
  const server = await listen((request, response) => {
    if (request.url === '/set') response.setHeader('set-cookie', ['sid=abc; Path=/']);
    response.end('ok');
  });
  const { app, page } = await guest();
  try {
    await urlBox(page).fill(`${server.base}/set`);
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByRole('status')).toContainText('200 OK');
    await makeEnvironment(page, 'Local', 'host', server.base);
    await closeEditor(page);
    await pick(page, 'Local');
    await urlBox(page).fill('{{host}}/orders');
    await openCode(page);
    await expect(snippet(page)).toContainText(`${server.base}/orders`);
    await expect(snippet(page)).toContainText('Cookie: sid=abc');
    await page.getByLabel('Include cookies').uncheck();
    await expect(snippet(page)).not.toContainText('Cookie: sid=abc');
  } finally {
    server.close();
    await exit(app);
  }
});

test('Given the snippet settings, when they change, then they apply to the language and the last language is remembered', async () => {
  const { app, page } = await guest();
  try {
    await urlBox(page).fill('https://api.example.test/orders');
    await openCode(page);
    await expect(snippet(page)).toContainText('--location');
    await page.getByLabel('Follow redirects').uncheck();
    await expect(snippet(page)).not.toContainText('--location');
    await page.getByLabel('Timeout (ms)').fill('3000');
    await expect(snippet(page)).toContainText('--max-time');
    await page.getByLabel('Language').selectOption('python:Requests');
    await expect(snippet(page)).toContainText('requests.request');
    // Closing and opening the panel again keeps the language and the settings.
    await page.getByRole('button', { name: 'Code', exact: true }).click();
    await expect(page.getByLabel('Language')).toBeHidden();
    await openCode(page);
    await expect(page.getByLabel('Language')).toHaveValue('python:Requests');
    await expect(page.getByLabel('Follow redirects')).not.toBeChecked();
    await expect(page.getByLabel('Timeout (ms)')).toHaveValue('3000');
  } finally {
    await exit(app);
  }
});
