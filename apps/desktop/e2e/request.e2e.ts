import { expect, test, type Page } from '@playwright/test';
import { exit, launch, fieldText } from './launch.js';

async function guestWindow(): Promise<Awaited<ReturnType<typeof launch>>> {
  const launched = await launch();
  await launched.page.getByRole('button', { name: 'Continue as guest' }).click();
  await launched.page.getByRole('tab', { name: /Untitled Request/ }).waitFor();
  return launched;
}

const url = (page: Page): ReturnType<Page['getByRole']> => page.getByRole('textbox', { name: 'Request URL' });

test('Given the New dialog, when it is used from the keyboard, then the grid is navigable, the highlighted item is described and HTTP creates an Untitled Request tab with GET and an empty URL', async () => {
  const { app, page } = await guestWindow();
  await page.getByRole('button', { name: 'New', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'New' });
  await expect(dialog.getByRole('button', { name: 'HTTP' })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(dialog.getByRole('button', { name: 'GraphQL' })).toBeFocused();
  await expect(dialog.getByText(/Query a GraphQL API/)).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('tablist', { name: 'Open requests' }).getByRole('tab')).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'HTTP method' })).toHaveText('GET');
  await expect.poll(() => fieldText(url(page))).toBe('');
  await exit(app);
});

test('Given the method dropdown, when it is opened, then it lists the seven methods and "Type a new method" adds a custom method that stays in the list', async () => {
  const { app, page } = await guestWindow();
  await page.getByRole('button', { name: 'HTTP method' }).click();
  await expect(page.getByRole('menuitem')).toHaveText([
    'GET',
    'POST',
    'PUT',
    'PATCH',
    'DELETE',
    'HEAD',
    'OPTIONS',
    'Type a new method',
  ]);
  await page.getByRole('menuitem', { name: 'Type a new method' }).click();
  await page.getByRole('textbox', { name: 'New method' }).fill('PURGE');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'HTTP method' })).toHaveText('PURGE');
  await page.keyboard.press('ControlOrMeta+t');
  await page.getByRole('button', { name: 'HTTP method' }).click();
  await expect(page.getByRole('menuitem', { name: 'PURGE' })).toBeVisible();
  await exit(app);
});

test('Given a URL with a query, when it is typed, then the Params table shows it and edits of the table and of the checkbox update the URL', async () => {
  const { app, page } = await guestWindow();
  await url(page).fill('https://postman-echo.com/get?foo=bar&page=2');
  await expect.poll(() => fieldText(page.getByRole('textbox', { name: 'Key 1' }))).toBe('foo');
  await expect.poll(() => fieldText(page.getByRole('textbox', { name: 'Value 1' }))).toBe('bar');
  await page.getByRole('textbox', { name: 'Value 1' }).fill('baz');
  await expect.poll(() => fieldText(url(page))).toBe('https://postman-echo.com/get?foo=baz&page=2');
  await page.getByRole('checkbox', { name: 'Enable row 2' }).uncheck();
  await expect.poll(() => fieldText(url(page))).toBe('https://postman-echo.com/get?foo=baz');
  await expect.poll(() => fieldText(page.getByRole('textbox', { name: 'Key 2' }))).toBe('page');
  await exit(app);
});

test('Given Bulk Edit, when a line is commented with // and the view is switched back, then the row is disabled and out of the URL', async () => {
  const { app, page } = await guestWindow();
  await url(page).fill('https://h.test/get?a=1&b=2');
  await page.getByRole('button', { name: 'Bulk Edit' }).click();
  await expect(page.getByRole('textbox', { name: 'Query Params bulk edit' })).toHaveValue('a:1\nb:2');
  await page.getByRole('textbox', { name: 'Query Params bulk edit' }).fill('a:1\n//b:2');
  await page.getByRole('button', { name: 'Key-Value Edit' }).click();
  await expect(page.getByRole('checkbox', { name: 'Enable row 2' })).not.toBeChecked();
  await expect.poll(() => fieldText(url(page))).toBe('https://h.test/get?a=1');
  await exit(app);
});

test('Given a path variable and a URL without a scheme, when typed, then the Path Variables table lists it and http:// is added and shown', async () => {
  const { app, page } = await guestWindow();
  await url(page).fill('postman-echo.com/users/:id');
  await page.getByRole('textbox', { name: 'Request name' }).click();
  await expect.poll(() => fieldText(url(page))).toBe('http://postman-echo.com/users/:id');
  await page.getByRole('tab', { name: 'Path Variables' }).click();
  await expect(page.getByRole('table', { name: 'Path Variables' }).getByText('id')).toBeVisible();
  await exit(app);
});

test('Given an unsaved request, when the type is switched, then the protocol changes', async () => {
  const { app, page } = await guestWindow();
  await page.getByRole('button', { name: 'Switch request type' }).click();
  await page.getByRole('menuitem', { name: 'Kafka' }).click();
  await expect(page.getByLabel('Protocol')).toHaveText('Kafka');
  await expect(page.getByText(/Kafka editor arrives in a later phase/)).toBeVisible();
  await exit(app);
});
