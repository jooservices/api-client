import { generateDataKey } from '@api-client/crypto';
import { profileMigrations } from '@api-client/profiles';
import { createTestDatabase } from '@api-client/testing';
import { describe, expect, it } from 'vitest';
import { SqliteCertificateRepository, networkMigrations } from './adapters/index.js';
import {
  CertificateFileError,
  CertificateNotFoundError,
  Certificates,
  InvalidCertificateError,
  TlsMaterials,
  certificateFor,
  certificateLabel,
  checkCertificateInput,
  effectivePort,
  hostMatches,
  loadTlsMaterial,
  normalizeCertificateHost,
  type CertificateProblem,
  type ClientCertificate,
  type ClientCertificateInput,
  type ClientCertificateSecret,
} from './index.js';

const url = (text: string): URL => new URL(text);

const certificate = (extra: Partial<ClientCertificate> = {}): ClientCertificate => ({
  id: 'c',
  host: 'api.test',
  crtPath: '/c.crt',
  keyPath: '/c.key',
  hasPassphrase: false,
  ...extra,
});

const pfxCertificate = (id: string, host: string, pfxPath: string): ClientCertificate => ({
  id,
  host,
  pfxPath,
  hasPassphrase: false,
});

function problemOf(action: () => unknown): CertificateProblem {
  try {
    action();
  } catch (error) {
    if (error instanceof InvalidCertificateError) return error.problem;
  }
  throw new Error('An InvalidCertificateError was expected.');
}

describe('host and port matching', () => {
  it('Given a host pattern, when matched, then an exact name matches only itself, case-insensitively', () => {
    expect(hostMatches('api.test', 'api.test')).toBe(true);
    expect(hostMatches('api.test', 'API.test')).toBe(true);
    expect(hostMatches('api.test', 'www.api.test')).toBe(false);
    expect(hostMatches('api.test', 'other.test')).toBe(false);
  });

  it('Given a wildcard pattern, when matched, then every name below the domain matches but the domain itself does not', () => {
    expect(hostMatches('*.api.test', 'a.api.test')).toBe(true);
    expect(hostMatches('*.api.test', 'a.b.api.test')).toBe(true);
    expect(hostMatches('*.api.test', 'api.test')).toBe(false);
    expect(hostMatches('*.api.test', 'xapi.test')).toBe(false);
    expect(hostMatches('*.api.test', '.api.test')).toBe(false);
  });

  it('Given URLs, when the port is read, then the one named wins and otherwise the one of the scheme is used', () => {
    expect(effectivePort(url('https://a.test:8443/'))).toBe(8443);
    expect(effectivePort(url('https://a.test/'))).toBe(443);
    expect(effectivePort(url('http://a.test/'))).toBe(80);
  });

  it('Given certificates with and without a port, when one is chosen for a URL, then the port must fit and none fits another port', () => {
    const any = certificate({ id: 'any' });
    const only = certificate({ id: 'only', port: 8443 });
    expect(certificateFor([any, only], url('https://api.test:8443/'))?.id).toBe('only');
    expect(certificateFor([any, only], url('https://api.test/'))?.id).toBe('any');
    expect(certificateFor([only], url('https://api.test/'))).toBeUndefined();
    expect(certificateFor([any], url('https://other.test/'))).toBeUndefined();
  });

  it('Given an exact and a wildcard certificate, when both fit, then the exact host wins whatever the order', () => {
    const wildcard = certificate({ id: 'wild', host: '*.api.test', port: 443 });
    const exact = certificate({ id: 'exact', host: 'a.api.test' });
    expect(certificateFor([wildcard, exact], url('https://a.api.test/'))?.id).toBe('exact');
    expect(certificateFor([exact, wildcard], url('https://a.api.test/'))?.id).toBe('exact');
    expect(certificateFor([exact, wildcard], url('https://b.api.test/'))?.id).toBe('wild');
  });

  it('Given certificates, when named, then the label is the host and the port when there is one', () => {
    expect(certificateLabel(certificate({ host: '*.api.test' }))).toBe('*.api.test');
    expect(certificateLabel(certificate({ port: 8443 }))).toBe('api.test:8443');
  });
});

