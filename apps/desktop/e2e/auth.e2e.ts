import { expect, test, type Page } from '@playwright/test';
import { newCollection, saveInto } from './collections-helpers.js';
import { echoServer } from './echo-server.js';
import { closeEditor, makeEnvironment, pick } from './environment-helpers.js';
import { exit, launch } from './launch.js';

async function guestWindow(): Promise<Awaited<ReturnType<typeof launch>>> {
  const launched = await launch();
  await launched.page.getByRole('button', { name: 'Continue as guest' }).click();
  await expect(launched.page.getByRole('navigation', { name: 'Sidebar' })).toBeVisible();
  await launched.page
    .getByRole('tab', { name: /Untitled Request/ })
    .first()
    .waitFor();
  return launched;
}

const requestPart = (page: Page, name: string | RegExp): ReturnType<Page['getByRole']> =>
  page.getByRole('tablist', { name: 'Request parts' }).getByRole('tab', { name });

const UNAVAILABLE = ' (not available yet)';

test('Given a collection with Bearer {{token}} and a request that inherits, then the request names the parent, Edit in parent opens it, the parent auth is sent and the request can override it', async () => {
  const local = await echoServer();
  const { app, page } = await guestWindow();
  await makeEnvironment(page, 'Dev', 'token', 'from-env');
  await closeEditor(page);
  await pick(page, 'Dev');
  await page.getByRole('tab', { name: 'Collections' }).click();

  // The collection: every type is listed with help and a link, a collection cannot inherit.
  await newCollection(page, 'Shop');
  const shop = page.getByRole('region', { name: 'Collection Shop' });
  await shop.getByRole('tab', { name: 'Authorization' }).click();
  const type = shop.getByLabel('Auth Type');
  await expect(type.getByRole('option')).toHaveText([
    'No Auth',
    'API Key',
    'Bearer Token',
    'JWT Bearer',
    'Basic Auth',
    `Digest Auth${UNAVAILABLE}`,
    `OAuth 1.0${UNAVAILABLE}`,
    `OAuth 2.0${UNAVAILABLE}`,
    `Hawk Authentication${UNAVAILABLE}`,
    `AWS Signature${UNAVAILABLE}`,
    `NTLM Authentication${UNAVAILABLE}`,
    `Akamai EdgeGrid${UNAVAILABLE}`,
    'ASAP (Atlassian)',
  ]);
  await expect(shop.getByRole('link', { name: 'Learn more' })).toHaveAttribute('href', /^https:\/\//);
  await type.selectOption('bearer');
  await expect(shop.getByText('Sends the token in an Authorization header.')).toBeVisible();

  // A secret field is masked with a reveal toggle and takes a variable.
  const token = shop.getByRole('textbox', { name: 'Token' });
  await expect(token).toHaveAttribute('type', 'password');
  await token.fill('{{token}}');
  await shop.getByRole('button', { name: 'Show Token' }).click();
  await expect(token).toHaveAttribute('type', 'text');
  await expect(token).toHaveValue('{{token}}');
  await shop.getByRole('button', { name: 'Hide Token' }).click();
  await expect(token).toHaveAttribute('type', 'password');

  // The request: it inherits, so the tab names the parent that provides auth.
  await page
    .getByRole('tab', { name: /Untitled Request/ })
    .first()
    .click();
  await page.getByRole('textbox', { name: 'Request URL' }).fill(`${local.base}/echo`);
  await saveInto(page, 'Shop', 'List');
  const request = page.getByRole('tabpanel', { name: 'List' });
  await requestPart(page, 'Authorization').click();
  await expect(request.getByLabel('Auth Type')).toHaveValue('inherit');
  await expect(page.getByText('Inherits authorization from the collection "Shop".')).toBeVisible();

  // The generated header shows in the hidden headers with origin Authorization.
  await requestPart(page, /^Headers/).click();
  await page.getByLabel('Hidden headers').check();
  const generated = page.getByRole('row').filter({ hasText: 'Bearer {{token}}' });
  await expect(generated).toContainText('Authorization');
  await expect(generated.locator('td[title^="Set by auth"]')).toHaveCount(1);

  // The parent's auth is sent, with the variable put in.
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByRole('status').first()).toContainText('200 OK');
  expect(String(local.last().headers.authorization)).toBe('Bearer from-env');

  // Edit in parent opens the collection on its Authorization tab.
  await requestPart(page, 'Authorization').click();
  await page.getByRole('button', { name: 'Edit in parent' }).click();
  await expect(shop.getByRole('tab', { name: 'Authorization', selected: true })).toBeVisible();
  await expect(shop.getByLabel('Auth Type')).toHaveValue('bearer');

  // Choosing another type on the request overrides the parent.
  await page.getByRole('tab', { name: /List/ }).first().click();
  await requestPart(page, 'Authorization').click();
  await request.getByLabel('Auth Type').selectOption('bearer');
  await request.getByRole('textbox', { name: 'Token' }).fill('mine');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect.poll(() => String(local.last().headers.authorization)).toBe('Bearer mine');

  // JWT Bearer signs a token over the payload with the secret.
  await request.getByLabel('Auth Type').selectOption('jwt');
  await request.getByRole('textbox', { name: 'Secret' }).fill('s3cret');
  await request.getByRole('textbox', { name: 'Payload (JSON)' }).fill('{"user":"ann"}');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect.poll(() => String(local.last().headers.authorization)).toMatch(/^Bearer ey/);
  const claimsPart = String(local.last().headers.authorization).split('.')[1] ?? '';
  expect(JSON.parse(Buffer.from(claimsPart, 'base64url').toString())).toEqual({ user: 'ann' });

  // No Auth on the request sends nothing.
  await request.getByLabel('Auth Type').selectOption('none');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect.poll(() => local.last().headers.authorization).toBeUndefined();

  local.close();
  await exit(app);
});
