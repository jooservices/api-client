import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:https';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Router } from '@api-client/ipc';
import type { Certificates } from '@api-client/network';
import type { KeychainStore } from '@api-client/profiles';
import type { SettingsService } from '@api-client/settings';
import { generate } from 'selfsigned';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTlsResolver, registerCertificateChannels } from './certificate-ipc.js';
import { createCertificates, createSession, createSettings } from './composition.js';
import type { TlsResolver } from './certificate-ipc.js';
import { registerExecution, type ExecutionHost } from './execution-ipc.js';
import { inProcessExecutor } from './test-support/in-process-executor.js';
import { ResponseBodies } from './response-bodies.js';

const emitted: unknown[] = [];

const host = (chosen: string[] = []): ExecutionHost => ({
  readFile: (path) => Promise.resolve(readFileSync(path)),
  boundary: () => 'b',
  emit: (_requestId, event) => {
    emitted.push(event);
  },
  chooseSavePath: () => Promise.resolve(undefined),
  copyFile: () => Promise.resolve(),
  chooseFiles: () => Promise.resolve(chosen),
  chooseDirectory: () => Promise.resolve(undefined),
  writeBodyFile: () => Promise.resolve('/tmp/x'),
});

const SERVER_NAMES = [
  { type: 2 as const, value: 'localhost' },
  { type: 7 as const, ip: '127.0.0.1' },
];

interface SendReply {
  readonly value: {
    readonly outcome: string;
    readonly error?: { readonly kind: string; readonly message: string };
    readonly response?: { readonly bodyFile: string; readonly network?: { readonly clientCertificate?: string } };
  };
}

interface Rig {
  readonly dir: string;
  readonly dbFile: string;
  readonly profileId: string;
  readonly certificates: Certificates;
  readonly settings: SettingsService;
  readonly url: string;
  readonly files: Readonly<Record<'ca' | 'crt' | 'key' | 'otherCa' | 'plain', string>>;
  call(channel: string, request: unknown): Promise<{ ok: boolean; value?: unknown; code?: string }>;
  send(): Promise<SendReply>;
}

let server: Server | undefined;

afterEach(() => {
  server?.closeAllConnections();
  server?.close();
  server = undefined;
  emitted.length = 0;
});

async function rig(chosen: string[] = []): Promise<Rig> {
  const dir = mkdtempSync(join(tmpdir(), 'apic-certificates-'));
  const ca = await generate([{ name: 'commonName', value: 'Test CA' }], {
    keySize: 2048,
    extensions: [{ name: 'basicConstraints', cA: true }],
  });
  const signer = { key: ca.private, cert: ca.cert };
  const serverPems = await generate([{ name: 'commonName', value: 'localhost' }], {
    keySize: 2048,
    ca: signer,
    extensions: [{ name: 'subjectAltName', altNames: SERVER_NAMES }],
  });
  const client = await generate([{ name: 'commonName', value: 'ipc-client' }], {
    keySize: 2048,
    ca: signer,
    extensions: [{ name: 'extKeyUsage', clientAuth: true }],
  });
  const other = await generate([{ name: 'commonName', value: 'Other CA' }], { keySize: 2048 });
  const files = {
    ca: join(dir, 'ca.pem'),
    crt: join(dir, 'client.crt'),
    key: join(dir, 'client.key'),
    otherCa: join(dir, 'other.pem'),
    plain: join(dir, 'plain.txt'),
  };
  writeFileSync(files.ca, `${other.cert}\n${ca.cert}`);
  writeFileSync(files.crt, client.cert);
  writeFileSync(files.key, client.private);
  writeFileSync(files.otherCa, other.cert);
  writeFileSync(files.plain, 'not a certificate');
  server = createServer(
    { key: serverPems.private, cert: serverPems.cert, ca: [ca.cert], requestCert: true, rejectUnauthorized: true },
    (request, response) => {
      const peer = (
        request.socket as unknown as { getPeerCertificate: () => { subject?: { CN?: string } } }
      ).getPeerCertificate();
      response.end(peer.subject?.CN ?? 'nobody');
    },
  );
  const listening = server;
  await new Promise<void>((resolve) => listening.listen(0, '127.0.0.1', resolve));
  const url = `https://localhost:${String((listening.address() as AddressInfo).port)}/`;
  const dbFile = join(dir, 'app.db');
  const env = { APICLIENT_DB: dbFile };
  const session = await createSession(env, {} as unknown as KeychainStore);
  const profileId = String(session.startGuest().profile?.id);
  const settings = createSettings(env);
  const certificates = createCertificates(env);
  const router = new Router({ isTrustedSender: () => true, onRejected: vi.fn() });
  const executionHost = host(chosen);
  registerExecution(
    router,
    inProcessExecutor(mkdtempSync(join(tmpdir(), 'apic-certificate-bodies-'))),
    executionHost,
    new ResponseBodies(),
    () => Promise.resolve(),
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    createTlsResolver(
      certificates,
      settings,
      () => profileId,
      (path) => executionHost.readFile(path),
    ),
  );
  registerCertificateChannels(router, certificates, executionHost, () => profileId);
  let n = 0;
  const call: Rig['call'] = async (channel, request) => await router.handle(channel, 'app://bundle/', request);
  return {
    dir,
    dbFile,
    profileId,
    certificates,
    settings,
    url,
    files,
    call,
    send: async () =>
      (await call('execution.send', {
        requestId: `r${String((n += 1))}`,
        method: 'GET',
        url,
        headers: [],
      })) as never,
  };
}

