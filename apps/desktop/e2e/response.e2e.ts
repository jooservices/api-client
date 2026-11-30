import { createServer as createHttps } from 'node:https';
import type { AddressInfo } from 'node:net';
import { startCorpusServer, type CorpusServer } from '@api-client/testing';
import { expect, test, type Page } from '@playwright/test';
import { generate } from 'selfsigned';
import { exit, guestWindow, launch, urlBox, fieldText } from './launch.js';

async function send(page: Page, url: string): Promise<void> {
  await urlBox(page).fill(url);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
}

const viewer = (page: Page): ReturnType<Page['locator']> => page.locator('.cm-content[aria-multiline="true"]');

async function withServer(
  run: (server: CorpusServer, launched: Awaited<ReturnType<typeof launch>>) => Promise<void>,
): Promise<void> {
  const server = await startCorpusServer();
  const launched = await guestWindow();
  try {
    await run(server, launched);
  } finally {
    await server.close();
    await exit(launched.app);
  }
}

test('Given a response, when the status, time, size and network are hovered, then each shows its details', async () => {
  await withServer(async (server, { page }) => {
    await send(page, `${server.baseUrl}/echo`);
    const status = page.getByText('200 OK', { exact: true });
    await expect(status).toBeVisible();
    await expect(status).toHaveAttribute('title', /succeeded/);
    await expect(status).toHaveAttribute('data-status-class', 'success');
    await page.getByLabel(/^Time:/).hover();
    await expect(page.getByLabel('Time details')).toContainText('Total');
    await expect(page.getByLabel('Time details').getByRole('img', { name: 'Time by phase' })).toBeVisible();
    await page.getByLabel(/^Size:/).hover();
    await expect(page.getByLabel('Size details')).toContainText('Headers');
    await expect(page.getByLabel('Size details')).toContainText('Body (uncompressed)');
    await page.getByLabel('Network', { exact: true }).hover();
    await expect(page.getByLabel('Network details')).toContainText('HTTP/1.1');
    await expect(page.getByLabel('Network details')).toContainText('127.0.0.1');
  });
});

test('Given a certificate that is not trusted, when the request fails, then the pane explains it and Disable SSL verification sends it again and shows the TLS details', async () => {
  const pems = await generate([{ name: 'commonName', value: 'localhost' }], { keySize: 2048 });
  const secure = createHttps({ key: pems.private, cert: pems.cert }, (_request, response) => {
    response.end('secure hello');
  });
  await new Promise<void>((resolve) => secure.listen(0, '127.0.0.1', resolve));
  const url = `https://127.0.0.1:${String((secure.address() as AddressInfo).port)}/`;
  const { app, page } = await guestWindow();
  await send(page, url);
  await expect(page.getByRole('alert')).toContainText('could not be verified against a trusted authority');
  const problem = page.getByRole('alert');
  await expect(problem.getByRole('button', { name: 'Settings' })).toBeDisabled();
  await problem.getByRole('button', { name: 'Console' }).click();
  await expect(page.getByRole('region', { name: 'Console' })).toContainText(url);
  await page.getByRole('button', { name: 'Close the console' }).click();
  await expect(page.getByText('Troubleshooting help')).toBeVisible();
  await page.getByRole('button', { name: 'Disable SSL verification for this request' }).click();
  await expect(page.getByText('SSL certificate verification is off for this request.')).toBeVisible();
  await expect(viewer(page)).toContainText('secure hello');
  await page.getByLabel('Network', { exact: true }).hover();
  await expect(page.getByLabel('Network details')).toContainText('TLSv1');
  await expect(page.getByLabel('Network details')).toContainText('Certificate subject');
  secure.closeAllConnections();
  secure.close();
  await exit(app);
});