describe('what a person may enter', () => {
  it('Given a host, when normalised, then it is lower case and a plain name or a wildcard is kept', () => {
    expect(normalizeCertificateHost(' API.Test ')).toBe('api.test');
    expect(normalizeCertificateHost('*.api.test')).toBe('*.api.test');
  });

  it('Given hosts that are not names, when normalised, then they are refused', () => {
    for (const host of ['', 'a b', '*', '*api.test', 'a/b', '.a.test', 'a'.repeat(254)]) {
      expect(problemOf(() => normalizeCertificateHost(host))).toBe('HOST_INVALID');
    }
  });

  it('Given a CRT with its KEY, when checked, then the files are trimmed and kept and no PFX is added', () => {
    expect(checkCertificateInput({ host: 'API.test', port: 8443, crtPath: ' /c.crt ', keyPath: '/c.key' })).toEqual({
      host: 'api.test',
      port: 8443,
      crtPath: '/c.crt',
      keyPath: '/c.key',
    });
  });

  it('Given a PFX file, when checked, then only the PFX is kept and the port may be absent', () => {
    expect(checkCertificateInput({ host: 'api.test', pfxPath: '/c.pfx' })).toEqual({
      host: 'api.test',
      pfxPath: '/c.pfx',
    });
  });

  it('Given ports that are not whole numbers from 1 to 65535, when checked, then they are refused', () => {
    for (const port of [0, 65536, 1.5, -1, Number.NaN]) {
      expect(problemOf(() => checkCertificateInput({ host: 'a.test', port, pfxPath: '/c.pfx' }))).toBe('PORT_INVALID');
    }
    expect(checkCertificateInput({ host: 'a.test', port: 65535, pfxPath: '/c.pfx' }).port).toBe(65535);
  });

  it('Given missing or conflicting files, when checked, then the problem is named', () => {
    const base = { host: 'a.test' };
    expect(problemOf(() => checkCertificateInput(base))).toBe('FILES_REQUIRED');
    expect(problemOf(() => checkCertificateInput({ ...base, crtPath: '/c.crt' }))).toBe('FILES_REQUIRED');
    expect(problemOf(() => checkCertificateInput({ ...base, keyPath: '/c.key', crtPath: ' ' }))).toBe('FILES_REQUIRED');
    expect(problemOf(() => checkCertificateInput({ ...base, pfxPath: ' ' }))).toBe('FILES_REQUIRED');
    expect(
      problemOf(() => checkCertificateInput({ ...base, crtPath: '/c.crt', keyPath: '/c.key', pfxPath: '/c.pfx' })),
    ).toBe('FILES_CONFLICT');
  });
});

interface Rig {
  readonly service: Certificates;
  readonly repository: SqliteCertificateRepository;
  readonly connection: Awaited<ReturnType<typeof createTestDatabase>>['connection'];
  readonly dispose: () => void;
}

async function rig(): Promise<Rig> {
  const db = await createTestDatabase([...profileMigrations, ...networkMigrations]);
  for (const id of ['p1', 'p2']) {
    db.connection
      .prepare(
        "INSERT INTO profile (id, name, is_temporary, created_at) VALUES (?, 'x', 1, '2026-01-01T00:00:00.000Z')",
      )
      .run(id);
  }
  const keys = new Map([
    ['p1', generateDataKey()],
    ['p2', generateDataKey()],
  ]);
  const repository = new SqliteCertificateRepository(db.connection, (profileId) => keys.get(profileId) as Uint8Array);
  let next = 0;
  const service = new Certificates(repository, { next: () => `c${String((next += 1))}` });
  return {
    service,
    repository,
    connection: db.connection,
    dispose: () => {
      db.dispose();
    },
  };
}

