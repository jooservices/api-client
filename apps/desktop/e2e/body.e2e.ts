import { randomBytes } from 'node:crypto';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { echoServer as echo } from './echo-server.js';
import { exit, launch } from './launch.js';

async function guestWindow(): Promise<Awaited<ReturnType<typeof launch>>> {
  const launched = await launch();
  await launched.page.getByRole('button', { name: 'Continue as guest' }).click();
  await launched.page.getByRole('tab', { name: /Untitled Request/ }).waitFor();
  return launched;
}

const method = async (page: Page, name: string): Promise<void> => {
  await page.getByRole('button', { name: 'HTTP method' }).click();
  await page.getByRole('menuitem', { name, exact: true }).click();
};

async function prepare(page: Page, url: string): Promise<void> {
  await method(page, 'POST');
  await page.getByRole('textbox', { name: 'Request URL' }).fill(url);
  await page.getByRole('tab', { name: /^Body/ }).click();
}

async function send(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByRole('status').first()).toContainText('200 OK');
}

/** Makes the next file dialog answer with the given paths, as if the user had chosen them. */
async function answerDialog(app: ElectronApplication, paths: string[]): Promise<void> {
  await app.evaluate(({ dialog }, chosen) => {
    dialog.showOpenDialog = () => Promise.resolve({ canceled: false, filePaths: chosen });
  }, paths);
}

const tempFile = (name: string, content: Uint8Array | string): string => {
  const path = join(mkdtempSync(join(tmpdir(), 'apic-e2e-file-')), name);
  writeFileSync(path, content);
  return path;
};

test('Given the Body tab, when it is opened, then the six modes are selectable and none is chosen with its message', async () => {
  const { app, page } = await guestWindow();
  await page.getByRole('tab', { name: 'Body' }).click();
  for (const name of ['none', 'form-data', 'x-www-form-urlencoded', 'raw', 'binary', 'GraphQL']) {
    await expect(page.getByRole('radio', { name })).toBeVisible();
  }
  await expect(page.getByRole('radio', { name: 'none' })).toBeChecked();
  await expect(page.getByText('This request does not have a body')).toBeVisible();
  await exit(app);
});

test('Given form-data with a text row and a row with two files, when it is sent, then the server receives multipart data and the boundary header is set', async () => {
  const server = await echo();
  const { app, page } = await guestWindow();
  await prepare(page, `${server.base}/upload`);
  await page.getByRole('radio', { name: 'form-data' }).check();
  await page.getByLabel('Key 1').fill('title');
  await page.getByLabel('Value 1').fill('Hello');
  await page.getByLabel('Key 2').fill('docs');
  await page.getByLabel('Type 2', { exact: true }).selectOption('file');
  await answerDialog(app, [tempFile('one.txt', 'FIRST'), tempFile('two.txt', 'SECOND')]);
  await page.getByRole('button', { name: 'Select files 2' }).click();
  await expect(page.getByText('two.txt')).toBeVisible();
  await page.getByLabel('Content-Type 2').fill('text/plain');
  await send(page);
  const { headers, bytes } = server.last();
  const boundary = /^multipart\/form-data; boundary=(.+)$/.exec(String(headers['content-type']))?.[1];
  expect(boundary).toBeDefined();
  const text = bytes.toString('utf8');
  expect(text).toContain('Content-Disposition: form-data; name="title"\r\n\r\nHello\r\n');
  expect(text).toContain('name="docs"; filename="one.txt"\r\nContent-Type: text/plain\r\n\r\nFIRST\r\n');
  expect(text).toContain('name="docs"; filename="two.txt"\r\nContent-Type: text/plain\r\n\r\nSECOND\r\n');
  expect(text.endsWith(`--${String(boundary)}--\r\n`)).toBe(true);
  expect(headers['content-length']).toBe(String(bytes.length));
  await exit(app);
  server.close();
});

test('Given x-www-form-urlencoded rows, when they are sent, then the values are encoded and the Content-Type is set', async () => {
  const server = await echo();
  const { app, page } = await guestWindow();
  await prepare(page, `${server.base}/form`);
  await page.getByRole('radio', { name: 'x-www-form-urlencoded' }).check();
  await page.getByLabel('Key 1').fill('q');
  await page.getByLabel('Value 1').fill('a b&c');
  await send(page);
  expect(server.last().headers['content-type']).toBe('application/x-www-form-urlencoded');
  expect(server.last().bytes.toString('utf8')).toBe('q=a+b%26c');
  await exit(app);
  server.close();
});

test('Given raw JSON, when it is wrong, then the error is shown with its position; Beautify formats the corrected text and the choice sets Content-Type', async () => {
  const server = await echo();
  const { app, page } = await guestWindow();
  await prepare(page, `${server.base}/json`);
  await page.getByRole('radio', { name: 'raw' }).check();
  await page.getByLabel('Raw language').selectOption('json');
  const editor = page.getByRole('textbox', { name: 'Raw body' });
  await editor.click();
  await page.keyboard.insertText('{"a":');
  await expect(page.getByRole('alert')).toContainText('Line 1, column 5: The JSON ends before it is complete.');
  await page.keyboard.insertText('[1,2]}');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.getByRole('button', { name: 'Beautify' }).click();
  await expect(editor).toContainText('"a": [');
  await send(page);
  expect(server.last().headers['content-type']).toBe('application/json');
  expect(server.last().bytes.toString('utf8')).toBe('{\n  "a": [\n    1,\n    2\n  ]\n}');
  await exit(app);
  server.close();
});