test('Given a JSON body, when the views and the format are used, then Pretty has line numbers, folding and clickable links and Visualize waits for scripts', async () => {
  await withServer(async (server, { page }) => {
    await send(page, `${server.baseUrl}/fixture/links`);
    await expect(viewer(page)).toContainText('"next"');
    await expect(page.locator('.cm-lineNumbers')).toBeVisible();
    await expect(page.locator('.cm-foldGutter')).toBeVisible();
    for (const name of ['Pretty', 'Raw', 'Preview']) await expect(page.getByRole('tab', { name })).toBeEnabled();
    await expect(page.getByRole('tab', { name: 'Visualize' })).toBeDisabled();
    await expect(page.getByLabel('Format').locator('option')).toHaveText([
      'Auto',
      'JSON',
      'XML',
      'HTML',
      'JavaScript',
      'Text',
      'Base64',
    ]);
    await page.locator('.cm-link').click();
    await expect(page.getByRole('tablist', { name: 'Open requests' }).getByRole('tab')).toHaveCount(2);
    await expect.poll(() => fieldText(urlBox(page))).toBe(`${server.baseUrl}/echo?via=link`);
    await expect(page.getByRole('button', { name: 'HTTP method' })).toHaveText('GET');
  });
});

test('Given a JSON body, when it is filtered with a JSONPath, then only the result shows until the filter is cleared', async () => {
  await withServer(async (server, { page }) => {
    await send(page, `${server.baseUrl}/fixture/json`);
    await expect(viewer(page)).toContainText('"other"');
    await page.getByLabel('Filter expression').fill('$.args.foo');
    await page.getByRole('button', { name: 'Apply filter' }).click();
    await expect(viewer(page)).not.toContainText('"other"');
    await expect(viewer(page)).toContainText('"bar"');
    await page.getByRole('button', { name: 'Clear', exact: true }).click();
    await expect(viewer(page)).toContainText('"other"');
  });
});

test('Given an XML body, when it is filtered with an XPath, then the matching nodes show', async () => {
  await withServer(async (server, { page }) => {
    await send(page, `${server.baseUrl}/fixture/xml`);
    await expect(viewer(page)).toContainText('<item>');
    await page.getByLabel('Filter expression').fill('//item[2]');
    await page.getByRole('button', { name: 'Apply filter' }).click();
    await expect(viewer(page)).toHaveText('<item>two</item>');
  });
});

test('Given an HTML body, when it is previewed, then it renders in a sandboxed frame where its script does not run', async () => {
  await withServer(async (server, { page }) => {
    await send(page, `${server.baseUrl}/fixture/html`);
    await expect(viewer(page)).toContainText('Preview heading');
    await page.getByRole('tab', { name: 'Preview' }).click();
    const frame = page.locator('iframe[title="HTML preview"]');
    await expect(frame).toHaveAttribute('sandbox', '');
    await expect(page.frameLocator('iframe[title="HTML preview"]').getByRole('heading')).toHaveText('Preview heading');
    const inner = page.frames().find((candidate) => candidate !== page.mainFrame());
    expect(await inner?.title()).toBe('');
    expect(await page.evaluate(() => document.querySelector('iframe')?.contentWindow !== null)).toBe(true);
  });
});

test('Given an image, a PDF and binary content, when they are previewed, then the image renders, the PDF has its viewer and binary content offers Save to file', async () => {
  await withServer(async (server, { page }) => {
    await send(page, `${server.baseUrl}/fixture/png`);
    await page.getByRole('tab', { name: 'Preview' }).click();
    await expect(page.frameLocator('iframe[title="Image preview"]').locator('img')).toBeVisible();
    await send(page, `${server.baseUrl}/fixture/pdf`);
    await page.getByRole('tab', { name: 'Preview' }).click();
    await expect(page.getByLabel('PDF preview')).toHaveAttribute('data', /^blob:/);
    await send(page, `${server.baseUrl}/fixture/binary`);
    await page.getByRole('tab', { name: 'Preview' }).click();
    await expect(page.getByText('This content cannot be previewed.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Save to file' }).first()).toBeVisible();
  });
});

test('Given a body over the maximum response size, when it arrives, then the pane offers to raise the limit, save it or cancel', async () => {
  await withServer(async (server, { page }) => {
    await send(page, `${server.baseUrl}/stream?mb=55`);
    await expect(page.getByRole('alert').filter({ hasText: 'maximum response size' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Raise the limit for this request' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Save to file' })).toBeVisible();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByText('The body was not opened.')).toBeVisible();
  });
});

