import { expect, test, type Page } from '@playwright/test';
import { SLOW, createProfile, restart } from './accounts.js';
import { rows } from './database.js';
import { exit, keychainAvailable, launch, fieldText } from './launch.js';

const PASSWORD = 'correct horse battery staple';

async function menu(page: Page, item: string | RegExp): Promise<void> {
  await page.getByRole('button', { name: 'Profile menu' }).click();
  await page.getByRole('menuitem', { name: item }).click();
}

async function enterPassword(page: Page, password: string): Promise<void> {
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

/** A profile created and signed out, ready to sign in on the start screen. */
async function signedOutProfile(): Promise<{ launched: Awaited<ReturnType<typeof launch>>; recoveryKey: string }> {
  const launched = await launch();
  const recoveryKey = await createProfile(launched.page, 'ann', PASSWORD);
  await menu(launched.page, 'Sign out');
  await expect(launched.page.getByRole('button', { name: 'Continue as guest' })).toBeVisible();
  return { launched, recoveryKey };
}

test('Given a profile with open tabs, when it signs out and signs in with the right password, then the main window opens with the same tabs', async () => {
  const { launched } = await signedOutProfile();
  const { page, app } = launched;
  await page.getByRole('button', { name: 'Sign in' }).click();
  await enterPassword(page, PASSWORD);
  await expect(page.getByRole('tab', { name: 'Untitled Request' })).toBeVisible(SLOW);
  await page.getByRole('button', { name: 'New tab' }).click();
  await expect(page.getByRole('tab', { name: /Untitled Request/ })).toHaveCount(2);
  await menu(page, 'Sign out');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await enterPassword(page, PASSWORD);
  await expect(page.getByRole('tab', { name: /Untitled Request/ })).toHaveCount(2, SLOW);
  await expect(page.getByRole('contentinfo')).toContainText('Ann');
  await exit(app);
});

test('Given five wrong passwords in a row, when the next attempts are made, then each is delayed for longer and the delay is shown', async () => {
  const { launched } = await signedOutProfile();
  const { page, app } = launched;
  await page.getByRole('button', { name: 'Sign in' }).click();
  for (let attempt = 1; attempt <= 5; attempt++) {
    await enterPassword(page, `wrong password ${String(attempt)}`);
    await expect(page.getByText(/Wrong password\./)).toBeVisible(SLOW);
  }
  await expect(page.getByText('Too many wrong passwords. Try again in 2 seconds.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeDisabled();
  await page.getByLabel('Password').fill('wrong password 6');
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeEnabled({ timeout: 10_000 });
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText(/Try again in [34] seconds\./)).toBeVisible(SLOW);
  await exit(app);
});

test('Given the recovery key, when it is used with a new password, then the password is reset and the profile opens', async () => {
  const { launched, recoveryKey } = await signedOutProfile();
  const { page, app } = launched;
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('button', { name: 'Use recovery key' }).click();
  await page.getByRole('textbox', { name: 'Recovery key' }).fill('AAAA-BBBB-CCCC');
  await page.getByLabel('New password', { exact: true }).fill('a brand new password');
  await page.getByLabel('Confirm new password').fill('a brand new password');
  await page.getByRole('button', { name: 'Reset password' }).click();
  await expect(page.getByText('That recovery key does not fit this profile.')).toBeVisible(SLOW);
  await page.getByRole('textbox', { name: 'Recovery key' }).fill(recoveryKey);
  await page.getByRole('button', { name: 'Reset password' }).click();
  await expect(page.getByRole('tab', { name: 'Untitled Request' })).toBeVisible(SLOW);
  await menu(page, 'Sign out');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await enterPassword(page, PASSWORD);
  await expect(page.getByText('Wrong password.')).toBeVisible(SLOW);
  await enterPassword(page, 'a brand new password');
  await expect(page.getByRole('tab', { name: 'Untitled Request' })).toBeVisible(SLOW);
  await exit(app);
});

test('Given a tab with unsaved edits, when Sign out is chosen, then Cancel keeps the session, Save keeps the edit for the next sign-in and Switch profile asks the same way', async () => {
  const launched = await launch();
  const { page, app } = launched;
  await createProfile(page, 'ann', PASSWORD);
  await page.getByLabel('Request URL').fill('https://example.org/draft');
  await menu(page, 'Sign out');
  const question = page.getByRole('dialog', { name: 'Sign out with unsaved changes?' });
  await question.getByRole('button', { name: 'Cancel' }).click();
  await expect(question).toBeHidden();
  await expect.poll(() => fieldText(page.getByLabel('Request URL'))).toBe('https://example.org/draft');
  await menu(page, 'Switch profile');
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Continue as guest' })).toBeVisible();
  await page.getByRole('button', { name: 'Sign in' }).click();
  await enterPassword(page, PASSWORD);
  await expect.poll(() => fieldText(page.getByLabel('Request URL')), SLOW).toBe('https://example.org/draft');
  await exit(app);
});

test('Given Stay signed in, when the application starts again, then the profile opens directly from the OS keychain and turning it off removes the entry', async () => {
  const first = await launch();
  const available = await keychainAvailable(first.app);
  test.skip(!available && process.env['E2E_REQUIRE_KEYCHAIN'] !== '1', 'This machine has no OS keychain.');
  expect(available).toBe(true);
  await createProfile(first.page, 'ann', PASSWORD, undefined, true);
  expect(rows(first.databasePath, "SELECT count(*) AS n FROM profile_key WHERE kind = 'device'")).toEqual([{ n: 1 }]);
  const second = await restart(first);
  await expect(second.page.getByRole('tab', { name: 'Untitled Request' })).toBeVisible(SLOW);
  await expect(second.page.getByRole('contentinfo')).toContainText('Ann');
  await menu(second.page, 'Stay signed in: on');
  await expect(second.page.getByRole('button', { name: 'Profile menu' })).toBeVisible();
  await expect
    .poll(() => rows(second.databasePath, "SELECT count(*) AS n FROM profile_key WHERE kind = 'device'"))
    .toEqual([{ n: 0 }]);
  const third = await restart(second);
  await expect(third.page.getByRole('button', { name: 'Continue as guest' })).toBeVisible();
  await exit(third.app);
});

test('Given the automatic lock after one minute, when the window is idle that long, then the profile locks and only the password opens it; it is off by default', async () => {
  test.setTimeout(240_000);
  const launched = await launch();
  const { page, app } = launched;
  await createProfile(page, 'ann', PASSWORD);
  await page.getByRole('button', { name: 'Profile menu' }).click();
  await expect(page.getByRole('menuitem', { name: 'Automatic lock: ✓ Off' })).toBeVisible();
  await page.getByRole('menuitem', { name: 'Automatic lock: 1 minute' }).click();
  const locked = page.getByRole('dialog', { name: 'Locked' });
  await expect(locked).toBeVisible({ timeout: 100_000 });
  await locked.getByLabel('Password').fill('not the password');
  await locked.getByRole('button', { name: 'Unlock' }).click();
  await expect(locked.getByText('Wrong password.')).toBeVisible(SLOW);
  await locked.getByLabel('Password').fill(PASSWORD);
  await locked.getByRole('button', { name: 'Unlock' }).click();
  await expect(locked).toBeHidden(SLOW);
  await expect(page.getByRole('tab', { name: 'Untitled Request' })).toBeVisible();
  await exit(app);
});
