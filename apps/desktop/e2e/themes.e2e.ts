import { expect, test, type Locator, type Page } from '@playwright/test';
import { expectNoSeriousViolations } from './axe.js';
import { guest } from './collections-helpers.js';
import { exit, killAll } from './launch.js';

test.afterEach(killAll);

const THEMES = [
  ['Light', 'light'],
  ['Light, high contrast', 'light-contrast'],
  ['Dark', 'dark'],
  ['Dark, high contrast', 'dark-contrast'],
] as const;

const currentTheme = (page: Page): Promise<string | undefined> =>
  page.evaluate(() => document.documentElement.dataset['theme']);

async function openThemes(page: Page): Promise<Locator> {
  await page.keyboard.press('ControlOrMeta+,');
  const window = page.getByRole('dialog', { name: 'Settings' });
  await expect(window).toBeVisible();
  await window.getByRole('tab', { name: 'Themes' }).click();
  return window;
}

test('Given the Themes tab, then the sync with the system is on and the light and dark choices are shown, not the fixed theme', async () => {
  const { app, page } = await guest();
  const window = await openThemes(page);
  await expect(window.getByRole('checkbox', { name: 'Sync with system' })).toBeChecked();
  await expect(window.getByRole('combobox', { name: 'Light theme' })).toHaveValue('light');
  await expect(window.getByRole('combobox', { name: 'Dark theme' })).toHaveValue('dark');
  await expect(window.getByRole('combobox', { name: 'Theme', exact: true })).toBeHidden();
  await exit(app);
});

test('Given the sync on, when the system appearance changes, then the window follows it at once and the chosen dark theme is used', async () => {
  const { app, page } = await guest();
  await app.evaluate(({ nativeTheme }) => {
    nativeTheme.themeSource = 'light';
  });
  await expect.poll(() => currentTheme(page)).toBe('light');
  const window = await openThemes(page);
  await window.getByRole('combobox', { name: 'Dark theme' }).selectOption('dark-contrast');
  await app.evaluate(({ nativeTheme }) => {
    nativeTheme.themeSource = 'dark';
  });
  await expect.poll(() => currentTheme(page)).toBe('dark-contrast');
  await app.evaluate(({ nativeTheme }) => {
    nativeTheme.themeSource = 'light';
  });
  await expect.poll(() => currentTheme(page)).toBe('light');
  await exit(app);
});

test('Given the sync off, when a theme is fixed, then it applies at once and stays whatever the system does', async () => {
  const { app, page } = await guest();
  const window = await openThemes(page);
  await window.getByRole('checkbox', { name: 'Sync with system' }).uncheck();
  await expect(window.getByRole('combobox', { name: 'Light theme' })).toBeHidden();
  await window.getByRole('combobox', { name: 'Theme' }).selectOption('dark');
  await expect.poll(() => currentTheme(page)).toBe('dark');
  await app.evaluate(({ nativeTheme }) => {
    nativeTheme.themeSource = 'light';
  });
  await page.waitForTimeout(300);
  expect(await currentTheme(page)).toBe('dark');
  await exit(app);
});

test('Given each of the four themes, when the main window and the settings are shown, then axe finds no serious violation', async () => {
  const { app, page } = await guest();
  const window = await openThemes(page);
  await window.getByRole('checkbox', { name: 'Sync with system' }).uncheck();
  for (const [label, id] of THEMES) {
    await window.getByRole('combobox', { name: 'Theme' }).selectOption(id);
    await expect.poll(() => currentTheme(page)).toBe(id);
    await expectNoSeriousViolations(page, `Settings in ${label}`);
  }
  await window.getByRole('button', { name: 'Close' }).click();
  for (const [label, id] of THEMES) {
    await page.keyboard.press('ControlOrMeta+,');
    await page.getByRole('dialog', { name: 'Settings' }).getByRole('tab', { name: 'Themes' }).click();
    await page.getByRole('combobox', { name: 'Theme' }).selectOption(id);
    await page.getByRole('dialog', { name: 'Settings' }).getByRole('button', { name: 'Close' }).click();
    await expect(page.getByRole('dialog', { name: 'Settings' })).toBeHidden();
    await expectNoSeriousViolations(page, `Main window in ${label}`);
  }
  await exit(app);
});

test('Given the keyboard zoom, when it is pressed, then the window scales from 50 to 200 percent and resets', async () => {
  const { app, page } = await guest();
  const zoom = (): Promise<string> => page.evaluate(() => document.documentElement.style.zoom);
  for (let i = 0; i < 12; i += 1) await page.keyboard.press('ControlOrMeta+=');
  await expect.poll(zoom).toBe('2');
  for (let i = 0; i < 20; i += 1) await page.keyboard.press('ControlOrMeta+-');
  await expect.poll(zoom).toBe('0.5');
  await page.keyboard.press('ControlOrMeta+0');
  await expect.poll(zoom).toBe('1');
  await exit(app);
});

test('Given a workspace with a colour, when it is open and another one is chosen, then the header shows the colour only while it is open', async () => {
  const { app, page } = await guest();
  const border = (): Promise<string> =>
    page.evaluate(() => {
      const header = document.querySelector('header');
      return header === null ? '' : getComputedStyle(header).borderTopColor;
    });
  const overview = page.getByRole('region', { name: 'Workspace details' });
  await expect(overview).toBeVisible();
  await page.getByRole('region', { name: 'Workspace settings' }).getByLabel('Theme colour').fill('#aa0000');
  await page.getByRole('region', { name: 'Workspace settings' }).getByRole('button', { name: 'Save settings' }).click();
  await expect.poll(border).toBe('rgb(170, 0, 0)');
  await page.getByRole('button', { name: 'Workspaces', exact: true }).click();
  await page.getByRole('button', { name: 'Create workspace' }).click();
  const dialog = page.getByRole('dialog', { name: 'Create workspace' });
  await dialog.getByLabel('Name').fill('Plain');
  await dialog.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByRole('heading', { name: 'Plain', level: 2 })).toBeVisible();
  await expect.poll(border).not.toBe('rgb(170, 0, 0)');
  await page.getByRole('button', { name: 'Workspaces', exact: true }).click();
  await page
    .getByRole('region', { name: 'All workspaces' })
    .getByRole('button', { name: /My Workspace/ })
    .click();
  await expect.poll(border).toBe('rgb(170, 0, 0)');
  await exit(app);
});