const PEM: ClientCertificateInput = { host: 'api.test', crtPath: '/c.crt', keyPath: '/c.key' };

describe('the client certificates of a profile', () => {
  it('Given a certificate with a passphrase, when it is added, then the list shows it without the passphrase and the send gets the passphrase', async () => {
    const r = await rig();
    const added = r.service.add('p1', { ...PEM, port: 8443, passphrase: 'hunter2' });
    expect(added).toEqual({
      id: 'c1',
      host: 'api.test',
      port: 8443,
      crtPath: '/c.crt',
      keyPath: '/c.key',
      hasPassphrase: true,
    });
    expect(r.service.list('p1')).toEqual([added]);
    expect(JSON.stringify(r.service.list('p1'))).not.toContain('hunter2');
    expect(r.service.secrets('p1')).toEqual([{ certificate: added, passphrase: 'hunter2' }]);
    r.dispose();
  });

  it('Given a passphrase, when the database row is read directly, then the passphrase is encrypted and is not in the file', async () => {
    const r = await rig();
    r.service.add('p1', { ...PEM, passphrase: 'hunter2' });
    const row = r.connection.prepare('SELECT passphrase FROM client_certificate').get() as { passphrase: string };
    expect(row.passphrase).toMatch(/^v1:/);
    expect(row.passphrase).not.toContain('hunter2');
    r.dispose();
  });

  it('Given a certificate of one profile, when the other profile lists, then it sees nothing and cannot remove or change it', async () => {
    const r = await rig();
    r.service.add('p1', { ...PEM, passphrase: 'hunter2' });
    expect(r.service.list('p2')).toEqual([]);
    expect(() => {
      r.service.remove('p2', 'c1');
    }).toThrow(CertificateNotFoundError);
    expect(() => r.service.update('p2', 'c1', PEM)).toThrow(CertificateNotFoundError);
    expect(r.service.list('p1')).toHaveLength(1);
    r.dispose();
  });

  it('Given a passphrase that was written for one certificate, when it is copied onto another, then it cannot be read', async () => {
    const r = await rig();
    r.service.add('p1', { ...PEM, passphrase: 'one' });
    r.service.add('p1', { host: 'other.test', pfxPath: '/o.pfx' });
    r.connection
      .prepare(
        "UPDATE client_certificate SET passphrase = (SELECT passphrase FROM client_certificate WHERE id = 'c1') WHERE id = 'c2'",
      )
      .run();
    expect(() => r.service.secrets('p1')).toThrow();
    r.dispose();
  });

  it('Given an edit without a passphrase, when saved, then the stored one is kept; with an empty one it is removed; with a new one it is replaced', async () => {
    const r = await rig();
    r.service.add('p1', { ...PEM, passphrase: 'old' });
    r.service.update('p1', 'c1', { ...PEM, host: 'new.test' });
    expect(r.service.secrets('p1')[0]).toMatchObject({ certificate: { host: 'new.test' }, passphrase: 'old' });
    r.service.update('p1', 'c1', { ...PEM, passphrase: 'new' });
    expect(r.service.secrets('p1')[0]?.passphrase).toBe('new');
    const cleared = r.service.update('p1', 'c1', { ...PEM, passphrase: '' });
    expect(cleared.hasPassphrase).toBe(false);
    expect(r.service.secrets('p1')[0]?.passphrase).toBeUndefined();
    expect(r.connection.prepare('SELECT passphrase FROM client_certificate').get()).toEqual({ passphrase: null });
    r.dispose();
  });

  it('Given an edit that moves a certificate from a PEM pair to a PFX file, when saved, then the old paths are gone', async () => {
    const r = await rig();
    r.service.add('p1', PEM);
    r.service.update('p1', 'c1', { host: 'api.test', pfxPath: '/c.pfx' });
    expect(r.service.list('p1')).toEqual([{ id: 'c1', host: 'api.test', pfxPath: '/c.pfx', hasPassphrase: false }]);
    r.dispose();
  });

  it('Given a certificate for a host and port, when another is added for the same target, then it is refused, and editing a certificate to its own target is fine', async () => {
    const r = await rig();
    r.service.add('p1', { ...PEM, port: 443 });
    expect(problemOf(() => r.service.add('p1', { ...PEM, host: 'API.test', port: 443 }))).toBe('DUPLICATE');
    r.service.add('p1', PEM);
    r.service.add('p1', { ...PEM, port: 444 });
    expect(problemOf(() => r.service.update('p1', 'c3', { ...PEM, port: 443 }))).toBe('DUPLICATE');
    expect(r.service.update('p1', 'c1', { ...PEM, port: 443 }).port).toBe(443);
    r.service.add('p2', { ...PEM, port: 443 });
    r.dispose();
  });

  it('Given invalid input, when added, then nothing is stored', async () => {
    const r = await rig();
    expect(problemOf(() => r.service.add('p1', { host: '!' }))).toBe('HOST_INVALID');
    expect(r.service.list('p1')).toEqual([]);
    r.dispose();
  });

  it('Given a certificate, when removed, then it is gone and removing it again says it is not there', async () => {
    const r = await rig();
    r.service.add('p1', PEM);
    r.service.remove('p1', 'c1');
    expect(r.service.list('p1')).toEqual([]);
    expect(() => {
      r.service.remove('p1', 'c1');
    }).toThrow(CertificateNotFoundError);
    r.dispose();
  });

  it('Given a profile that is deleted, when its certificates are looked for, then they went with it', async () => {
    const r = await rig();
    r.service.add('p1', PEM);
    r.connection.prepare("DELETE FROM profile WHERE id = 'p1'").run();
    expect(r.connection.prepare('SELECT count(*) AS n FROM client_certificate').get()).toEqual({ n: 0 });
    r.dispose();
  });

  it('Given the guest rows query, when run for a profile, then only the certificates with a passphrase are returned', async () => {
    const r = await rig();
    r.service.add('p1', { ...PEM, passphrase: 'x' });
    r.service.add('p1', { host: 'plain.test', pfxPath: '/p.pfx' });
    expect(
      r.connection
        .prepare('SELECT id FROM client_certificate WHERE profile_id = ? AND passphrase IS NOT NULL')
        .all('p1'),
    ).toEqual([{ id: 'c1' }]);
    r.dispose();
  });
});