test('Given a body in Latin-1, when it is shown, then the encoding is detected, can be overridden and the search has case and regular expression options', async () => {
  await withServer(async (server, { page }) => {
    await send(page, `${server.baseUrl}/fixture/latin1`);
    await expect(viewer(page)).toHaveText('café');
    await expect(page.getByLabel('Encoding')).toHaveValue('iso-8859-1');
    await page.getByLabel('Encoding').selectOption('utf-8');
    await expect(viewer(page)).toHaveText('caf�');
    await page.getByLabel('Encoding').selectOption('iso-8859-1');
    await page.getByLabel('Find').fill('CAF');
    await expect(page.getByLabel('Search in the body').locator('[aria-live]')).toHaveText('1 of 1');
    await page.getByLabel('Match case').check();
    await expect(page.getByLabel('Search in the body').locator('[aria-live]')).toHaveText('0 of 0');
    await page.getByLabel('Match case').uncheck();
    await page.getByLabel('Regular expression').check();
    await page.getByLabel('Find').fill('c.f');
    await expect(page.getByLabel('Search in the body').locator('[aria-live]')).toHaveText('1 of 1');
    await page.getByLabel('Wrap lines').check();
    await expect(page.locator('.cm-lineWrapping')).toBeVisible();
  });
});

test('Given no response yet, when the pane is shown, then it explains what to do and it can collapse and sit beside the request', async () => {
  const { app, page } = await guestWindow();
  await expect(page.getByText('Enter the URL and click Send to get a response')).toBeVisible();
  await page.getByRole('button', { name: 'Show response beside the request' }).click();
  const url = await urlBox(page).boundingBox();
  const empty = await page.getByText('Enter the URL and click Send to get a response').boundingBox();
  expect((empty?.x ?? 0) > (url?.x ?? 0)).toBe(true);
  await page.getByRole('button', { name: 'Collapse response' }).click();
  await expect(page.getByText('Enter the URL and click Send to get a response')).toBeHidden();
  await exit(app);
});

// A timing test on a shared machine: a slow neighbour can spoil one run, so it is repeated before it fails.
test.describe.configure({ retries: 2 });

test('Given a 10 MB JSON response, when it is opened, scrolled and folded, then no frame takes more than 100 ms', async () => {
  await withServer(async (server, { page }) => {
    await send(page, `${server.baseUrl}/fixture/bigjson?mb=10`);
    await expect(page.locator('.cm-lineNumbers')).toBeVisible({ timeout: 60_000 });
    await expect(viewer(page)).toContainText('"id"', { timeout: 60_000 });
    // The body is loaded in slices: measure once the document has its full height.
    await expect
      .poll(
        async () => {
          const height = () =>
            page.evaluate(
              () => document.querySelector('.cm-editor:has(.cm-lineNumbers) .cm-scroller')?.scrollHeight ?? 0,
            );
          const before = await height();
          await page.waitForTimeout(600);
          return before === (await height());
        },
        { timeout: 60_000 },
      )
      .toBe(true);
    const worst = await page.evaluate(async () => {
      const scroller = document.querySelector<HTMLElement>('.cm-editor:has(.cm-lineNumbers) .cm-scroller');
      if (scroller === null) throw new Error('No editor');
      const max = scroller.scrollHeight - scroller.clientHeight;
      let last = performance.now();
      let longest = 0;
      for (let step = 1; step <= 60; step++) {
        scroller.scrollTop = (max * step) / 60;
        await new Promise(requestAnimationFrame);
        const now = performance.now();
        longest = Math.max(longest, now - last);
        last = now;
      }
      const marker = document.querySelector<HTMLElement>('.cm-foldGutter .cm-gutterElement span[title="Fold line"]');
      scroller.scrollTop = 0;
      await new Promise(requestAnimationFrame);
      last = performance.now();
      marker?.click();
      for (let frame = 0; frame < 30; frame++) {
        await new Promise(requestAnimationFrame);
        const now = performance.now();
        longest = Math.max(longest, now - last);
        last = now;
      }
      return longest;
    });
    expect(worst).toBeLessThan(100);
  });
});
