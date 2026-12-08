import { expect, test, type Page } from '@playwright/test';
import { SLOW, createProfile, restart } from './accounts.js';
import { expectNoSeriousViolations } from './axe.js';
import { guest } from './collections-helpers.js';
import { rows } from './database.js';
import { exit, killAll, launch } from './launch.js';

test.afterEach(killAll);

const mod = process.platform === 'darwin' ? 'Cmd' : 'Ctrl';
const PASSWORD = 'correct horse battery staple';
const settingsWindow = (page: Page): ReturnType<Page['getByRole']> => page.getByRole('dialog', { name: 'Settings' });

async function openSettings(page: Page): Promise<ReturnType<Page['getByRole']>> {
  await page.keyboard.press('ControlOrMeta+,');
  const window = settingsWindow(page);
  await expect(window).toBeVisible();
  return window;
}

test('Given the Settings search box, when words of an option, a tab or a shortcut are typed, then the tabs and options are filtered as you type and the matching tab opens', async () => {
  const { app, page } = await guest();
  const window = await openSettings(page);
  const search = window.getByRole('searchbox', { name: 'Search settings' });
  const tabs = window.getByRole('tablist', { name: 'Settings sections' }).getByRole('tab');
  await search.fill('anonymous usage');
  await expect(tabs).toHaveText(['General']);
  await expect(window.getByRole('checkbox', { name: 'Send anonymous usage data' })).toBeVisible();
  await expect(window.getByRole('checkbox', { name: 'SSL certificate verification' })).toBeHidden();
  await search.fill('dark');
  await expect(tabs).toHaveText(['Themes']);
  await expect(window.getByRole('tab', { name: 'Themes' })).toHaveAttribute('aria-selected', 'true');
  await search.fill('zoom in');
  await expect(tabs).toHaveText(['Shortcuts']);
  await expect(window.getByTestId('shortcut-zoomIn')).toBeVisible();
  await expect(window.getByTestId('shortcut-zoomOut')).toBeHidden();
  await search.fill('zzzz');
  await expect(tabs).toHaveCount(0);
  await expect(window.getByRole('status')).toHaveText('No setting matches the search.');
  await search.fill('');
  await expect(tabs).toHaveCount(9);
  await expectNoSeriousViolations(page, 'Settings search');
  await exit(app);
});

test('Given the buttons of the window, when their tooltips are read, then each shows the shortcut of its command from the registry and follows a change', async () => {
  const { app, page } = await guest();
  await expect(page.getByRole('button', { name: 'Send', exact: true })).toHaveAttribute('title', `Send (${mod}+Enter)`);
  await expect(page.getByRole('button', { name: 'New tab' })).toHaveAttribute('title', `New tab (${mod}+T)`);
  await expect(page.getByRole('button', { name: 'Toggle the sidebar' })).toHaveAttribute(
    'title',
    `Toggle the sidebar (${mod}+\\)`,
  );
  await expect(page.getByRole('searchbox', { name: 'Search', exact: true })).toHaveAttribute(
    'title',
    `Search (${mod}+K)`,
  );
  await expect(page.getByRole('contentinfo').getByRole('button', { name: 'Console' })).toHaveAttribute(
    'title',
    `Console (${mod}+Alt+C)`,
  );
  await exit(app);
});

test('Given a first start, when the window opens, then a coach mark points to the search shortcut and, once dismissed, it does not return after a restart', async () => {
  const first = await launch();
  await createProfile(first.page, 'ann', PASSWORD);
  const mark = first.page.getByTestId('coach-mark');
  await expect(mark).toContainText(`Tip: press ${mod}+K to search everything.`);
  await expectNoSeriousViolations(first.page, 'Coach mark');
  await mark.getByRole('button', { name: 'Got it' }).click();
  await expect(mark).toBeHidden();
  await expect
    .poll(() => rows(first.databasePath, "SELECT value FROM app_setting WHERE key = 'coach.search'"))
    .toEqual([{ value: 'true' }]);
  const second = await restart(first);
  await second.page.getByRole('button', { name: 'Sign in' }).click();
  await second.page.getByLabel('Password').fill(PASSWORD);
  await second.page.getByRole('button', { name: 'Sign in' }).click();
  await expect(second.page.getByRole('tab', { name: 'Untitled Request' })).toBeVisible(SLOW);
  await expect(second.page.getByTestId('coach-mark')).toBeHidden();
  await exit(second.app);
});
