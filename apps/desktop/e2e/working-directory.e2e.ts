import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { echoServer as echo } from './echo-server.js';
import { allowOutsideFiles, answerDialog, guestWindow, prepare, send, tempFile } from './file-helpers.js';
import { exit, killAll } from './launch.js';

test.afterEach(killAll);

const settings = (page: Page): ReturnType<Page['getByRole']> => page.getByRole('dialog', { name: 'Settings' });

async function openSettings(page: Page): Promise<ReturnType<Page['getByRole']>> {
  await page.keyboard.press('ControlOrMeta+,');
  await expect(settings(page)).toBeVisible();
  return settings(page);
}

const closeSettings = async (page: Page): Promise<void> => {
  await settings(page).getByRole('button', { name: 'Close' }).click();
  await expect(settings(page)).toBeHidden();
};

/** Browse for the working directory: the folder dialog answers with the folder. */
async function chooseWorkingDirectory(app: ElectronApplication, page: Page, folder: string): Promise<void> {
  await answerDialog(app, [folder]);
  const window = await openSettings(page);
  await window.getByRole('button', { name: 'Browse' }).click();
  await expect(window.getByText(`Working directory in use: ${folder}`)).toBeVisible();
  await closeSettings(page);
}

async function fileRow(page: Page, server: string): Promise<void> {
  await prepare(page, `${server}/upload`);
  await page.getByRole('radio', { name: 'form-data' }).check();
  await page.getByLabel('Key 1').fill('docs');
  await page.getByLabel('Type 1', { exact: true }).selectOption('file');
}

test('Given Settings > General, then the working directory shows the operating system default and it can be changed and restored', async () => {
  const { app, page } = await guestWindow();
  const documents = await app.evaluate(({ app: electron }) => electron.getPath('documents'));
  const folder = mkdtempSync(join(tmpdir(), 'apic-e2e-wd-'));
  const window = await openSettings(page);
  await expect(window.getByText(`Working directory in use: ${join(documents, 'API Client')}`)).toBeVisible();
  await expect(window.getByLabel('Read files outside the working directory')).not.toBeChecked();
  await closeSettings(page);
  await chooseWorkingDirectory(app, page, folder);
  const reopened = await openSettings(page);
  await expect(reopened.getByText(`Working directory in use: ${folder}`)).toBeVisible();
  await reopened.getByRole('button', { name: 'Use the default folder' }).click();
  await expect(reopened.getByText(`Working directory in use: ${join(documents, 'API Client')}`)).toBeVisible();
  await exit(app);
  rmSync(folder, { recursive: true, force: true });
});

test('Given a file inside the working directory and one outside, then the first is sent and the second needs the option and shows a warning', async () => {
  const server = await echo();
  const { app, page } = await guestWindow();
  const folder = mkdtempSync(join(tmpdir(), 'apic-e2e-wd-'));
  await chooseWorkingDirectory(app, page, folder);
  await fileRow(page, server.base);
  const inside = join(folder, 'inside.txt');
  writeFileSync(inside, 'INSIDE');
  await answerDialog(app, [inside]);
  await page.getByRole('button', { name: 'Select files 1' }).click();
  await expect(page.getByText('inside.txt')).toBeVisible();
  await expect(page.getByText('is outside the working directory')).toHaveCount(0);
  await send(page);
  expect(server.last().bytes.toString('utf8')).toContain(
    'filename="inside.txt"\r\nContent-Type: application/octet-stream',
  );
  expect(server.last().bytes.toString('utf8')).toContain('INSIDE');
  const outside = tempFile('outside.txt', 'OUTSIDE');
  await answerDialog(app, [outside]);
  await page.getByRole('button', { name: 'Select files 1' }).click();
  await expect(page.getByText('is outside the working directory')).toHaveText(
    'outside.txt is outside the working directory.',
  );
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'outside the working directory' })).toBeVisible();
  await allowOutsideFiles(page);
  await send(page);
  expect(server.last().bytes.toString('utf8')).toContain('OUTSIDE');
  await exit(app);
  server.close();
  rmSync(folder, { recursive: true, force: true });
});

test('Given Embed file, then the file is stored in the database, listed in Settings > Data, renamed and deleted', async () => {
  const server = await echo();
  const { app, page } = await guestWindow();
  await fileRow(page, server.base);
  const source = tempFile('users.csv', 'ID,NAME');
  await answerDialog(app, [source]);
  await page.getByRole('button', { name: 'Embed file 1' }).click();
  await expect(page.getByText('users.csv')).toBeVisible();
  await expect(page.getByText('is outside the working directory')).toHaveCount(0);
  rmSync(source, { force: true });
  await send(page);
  expect(server.last().bytes.toString('utf8')).toContain('filename="users.csv"');
  expect(server.last().bytes.toString('utf8')).toContain('ID,NAME');
  const window = await openSettings(page);
  await window.getByRole('tab', { name: 'Data' }).click();
  await expect(window.getByRole('heading', { name: 'Test data files' })).toBeVisible();
  await expect(window.getByText('users.csv')).toBeVisible();
  await window.getByRole('button', { name: 'Rename users.csv' }).click();
  const box = window.getByRole('textbox', { name: 'New name for users.csv' });
  await box.fill('people.csv');
  await box.press('Enter');
  await expect(window.getByText('people.csv')).toBeVisible();
  await closeSettings(page);
  await send(page);
  expect(server.last().bytes.toString('utf8')).toContain('filename="people.csv"');
  const again = await openSettings(page);
  await again.getByRole('tab', { name: 'Data' }).click();
  await again.getByRole('button', { name: 'Delete people.csv' }).click();
  await expect(again.getByText('No test data files yet', { exact: false })).toBeVisible();
  await closeSettings(page);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'was deleted' })).toBeVisible();
  await exit(app);
  server.close();
});