describe('the certificates a send presents', () => {
  const pem: ClientCertificateSecret = {
    certificate: certificate({ id: 'a', host: 'api.test' }),
    passphrase: 'pw',
  };
  const loaded = (extra = {}): ConstructorParameters<typeof TlsMaterials>[0] => ({
    ca: ['CA-PEM'],
    clients: [
      { certificate: certificate({ id: 'a', host: 'api.test' }), cert: 'CRT', key: 'KEY', passphrase: 'pw', ...extra },
    ],
  });

  it('Given a URL that matches, when asked, then the CA, the files, the passphrase and the label are returned', () => {
    expect(new TlsMaterials(loaded()).forUrl(url('https://api.test/x'))).toEqual({
      ca: ['CA-PEM'],
      cert: 'CRT',
      key: 'KEY',
      passphrase: 'pw',
      certificateLabel: 'api.test',
    });
  });

  it('Given a PFX certificate without a passphrase, when asked, then only the PFX and the label are returned', () => {
    const pfx = new Uint8Array([1, 2]);
    const materials = new TlsMaterials({
      ca: [],
      clients: [{ certificate: pfxCertificate('a', 'api.test', '/c.pfx'), pfx }],
    });
    expect(materials.forUrl(url('https://api.test/'))).toEqual({ pfx, certificateLabel: 'api.test' });
  });

  it('Given a URL that matches nothing, when asked, then only the CA is returned, and nothing at all when there is no CA', () => {
    expect(new TlsMaterials(loaded()).forUrl(url('https://other.test/'))).toEqual({ ca: ['CA-PEM'] });
    expect(new TlsMaterials({ ca: [], clients: [] }).forUrl(url('https://api.test/'))).toEqual({});
  });

  it('Given a redirect to another host, when asked for each hop, then each hop gets its own certificate', () => {
    const materials = new TlsMaterials({
      ca: [],
      clients: [
        { certificate: certificate({ id: 'a', host: 'a.test' }), cert: 'A', key: 'KA' },
        { certificate: certificate({ id: 'b', host: 'b.test' }), cert: 'B', key: 'KB' },
      ],
    });
    expect(materials.forUrl(url('https://a.test/')).cert).toBe('A');
    expect(materials.forUrl(url('https://b.test/')).cert).toBe('B');
  });

  it('Given PEM and PFX certificates and a CA file, when loaded, then the files are read and the passphrase travels with them', async () => {
    const files = new Map<string, string>([
      ['/c.crt', 'CRT'],
      ['/c.key', 'KEY'],
      [
        '/ca.pem',
        '-----BEGIN CERTIFICATE-----\nA\n-----END CERTIFICATE-----\n-----BEGIN CERTIFICATE-----\nB\n-----END CERTIFICATE-----',
      ],
    ]);
    const read = (path: string): Promise<Uint8Array> =>
      files.has(path)
        ? Promise.resolve(new TextEncoder().encode(files.get(path)))
        : path === '/c.pfx'
          ? Promise.resolve(new Uint8Array([9]))
          : Promise.reject(new Error('missing'));
    const material = await loadTlsMaterial(read, {
      caPath: '/ca.pem',
      clients: [
        { ...pem, certificate: certificate({ id: 'a', crtPath: '/c.crt', keyPath: '/c.key' }) },
        { certificate: pfxCertificate('b', 'b.test', '/c.pfx') },
      ],
    });
    expect(material.ca).toHaveLength(1);
    expect(material.ca[0]).toContain('BEGIN CERTIFICATE');
    expect(material.clients[0]).toMatchObject({ cert: 'CRT', key: 'KEY', passphrase: 'pw' });
    expect(material.clients[1]).toMatchObject({ pfx: new Uint8Array([9]) });
    expect(material.clients[1]).not.toHaveProperty('passphrase');
  });

  it('Given no CA file and no certificate, when loaded, then nothing is read', async () => {
    const read = (): Promise<Uint8Array> => Promise.reject(new Error('must not be called'));
    expect(await loadTlsMaterial(read, { caPath: undefined, clients: [] })).toEqual({ ca: [], clients: [] });
  });

  it('Given files that are missing or hold no certificate, when loaded, then the error names the file', async () => {
    const empty = (): Promise<Uint8Array> => Promise.resolve(new TextEncoder().encode('not a certificate'));
    const missing = (): Promise<Uint8Array> => Promise.reject(new Error('ENOENT'));
    await expect(loadTlsMaterial(empty, { caPath: '/ca.pem', clients: [] })).rejects.toMatchObject({
      path: '/ca.pem',
      reason: 'no-certificate',
      message: 'The file "/ca.pem" holds no certificate.',
    });
    await expect(loadTlsMaterial(missing, { caPath: '/ca.pem', clients: [] })).rejects.toThrow(CertificateFileError);
    await expect(loadTlsMaterial(missing, { caPath: undefined, clients: [pem] })).rejects.toMatchObject({
      reason: 'unreadable',
      message: 'The certificate file "/c.crt" could not be read.',
    });
    await expect(
      loadTlsMaterial(missing, {
        caPath: undefined,
        clients: [{ certificate: pfxCertificate('x', 'x.test', '/x.pfx') }],
      }),
    ).rejects.toMatchObject({ path: '/x.pfx' });
  });
});
