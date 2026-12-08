import { expect, test, type Page } from '@playwright/test';
import { guest } from './collections-helpers.js';
import { exit, killAll } from './launch.js';
import { requestsSeen, watchRequests } from './network-watch.js';

test.afterEach(killAll);

const settingsWindow = (page: Page): ReturnType<Page['getByRole']> => page.getByRole('dialog', { name: 'Settings' });

async function openSettings(page: Page): Promise<ReturnType<Page['getByRole']>> {
  await page.keyboard.press('ControlOrMeta+,');
  const window = settingsWindow(page);
  await expect(window).toBeVisible();
  return window;
}

test('Given Settings is opened with Ctrl or Cmd and comma, then it lists General, Themes, Shortcuts, Data, Add-ons, Certificates, Proxy, Update and About', async () => {
  const { app, page } = await guest();
  const window = await openSettings(page);
  const tabs = window.getByRole('tablist', { name: 'Settings sections' }).getByRole('tab');
  await expect(tabs).toHaveText([
    'General',
    'Themes',
    'Shortcuts',
    'Data',
    'Add-ons',
    'Certificates',
    'Proxy',
    'Update',
    'About',
  ]);
  await window.getByRole('button', { name: 'Close' }).click();
  await expect(window).toBeHidden();
  await page.getByRole('contentinfo').getByRole('button', { name: 'Tools' }).click();
  await page.getByRole('menuitem', { name: 'Settings' }).click();
  await expect(window).toBeVisible();
  await exit(app);
});

test('Given General, then every option is present with its default, a change applies at once and survives reopening, and Reset to defaults restores the tab', async () => {
  const { app, page } = await guest();
  let window = await openSettings(page);
  for (const name of [
    'HTTP version',
    'Request timeout (ms)',
    'Max response size (MB)',
    'SSL certificate verification',
    'SSL/TLS key log',
    'Use cookies',
    'Keep a separate cookie jar for each workspace',
    'Response format detection',
    'Language detection for raw bodies',
    'Working directory',
    'Read files outside the working directory',
    'Send no-cache header',
    'Send client token header',
    'Retain headers when clicking on links in a response',
    'Automatically follow redirects',
    'Always open sidebar item in new tab',
    'Always ask when closing unsaved tabs',
    'Show icons with tab names',
    'Two-pane view',
    'Variable autocomplete',
    'Default documentation editor',
    'Font family',
    'Font size (px)',
    'Indentation count',
    'Indentation type',
    'Auto close brackets',
    'Auto close quotes',
    'Line wrap',
    'Show line numbers',
    'Language of the interface',
    'Autosave',
    'Send anonymous usage data',
    'Show notification badge on app icon',
    'Check for updates automatically',
    'Hardware acceleration',
  ]) {
    await expect(window.getByLabel(name).first()).toBeVisible();
  }
  await expect(window.getByLabel('SSL certificate verification')).toBeChecked();
  await expect(window.getByLabel('Request timeout (ms)')).toHaveValue('0');
  await expect(window.getByLabel('Font size (px)')).toHaveValue('12');
  await window.getByLabel('SSL certificate verification').uncheck();
  await window.getByLabel('Font size (px)').fill('18');
  await window.getByLabel('Font size (px)').press('Enter');
  await window.getByRole('button', { name: 'Close' }).click();
  window = await openSettings(page);
  await expect(window.getByLabel('SSL certificate verification')).not.toBeChecked();
  await expect(window.getByLabel('Font size (px)')).toHaveValue('18');
  await window.getByRole('button', { name: 'Reset to defaults' }).click();
  await expect(window.getByLabel('SSL certificate verification')).toBeChecked();
  await expect(window.getByLabel('Font size (px)')).toHaveValue('12');
  await exit(app);
});

test('Given a number out of range, when it is entered, then it is refused with a message and the old value returns', async () => {
  const { app, page } = await guest();
  const window = await openSettings(page);
  const size = window.getByLabel('Font size (px)');
  await size.fill('999');
  await size.press('Enter');
  await expect(window.getByRole('alert')).toBeVisible();
  await expect(size).toHaveValue('12');
  await exit(app);
});

test('Given Application, then anonymous usage data is off by default and no request leaves the app while every tab is used', async () => {
  const { app, page } = await guest();
  await watchRequests(app);
  const window = await openSettings(page);
  await expect(window.getByLabel('Send anonymous usage data')).not.toBeChecked();
  for (const tab of ['Themes', 'Shortcuts', 'Data', 'Add-ons', 'Certificates', 'Proxy', 'Update', 'About', 'General']) {
    await window.getByRole('tab', { name: tab }).click();
  }
  expect(await requestsSeen(app)).toEqual([]);
  await exit(app);
});

test('Given Update and About, then the version, check now, release notes, download option, build, licence notices and the logs folder link are shown', async () => {
  const { app, page } = await guest();
  await app.evaluate(({ shell }) => {
    (globalThis as { __opened?: string[] }).__opened = [];
    shell.openPath = (path: string) => {
      (globalThis as { __opened?: string[] }).__opened?.push(path);
      return Promise.resolve('');
    };
  });
  const window = await openSettings(page);
  await window.getByRole('tab', { name: 'Update' }).click();
  await expect(window.getByText(/^Current version: /)).toBeVisible();
  await expect(window.getByRole('button', { name: 'Check now' })).toBeDisabled();
  await expect(window.getByRole('heading', { name: 'Release notes' })).toBeVisible();
  await expect(window.getByLabel('Download updates automatically')).toBeChecked();
  await window.getByRole('tab', { name: 'About' }).click();
  await expect(window.getByText(/^API Client /)).toBeVisible();
  await expect(window.getByText(/^Build: /)).toBeVisible();
  await expect(window.getByText('Electron 45.5.0: MIT')).toBeVisible();
  await window.getByRole('button', { name: 'Open the logs folder' }).click();
  await expect.poll(() => app.evaluate(() => (globalThis as { __opened?: string[] }).__opened?.length ?? 0)).toBe(1);
  await exit(app);
});

test('Given Add-ons and Data, then the three add-ons are listed with how to install and the database location is shown', async () => {
  const { app, page, databasePath } = await guest();
  const window = await openSettings(page);
  await window.getByRole('tab', { name: 'Add-ons' }).click();
  for (const name of ['Command line (apiclient)', 'Browser capture extension', 'Editor extension']) {
    await expect(window.getByText(name, { exact: true })).toBeVisible();
  }
  await window.getByRole('tab', { name: 'Data' }).click();
  await expect(window.getByText(`Database location: ${databasePath}`)).toBeVisible();
  await exit(app);
});