const bodyOf = (reply: SendReply): string => readFileSync(String(reply.value.response?.bodyFile), 'utf8');

describe('Settings > Certificates', () => {
  it('Given no certificate, when the list is read, then it is empty', async () => {
    const r = await rig();
    expect((await r.call('certificates.list', {})).value).toEqual({ certificates: [] });
  });

  it('Given a certificate with a passphrase, when it is saved and listed, then the passphrase is not returned and is not in the database file', async () => {
    const r = await rig();
    const saved = await r.call('certificates.save', {
      host: 'API.test',
      port: 8443,
      crtPath: r.files.crt,
      keyPath: r.files.key,
      passphrase: 'a-very-unusual-passphrase',
    });
    expect(saved.value).toMatchObject({ ok: true, certificate: { host: 'api.test', port: 8443, hasPassphrase: true } });
    const listed = (await r.call('certificates.list', {})).value as { certificates: unknown[] };
    expect(listed.certificates).toHaveLength(1);
    expect(JSON.stringify(listed)).not.toContain('a-very-unusual-passphrase');
    expect(readFileSync(r.dbFile).includes('a-very-unusual-passphrase')).toBe(false);
  });

  it('Given a saved certificate, when it is edited and removed, then the list follows and removing twice says nothing was removed', async () => {
    const r = await rig();
    const first = (await r.call('certificates.save', { host: 'a.test', pfxPath: '/a.pfx' })).value as {
      certificate: { id: string };
    };
    const { id } = first.certificate;
    const edited = await r.call('certificates.save', { id, host: 'b.test', pfxPath: '/b.pfx' });
    expect(edited.value).toMatchObject({ ok: true, certificate: { id, host: 'b.test', pfxPath: '/b.pfx' } });
    expect((await r.call('certificates.remove', { id })).value).toEqual({ removed: true });
    expect((await r.call('certificates.remove', { id })).value).toEqual({ removed: false });
    expect((await r.call('certificates.list', {})).value).toEqual({ certificates: [] });
  });

  it('Given invalid input, when it is saved, then the problem is returned and nothing is stored', async () => {
    const r = await rig();
    expect((await r.call('certificates.save', { host: 'a.test' })).value).toEqual({
      ok: false,
      problem: 'FILES_REQUIRED',
    });
    expect((await r.call('certificates.save', { host: 'a b', pfxPath: '/a.pfx' })).value).toEqual({
      ok: false,
      problem: 'HOST_INVALID',
    });
    expect((await r.call('certificates.list', {})).value).toEqual({ certificates: [] });
  });

  it('Given the file dialog, when a file is chosen or the dialog is cancelled, then the path or nothing is returned', async () => {
    expect((await (await rig(['/x/client.crt'])).call('certificates.chooseFile', {})).value).toEqual({
      path: '/x/client.crt',
    });
    expect((await (await rig()).call('certificates.chooseFile', {})).value).toEqual({});
  });

  it('Given an edit of a certificate that does not exist, when it is saved, then the call fails', async () => {
    const r = await rig();
    const reply = await r.call('certificates.save', { id: 'nope', host: 'a.test', pfxPath: '/a.pfx' });
    expect(reply.ok).toBe(false);
  });
});

