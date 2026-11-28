import { expect, test, type Page } from '@playwright/test';
import { exit, launch } from './launch.js';

async function guestWindow(): Promise<Awaited<ReturnType<typeof launch>>> {
  const launched = await launch();
  await launched.page.getByRole('button', { name: 'Continue as guest' }).click();
  await launched.page.getByRole('tab', { name: /Untitled Request/ }).waitFor();
  return launched;
}

const documentTabs = (page: Page): ReturnType<Page['getByRole']> =>
  page.getByRole('tablist', { name: 'Open requests' }).getByRole('tab');

test('Given the main window, when it opens, then the header, sidebar, workbench, right rail and footer are there and Ctrl/Cmd+T opens a tab', async () => {
  const { app, page } = await guestWindow();
  for (const name of ['Back', 'Forward', 'Home', 'Workspace switcher', 'Profile menu', 'Settings menu', 'Console']) {
    await expect(page.getByRole('button', { name })).toBeVisible();
  }
  await expect(page.getByRole('searchbox', { name: 'Search' })).toBeVisible();
  await expect(page.getByRole('tablist', { name: 'Element types' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'More element types' })).toBeVisible();
  await expect(page.getByRole('complementary', { name: 'Right rail' })).toBeVisible();
  await expect(documentTabs(page)).toHaveCount(1);
  await page.keyboard.press('ControlOrMeta+t');
  await expect(documentTabs(page)).toHaveCount(2);
  await page.getByRole('button', { name: 'New tab' }).click();
  await expect(documentTabs(page)).toHaveCount(3);
  await exit(app);
});

test("Given a tab with unsaved edits, when it is closed, then Save, Don't save and Cancel are asked unless it is force closed", async () => {
  const { app, page } = await guestWindow();
  await page.getByRole('textbox', { name: 'Request URL' }).fill('https://example.test');
  await expect(page.getByRole('img', { name: 'Unsaved changes' })).toBeVisible();
  await page.keyboard.press('ControlOrMeta+w');
  const question = page.getByRole('dialog', { name: /Save changes to/ });
  await expect(question.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await question.getByRole('button', { name: 'Cancel' }).click();
  await expect(documentTabs(page)).toHaveCount(1);
  await page.keyboard.press('ControlOrMeta+Alt+w');
  await expect(question).toBeHidden();
  await expect(documentTabs(page)).toHaveCount(0);
  await exit(app);
});

test('Given the tab menus, when they are opened, then the overflow menu and the context menu list their commands', async () => {
  const { app, page } = await guestWindow();
  await page.getByRole('button', { name: 'Tab actions' }).click();
  for (const name of [
    'Recently Closed Tabs',
    'Duplicate',
    /^Close Ctrl/,
    /^Force Close Ctrl/,
    'Close All but Selected',
    'Close All',
    'Force Close All',
  ]) {
    await expect(page.getByRole('menuitem', { name, exact: typeof name === 'string' })).toBeVisible();
  }
  await page.keyboard.press('Escape');
  await documentTabs(page).first().click({ button: 'right' });
  for (const name of [
    'Duplicate',
    'Close',
    'Close others',
    'Close to the right',
    'Close all',
    'Copy link',
    'Reveal in sidebar',
  ]) {
    await expect(page.getByRole('menuitem', { name, exact: true })).toBeVisible();
  }
  await exit(app);
});

test('Given tabs, when one is dragged, then the order changes and the tab search lists the open tabs', async () => {
  const { app, page } = await guestWindow();
  await page.keyboard.press('ControlOrMeta+t');
  await page.keyboard.press('ControlOrMeta+t');
  await page.getByRole('textbox', { name: 'Request URL' }).fill('x');
  const before = await documentTabs(page).allTextContents();
  await documentTabs(page).nth(2).locator('xpath=..').dragTo(documentTabs(page).nth(0).locator('xpath=..'));
  expect(await documentTabs(page).allTextContents()).not.toEqual(before);
  await page.keyboard.press('ControlOrMeta+Shift+a');
  await expect(page.getByRole('list', { name: 'Matching tabs' }).getByRole('listitem')).toHaveCount(3);
  await page.keyboard.press('Escape');
  await exit(app);
});

test('Given the window is narrowed, when it is narrow, then the tab row becomes a dropdown', async () => {
  const { app, page } = await guestWindow();
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0]?.setSize(600, 700);
  });
  await expect(page.getByRole('combobox', { name: 'Open tabs' })).toBeVisible();
  await expect(page.getByRole('tablist', { name: 'Open requests' })).toBeHidden();
  await exit(app);
});

test('Given the interface zoom from 50 to 200 percent, when it changes, then every main control stays reachable', async () => {
  const { app, page } = await guestWindow();
  for (const factor of [0.5, 1, 1.5, 2]) {
    await app.evaluate(({ BrowserWindow }, zoom) => {
      BrowserWindow.getAllWindows()[0]?.webContents.setZoomFactor(zoom);
    }, factor);
    for (const name of ['Home', 'Profile menu', 'Settings menu', 'Console', 'New tab']) {
      const button = page.getByRole('button', { name });
      await button.scrollIntoViewIfNeeded();
      await expect(button).toBeVisible();
    }
  }
  await exit(app);
});

test('Given the dividers, when they are moved, then the sizes change and stay while the session lasts', async () => {
  const { app, page } = await guestWindow();
  const sidebar = page.getByRole('slider', { name: 'Resize the sidebar' });
  await sidebar.focus();
  await page.keyboard.press('ArrowRight');
  await expect(sidebar).toHaveAttribute('aria-valuenow', '296');
  await page.getByRole('tab', { name: 'History' }).click();
  await expect(sidebar).toHaveAttribute('aria-valuenow', '296');
  await exit(app);
});

test('Given 50 open tabs, when switching between them, then a switch renders in under 100 ms', async () => {
  const { app, page } = await guestWindow();
  for (let i = 0; i < 49; i += 1) await page.keyboard.press('ControlOrMeta+t');
  await expect(documentTabs(page)).toHaveCount(50);
  const average = await page.evaluate(async () => {
    const tabs = [
      ...document.querySelectorAll<HTMLElement>('[role="tablist"][aria-label="Open requests"] [role="tab"]'),
    ];
    const started = performance.now();
    for (const tab of tabs) {
      tab.click();
      await new Promise(requestAnimationFrame);
    }
    return (performance.now() - started) / tabs.length;
  });
  expect(average).toBeLessThan(100);
  await exit(app);
});
