import { mkdtempSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:https';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { generate } from 'selfsigned';
import { expectNoSeriousViolations } from './axe.js';
import { guest } from './collections-helpers.js';
import { rows } from './database.js';
import { exit, killAll } from './launch.js';

test.afterEach(killAll);

interface Authority {
  readonly server: Server;
  readonly url: string;
  readonly port: number;
  readonly files: { readonly ca: string; readonly crt: string; readonly key: string };
}

/** A private authority, a server that asks for a client certificate and a client certificate, all made for the test. */
async function mutualServer(): Promise<Authority> {
  const ca = await generate([{ name: 'commonName', value: 'E2E CA' }], {
    keySize: 2048,
    extensions: [{ name: 'basicConstraints', cA: true }],
  });
  const signer = { key: ca.private, cert: ca.cert };
  const names = [
    { type: 2 as const, value: 'localhost' },
    { type: 7 as const, ip: '127.0.0.1' },
  ];
  const serverPems = await generate([{ name: 'commonName', value: 'localhost' }], {
    keySize: 2048,
    ca: signer,
    extensions: [{ name: 'subjectAltName', altNames: names }],
  });
  const client = await generate([{ name: 'commonName', value: 'e2e-client' }], {
    keySize: 2048,
    ca: signer,
    extensions: [{ name: 'extKeyUsage', clientAuth: true }],
  });
  const folder = mkdtempSync(join(tmpdir(), 'apic-certificates-e2e-'));
  const files = { ca: join(folder, 'ca.pem'), crt: join(folder, 'client.crt'), key: join(folder, 'client.key') };
  writeFileSync(files.ca, ca.cert);
  writeFileSync(files.crt, client.cert);
  writeFileSync(files.key, client.private);
  const server = createServer(
    { key: serverPems.private, cert: serverPems.cert, ca: [ca.cert], requestCert: true, rejectUnauthorized: true },
    (_request, response) => {
      response.end('mutual tls ok');
    },
  );
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as AddressInfo).port;
  return { server, url: `https://localhost:${String(port)}/`, port, files };
}

const settingsWindow = (page: Page): ReturnType<Page['getByRole']> => page.getByRole('dialog', { name: 'Settings' });

async function openCertificates(page: Page): Promise<ReturnType<Page['getByRole']>> {
  await page.keyboard.press('ControlOrMeta+,');
  const window = settingsWindow(page);
  await expect(window).toBeVisible();
  await window.getByRole('tab', { name: 'Certificates' }).click();
  return window;
}

async function sendTo(page: Page, url: string): Promise<void> {
  await page.getByRole('textbox', { name: 'Request URL' }).fill(url);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
}

test('Given a private authority and a server that needs a client certificate, when the CA file and a certificate for the host and port are added, then the request verifies, the server accepts it and the network details name the certificate', async () => {
  const { server, url, port, files } = await mutualServer();
  const { app, page, databasePath } = await guest();
  let window = await openCertificates(page);

  await sendTo(page, url);
  await expect(page.getByRole('alert')).toContainText('The secure connection failed');
  await window.getByRole('button', { name: 'Close' }).click();

  await openCertificates(page);
  window = settingsWindow(page);
  await window.getByLabel('CA certificates file (PEM)').fill(files.ca);
  await window.getByLabel('CA certificates file (PEM)').press('Enter');
  await window.getByRole('checkbox', { name: 'CA certificates' }).check();
  await window.getByRole('button', { name: 'Add Certificate' }).click();
  await window.getByLabel('Host').fill('LocalHost');
  await window.getByLabel('Port (optional)').fill(String(port));
  await window.getByRole('textbox', { name: 'CRT file', exact: true }).fill(files.crt);
  await window.getByRole('textbox', { name: 'KEY file', exact: true }).fill(files.key);
  await window.getByLabel('Passphrase').fill('not-needed-but-stored');
  await window.getByRole('button', { name: 'Save certificate' }).click();
  await expect(window.getByText('localhost', { exact: true })).toBeVisible();
  await expect(window.getByText('Passphrase set')).toBeVisible();
  const stored = rows(databasePath, 'SELECT host, port, passphrase FROM client_certificate') as {
    host: string;
    port: number;
    passphrase: string;
  }[];
  expect(stored).toHaveLength(1);
  expect(stored[0]).toMatchObject({ host: 'localhost', port });
  expect(stored[0]?.passphrase).toMatch(/^v1:/);
  expect(stored[0]?.passphrase).not.toContain('not-needed-but-stored');
  await window.getByRole('button', { name: 'Close' }).click();

  await sendTo(page, url);
  await expect(page.getByRole('status')).toContainText('200 OK');
  await page.getByLabel('Network', { exact: true }).hover();
  await expect(page.getByLabel('Network details')).toContainText(`Client certificatelocalhost:${String(port)}`);
  await expect(page.getByLabel('Network details')).toContainText('Certificate issuerE2E CA');
  server.closeAllConnections();
  server.close();
  await exit(app);
});

test('Given a client certificate, when it is edited and removed, then the list and the database follow, and a duplicate host and port is refused', async () => {
  const { app, page, databasePath } = await guest();
  const window = await openCertificates(page);
  await window.getByRole('button', { name: 'Add Certificate' }).click();
  await expectNoSeriousViolations(page, 'Settings > Certificates');
  await window.getByLabel('Host').fill('api.example.test');
  await window.getByRole('textbox', { name: 'PFX file', exact: true }).fill('/certificates/api.pfx');
  await window.getByRole('button', { name: 'Save certificate' }).click();
  await expect(window.getByText('api.example.test', { exact: true })).toBeVisible();

  await window.getByRole('button', { name: 'Add Certificate' }).click();
  await window.getByLabel('Host').fill('api.example.test');
  await window.getByRole('textbox', { name: 'PFX file', exact: true }).fill('/certificates/other.pfx');
  await window.getByRole('button', { name: 'Save certificate' }).click();
  await expect(window.getByRole('alert')).toHaveText('There is already a certificate for this host and port.');
  await window.getByRole('button', { name: 'Cancel' }).click();

  await window.getByRole('button', { name: 'Edit api.example.test' }).click();
  await window.getByLabel('Host').fill('*.example.test');
  await window.getByLabel('Port (optional)').fill('8443');
  await window.getByRole('button', { name: 'Save certificate' }).click();
  await expect(window.getByText('*.example.test', { exact: true })).toBeVisible();
  expect(rows(databasePath, 'SELECT host, port, pfx_path FROM client_certificate')).toEqual([
    { host: '*.example.test', port: 8443, pfx_path: '/certificates/api.pfx' },
  ]);

  await window.getByRole('button', { name: 'Remove *.example.test' }).click();
  await expect(window.getByText('No client certificate yet.')).toBeVisible();
  expect(rows(databasePath, 'SELECT host FROM client_certificate')).toEqual([]);
  await exit(app);
});
