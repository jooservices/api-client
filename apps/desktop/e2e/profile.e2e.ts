import { existsSync, readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { rows } from './database.js';
import { exit, launch, type Launched } from './launch.js';

const SLOW = { timeout: 90_000 };

async function openForm(page: Page): Promise<void> {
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
async function createProfile(page: Page, username: string, password: string, displayName?: string): Promise<string> {
  await openForm(page);
  await fillForm(page, username, password, displayName);
  await page.getByRole('button', { name: 'Create profile' }).click();
  const key = (await page.getByTestId('recovery-key').textContent({ timeout: SLOW.timeout })) ?? '';
  await page.getByLabel('I saved my recovery key').check();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('tab', { name: 'Untitled Request' })).toBeVisible();
  return key;
}

async function restart(first: Launched): Promise<Launched> {
  await exit(first.app);
  return launch(first);
}

test('Given the start screen, when Create profile is chosen, then the form has display name, username, password, confirmation, an optional avatar and the stay signed in option', async () => {
  const { app, page } = await launch();
  await openForm(page);
  for (const label of ['Display name', 'Username', 'Confirm password', 'Avatar (optional)']) {
    await expect(page.getByLabel(label)).toBeVisible();
  }
  await expect(page.getByLabel('Password', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Stay signed in on this computer')).toBeVisible();
  await exit(app);
});

test('Given the form, when a password is short, the strength changes while typing and a very long password is typed, then the reasons show and 128 or more characters are accepted', async () => {
  const { app, page } = await launch();
  await openForm(page);
  await page.getByLabel('Username').fill('ab');
  await expect(page.getByText('Use 3 to 32 letters, digits, dots, dashes or underscores.')).toBeVisible();
  const password = page.getByLabel('Password', { exact: true });
  await password.fill('abc');
  await expect(page.getByText('Use at least 8 characters.')).toBeVisible();
  await expect(page.getByText('Weak')).toBeHidden();
  await password.fill('abcdefgh');
  await expect(page.getByText('Weak')).toBeVisible();
  await password.fill('Abcdefg1hijk!mnopqr');
  await expect(page.getByText('Strong')).toBeVisible();
  await password.fill('p'.repeat(40) + 'Q1!'.repeat(30));
  await expect(page.getByText('Use at least 8 characters.')).toBeHidden();
  await page.getByLabel('Confirm password').fill('different');
  await expect(page.getByText('Passwords do not match.')).toBeVisible();
  await exit(app);
});

test('Given a valid form, when submitted, then the profile is signed in, the recovery key is shown once and no plaintext key or password is on disk', async () => {
  const first = await launch();
  const password = 'correct horse battery staple';
  const key = await createProfile(first.page, 'ann', password);
  expect(key).toMatch(/^([A-Z2-7]{4}-){7}[A-Z2-7]{4}$/);
  await expect(first.page.getByRole('region', { name: 'Guest session' })).toBeHidden();
  await expect(first.page.getByRole('contentinfo')).toContainText('Ann');
  const stored = rows(
    first.databasePath,
    'SELECT p.username AS username, p.password_hash AS hash, p.is_default AS isDefault, p.stay_signed_in AS stay FROM profile p',
  ) as { username: string; hash: string; isDefault: number; stay: number }[];
  expect(stored).toHaveLength(1);
  expect(stored[0]?.username).toBe('ann');
  expect(stored[0]?.isDefault).toBe(1);
  expect(stored[0]?.hash).not.toContain(password);
  expect(rows(first.databasePath, 'SELECT kind FROM profile_key ORDER BY kind')).toEqual([
    { kind: 'password' },
    { kind: 'recovery' },
  ]);
  await exit(first.app);
  for (const file of [first.databasePath, `${first.databasePath}-wal`]) {
    if (!existsSync(file)) continue;
    const bytes = readFileSync(file);
    expect(bytes.includes(password)).toBe(false);
    expect(bytes.includes(key)).toBe(false);
  }
});

test('Given the first profile, when the app starts again, then the start screen lists it with its name and selects it by default, and the same username in another case is refused', async () => {
  const first = await launch();
  await createProfile(first.page, 'ann', 'correct horse battery staple');
  const second = await restart(first);
  const list = second.page.getByRole('radiogroup', { name: 'Profiles' });
  await expect(list).toContainText('Ann');
  await expect(list.getByRole('radio', { name: /Ann/ })).toBeChecked();
  await openForm(second.page);
  await second.page.getByLabel('Username').fill('ANN');
  await expect(second.page.getByText('This username is already used.')).toBeVisible();
  await expect(second.page.getByRole('button', { name: 'Create profile' })).toBeDisabled();
  await exit(second.app);
});
