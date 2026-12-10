import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer as createHttps, type Server } from 'node:https';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { constants } from 'node:crypto';
import { DEFAULT_HTTP_OPTIONS, type TlsMaterialForUrl } from '@api-client/execution';
import { TlsMaterials } from '@api-client/network';
import { startCorpusServer } from '@api-client/testing';
import { generate } from 'selfsigned';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { tlsOptions } from './tls-options.js';
import { HttpAdapter } from '../index.js';
import { context, drain } from './adapter-harness.js';

const adapterWith = (material: TlsMaterials): HttpAdapter => new HttpAdapter({ tlsFor: () => material });

const SERVER_NAMES = [
  { type: 2 as const, value: 'localhost' },
  { type: 7 as const, ip: '127.0.0.1' },
];

/** A private authority that signs a server certificate and a client certificate; all of it made at test time. */
async function authority(): Promise<{
  ca: string;
  server: { key: string; cert: string };
  client: { key: string; cert: string; encryptedKey: string; encryptedCert: string };
  otherCa: string;
}> {
  const caPems = await generate([{ name: 'commonName', value: 'Test CA' }], {
    keySize: 2048,
    extensions: [{ name: 'basicConstraints', cA: true }],
  });
  const signer = { key: caPems.private, cert: caPems.cert };
  const server = await generate([{ name: 'commonName', value: 'localhost' }], {
    keySize: 2048,
    ca: signer,
    extensions: [{ name: 'subjectAltName', altNames: SERVER_NAMES }],
  });
  const client = await generate([{ name: 'commonName', value: 'client-one' }], {
    keySize: 2048,
    ca: signer,
    extensions: [{ name: 'extKeyUsage', clientAuth: true }],
  });
  const locked = await generate([{ name: 'commonName', value: 'client-one' }], {
    keySize: 2048,
    ca: signer,
    passphrase: 'open sesame',
    extensions: [{ name: 'extKeyUsage', clientAuth: true }],
  });
  const other = await generate([{ name: 'commonName', value: 'Other CA' }], {
    keySize: 2048,
    extensions: [{ name: 'basicConstraints', cA: true }],
  });
  return {
    ca: caPems.cert,
    server: { key: server.private, cert: server.cert },
    client: { key: client.private, cert: client.cert, encryptedKey: locked.private, encryptedCert: locked.cert },
    otherCa: other.cert,
  };
}

function listen(server: Server): Promise<string> {
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve(`https://localhost:${String((server.address() as AddressInfo).port)}/`);
    });
  });
}

