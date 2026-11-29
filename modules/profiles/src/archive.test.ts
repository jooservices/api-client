import type { KdfParams } from '@api-client/crypto';
import { createTestDatabase } from '@api-client/testing';
import { describe, expect, it } from 'vitest';
import {
  CryptoArchiveSealer,
  CryptoKeyWrapper,
  CryptoPasswordHasher,
  ManageProfile,
  MemoryKeyStore,
  SessionService,
  SqliteGuestDataMover,
  SqliteProfileData,
  SqliteProfileRepository,
  SqliteProfileSessions,
  decodeArchive,
  encodeArchive,
  profileMigrations,
} from './index.js';
import { FakeKeychain } from '@api-client/testing';

const FAST = (): KdfParams => ({ algorithm: 'scrypt', salt: 'c2FsdA==', n: 1024, r: 8, p: 1 });
const OK_WRAP = '{"kind":"password","kdfParams":"{}","wrappedKey":"{}"}';
const OK_SEALED = '{"nonce":"a","tag":"b","ciphertext":"c"}';
const archive = (format: string, version: number, wraps: string, sealed: string): string =>
  `{"format":"${format}","version":${String(version)},"wraps":${wraps},"sealed":${sealed}}`;

describe('the archive file', () => {
  it('Given a proper archive, when decoded, then the wraps and the sealed data come back', () => {
    const sealed = { nonce: 'a', tag: 'b', ciphertext: 'c' };
    const wraps = [{ kind: 'password' as const, kdfParams: '{}', wrappedKey: '{}' }];
    expect(decodeArchive(encodeArchive(wraps, sealed))).toEqual({
      format: 'api-client-profile',
      version: 1,
      wraps,
      sealed,
    });
    expect(decodeArchive(archive('api-client-profile', 1, `[${OK_WRAP}]`, OK_SEALED))).toBeDefined();
  });

  it('Given texts that are not archives, when decoded, then none comes back', () => {
    const bad = [
      'null',
      '5',
      'not json',
      archive('other', 1, '[]', OK_SEALED),
      archive('api-client-profile', 2, '[]', OK_SEALED),
      archive('api-client-profile', 1, '"x"', OK_SEALED),
      archive('api-client-profile', 1, '[{"kind":"device"}]', OK_SEALED),
      archive('api-client-profile', 1, '[null]', OK_SEALED),
      archive('api-client-profile', 1, '[]', 'null'),
      archive('api-client-profile', 1, '[]', '{"nonce":"a","tag":"b"}'),
    ];
    for (const text of bad) expect(decodeArchive(text)).toBe(undefined);
  });

  it('Given a wrong password, when a profile is exported, then it is refused', async () => {
    const db = await createTestDatabase(profileMigrations);
    const repository = new SqliteProfileRepository(db.connection);
    const wrapper = new CryptoKeyWrapper(FAST);
    const hasher = new CryptoPasswordHasher(FAST);
    const clock = { now: (): Date => new Date('2026-11-29T09:00:00Z') };
    const ids = { next: (): string => 'id-1' };
    const sessions = new SqliteProfileSessions(db.connection, { next: (): string => 's-1' });
    const manage = new ManageProfile({
      profiles: repository,
      wrapper,
      hasher,
      clock,
      sessions,
      data: new SqliteProfileData(db.connection),
      sealer: new CryptoArchiveSealer(),
    });
    const session = new SessionService(
      {
        profiles: repository,
        mover: new SqliteGuestDataMover(db.connection, { ids }),
        keys: new MemoryKeyStore(),
        hasher,
        wrapper,
        keychain: new FakeKeychain(),
        clock,
        ids,
      },
      clock.now(),
    );
    const created = await session.createProfile({
      displayName: 'Ann',
      username: 'ann',
      password: 'correct horse battery',
      staySignedIn: false,
    });
    expect(created.ok).toBe(true);
    expect(manage.exportArchive('id-1', 'wrong password')).toMatchObject({ ok: false, reason: 'wrong-password' });
    db.dispose();
  });
});
