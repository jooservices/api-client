import { expect, test, type Locator, type Page } from '@playwright/test';
import { expectNoSeriousViolations } from './axe.js';
import { echoServer } from './echo-server.js';
import { exit, killAll, launch } from './launch.js';

test.afterEach(killAll);

async function tabUntilFocused(page: Page, target: Locator, maxTabs = 60): Promise<void> {
  for (let i = 0; i < maxTabs; i += 1) {
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
    await page.keyboard.press('Tab');
  }
  await expect(target).toBeFocused();
}

test('Given the screens of P01, when axe runs in e2e, then there are no serious or critical violations', async () => {
  const server = await echoServer();
  const { app, page } = await launch();
  try {
    await expectNoSeriousViolations(page, 'Start screen');

    await page.getByRole('button', { name: 'Continue as guest' }).click();
    await expect(page.getByRole('tab', { name: /Untitled Request/ })).toBeVisible();
    await expectNoSeriousViolations(page, 'Main window');

    await page.getByRole('button', { name: 'New', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'New' })).toBeVisible();
    await expectNoSeriousViolations(page, 'New dialog');
    await page.keyboard.press('Escape');

    await page.getByRole('textbox', { name: 'Request URL' }).fill(`${server.base}/get?foo=bar`);
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByText('200 OK', { exact: true })).toBeVisible();
    await expectNoSeriousViolations(page, 'Response pane');

    await page.getByRole('tab', { name: 'History' }).click();
    await expect(page.getByRole('region', { name: 'History' })).toBeVisible();
    await expectNoSeriousViolations(page, 'History panel');

    await page.getByRole('button', { name: 'Console' }).click();
    await expect(page.getByRole('region', { name: 'Console' })).toBeVisible();
    await expectNoSeriousViolations(page, 'Console drawer');

    await page.keyboard.press('ControlOrMeta+Shift+P');
    await expect(page.getByRole('dialog', { name: 'Command palette' })).toBeVisible();
    await expectNoSeriousViolations(page, 'Command palette');
    await page.keyboard.press('Escape');

    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close());
    await expect(page.getByRole('dialog', { name: 'Close the guest session?' })).toBeVisible();
    await expectNoSeriousViolations(page, 'Close guest dialog');

    await exit(app);
  } finally {
    server.close();
  }
});

test('Given only the keyboard, when walking through the P01 guest flow, then every step is operable', async () => {
  const server = await echoServer();
  const { app, page } = await launch();
  try {
    await tabUntilFocused(page, page.getByRole('button', { name: 'Continue as guest' }));
    await page.keyboard.press('Enter');
    await expect(page.getByRole('tab', { name: /Untitled Request/ })).toBeVisible();

    const urlBox = page.getByRole('textbox', { name: 'Request URL' });
    await tabUntilFocused(page, urlBox);
    await page.keyboard.type(`${server.base}/get?foo=bar`);
    await page.keyboard.press('ControlOrMeta+Enter');
    await expect(page.getByText('200 OK', { exact: true })).toBeVisible();

    await page.keyboard.press('ControlOrMeta+Shift+P');
    const palette = page.getByRole('dialog', { name: 'Command palette' });
    await expect(palette).toBeVisible();
    await page.keyboard.type('Console');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('region', { name: 'Console' })).toBeVisible();

    const historyTab = page.getByRole('tab', { name: 'History' });
    await tabUntilFocused(page, historyTab);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('region', { name: 'History' })).toBeVisible();

    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close());
    const dialog = page.getByRole('dialog', { name: 'Close the guest session?' });
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close());
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(dialog.getByRole('button', { name: 'Discard' })).toBeFocused();
    const closed = app.waitForEvent('close');
    await page.keyboard.press('Enter').catch(() => undefined);
    await closed;
  } finally {
    server.close();
  }
});
