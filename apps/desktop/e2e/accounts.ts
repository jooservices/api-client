import { expect, type Page } from '@playwright/test';
import { exit, launch, type Launched } from './launch.js';

/** Key derivation takes a moment in the packaged app, so waits for it are generous. */
export const SLOW = { timeout: 90_000 };

export async function openForm(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Create profile' }).click();
  await expect(page.getByRole('heading', { name: 'Create profile' })).toBeVisible();
}

async function fillForm(page: Page, username: string, password: string, displayName = 'Ann'): Promise<void> {
  await page.getByLabel('Display name').fill(displayName);
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByLabel('Confirm password').fill(password);
}

/** Creates a profile through the form and returns the recovery key that was shown. */
export async function createProfile(
  page: Page,
  username: string,
  password: string,
  displayName?: string,
  staySignedIn = false,
): Promise<string> {
  await openForm(page);
  await fillForm(page, username, password, displayName);
  if (staySignedIn) await page.getByLabel('Stay signed in on this computer').check();
  await page.getByRole('button', { name: 'Create profile' }).click();
  const key = (await page.getByTestId('recovery-key').textContent({ timeout: SLOW.timeout })) ?? '';
  await page.getByLabel('I saved my recovery key').check();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('tab', { name: 'Untitled Request' })).toBeVisible();
  return key;
}

/** Ends the app and starts it again on the same database and user data. */
export async function restart(first: Launched): Promise<Launched> {
  await exit(first.app);
  return launch(first);
}
