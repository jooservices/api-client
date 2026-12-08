import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NO_BODY } from '@api-client/requests';
import { describe, expect, it } from 'vitest';
import { createEmbeddedFiles, createHistory, createManageProfile, createSession } from './composition.js';

const noKeychain = {
  isAvailable: () => Promise.resolve(false),
  protect: () => Promise.reject(new Error('unavailable')),
  unprotect: () => Promise.resolve(undefined),
};

describe('composition', () => {
  it('Given a database, when an embedded file is added, then it is kept for the profile with a generated id', async () => {
    const env = { APICLIENT_DB: join(mkdtempSync(join(tmpdir(), 'apic-composition-')), 'app.db') };
    const session = await createSession(env, noKeychain);
    const profileId = String(session.startGuest().profile?.id);
    const files = createEmbeddedFiles(env);
    const file = files.embed(profileId, 'users.csv', new TextEncoder().encode('a'));
    expect(file.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(files.list(profileId)).toEqual([file]);
  });

  it('Given a database, when the history is created, then it records with the real clock and ids and lists what it recorded', async () => {
    const env = { APICLIENT_DB: join(mkdtempSync(join(tmpdir(), 'apic-composition-')), 'app.db') };
    const session = await createSession(env, noKeychain);
    const profile = session.startGuest().profile;
    const history = createHistory(env);
    const scope = { profileId: String(profile?.id), workspaceId: 'w1' };
    const sent = { method: 'GET', url: 'https://api.test', headers: [], body: NO_BODY, verifyTls: true };
    const first = history.record(
      scope,
      sent,
      { outcome: 'cancelled', response: undefined, errorMessage: undefined },
      undefined,
    );
    const second = history.record(
      scope,
      sent,
      { outcome: 'cancelled', response: undefined, errorMessage: undefined },
      undefined,
    );
    expect(first.id).not.toBe(second.id);
    expect(Date.parse(first.sentAt)).toBeGreaterThan(Date.now() - 60_000);
    expect(history.list(scope, {})).toHaveLength(2);
  });

  it('Given a signed in profile, when it is managed through the composed service, then its own session can be ended with the real clock', async () => {
    const env = { APICLIENT_DB: join(mkdtempSync(join(tmpdir(), 'apic-composition-')), 'app.db') };
    const session = await createSession(env, noKeychain);
    const created = await session.createProfile({
      displayName: 'Ann',
      username: 'ann',
      password: 'correct horse battery',
      staySignedIn: false,
    });
    const id = created.ok ? String(created.snapshot.profile?.id) : '';
    const manage = createManageProfile(env);
    const own = String(session.windowSessionId());
    expect(manage.sessionsOf(id).map((entry) => entry.id)).toEqual([own]);
    expect(manage.endSession(id, own)).toBe(true);
    expect(manage.sessionsOf(id)).toEqual([]);
  });
});
