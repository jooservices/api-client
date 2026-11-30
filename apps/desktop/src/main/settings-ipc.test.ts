import { readFileSync } from 'node:fs';
import { Router } from '@api-client/ipc';
import { profileMigrations } from '@api-client/profiles';
import { SettingsService } from '@api-client/settings';
import { SqliteSettingsRepository, settingsMigrations } from '@api-client/settings/adapters';
import { createTestDatabase } from '@api-client/testing';
import { describe, expect, it } from 'vitest';
import { NOTICES } from './notices.js';
import { registerSettingsChannels } from './settings-ipc.js';

async function harness(openFolder: (path: string) => Promise<string> = () => Promise.resolve('')): Promise<{
  call(channel: string, request: unknown): Promise<unknown>;
  opened: string[];
  dispose(): void;
}> {
  const db = await createTestDatabase([...profileMigrations, ...settingsMigrations]);
  db.connection
    .prepare(
      "INSERT INTO profile (id, name, is_temporary, created_at) VALUES ('p1', 'p1', 0, '2026-01-01T00:00:00.000Z')",
    )
    .run();
  const router = new Router({ isTrustedSender: () => true, onRejected: () => undefined });
  const opened: string[] = [];
  registerSettingsChannels(router, new SettingsService(new SqliteSettingsRepository(db.connection)), () => 'p1', {
    build: 'linux x64, Electron 45.5.0',
    databasePath: '/data/api-client.db',
    logsFolder: '/data/logs',
    openFolder: (path) => {
      opened.push(path);
      return openFolder(path);
    },
  });
  return {
    call: (channel, request) => router.handle(channel, 'app://bundle/', request),
    opened,
    dispose: () => {
      db.dispose();
    },
  };
}

describe('settings channels', () => {
  it('Given a profile, when the settings are read, then every definition comes with the default values', async () => {
    const h = await harness();
    const answer = (await h.call('settings.get', {})) as {
      value: { definitions: { key: string }[]; values: Record<string, unknown> };
    };
    expect(answer.value.definitions.length).toBeGreaterThan(30);
    expect(answer.value.values['application.telemetry']).toBe(false);
    expect(answer.value.values['request.verifyTls']).toBe(true);
    h.dispose();
  });

  it('Given a valid and an invalid value, when an option is changed, then the first is kept and the second is refused with its reason', async () => {
    const h = await harness();
    expect(await h.call('settings.update', { key: 'editor.fontSize', value: 16 })).toMatchObject({
      ok: true,
      value: { ok: true, values: { 'editor.fontSize': 16 } },
    });
    expect(await h.call('settings.update', { key: 'editor.fontSize', value: 99 })).toEqual({
      ok: true,
      value: { ok: false, problem: 'OUT_OF_RANGE' },
    });
    expect(await h.call('settings.update', { key: 'nope', value: true })).toEqual({
      ok: true,
      value: { ok: false, problem: 'UNKNOWN_SETTING' },
    });
    expect(await h.call('settings.get', {})).toMatchObject({ value: { values: { 'editor.fontSize': 16 } } });
    h.dispose();
  });

  it('Given changed options, when a tab is reset, then its options return to their defaults', async () => {
    const h = await harness();
    await h.call('settings.update', { key: 'editor.fontSize', value: 16 });
    expect(await h.call('settings.reset', { tab: 'general' })).toMatchObject({
      ok: true,
      value: { values: { 'editor.fontSize': 12 } },
    });
    h.dispose();
  });

  it('Given the machine, when the About data is read, then it names the build, the database, the logs and every notice', async () => {
    const h = await harness();
    expect(await h.call('settings.about', {})).toEqual({
      ok: true,
      value: {
        build: 'linux x64, Electron 45.5.0',
        databasePath: '/data/api-client.db',
        logsFolder: '/data/logs',
        notices: NOTICES,
      },
    });
    h.dispose();
  });

  it('Given the logs folder, when it is opened and when the system refuses, then the answer says whether it opened', async () => {
    const ok = await harness();
    expect(await ok.call('settings.openLogs', {})).toEqual({ ok: true, value: { opened: true } });
    expect(ok.opened).toEqual(['/data/logs']);
    ok.dispose();
    const refused = await harness(() => Promise.resolve('no such folder'));
    expect(await refused.call('settings.openLogs', {})).toEqual({ ok: true, value: { opened: false } });
    refused.dispose();
  });

  it('Given a failure that is not a refusal, when an option is changed, then it is a real failure', async () => {
    const router = new Router({ isTrustedSender: () => true, onRejected: () => undefined });
    const broken = new SettingsService({
      load: () => [],
      save: () => {
        throw new Error('disk');
      },
      remove: () => undefined,
    });
    registerSettingsChannels(router, broken, () => 'p1', {
      build: '',
      databasePath: '',
      logsFolder: '',
      openFolder: () => Promise.resolve(''),
    });
    expect(await router.handle('settings.update', 'app://bundle/', { key: 'editor.fontSize', value: 14 })).toEqual({
      ok: false,
      code: 'HANDLER_FAILED',
    });
  });
});

describe('notices', () => {
  it('Given the manifests, when the notices are compared, then every pinned version matches the one listed', () => {
    const manifest = (path: string): Record<string, string> =>
      (JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8')) as { dependencies: Record<string, string> })
        .dependencies;
    const pinned = {
      ...manifest('../../package.json'),
      ...manifest('../../../../ui/package.json'),
      ...manifest('../../../../modules/scripting/package.json'),
      ...manifest('../../../../modules/workspaces/package.json'),
      ...manifest('../../../../platform/storage/package.json'),
    };
    const listed = new Map(NOTICES.map((notice) => [notice.name, notice.version]));
    expect(listed.get('React and React DOM')).toBe(pinned['react']);
    expect(listed.get('XState')).toBe(pinned['xstate']);
    expect(listed.get('zod')).toBe(pinned['zod']);
    expect(listed.get('Kysely')).toBe(pinned['kysely']);
    expect(listed.get('better-sqlite3')).toBe(pinned['better-sqlite3']);
    expect(listed.get('jsonpath-plus')).toBe(pinned['jsonpath-plus']);
    expect(listed.get('markdown-it')).toBe(pinned['markdown-it']);
    expect(listed.get('CodeMirror')).toBe(pinned['codemirror']);
  });
});