describe('CA certificates', () => {
  let pems: Awaited<ReturnType<typeof authority>>;
  let server: Server;
  let url: string;
  beforeAll(async () => {
    pems = await authority();
    server = createHttps(pems.server, (_request, response) => {
      response.end('ok');
    });
    url = await listen(server);
  });
  afterAll(() => {
    server.closeAllConnections();
    server.close();
  });

  it('Given a server signed by a private authority and no CA added, when it runs, then the authority is unknown', async () => {
    const events = await drain(new HttpAdapter(), context(url));
    expect(events.at(-1)).toMatchObject({ type: 'error', kind: 'tls', code: 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' });
  });

  it('Given a PEM with several certificates that holds the authority, when it runs, then the server verifies and the request completes', async () => {
    const bundle = `${pems.otherCa}\n${pems.ca}`;
    const events = await drain(adapterWith(new TlsMaterials({ ca: [bundle], clients: [] })), context(url));
    expect(events.at(-1)).toMatchObject({ type: 'completed' });
    expect(events.find((event) => event.type === 'headers')).toMatchObject({
      network: { certificate: { subject: 'localhost', issuer: 'Test CA' } },
    });
  });

  it('Given a PEM with only another authority, when it runs, then the server is still not trusted', async () => {
    const events = await drain(adapterWith(new TlsMaterials({ ca: [pems.otherCa], clients: [] })), context(url));
    expect(events.at(-1)).toMatchObject({ type: 'error', kind: 'tls' });
  });
});

describe('client certificates', () => {
  let pems: Awaited<ReturnType<typeof authority>>;
  let server: Server;
  let url: string;
  const seen: (string | undefined)[] = [];
  beforeAll(async () => {
    pems = await authority();
    server = createHttps(
      { ...pems.server, ca: [pems.ca], requestCert: true, rejectUnauthorized: true },
      (request, response) => {
        const peer = (
          request.socket as unknown as { getPeerCertificate: () => { subject?: { CN?: string } } }
        ).getPeerCertificate();
        seen.push(peer.subject?.CN);
        response.end('mutual');
      },
    );
    url = await listen(server);
  });
  afterAll(() => {
    server.closeAllConnections();
    server.close();
  });

  const material = (clients: ConstructorParameters<typeof TlsMaterials>[0]['clients']): TlsMaterials =>
    new TlsMaterials({ ca: [pems.ca], clients });
  const entry = (host: string, port?: number): { id: string; host: string; hasPassphrase: boolean; port?: number } => ({
    id: 'c1',
    host,
    hasPassphrase: false,
    ...(port === undefined ? {} : { port }),
  });

  it('Given a mutual-TLS server and no client certificate, when it runs, then the handshake is refused', async () => {
    const events = await drain(adapterWith(material([])), context(url));
    expect(events.at(-1)).toMatchObject({ type: 'error' });
    expect(events.find((event) => event.type === 'headers')).toBeUndefined();
  });

  it('Given a CRT and a KEY for the host and port, when it runs, then the server accepts, sees the certificate and the response names the certificate used', async () => {
    const port = Number(new URL(url).port);
    const events = await drain(
      adapterWith(material([{ certificate: entry('localhost', port), cert: pems.client.cert, key: pems.client.key }])),
      context(url),
    );
    expect(events.at(-1)).toMatchObject({ type: 'completed' });
    expect(seen.at(-1)).toBe('client-one');
    expect(events.find((event) => event.type === 'headers')).toMatchObject({
      network: { clientCertificate: `localhost:${String(port)}` },
    });
  });

  it('Given a wildcard host with an encrypted key and its passphrase, when it runs, then the server accepts the certificate', async () => {
    const events = await drain(
      adapterWith(
        material([
          {
            certificate: entry('*.invalid-wildcard.test'),
            cert: pems.client.encryptedCert,
            key: pems.client.encryptedKey,
            passphrase: 'open sesame',
          },
          {
            certificate: { ...entry('localhost'), id: 'c2', hasPassphrase: true },
            cert: pems.client.encryptedCert,
            key: pems.client.encryptedKey,
            passphrase: 'open sesame',
          },
        ]),
      ),
      context(url),
    );
    expect(events.at(-1)).toMatchObject({ type: 'completed' });
    expect(events.find((event) => event.type === 'headers')).toMatchObject({
      network: { clientCertificate: 'localhost' },
    });
  });

  it('Given an encrypted key and a wrong passphrase, when it runs, then the request fails with an error', async () => {
    const events = await drain(
      adapterWith(
        material([
          {
            certificate: entry('localhost'),
            cert: pems.client.encryptedCert,
            key: pems.client.encryptedKey,
            passphrase: 'wrong',
          },
        ]),
      ),
      context(url),
    );
    expect(events.at(-1)).toMatchObject({ type: 'error' });
  });

  it('Given a certificate for another port, when it runs, then it is not presented and the server refuses', async () => {
    const events = await drain(
      adapterWith(material([{ certificate: entry('localhost', 1), cert: pems.client.cert, key: pems.client.key }])),
      context(url),
    );
    expect(events.at(-1)).toMatchObject({ type: 'error' });
  });

  it('Given a client certificate for a host and a plain http request to it, when it runs, then no certificate is reported', async () => {
    const plain = new HttpAdapter({
      tlsFor: () => ({
        forUrl: (): TlsMaterialForUrl => ({ certificateLabel: 'localhost', cert: 'x', key: 'y' }),
      }),
    });
    const corpus = await startCorpusServer();
    const events = await drain(plain, context(`${corpus.baseUrl}/echo`));
    await corpus.close();
    expect(events.find((event) => event.type === 'headers')).toBeDefined();
    expect(JSON.stringify(events.find((event) => event.type === 'headers'))).not.toContain('clientCertificate');
  });
});

describe('PFX client certificates', () => {
  const openssl = ((): boolean => {
    try {
      execFileSync('openssl', ['version'], { stdio: 'ignore' });
      return true;
    } catch {
      return false;
    }
  })();
  let folder = '';
  let server: Server | undefined;
  let url = '';
  let pfx = Buffer.alloc(0);
  let caPem = '';
  beforeAll(async () => {
    if (!openssl) return;
    const pems = await authority();
    folder = mkdtempSync(join(tmpdir(), 'api-client-pfx-'));
    writeFileSync(join(folder, 'client.crt'), pems.client.cert);
    writeFileSync(join(folder, 'client.key'), pems.client.key);
    execFileSync('openssl', [
      'pkcs12',
      '-export',
      '-inkey',
      join(folder, 'client.key'),
      '-in',
      join(folder, 'client.crt'),
      '-out',
      join(folder, 'client.pfx'),
      '-passout',
      'pass:pfx-pass',
    ]);
    pfx = readFileSync(join(folder, 'client.pfx'));
    server = createHttps({ ...pems.server, ca: [pems.ca], requestCert: true, rejectUnauthorized: true }, (_q, r) => {
      r.end('mutual');
    });
    url = await listen(server);
    caPem = pems.ca;
  });
  afterAll(() => {
    server?.closeAllConnections();
    server?.close();
    if (folder !== '') rmSync(folder, { recursive: true, force: true });
  });

  it.skipIf(!openssl)(
    'Given a PFX file and its passphrase, when it runs, then the server accepts the certificate',
    async () => {
      const events = await drain(
        adapterWith(
          new TlsMaterials({
            ca: [caPem],
            clients: [
              {
                certificate: { id: 'p', host: 'localhost', pfxPath: '/client.pfx', hasPassphrase: true },
                pfx,
                passphrase: 'pfx-pass',
              },
            ],
          }),
        ),
        context(url),
      );
      expect(events.at(-1)).toMatchObject({ type: 'completed' });
    },
  );
});

describe('the options of the handshake', () => {
  it('Given no certificate material, when the options are built, then none of its fields is set', () => {
    expect(tlsOptions(undefined, DEFAULT_HTTP_OPTIONS)).toEqual({});
  });

  it('Given an authority, a certificate with a key and a passphrase, when the options are built, then Node’s own authorities stay trusted and the rest is passed through', () => {
    const options = tlsOptions(undefined, DEFAULT_HTTP_OPTIONS, {
      ca: ['EXTRA'],
      cert: 'CRT',
      key: 'KEY',
      passphrase: 'pw',
    });
    expect(options.ca?.at(-1)).toBe('EXTRA');
    expect(options.ca?.length).toBeGreaterThan(1);
    expect(options).toMatchObject({ cert: 'CRT', key: 'KEY', passphrase: 'pw' });
  });

  it('Given a PFX, when the options are built, then it is a Buffer with the same bytes', () => {
    const options = tlsOptions(undefined, DEFAULT_HTTP_OPTIONS, { pfx: new Uint8Array([1, 2, 3]) });
    expect(Buffer.isBuffer(options.pfx)).toBe(true);
    expect([...(options.pfx ?? [])]).toEqual([1, 2, 3]);
  });

  it('Given verification off and a disabled protocol with certificates, when the options are built, then all of them are kept', () => {
    const options = tlsOptions(
      false,
      { ...DEFAULT_HTTP_OPTIONS, disabledTlsProtocols: ['TLSv1'] },
      { cert: 'CRT', key: 'KEY' },
    );
    expect(options).toMatchObject({ rejectUnauthorized: false, secureOptions: constants.SSL_OP_NO_TLSv1, cert: 'CRT' });
  });
});
