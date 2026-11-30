import { expect, test, type Page } from '@playwright/test';
import { guest } from './collections-helpers.js';
import { exit, killAll } from './launch.js';

test.afterEach(killAll);

const mac = process.platform === 'darwin';
const requestTabs = (page: Page): ReturnType<Page['getByRole']> => page.getByRole('tab', { name: /Untitled Request/ });
const settingsWindow = (page: Page): ReturnType<Page['getByRole']> => page.getByRole('dialog', { name: 'Settings' });

async function openShortcuts(page: Page): Promise<ReturnType<Page['getByRole']>> {
  await page.keyboard.press('ControlOrMeta+,');
  const window = settingsWindow(page);
  await expect(window).toBeVisible();
  await window.getByRole('tab', { name: 'Shortcuts' }).click();
  return window;
}

async function startEditing(window: ReturnType<Page['getByRole']>, label: string): Promise<void> {
  await window.getByRole('button', { name: `Edit the shortcut of ${label}`, exact: true }).click();
  await expect(window.getByRole('textbox', { name: `New shortcut for ${label}`, exact: true })).toBeFocused();
}

test('Given Settings > Shortcuts, then every command is listed with its shortcut and the list is searchable', async () => {
  const { app, page } = await guest();
  const window = await openShortcuts(page);
  const rows = window.getByRole('row');
  await expect(rows).toHaveCount(22);
  await expect(window.getByTestId('shortcut-sendRequest')).toContainText(mac ? 'Cmd+Enter' : 'Ctrl+Enter');
  await expect(window.getByTestId('shortcut-openPalette')).toContainText(mac ? 'Cmd+Shift+P' : 'Ctrl+Shift+P');
  await window.getByRole('searchbox', { name: 'Search shortcuts' }).fill('console');
  await expect(rows).toHaveCount(2);
  await expect(window.getByTestId('shortcut-toggleConsole')).toBeVisible();
  await window.getByRole('searchbox', { name: 'Search shortcuts' }).fill(mac ? 'Cmd+Shift+A' : 'Ctrl+Shift+A');
  await expect(window.getByTestId('shortcut-searchTabs')).toBeVisible();
  await exit(app);
});

test('Given the defaults, then the shortcuts of the requirement work with the modifier of the system', async () => {
  const { app, page } = await guest();
  await expect(requestTabs(page)).toHaveCount(1);
  await page.keyboard.press('ControlOrMeta+T');
  await expect(requestTabs(page)).toHaveCount(2);
  await page.keyboard.press('Control+Tab');
  await page.keyboard.press('Control+Shift+Tab');
  await page.keyboard.press('ControlOrMeta+W');
  await expect(requestTabs(page)).toHaveCount(1);
  await page.keyboard.press('ControlOrMeta+Shift+T');
  await expect(requestTabs(page)).toHaveCount(2);
  await page.keyboard.press('ControlOrMeta+Alt+W');
  await expect(requestTabs(page)).toHaveCount(1);
  await page.keyboard.press('ControlOrMeta+Shift+P');
  await expect(page.getByRole('dialog', { name: 'Command palette' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('ControlOrMeta+Shift+A');
  await expect(page.getByRole('searchbox', { name: 'Search open tabs' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('ControlOrMeta+\\');
  await expect(page.getByRole('tablist', { name: 'Element types' })).toBeHidden();
  await page.keyboard.press('ControlOrMeta+\\');
  await expect(page.getByRole('tablist', { name: 'Element types' })).toBeVisible();
  await exit(app);
});

test('Given a new combination, then it is accepted, works at once and the old one stops working', async () => {
  const { app, page } = await guest();
  const window = await openShortcuts(page);
  await startEditing(window, 'New tab');
  await page.keyboard.press('ControlOrMeta+Alt+Y');
  await expect(window.getByTestId('shortcut-newTab')).toContainText(mac ? 'Cmd+Alt+Y' : 'Ctrl+Alt+Y');
  await window.getByRole('button', { name: 'Close', exact: true }).click();
  await page.keyboard.press('ControlOrMeta+T');
  await expect(requestTabs(page)).toHaveCount(1);
  await page.keyboard.press('ControlOrMeta+Alt+Y');
  await expect(requestTabs(page)).toHaveCount(2);
  await exit(app);
});

test('Given a combination without a modifier, a system one or one that is in use, then it is refused with the reason', async () => {
  const { app, page } = await guest();
  const window = await openShortcuts(page);
  await startEditing(window, 'Search');
  await page.keyboard.press('K');
  await expect(window.getByRole('alert')).toHaveText(
    mac ? 'Use at least one of Control, Option, Shift or Command.' : 'Use at least one of Ctrl, Alt or Shift.',
  );
  await page.keyboard.press(mac ? 'Meta+Q' : 'Alt+F4');
  await expect(window.getByRole('alert')).toHaveText('This combination is reserved by the operating system.');
  await page.keyboard.press('ControlOrMeta+S');
  await expect(window.getByRole('alert')).toHaveText('Already used by Save.');
  await page.keyboard.press('Escape');
  await expect(window.getByRole('textbox', { name: 'New shortcut for Search' })).toBeHidden();
  await expect(settingsWindow(page)).toBeVisible();
  await expect(window.getByTestId('shortcut-search')).toContainText(mac ? 'Cmd+K' : 'Ctrl+K');
  await exit(app);
});

test('Given Restore Defaults and the global toggle, then they work', async () => {
  const { app, page } = await guest();
  const window = await openShortcuts(page);
  await startEditing(window, 'New tab');
  await page.keyboard.press('ControlOrMeta+Alt+Y');
  await expect(window.getByTestId('shortcut-newTab')).toContainText('Alt+Y');
  await window.getByRole('button', { name: 'Restore Defaults' }).click();
  await expect(window.getByTestId('shortcut-newTab')).toContainText(mac ? 'Cmd+T' : 'Ctrl+T');
  await window.getByRole('checkbox', { name: 'Keyboard shortcuts are on' }).uncheck();
  await window.getByRole('button', { name: 'Close', exact: true }).click();
  await page.keyboard.press('ControlOrMeta+T');
  await expect(requestTabs(page)).toHaveCount(1);
  await exit(app);
});
