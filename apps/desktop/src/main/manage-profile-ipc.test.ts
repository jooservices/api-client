import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Router } from '@api-client/ipc';
import { authMigrations } from '@api-client/auth/adapters';
import { networkMigrations } from '@api-client/network/adapters';
import { settingsMigrations } from '@api-client/settings/adapters';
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
  profileMigrations,
} from '@api-client/profiles';
import { requestMigrations } from '@api-client/requests/adapters';
import { FakeKeychain, createTestDatabase } from '@api-client/testing';
import { workspaceMigrations } from '@api-client/workspaces';
import { describe, expect, it } from 'vitest';
import { diskArchiveFiles, registerManageProfileChannels, type ArchiveFiles } from './manage-profile-ipc.js';

const FAST = () => ({ algorithm: 'scrypt' as const, salt: 'c2FsdA==', n: 1024, r: 8, p: 1 });
const PASSWORD = 'correct horse battery';
const FORM = { displayName: 'Ann', username: 'ann', password: PASSWORD, staySignedIn: false };

interface Harness {
  call(channel: string, request: unknown): Promise<unknown>;
  readonly session: SessionService;
  readonly written: { path: string; text: string }[];
  readonly dialog: { choose: string | undefined };
  readonly sessions: SqliteProfileSessions;
  dispose(): void;
}

async function harness(): Promise<Harness> {
  const db = await createTestDatabase([
    ...profileMigrations,
    ...requestMigrations,
    ...workspaceMigrations,
    ...networkMigrations,
    ...authMigrations,
    ...settingsMigrations,
  ]);
  let n = 0;
  const ids = { next: () => `id${String((n += 1))}` };
  const clock = { now: () => new Date('2026-11-29T09:00:00Z') };
  const repository = new SqliteProfileRepository(db.connection);
  const sessions = new SqliteProfileSessions(db.connection, ids);
  const wrapper = new CryptoKeyWrapper(FAST);
  const hasher = new CryptoPasswordHasher(FAST);
  const session = new SessionService(
    {
      profiles: repository,
      mover: new SqliteGuestDataMover(db.connection, { ids }),
      keys: new MemoryKeyStore(),
      hasher,
      wrapper,
      keychain: new FakeKeychain(),
      sessions,
      clock,
      ids,
    },
    new Date('2026-11-29T08:00:00Z'),
  );
  const manage = new ManageProfile({
    profiles: repository,
    wrapper,
    hasher,
    clock,
    sessions,
    data: new SqliteProfileData(db.connection),
    sealer: new CryptoArchiveSealer(),
  });
  const written: { path: string; text: string }[] = [];
  const dialog: { choose: string | undefined } = { choose: '/tmp/ann.apiclient-profile' };
  const files: ArchiveFiles = {
    choosePath: () => Promise.resolve(dialog.choose),
    write: (path, text) => {
      written.push({ path, text });
      return Promise.resolve();
    },
  };
  const router = new Router({ isTrustedSender: () => true, onRejected: () => undefined });
  registerManageProfileChannels(router, session, manage, files);
  return {
    call: (channel, request) => router.handle(channel, 'app://bundle/', request),
    session,
    written,
    dialog,
    sessions,
    dispose: () => {
      db.dispose();
    },
  };
}

