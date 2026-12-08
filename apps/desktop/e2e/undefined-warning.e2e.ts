import { expect, test, type Page } from '@playwright/test';
import { expectNoSeriousViolations } from './axe.js';
import { fieldText, urlBox } from './launch.js';
import { createGlobal, withWindow } from './with-window.js';

const warnings = (page: Page): ReturnType<Page['getByRole']> => page.getByRole('status', { name: 'Variable warnings' });

test('Given an undefined variable in the URL, when it is typed, then a warning line lists it with Create variable and Remove from URL', async () => {
  await withWindow(async (_server, page) => {
    await urlBox(page).fill('https://api.test/{{missing}}');
    const line = warnings(page);
    await expect(line).toContainText('{{missing}} has no value and is sent as written.');
    await expect(line.getByRole('button', { name: 'Create variable missing' })).toBeVisible();
    await expect(line.getByRole('button', { name: 'Remove {{missing}} from the URL' })).toBeVisible();
  });
});

test('Given the warning, when the request is sent, then it is still sent and the Console records the literal text', async () => {
  await withWindow(async (server, page) => {
    await urlBox(page).fill(`${server.baseUrl}/echo?x={{missing}}`);
    await expect(warnings(page)).toBeVisible();
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByText(/^\d{3} /).first()).toBeVisible();
    await page.getByRole('contentinfo').getByRole('button', { name: 'Console' }).click();
    const entry = page.getByRole('region', { name: 'Console' }).getByRole('group').first();
    await expect(entry).toContainText('Undefined variable {{missing}}: it was sent as written.');
    await entry.locator('summary').click();
    await expect(entry.getByRole('region', { name: 'Raw request' })).toContainText('missing');
  });
});

test('Given Remove from URL, when it is chosen, then the name leaves the URL and the warning goes', async () => {
  await withWindow(async (_server, page) => {
    await urlBox(page).fill('https://api.test/{{missing}}/x');
    await warnings(page).getByRole('button', { name: 'Remove {{missing}} from the URL' }).click();
    await expect.poll(() => fieldText(urlBox(page))).toBe('https://api.test//x');
    await expect(warnings(page)).toBeHidden();
  });
});

test('Given a variable that exists without a value, when it is used in the URL, then it is listed as empty with Remove from URL and no Create', async () => {
  await withWindow(async (_server, page) => {
    await urlBox(page).fill('{{blank}}');
    await page.getByRole('button', { name: 'Create variable blank' }).click();
    await createGlobal(page, 'blank', '');
    await urlBox(page).fill('https://api.test/{{blank}}');
    const line = warnings(page);
    await expect(line).toContainText('{{blank}} is empty and is sent empty.');
    await expect(line.getByRole('button', { name: 'Create variable blank' })).toBeHidden();
    await expect(line.getByRole('button', { name: 'Remove {{blank}} from the URL' })).toBeVisible();
  });
});

test('Given the warning line, when it is checked, then it is announced as a status, says Warning in words and has no serious accessibility violation', async () => {
  await withWindow(async (_server, page) => {
    await urlBox(page).fill('https://api.test/{{missing}}');
    const line = warnings(page);
    await expect(line).toHaveAttribute('role', 'status');
    await expect(line.getByText('⚠ Warning:')).toBeVisible();
    await expectNoSeriousViolations(page, 'warning line');
  });
});
