import { expect, test, type Page } from '@playwright/test';
import { exit, launch } from './launch.js';
import { listen, type LocalServer } from './local-server.js';

/** A local server: `/redirect` answers 302 to `/final`, `/final` shows the Referer and the Cookie it received. */
const server = (): Promise<LocalServer> =>
  listen((request, response) => {
    response.setHeader('content-type', 'text/plain');
    if (request.url === '/redirect') {
      response.writeHead(302, { location: '/final', 'set-cookie': 'sid=1; Path=/' });
      response.end();
      return;
    }
    if (request.url === '/slow') {
      setTimeout(() => response.end('late'), 5_000);
      return;
    }
    response.end(`referer=${request.headers.referer ?? 'none'} cookie=${request.headers.cookie ?? 'none'}`);
  });

async function guestWindow(): Promise<Awaited<ReturnType<typeof launch>>> {
  const launched = await launch();
  await launched.page.getByRole('button', { name: 'Continue as guest' }).click();
  await launched.page.getByRole('tab', { name: /Untitled Request/ }).waitFor();
  await launched.page.getByRole('tab', { name: 'Settings' }).click();
  return launched;
}

const urlBox = (page: Page): ReturnType<Page['getByRole']> => page.getByRole('textbox', { name: 'Request URL' });
const send = (page: Page): Promise<void> => page.getByRole('button', { name: 'Send', exact: true }).click();

test('Given the request Settings tab, when it is opened, then the 14 settings are shown with descriptions and five of them link to the default in Settings', async () => {
  const { app, page } = await guestWindow();
  const group = page.getByRole('group', { name: 'Request settings' });
  await expect(group.locator('[data-setting]')).toHaveCount(14);
  await expect(group.getByText('Redirect with the original method instead of GET.')).toBeVisible();
  await expect(group.getByRole('button', { name: 'Default: Settings' })).toHaveCount(5);
  await exit(app);
});

test('Given a redirect, when automatic redirects are on, then the final response arrives with the Referer; when they are off, then the 302 itself is shown', async () => {
  const local = await server();
  const { app, page } = await guestWindow();
  await urlBox(page).fill(`${local.base}/redirect`);
  await send(page);
  await expect(page.getByRole('status')).toHaveText(/^200 OK/);
  await expect(page.getByText(`referer=${local.base}/redirect`)).toBeVisible();
  await page.getByRole('checkbox', { name: 'Automatically follow redirects' }).click();
  await send(page);
  await expect(page.getByRole('status')).toHaveText(/^302 Found/);
  local.close();
  await exit(app);
});

test('Given the cookie jar, when a redirect sets a cookie, then the next request sends it; with the jar disabled it does not', async () => {
  const local = await server();
  const { app, page } = await guestWindow();
  await urlBox(page).fill(`${local.base}/redirect`);
  await send(page);
  await expect(page.getByText(/cookie=sid=1$/)).toBeVisible();
  await urlBox(page).fill(`${local.base}/final`);
  await page.getByRole('checkbox', { name: 'Disable cookie jar' }).click();
  await send(page);
  await expect(page.getByText(/cookie=none$/)).toBeVisible();
  local.close();
  await exit(app);
});

test('Given a timeout override, when the server is slower, then the request fails with a timeout', async () => {
  const local = await server();
  const { app, page } = await guestWindow();
  await page.getByRole('textbox', { name: 'Request timeout in ms' }).fill('200');
  await urlBox(page).fill(`${local.base}/slow`);
  await send(page);
  await expect(page.getByRole('status')).toContainText('No response within 200 ms');
  local.close();
  await exit(app);
});