test('Given raw JSON with comments, when comments are allowed, then there is no error and the text is sent as typed', async () => {
  const server = await echo();
  const { app, page } = await guestWindow();
  await prepare(page, `${server.base}/jsonc`);
  await page.getByRole('radio', { name: 'raw' }).check();
  await page.getByLabel('Raw language').selectOption('json');
  await page.getByRole('textbox', { name: 'Raw body' }).click();
  await page.keyboard.insertText('// note\n{"a":1}');
  await expect(page.getByRole('alert')).toContainText('Comments are not allowed in JSON.');
  await page.getByLabel('Allow comments').check();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await send(page);
  expect(server.last().bytes.toString('utf8')).toBe('// note\n{"a":1}');
  await exit(app);
  server.close();
});

test('Given binary mode with a file, when it is sent, then the exact bytes arrive and no Content-Type is set', async () => {
  const server = await echo();
  const { app, page } = await guestWindow();
  const bytes = randomBytes(8192);
  await prepare(page, `${server.base}/bin`);
  await page.getByRole('radio', { name: 'binary' }).check();
  await answerDialog(app, [tempFile('blob.bin', bytes)]);
  await page.getByRole('button', { name: 'Select file' }).click();
  await expect(page.getByText('blob.bin')).toBeVisible();
  await send(page);
  expect(server.last().bytes.equals(bytes)).toBe(true);
  expect(server.last().headers['content-type']).toBeUndefined();
  expect(server.last().headers['content-length']).toBe('8192');
  await exit(app);
  server.close();
});

test('Given the GraphQL mode, when a query and variables are written, then both editors are shown and the request is sent as GraphQL over HTTP', async () => {
  const server = await echo();
  const { app, page } = await guestWindow();
  await prepare(page, `${server.base}/graphql`);
  await page.getByRole('radio', { name: 'GraphQL' }).check();
  await expect(page.getByRole('heading', { name: 'Query' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Variables (JSON)' })).toBeVisible();
  await page.getByRole('textbox', { name: 'GraphQL query' }).click();
  await page.keyboard.insertText('query($n: Int) { items(first: $n) { id } }');
  await page.getByRole('textbox', { name: 'GraphQL variables' }).click();
  await page.keyboard.insertText('{"n": 3}');
  await send(page);
  expect(server.last().headers['content-type']).toBe('application/json');
  expect(JSON.parse(server.last().bytes.toString('utf8'))).toEqual({
    query: 'query($n: Int) { items(first: $n) { id } }',
    variables: { n: 3 },
  });
  await exit(app);
  server.close();
});

test('Given a body, when the Headers tab shows the hidden headers, then Content-Type and Content-Length of the body are listed', async () => {
  const { app, page } = await guestWindow();
  await page.getByRole('tab', { name: 'Body' }).click();
  await page.getByRole('radio', { name: 'raw' }).check();
  await page.getByRole('tab', { name: /^Headers/ }).click();
  await page.getByLabel('Hidden headers').check();
  const table = page.getByRole('table', { name: 'Hidden headers' });
  await expect(table.getByRole('cell', { name: 'Content-Type', exact: true })).toBeVisible();
  await expect(table.getByRole('cell', { name: 'text/plain', exact: true })).toBeVisible();
  await expect(table.getByRole('cell', { name: 'Content-Length', exact: true })).toBeVisible();
  await exit(app);
});

test('Given a raw JSON body of about 10 MB, when a character is typed, then the window answers without blocking input', async () => {
  const { app, page } = await guestWindow();
  await page.getByRole('tab', { name: 'Body' }).click();
  await page.getByRole('radio', { name: 'raw' }).check();
  await page.getByLabel('Raw language').selectOption('json');
  const editor = page.getByRole('textbox', { name: 'Raw body' });
  await editor.click();
  await editor.evaluate((node) => {
    const line = `  {"id": 0, "name": "item", "tags": ["a", "b", "c"], "nested": {"x": 1, "y": [1, 2, 3]}},\n`;
    const text = `[\n${line.repeat(Math.ceil(10_000_000 / line.length))}  {}\n]`;
    const data = new DataTransfer();
    data.setData('text/plain', text);
    node.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await expect(page.getByText('The body is too long to be checked while you edit.')).toBeVisible({ timeout: 30_000 });
  await page.keyboard.press('Control+Home');
  const slowest = await page.evaluate(async () => {
    const delays: number[] = [];
    for (let index = 0; index < 5; index += 1) {
      const started = performance.now();
      await new Promise((resolve) => {
        requestAnimationFrame(() => {
          resolve(undefined);
        });
      });
      delays.push(performance.now() - started);
    }
    return Math.max(...delays);
  });
  const started = Date.now();
  await page.keyboard.type('x');
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        requestAnimationFrame(() => {
          resolve(undefined);
        });
      }),
  );
  expect(Date.now() - started).toBeLessThan(1500);
  expect(slowest).toBeLessThan(1500);
  await exit(app);
});
