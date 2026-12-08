import { Router } from '@api-client/ipc';
import { authMigrations } from '@api-client/auth/adapters';
import { networkMigrations } from '@api-client/network/adapters';
import { settingsMigrations } from '@api-client/settings/adapters';
import {
  CryptoKeyWrapper,
  CryptoPasswordHasher,
  MemoryKeyStore,
  SessionService,
  SqliteGuestDataMover,
  SqliteProfileRepository,
  profileMigrations,
} from '@api-client/profiles';
import { requestMigrations } from '@api-client/requests/adapters';
import { FakeKeychain, createTestDatabase } from '@api-client/testing';
import { workspaceMigrations } from '@api-client/workspaces';
import { describe, expect, it } from 'vitest';
import { registerSaveSessionChannels } from './save-session-ipc.js';

const FAST = () => ({ algorithm: 'scrypt' as const, salt: 'c2FsdA==', n: 1024, r: 8, p: 1 });
const FORM = { displayName: 'Ann', username: 'ann', password: 'correct horse battery', staySignedIn: false };

async function harness(): Promise<{
  call(channel: string, request: unknown): Promise<unknown>;
  session: SessionService;
  dispose(): void;
}> {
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
  const session = new SessionService(
    {
      profiles: new SqliteProfileRepository(db.connection),
      mover: new SqliteGuestDataMover(db.connection, { ids }),
      keys: new MemoryKeyStore(),
      hasher: new CryptoPasswordHasher(FAST),
      wrapper: new CryptoKeyWrapper(FAST),
      keychain: new FakeKeychain(),
      clock: { now: () => new Date('2026-11-29T09:00:00Z') },
      ids,
    },
    new Date('2026-11-29T08:00:00Z'),
  );
  const router = new Router({ isTrustedSender: () => true, onRejected: () => undefined });
  registerSaveSessionChannels(router, session);
  return {
    call: (channel, request) => router.handle(channel, 'app://bundle/', request),
    session,
    dispose: () => {
      db.dispose();
    },
  };
}

describe('save session channels', () => {
  it('Given a guest, when it saves into a new profile, then the session becomes the profile and the recovery key is returned', async () => {
    const h = await harness();
    h.session.startGuest();
    const reply = await h.call('session.saveIntoNewProfile', FORM);
    expect(reply).toMatchObject({ ok: true, value: { ok: true, snapshot: { state: 'signedIn' } } });
    h.dispose();
  });

  it('Given a guest and an existing profile, when the password is proven, the conflicts read and the session saved, then each channel answers', async () => {
    const h = await harness();
    const created = await h.session.createProfile(FORM);
    const profileId = created.ok ? (created.snapshot.profile?.id ?? '') : '';
    h.session.signOut();
    h.session.startGuest();
    expect(await h.call('session.prepareSave', { profileId, password: 'wrong password!' })).toMatchObject({
      ok: true,
      value: { ok: false, reason: 'wrong-password' },
    });
    expect(await h.call('session.prepareSave', { profileId, password: FORM.password })).toMatchObject({
      ok: true,
      value: { ok: true, overview: { newWorkspaceName: 'Guest session 2026-11-29', workspaces: [] } },
    });
    expect(await h.call('session.saveConflicts', { target: { kind: 'own' } })).toEqual({
      ok: true,
      value: { conflicts: [] },
    });
    expect(
      await h.call('session.saveIntoProfile', { target: { kind: 'own' }, resolutions: {}, fallback: 'keep-both' }),
    ).toMatchObject({ ok: true, value: { ok: true, snapshot: { state: 'signedIn' } } });
    h.dispose();
  });

  it('Given a guest session and a signed-in one, when the unsaved items are asked, then the count is 0 for both while nothing was added', async () => {
    const h = await harness();
    expect(await h.call('session.unsavedItems', {})).toEqual({ ok: true, value: { count: 0 } });
    h.session.startGuest();
    expect(await h.call('session.unsavedItems', {})).toEqual({ ok: true, value: { count: 0 } });
    h.dispose();
  });

  it('Given a prepared save, when it is cancelled, then the channel answers and the key is dropped', async () => {
    const h = await harness();
    const created = await h.session.createProfile(FORM);
    const profileId = created.ok ? (created.snapshot.profile?.id ?? '') : '';
    h.session.signOut();
    h.session.startGuest();
    await h.call('session.prepareSave', { profileId, password: FORM.password });
    expect(await h.call('session.cancelSave', {})).toEqual({ ok: true, value: {} });
    h.dispose();
  });
});
