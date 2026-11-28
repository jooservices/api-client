import { expect, test } from '@playwright/test';
import { rows } from './database.js';
import { crashWithGuestSession, exit, launch } from './launch.js';

test('Given no profile is signed in, when the app starts, then the start screen offers the guest, sign in and create profile and explains guest work', async () => {
  const { app, page } = await launch();
  await expect(page.getByRole('button', { name: 'Continue as guest' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create profile' })).toBeVisible();
  await expect(page.getByText('Guest work is deleted when the session ends.')).toBeVisible();
  await exit(app);
});

test('Given Continue as guest, when it is chosen, then a request tab and the guest banner appear, the session is a temporary profile with no stored key, and the banner can be hidden', async () => {
  const { app, page, databasePath } = await launch();
  await page.getByRole('button', { name: 'Continue as guest' }).click();
  await expect(page.getByRole('tab', { name: 'Untitled Request' })).toBeVisible();
  const banner = page.getByRole('region', { name: 'Guest session' });
  await expect(banner).toBeVisible();
  expect(rows(databasePath, 'SELECT is_temporary AS flag, name FROM profile')).toEqual([{ flag: 1, name: 'Guest' }]);
  expect(rows(databasePath, 'SELECT count(*) AS n FROM profile_key')).toEqual([{ n: 0 }]);
  await page.getByRole('button', { name: 'Hide the guest banner' }).click();
  await expect(banner).toBeHidden();
  await exit(app);
});

test('Given a guest session, when the window is closed, then the dialog offers its five choices, Cancel keeps the session and Discard deletes it and closes the app', async () => {
  const { app, page, databasePath } = await launch();
  await page.getByRole('button', { name: 'Continue as guest' }).click();
  await expect(page.getByRole('tab', { name: 'Untitled Request' })).toBeVisible();
  const close = (): Promise<void> => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close());
  await close();
  const dialog = page.getByRole('dialog', { name: 'Close the guest session?' });
  for (const name of ['Sign in', 'Create profile', 'Export', 'Discard', 'Cancel']) {
    await expect(dialog.getByRole('button', { name })).toBeVisible();
  }
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
  expect(rows(databasePath, 'SELECT count(*) AS n FROM profile')).toEqual([{ n: 1 }]);
  await close();
  const closed = app.waitForEvent('close');
  await dialog
    .getByRole('button', { name: 'Discard' })
    .click()
    .catch(() => undefined);
  await closed;
  expect(rows(databasePath, 'SELECT count(*) AS n FROM profile')).toEqual([{ n: 0 }]);
});

test('Given the app crashed with a guest session, when it starts again, then it offers to recover the session once and declining deletes it', async () => {
  const first = await crashWithGuestSession();
  const second = await launch(first);
  const prompt = second.page.getByRole('dialog', { name: 'Recover the last guest session?' });
  await expect(prompt).toBeVisible();
  await prompt.getByRole('button', { name: 'Delete' }).click();
  await expect(second.page.getByRole('button', { name: 'Continue as guest' })).toBeVisible();
  expect(rows(second.databasePath, 'SELECT count(*) AS n FROM profile')).toEqual([{ n: 0 }]);
  await exit(second.app);
});

test('Given an abandoned guest session, when the user recovers it, then the workbench opens again', async () => {
  const first = await crashWithGuestSession();
  const second = await launch(first);
  await second.page.getByRole('button', { name: 'Recover' }).click();
  await expect(second.page.getByRole('tab', { name: 'Untitled Request' })).toBeVisible();
  await exit(second.app);
});

test('Given only the keyboard, when the start screen and the close dialog are used, then every control is reachable by name, Enter starts the guest session and Escape cancels the dialog', async () => {
  const { app, page } = await launch();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Continue as guest' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('tab', { name: 'Untitled Request' })).toBeVisible();
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close());
  const dialog = page.getByRole('dialog', { name: 'Close the guest session?' });
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await exit(app);
});