describe('manage profile channels', () => {
  it('Given a signed in profile, when its fields are edited, then the session shows them; bad fields come back as errors', async () => {
    const h = await harness();
    await h.session.createProfile(FORM);
    expect(
      await h.call('profile.update', { displayName: 'Ann Lee', username: 'ann', about: 'Tests APIs.' }),
    ).toMatchObject({
      ok: true,
      value: { ok: true, snapshot: { profile: { name: 'Ann Lee', about: 'Tests APIs.' } } },
    });
    expect(await h.call('profile.update', { displayName: '', username: 'ann' })).toMatchObject({
      ok: true,
      value: { ok: false, errors: { displayName: expect.any(String) as string } },
    });
    h.dispose();
  });

  it('Given no signed in profile, when a profile is managed, then the call fails without reaching the use case', async () => {
    const h = await harness();
    expect(await h.call('profile.update', { displayName: 'A', username: 'ann' })).toEqual({
      ok: false,
      code: 'HANDLER_FAILED',
    });
    h.session.startGuest();
    expect(await h.call('profile.sessions', {})).toEqual({ ok: false, code: 'HANDLER_FAILED' });
    h.dispose();
  });

  it('Given the current password, when the password and the recovery key change, then each channel answers and wrong passwords are refused', async () => {
    const h = await harness();
    await h.session.createProfile(FORM);
    expect(
      await h.call('profile.changePassword', { current: 'wrong password', next: 'another long password' }),
    ).toMatchObject({ ok: true, value: { ok: false, reason: 'wrong-password' } });
    expect(await h.call('profile.changePassword', { current: PASSWORD, next: 'short' })).toMatchObject({
      ok: true,
      value: { ok: false, reason: 'weak-password' },
    });
    expect(await h.call('profile.changePassword', { current: PASSWORD, next: 'another long password' })).toEqual({
      ok: true,
      value: { ok: true },
    });
    const key = await h.call('profile.regenerateRecoveryKey', { password: 'another long password' });
    expect(key).toMatchObject({
      ok: true,
      value: { ok: true, recoveryKey: expect.stringMatching(/^[A-Z2-7-]+$/) as string },
    });
    h.dispose();
  });

  it('Given the profile, when it is exported, then the archive is written to the chosen path; a cancelled dialog writes nothing', async () => {
    const h = await harness();
    await h.session.createProfile(FORM);
    expect(await h.call('profile.export', { password: PASSWORD })).toEqual({
      ok: true,
      value: { ok: true, path: '/tmp/ann.apiclient-profile' },
    });
    expect(h.written).toHaveLength(1);
    expect(h.written[0]?.text).toContain('api-client-profile');
    h.dialog.choose = undefined;
    expect(await h.call('profile.export', { password: PASSWORD })).toEqual({
      ok: true,
      value: { ok: false, reason: 'cancelled' },
    });
    expect(await h.call('profile.export', { password: 'wrong password' })).toMatchObject({
      ok: true,
      value: { ok: false, reason: 'wrong-password' },
    });
    expect(h.written).toHaveLength(1);
    h.dispose();
  });

  it('Given an archive, when it is imported before any sign-in, then the profile is recreated and a wrong password is refused', async () => {
    const source = await harness();
    await source.session.createProfile(FORM);
    await source.call('profile.export', { password: PASSWORD });
    const archive = source.written[0]?.text ?? '';
    const target = await harness();
    expect(await target.call('profiles.import', { archive, password: 'wrong password' })).toEqual({
      ok: true,
      value: { ok: false, reason: 'wrong-password' },
    });
    expect(await target.call('profiles.import', { archive, password: PASSWORD })).toMatchObject({
      ok: true,
      value: { ok: true, profile: { username: 'ann' } },
    });
    source.dispose();
    target.dispose();
  });

  it('Given sessions, when they are listed and a command-line session is ended, then it disappears; this window is marked current', async () => {
    const h = await harness();
    const created = await h.session.createProfile(FORM);
    const profileId = created.ok ? (created.snapshot.profile?.id ?? '') : '';
    h.sessions.begin(profileId, 'cli', 'apiclient', new Date('2026-11-29T09:00:00Z'));
    const listed = (await h.call('profile.sessions', {})) as {
      value: { sessions: { id: string; current: boolean }[] };
    };
    expect(listed.value.sessions.map((s) => s.current)).toEqual([true, false]);
    const cli = listed.value.sessions[1]?.id ?? '';
    expect(await h.call('profile.endSession', { id: cli })).toMatchObject({ ok: true, value: { ok: true } });
    expect(await h.call('profile.endSession', { id: cli })).toEqual({ ok: true, value: { ok: false } });
    h.dispose();
  });

  it("Given this window's session, when it is ended, then the profile is signed out", async () => {
    const h = await harness();
    await h.session.createProfile(FORM);
    const own = h.session.windowSessionId() ?? '';
    expect(await h.call('profile.endSession', { id: own })).toMatchObject({
      ok: true,
      value: { ok: true, snapshot: { state: 'start' } },
    });
    h.dispose();
  });

  it('Given the username and password, when the profile is deleted, then the session returns to the start; a mismatch deletes nothing', async () => {
    const h = await harness();
    await h.session.createProfile(FORM);
    expect(await h.call('profile.delete', { username: 'bob', password: PASSWORD })).toEqual({
      ok: true,
      value: { ok: false, reason: 'username-mismatch' },
    });
    expect(await h.call('profile.delete', { username: 'ann', password: PASSWORD })).toMatchObject({
      ok: true,
      value: { ok: true, snapshot: { state: 'start' } },
    });
    h.dispose();
  });
});

describe('archives on disk', () => {
  it('Given a chosen path, when an archive is written, then the file holds the text and the path comes from the dialog', async () => {
    const path = join(mkdtempSync(join(tmpdir(), 'apic-archive-')), 'ann.apiclient-profile');
    const files = diskArchiveFiles(() => Promise.resolve(path));
    expect(await files.choosePath('ann.apiclient-profile')).toBe(path);
    await files.write(path, 'archive text');
    expect(readFileSync(path, 'utf8')).toBe('archive text');
  });
});
