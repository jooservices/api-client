import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { SLOW, createProfile } from './accounts.js';
import { rows } from './database.js';
import { exit, launch } from './launch.js';

const PASSWORD = 'correct horse battery staple';

async function menu(page: Page, item: string | RegExp): Promise<void> {
  await page.getByRole('button', { name: 'Profile menu' }).click();
  await page.getByRole('menuitem', { name: item }).click();
}

async function openSettings(page: Page): Promise<void> {
  await menu(page, 'Profile settings');
  await expect(page.getByRole('dialog', { name: 'Profile settings' })).toBeVisible();
}

async function signInAgain(page: Page, password: string): Promise<void> {
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

/** The next save dialog of the app answers with this path, so a test can export without a native dialog. */
async function answerSaveDialogWith(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, chosen) => {
    dialog.showSaveDialog = () => Promise.resolve({ canceled: false, filePath: chosen });
  }, path);
}

test('Given Profile settings, when the display name and about me are edited, then they are saved', async () => {
  const { app, page, databasePath } = await launch();
  await createProfile(page, 'ann', PASSWORD, 'Ann');
  await openSettings(page);
  await page.getByLabel('Display name').fill('Anna');
  await page.getByLabel('About me').fill('I test APIs.');
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(page.getByText('Profile saved.')).toBeVisible();
  expect(rows(databasePath, "SELECT name FROM profile WHERE username = 'ann'")).toEqual([{ name: 'Anna' }]);
  await page.getByLabel('Username').fill('bob');
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect
    .poll(() => rows(databasePath, "SELECT count(*) AS n FROM profile WHERE username = 'bob'"), SLOW)
    .toEqual([{ n: 1 }]);
  await exit(app);
});

test('Given Change password with the current password, when it is used, then the profile opens with the new password only', async () => {
  const { app, page } = await launch();
  await createProfile(page, 'ann', PASSWORD);
  await openSettings(page);
  await page.getByLabel('Current password').fill('wrong password here');
  await page.getByLabel('New password').fill('a brand new password');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByText('Password changed.')).toHaveCount(0);
  await page.getByLabel('Current password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByText('Password changed.')).toBeVisible(SLOW);
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await menu(page, 'Sign out');
  await signInAgain(page, PASSWORD);
  await expect(page.getByText('Wrong password.')).toBeVisible(SLOW);
  await page.getByLabel('Password').fill('a brand new password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('tab', { name: 'Untitled Request' })).toBeVisible(SLOW);
  await exit(app);
});

test('Given Regenerate recovery key, when it is confirmed, then a new key is shown once and the old key stops working', async () => {
  const { app, page } = await launch();
  const oldKey = await createProfile(page, 'ann', PASSWORD);
  await openSettings(page);
  await page.getByLabel('Password to regenerate').fill(PASSWORD);
  await page.getByRole('button', { name: 'Regenerate recovery key' }).click();
  const newKey = (await page.getByTestId('recovery-key').textContent(SLOW)) ?? '';
  expect(newKey).not.toBe('');
  expect(newKey).not.toBe(oldKey);
  await page.getByLabel('I saved my recovery key').check();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByTestId('recovery-key')).toHaveCount(0);
  await menu(page, 'Sign out');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('button', { name: 'Use recovery key' }).click();
  await page.getByLabel('New password', { exact: true }).fill('another new password');
  await page.getByLabel('Confirm new password').fill('another new password');
  await page.getByRole('textbox', { name: 'Recovery key' }).fill(oldKey);
  await page.getByRole('button', { name: 'Reset password' }).click();
  await expect(page.getByText('That recovery key does not fit this profile.')).toBeVisible(SLOW);
  await page.getByRole('textbox', { name: 'Recovery key' }).fill(newKey);
  await page.getByRole('button', { name: 'Reset password' }).click();
  await expect(page.getByRole('tab', { name: 'Untitled Request' })).toBeVisible(SLOW);
  await exit(app);
});

test('Given Delete profile, when the username is typed to confirm, then every row of the profile is gone', async () => {
  const { app, page, databasePath } = await launch();
  await createProfile(page, 'ann', PASSWORD);
  await openSettings(page);
  const remove = page.getByRole('button', { name: 'Delete profile' });
  await expect(remove).toBeDisabled();
  await page.getByLabel('Type ann to confirm').fill('ann');
  await page.getByLabel('Password to delete').fill(PASSWORD);
  await remove.click();
  await expect(page.getByRole('button', { name: 'Continue as guest' })).toBeVisible(SLOW);
  expect(rows(databasePath, "SELECT count(*) AS n FROM profile WHERE username = 'ann'")).toEqual([{ n: 0 }]);
  expect(rows(databasePath, 'SELECT count(*) AS n FROM profile_key')).toEqual([{ n: 0 }]);
  await exit(app);
});

test('Given Export profile, when the archive is imported on another installation with the password, then the profile is recreated', async () => {
  const first = await launch();
  await createProfile(first.page, 'ann', PASSWORD, 'Ann');
  const archive = join(mkdtempSync(join(tmpdir(), 'apic-export-')), 'ann.profile');
  await answerSaveDialogWith(first.app, archive);
  await openSettings(first.page);
  await first.page.getByLabel('Password to export').fill(PASSWORD);
  await first.page.getByRole('button', { name: 'Export profile' }).click();
  await expect.poll(() => readFileSync(archive, 'utf8').length, SLOW).toBeGreaterThan(0);
  expect(readFileSync(archive, 'utf8')).not.toContain('"ann"');
  await exit(first.app);
  const second = await launch();
  await second.page.getByRole('button', { name: 'Import profile' }).click();
  await second.page.getByLabel('Archive file').setInputFiles(archive);
  await second.page.getByLabel('Password of the profile').fill('not the password');
  await second.page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(second.page.getByText('Wrong password for this archive.')).toBeVisible(SLOW);
  await second.page.getByLabel('Password of the profile').fill(PASSWORD);
  await second.page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect
    .poll(() => rows(second.databasePath, "SELECT name FROM profile WHERE username = 'ann'"), SLOW)
    .toEqual([{ name: 'Ann' }]);
  await exit(second.app);
});

test('Given the active sessions, when this window session is ended, then it is listed first and the profile is signed out', async () => {
  const { app, page } = await launch();
  await createProfile(page, 'ann', PASSWORD);
  await openSettings(page);
  const sessions = page.getByRole('region', { name: 'Active sessions' });
  await expect(sessions.getByText(/Application window/)).toContainText('(this window)');
  await sessions
    .getByRole('button', { name: /End session/ })
    .first()
    .click();
  await expect(page.getByRole('button', { name: 'Continue as guest' })).toBeVisible(SLOW);
  await exit(app);
});