describe('the certificates of a send', () => {
  it('Given a mutual-TLS server and no certificate, when a request is sent, then it fails with a TLS error', async () => {
    const r = await rig();
    const reply = await r.send();
    expect(reply.value.outcome).toBe('failed');
    expect(reply.value.error?.kind).toBe('tls');
  });

  it('Given the CA file switched on and a client certificate for the host and port, when a request is sent, then the server verifies, accepts the certificate and the response names it', async () => {
    const r = await rig();
    r.settings.update(r.profileId, 'certificates.caPath', r.files.ca);
    r.settings.update(r.profileId, 'certificates.caEnabled', true);
    const port = Number(new URL(r.url).port);
    await r.call('certificates.save', { host: 'localhost', port, crtPath: r.files.crt, keyPath: r.files.key });
    const reply = await r.send();
    expect(reply.value.outcome).toBe('completed');
    expect(bodyOf(reply)).toBe('ipc-client');
    expect(reply.value.response?.network?.clientCertificate).toBe(`localhost:${String(port)}`);
  });

  it('Given the CA option off, when a request is sent, then the CA file is not used', async () => {
    const r = await rig();
    r.settings.update(r.profileId, 'certificates.caPath', r.files.ca);
    await r.call('certificates.save', { host: 'localhost', crtPath: r.files.crt, keyPath: r.files.key });
    const reply = await r.send();
    expect(reply.value.error?.kind).toBe('tls');
  });

  it('Given the CA option on and no file chosen, when a request is sent, then it is sent without a CA file', async () => {
    const r = await rig();
    r.settings.update(r.profileId, 'certificates.caEnabled', true);
    const reply = await r.send();
    expect(reply.value.error?.kind).toBe('tls');
  });

  it('Given a CA file that cannot be read, when a request is sent, then it fails before the network and names the file', async () => {
    const r = await rig();
    const missing = join(r.dir, 'missing.pem');
    r.settings.update(r.profileId, 'certificates.caPath', missing);
    r.settings.update(r.profileId, 'certificates.caEnabled', true);
    const reply = await r.send();
    expect(reply.value).toMatchObject({
      outcome: 'failed',
      error: { kind: 'invalid', message: `The certificate file "${missing}" could not be read.` },
    });
    expect(emitted.at(-1)).toMatchObject({ type: 'error', kind: 'invalid' });
  });

  it('Given a CA file without a certificate, when a request is sent, then it fails and says so', async () => {
    const r = await rig();
    r.settings.update(r.profileId, 'certificates.caPath', r.files.plain);
    r.settings.update(r.profileId, 'certificates.caEnabled', true);
    const reply = await r.send();
    expect(reply.value.error?.message).toBe(`The file "${r.files.plain}" holds no certificate.`);
  });

  it('Given a client certificate whose file is gone, when a request is sent, then it fails and names the file', async () => {
    const r = await rig();
    await r.call('certificates.save', { host: 'localhost', crtPath: join(r.dir, 'gone.crt'), keyPath: r.files.key });
    const reply = await r.send();
    expect(reply.value.error?.message).toContain('gone.crt');
  });

  it('Given a certificate service that fails for another reason, when a certificate is saved or removed, then the call fails and nothing is reported as invalid', async () => {
    const broken = {
      add: () => {
        throw new Error('disk full');
      },
      update: () => {
        throw new Error('disk full');
      },
      remove: () => {
        throw new Error('disk full');
      },
      list: () => [],
    } as unknown as Certificates;
    const router = new Router({ isTrustedSender: () => true, onRejected: vi.fn() });
    registerCertificateChannels(router, broken, host(), () => 'p');
    for (const [channel, request] of [
      ['certificates.save', { host: 'a.test', pfxPath: '/a.pfx' }],
      ['certificates.remove', { id: 'c1' }],
    ] as const) {
      expect((await router.handle(channel, 'app://bundle/', request)).ok).toBe(false);
    }
  });

  it('Given a certificate resolver that fails for another reason, when a request is sent, then the send fails and the error is not mistaken for a bad file', async () => {
    const router = new Router({ isTrustedSender: () => true, onRejected: vi.fn() });
    const failing: TlsResolver = () => Promise.reject(new Error('unexpected'));
    registerExecution(
      router,
      inProcessExecutor(mkdtempSync(join(tmpdir(), 'apic-certificate-bodies-'))),
      host(),
      new ResponseBodies(),
      () => Promise.resolve(),
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      failing,
    );
    const reply = await router.handle('execution.send', 'app://bundle/', {
      requestId: 'r1',
      method: 'GET',
      url: 'https://localhost:1/',
      headers: [],
    });
    expect(reply.ok).toBe(false);
  });

  it('Given a passphrase and no open session for the profile, when a certificate is stored, then it is refused and nothing is written', async () => {
    const r = await rig();
    const env = { APICLIENT_DB: r.dbFile };
    expect(() =>
      createCertificates(env).add('nobody', { host: 'a.test', pfxPath: '/a.pfx', passphrase: 'secret-words' }),
    ).toThrow('There is no open session to decrypt the certificate passphrases.');
    expect(readFileSync(r.dbFile).includes('secret-words')).toBe(false);
  });

  it('Given settings that hold no CA options and no certificate, when the certificates are asked for, then there are none', async () => {
    const none = createTlsResolver(
      { secrets: () => [] } as unknown as Certificates,
      { get: () => ({}) } as unknown as SettingsService,
      () => 'p',
      () => Promise.reject(new Error('unused')),
    );
    expect(await none()).toBeUndefined();
  });

  it('Given a window without an open session, when the certificates are asked for, then there are none', async () => {
    const none = createTlsResolver(
      {} as unknown as Certificates,
      {} as unknown as SettingsService,
      () => undefined,
      () => Promise.reject(new Error('unused')),
    );
    expect(await none()).toBeUndefined();
  });
});
