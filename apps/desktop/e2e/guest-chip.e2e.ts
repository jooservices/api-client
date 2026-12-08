import { expect, test } from '@playwright/test';
import { guest, newCollection } from './collections-helpers.js';
import { discardAndQuit, exit, killAll } from './launch.js';

test.afterEach(killAll);

test('Given a guest session, when work is done, then the header chip shows the count, follows it and its menu offers Create profile, Sign in and Export', async () => {
  const { app, page } = await guest();
  await expect(page.getByRole('button', { name: 'Guest · 0 unsaved items' })).toBeVisible();
  await newCollection(page, 'Orders');
  await expect(page.getByRole('button', { name: 'Guest · 1 unsaved item' })).toBeVisible({ timeout: 10_000 });
  await page.getByRole('button', { name: 'Guest · 1 unsaved item' }).click();
  const menu = page.getByRole('menu', { name: 'Guest · 1 unsaved item' });
  await expect(menu.getByRole('menuitem')).toHaveText(['Create profile', 'Sign in', 'Export']);
  await expect(menu.getByRole('menuitem', { name: 'Export' })).toBeDisabled();
  await exit(app);
});

test('Given the chip menu, when it is used from the keyboard, then it opens on Enter, the first item has the focus and Escape closes it', async () => {
  const { app, page } = await guest();
  const chip = page.getByRole('button', { name: /^Guest · \d+ unsaved items?$/ });
  await chip.focus();
  await page.keyboard.press('Enter');
  const menu = page.getByRole('menu', { name: /^Guest · / });
  await expect(menu.getByRole('menuitem', { name: 'Create profile' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await exit(app);
});

test('Given a guest session, when the window is closed, then the dialog of the guest rules still offers its five choices', async () => {
  const { app, page } = await guest();
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close());
  const dialog = page.getByRole('dialog', { name: 'Close the guest session?' });
  for (const name of ['Sign in', 'Create profile', 'Export', 'Discard', 'Cancel']) {
    await expect(dialog.getByRole('button', { name })).toBeVisible();
  }
  await discardAndQuit(app, page);
});

test('Given the footer, when it is shown, then it has Console, Cookies and a Tools menu with Globals, Trash and Settings, and the items of epics not delivered are hidden', async () => {
  const { app, page } = await guest();
  const footer = page.getByRole('contentinfo');
  await expect(footer.getByRole('button', { name: 'Console' })).toBeVisible();
  await expect(footer.getByRole('button', { name: 'Cookies' })).toBeVisible();
  for (const hidden of ['Runner', 'Vault']) {
    await expect(footer.getByRole('button', { name: hidden })).toHaveCount(0);
  }
  await footer.getByRole('button', { name: 'Tools' }).click();
  const menu = page.getByRole('menu', { name: 'Tools' });
  await expect(menu.getByRole('menuitem')).toHaveText(['Globals', 'Find and replace', 'Trash', 'Settings']);
  for (const hidden of ['Capture traffic', 'Terminal', 'Troubleshooting']) {
    await expect(menu.getByRole('menuitem', { name: hidden })).toHaveCount(0);
  }
  await menu.getByRole('menuitem', { name: 'Trash' }).click();
  await expect(page.getByRole('region', { name: 'Trash' })).toBeVisible();
  await exit(app);
});

test('Given the command palette, when it is opened with the keyboard, then every footer item is reachable from it', async () => {
  const { app, page } = await guest();
  await page.keyboard.press('ControlOrMeta+Shift+P');
  const palette = page.getByRole('dialog', { name: 'Command palette' });
  for (const title of ['Toggle console', 'Globals', 'Find and replace', 'Trash', 'Settings']) {
    await expect(palette.getByRole('option', { name: new RegExp(`^${title}`) })).toBeVisible();
  }
  await palette.getByRole('textbox', { name: 'Search commands' }).fill('trash');
  await page.keyboard.press('Enter');
  await expect(palette).toBeHidden();
  await expect(page.getByRole('region', { name: 'Trash' })).toBeVisible();
  await page.keyboard.press('ControlOrMeta+Shift+P');
  await page.getByRole('option', { name: /^Toggle console/ }).click();
  await expect(page.getByRole('region', { name: 'Console' })).toBeVisible();
  await exit(app);
});
