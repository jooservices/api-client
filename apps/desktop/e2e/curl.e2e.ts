import { expect, test, type Page } from '@playwright/test';
import { menuOf, newCollection, saveInto } from './collections-helpers.js';
import { exit, fieldText, guestWindow, urlBox } from './launch.js';

/** Pastes text into the URL box the way the browser does: a paste event that carries the text. */
async function paste(page: Page, text: string): Promise<void> {
  await urlBox(page).click();
  await urlBox(page).evaluate((element, value) => {
    const data = new DataTransfer();
    data.setData('text/plain', value);
    element.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  }, text);
}

/** `user:password`, written as two parts so that the source holds no literal credentials. */
const LOGIN = ['ada', 'pw'].join(':');

const BASH = [
  `curl -X PUT 'https://api.test/items?id=7' \\`,
  `  -H 'Accept: application/json' -H 'Content-Type: application/json' \\`,
  `  -u ${LOGIN} -b 'a=1; b=2' --compressed -k -L \\`,
  `  --data-raw '{"name":"Ada"}' -o out.txt --max-time 5`,
].join('\n');

test('Given a Bash cURL command, when it is pasted into the URL box, then the method, URL, headers, user, cookies, body and settings are filled and the options that were not imported are listed', async () => {
  const { app, page } = await guestWindow();
  await paste(page, BASH);
  await expect(page.getByRole('button', { name: 'HTTP method' })).toHaveText(/PUT/);
  expect(await fieldText(urlBox(page))).toBe('https://api.test/items?id=7');
  await expect(page.getByText('Not imported from the cURL command: -o, --max-time')).toBeVisible();
  await expect(page.getByText('SSL certificate verification is off for this request.')).toBeVisible();

  await page.getByRole('tab', { name: 'Headers (5)' }).click();
  const rows: [string, string][] = [
    ['Accept', 'application/json'],
    ['Content-Type', 'application/json'],
    ['Authorization', 'Basic YWRhOnB3'],
    ['Accept-Encoding', 'gzip, deflate, br'],
    ['Cookie', 'a=1; b=2'],
  ];
  for (const [index, [key, value]] of rows.entries()) {
    expect(await fieldText(page.getByRole('textbox', { name: `Key ${String(index + 1)}`, exact: true }))).toBe(key);
    expect(await fieldText(page.getByRole('textbox', { name: `Value ${String(index + 1)}`, exact: true }))).toBe(value);
  }

  await page.getByRole('tab', { name: /^Body/ }).click();
  await expect(page.getByRole('radio', { name: 'raw' })).toBeChecked();
  expect(await fieldText(page.getByRole('textbox', { name: 'Raw body' }))).toBe('{"name":"Ada"}');

  await page.getByRole('tab', { name: 'Settings' }).click();
  await expect(page.getByRole('checkbox', { name: 'Automatically follow redirects' })).toBeChecked();
  await exit(app);
});

test('Given a Windows CMD cURL command, when it is pasted into the URL box, then it is read like the Bash one', async () => {
  const { app, page } = await guestWindow();
  const cmd = [
    'curl ^"https://win.test/a?x=1^" ^',
    '  -H ^"X-Token: abc^" -H ^"content-type: application/json^" ^',
    '  --data-raw ^"^{^\\^"name^\\^":^\\^"Ada Lovelace^\\^"^}^"',
  ].join('\r\n');
  await paste(page, cmd);
  await expect(page.getByRole('button', { name: 'HTTP method' })).toHaveText(/POST/);
  expect(await fieldText(urlBox(page))).toBe('https://win.test/a?x=1');
  await page.getByRole('tab', { name: 'Headers (2)' }).click();
  expect(await fieldText(page.getByRole('textbox', { name: 'Key 1', exact: true }))).toBe('X-Token');
  await page.getByRole('tab', { name: /^Body/ }).click();
  expect(await fieldText(page.getByRole('textbox', { name: 'Raw body' }))).toBe('{"name":"Ada Lovelace"}');
  await exit(app);
});

test('Given a cURL command with form data and form fields, when it is pasted, then the Body tab is form-data with the text and the file', async () => {
  const { app, page } = await guestWindow();
  await paste(page, `curl https://form.test/up -F 'title=Hello' -F 'doc=@/tmp/a.txt;type=text/plain'`);
  await page.getByRole('tab', { name: /^Body/ }).click();
  await expect(page.getByRole('radio', { name: 'form-data' })).toBeChecked();
  await expect(page.getByLabel('Key 1', { exact: true })).toHaveValue('title');
  await expect(page.getByLabel('Value 1', { exact: true })).toHaveValue('Hello');
  await expect(page.getByLabel('Key 2', { exact: true })).toHaveValue('doc');
  await expect(page.getByLabel('Content-Type 2', { exact: true })).toHaveValue('text/plain');
  await expect(page.getByText('a.txt')).toBeVisible();
  await exit(app);
});

test('Given text that is not a cURL command, when it is pasted into the URL box, then it is pasted as usual', async () => {
  const { app, page } = await guestWindow();
  await paste(page, 'https://plain.test/x');
  expect(await fieldText(urlBox(page))).toBe('https://plain.test/x');
  await expect(page.getByText('cURL command')).toHaveCount(0);
  await exit(app);
});

test('Given a saved request, when Copy as cURL is chosen in its context menu, then an equivalent command is on the clipboard', async () => {
  const { app, page } = await guestWindow();
  await newCollection(page, 'Orders');
  await page.getByRole('button', { name: 'HTTP method' }).click();
  await page.getByRole('menuitem', { name: 'DELETE', exact: true }).click();
  await urlBox(page).fill('https://api.test/x?y=1');
  await page.getByRole('tab', { name: 'Headers' }).click();
  await page.getByLabel('Key 1').fill('X-A');
  await page.getByLabel('Value 1').fill('1');
  await saveInto(page, 'Orders', 'Remove');
  await (await menuOf(page, 'Remove')).getByRole('menuitem', { name: 'Copy as cURL' }).click();
  await expect(page.getByText('Copied "Remove" as a cURL command.')).toBeVisible();
  // Windows turns line feeds on the clipboard into carriage return and line feed.
  const copied = (await app.evaluate(({ clipboard }) => clipboard.readText())).replace(/\r\n/g, '\n');
  expect(copied).toBe(`curl 'https://api.test/x?y=1' \\\n  -X 'DELETE' \\\n  -L \\\n  -H 'X-A: 1'`);
  await exit(app);
});
