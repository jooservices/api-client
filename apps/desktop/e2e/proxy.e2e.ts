import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { startHttpProxy, type TestProxy } from '@api-client/testing';
import { expect, test, type Page } from '@playwright/test';
import { expectNoSeriousViolations } from './axe.js';
import { guest } from './collections-helpers.js';
import { rows } from './database.js';
import { exit, killAll } from './launch.js';

test.afterEach(killAll);

const settingsWindow = (page: Page): ReturnType<Page['getByRole']> => page.getByRole('dialog', { name: 'Settings' });

async function openProxy(page: Page): Promise<ReturnType<Page['getByRole']>> {
  await page.keyboard.press('ControlOrMeta+,');
  const window = settingsWindow(page);
  await expect(window).toBeVisible();
  await window.getByRole('tab', { name: 'Proxy' }).click();
  return window;
}

async function sendTo(page: Page, url: string): Promise<void> {
  await page.getByRole('textbox', { name: 'Request URL' }).fill(url);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
}

async function typeOption(window: ReturnType<Page['getByRole']>, label: string, value: string): Promise<void> {
  const box = window.getByLabel(label);
  await box.fill(value);
  await box.press('Enter');
}

async function origin(): Promise<{ server: Server; url: string }> {
  const server = createServer((_request, response) => {
    response.end('origin ok');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { server, url: `http://127.0.0.1:${String((server.address() as AddressInfo).port)}/` };
}

test('Given a custom proxy for 127.0.0.1, when a request is sent, then it goes through the proxy; when the host is in the bypass list, then it does not', async () => {
  const { server, url } = await origin();
  const proxy: TestProxy = await startHttpProxy();
  const { app, page, databasePath } = await guest();
  const window = await openProxy(page);
  await expect(window.getByRole('checkbox', { name: 'Use system proxy' })).toBeChecked();
  await expect(window.getByRole('checkbox', { name: 'Respect HTTP_PROXY, HTTPS_PROXY and NO_PROXY' })).toBeChecked();
  await expect(window.getByLabel('Proxy server')).toHaveCount(0);

  await window.getByRole('checkbox', { name: 'Use a custom proxy' }).check();
  await expectNoSeriousViolations(page, 'Settings > Proxy');
  await typeOption(window, 'Proxy server', '127.0.0.1');
  await typeOption(window, 'Proxy port', String(proxy.port));
  await window.getByRole('button', { name: 'Close' }).click();

  await sendTo(page, url);
  await expect(page.getByRole('status')).toContainText('200 OK');
  expect(proxy.seen).toEqual([`GET ${url}`]);

  await openProxy(page);
  await typeOption(settingsWindow(page), 'Proxy bypass list', 'localhost, 127.0.0.1');
  await settingsWindow(page).getByRole('button', { name: 'Close' }).click();
  await sendTo(page, url);
  await expect(page.getByRole('status')).toContainText('200 OK');
  expect(proxy.seen).toHaveLength(1);

  const stored = rows(databasePath, "SELECT key, value FROM app_setting WHERE key LIKE 'proxy.%' ORDER BY key") as {
    key: string;
    value: string;
  }[];
  expect(stored.map((row) => row.key)).toEqual(
    expect.arrayContaining(['proxy.bypass', 'proxy.customEnabled', 'proxy.host', 'proxy.port']),
  );
  await proxy.close();
  server.close();
  await exit(app);
});

test('Given a proxy that needs a user name and password, when they are stored, then the request is accepted and the password is never in the database in clear', async () => {
  const { server, url } = await origin();
  const proxy = await startHttpProxy({ credentials: 'ann:an-unusual-proxy-password' });
  const { app, page, databasePath } = await guest();
  const window = await openProxy(page);
  await window.getByRole('checkbox', { name: 'Use a custom proxy' }).check();
  await typeOption(window, 'Proxy server', '127.0.0.1');
  await typeOption(window, 'Proxy port', String(proxy.port));
  await window.getByRole('checkbox', { name: 'The proxy needs authentication' }).check();
  await typeOption(window, 'User name', 'ann');
  await expect(window.getByText('No password is stored.')).toBeVisible();
  await window.getByLabel('Proxy password').fill('an-unusual-proxy-password');
  await window.getByRole('button', { name: 'Save password' }).click();
  await expect(window.getByText('A password is stored.')).toBeVisible();
  await expect(window.getByLabel('Proxy password')).toHaveValue('');
  await window.getByRole('button', { name: 'Close' }).click();

  await sendTo(page, url);
  await expect(page.getByRole('status')).toContainText('200 OK');
  expect(proxy.authorizations).toEqual([`Basic ${Buffer.from('ann:an-unusual-proxy-password').toString('base64')}`]);
  const stored = rows(databasePath, 'SELECT password FROM proxy_credential') as { password: string }[];
  expect(stored).toHaveLength(1);
  expect(stored[0]?.password).toMatch(/^v1:/);
  expect(stored[0]?.password).not.toContain('an-unusual-proxy-password');

  await openProxy(page);
  await settingsWindow(page).getByRole('button', { name: 'Remove password' }).click();
  await expect(settingsWindow(page).getByText('No password is stored.')).toBeVisible();
  expect(rows(databasePath, 'SELECT password FROM proxy_credential')).toEqual([]);
  await proxy.close();
  server.close();
  await exit(app);
});

test('Given a request that fails because of the proxy settings, when it is sent, then the proxy error and its troubleshooting help are shown', async () => {
  const { server, url } = await origin();
  const unused = await startHttpProxy();
  const { port } = unused;
  await unused.close();
  const { app, page } = await guest();
  const window = await openProxy(page);
  await window.getByRole('checkbox', { name: 'Use a custom proxy' }).check();
  await typeOption(window, 'Proxy server', '127.0.0.1');
  await typeOption(window, 'Proxy port', String(port));
  await window.getByRole('button', { name: 'Close' }).click();

  await sendTo(page, url);
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('The proxy could not be used');
  await expect(alert).toContainText(`Could not connect to the proxy 127.0.0.1:${String(port)}`);
  await expect(alert.getByText('Troubleshooting help')).toBeVisible();
  await expect(alert).toContainText('Check Settings > Proxy');
  await expect(alert).toContainText('env -u HTTP_PROXY');
  await expect(alert).toContainText('set HTTP_PROXY=');
  server.close();
  await exit(app);
});
