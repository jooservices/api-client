import { defaultAuthRegistry } from '@api-client/auth';
import { defaultSnippetRegistry, DEFAULT_SNIPPET_SETTINGS } from '@api-client/interop/snippet';
import { Router } from '@api-client/ipc';
import type { StoredCookie } from '@api-client/network';
import { profileMigrations } from '@api-client/profiles';
import { SettingsService } from '@api-client/settings';
import { SqliteSettingsRepository, settingsMigrations } from '@api-client/settings/adapters';
import { createTestDatabase } from '@api-client/testing';
import { describe, expect, it, vi } from 'vitest';
import type { SendInputMessage } from '../shared/execution-channels.js';
import {
  snippetGenerateChannel,
  snippetStateGetChannel,
  snippetStateSetChannel,
  snippetTargetsChannel,
} from '../shared/snippet-channels.js';
import { SECRET_MASK, registerSnippetChannels, type SnippetServices } from './snippet-ipc.js';

const cookie: StoredCookie = {
  name: 'sid',
  value: 'abc',
  domain: 'a.test',
  path: '/',
  expires: 'Session',
  httpOnly: false,
  secure: false,
  sameSite: 'Lax',
  hostOnly: true,
};

const message = (extra: Partial<SendInputMessage> = {}): SendInputMessage => ({
  requestId: 'r',
  method: 'GET',
  url: 'https://a.test/x',
  headers: [{ name: 'X-A', value: '1' }],
  ...extra,
});

async function memorySettings(): Promise<SettingsService> {
  const db = await createTestDatabase([...profileMigrations, ...settingsMigrations]);
  db.connection
    .prepare(
      "INSERT INTO profile (id, name, is_temporary, created_at) VALUES ('p1', 'x', 1, '2026-01-01T00:00:00.000Z')",
    )
    .run();
  return new SettingsService(new SqliteSettingsRepository(db.connection));
}

interface Setup {
  readonly invoke: (channel: string, input: unknown) => Promise<unknown>;
  readonly masks: (string | undefined)[];
}

async function setup(over: Partial<SnippetServices> = {}): Promise<Setup> {
  const router = new Router({ isTrustedSender: () => true, onRejected: vi.fn() });
  const masks: (string | undefined)[] = [];
  registerSnippetChannels(router, {
    registry: defaultSnippetRegistry(),
    authRegistry: defaultAuthRegistry(),
    authorize: (input) => input,
    resolve: (input, mask) => {
      masks.push(mask);
      return { value: input, report: { undefinedNames: [], cycles: [] } };
    },
    cookies: () => ({ cookies: [cookie], onChanges: () => undefined }),
    settings: await memorySettings(),
    profileId: () => 'p1',
    ...over,
  });
  return {
    invoke: async (channel, input) => {
      const reply = await router.handle(channel, 'app://bundle/', input);
      if (!reply.ok) throw new Error(reply.code);
      return reply.value;
    },
    masks,
  };
}

const generate = (s: Setup, input: SendInputMessage, extra: object = {}): Promise<{ ok: boolean; text?: string }> =>
  s.invoke(snippetGenerateChannel.name, {
    request: input,
    target: 'curl:cURL',
    settings: DEFAULT_SNIPPET_SETTINGS,
    reveal: false,
    ...extra,
  }) as Promise<{ ok: boolean; text?: string }>;

describe('the snippet channels', () => {
  it('lists the 35 targets', async () => {
    const reply = (await (await setup()).invoke(snippetTargetsChannel.name, {})) as { targets: unknown[] };
    expect(reply.targets).toHaveLength(35);
  });

  it('masks secrets unless the person reveals them', async () => {
    const s = await setup();
    await generate(s, message());
    await generate(s, message(), { reveal: true });
    expect(s.masks).toEqual([SECRET_MASK, undefined]);
  });

  it('includes the stored cookies of the domain when the setting is on, and none when it is off', async () => {
    const s = await setup();
    expect((await generate(s, message())).text).toContain('Cookie: sid=abc');
    const off = await generate(s, message(), { settings: { ...DEFAULT_SNIPPET_SETTINGS, includeCookies: false } });
    expect(off.text).not.toContain('Cookie');
  });

  it('has no cookie when the jar is off, the URL is not valid or no cookie matches', async () => {
    expect((await generate(await setup({ cookies: () => undefined }), message())).text).not.toContain('Cookie');
    expect((await generate(await setup(), message({ url: 'not a url' }))).text).not.toContain('Cookie');
    expect((await generate(await setup(), message({ url: 'https://other.test/' }))).text).not.toContain('Cookie');
  });

  it('adds the headers of the authorization, unless the person wrote that header', async () => {
    const auth = { type: 'bearer', fields: { token: 'tok' } };
    const s = await setup();
    expect((await generate(s, message({ auth }))).text).toContain('Authorization: Bearer tok');
    const written = await generate(s, message({ auth, headers: [{ name: 'authorization', value: 'mine' }] }));
    expect(written.text).toContain('authorization: mine');
    expect(written.text).not.toContain('Bearer tok');
  });

  it('adds the Content-Type the body makes and sends the body', async () => {
    const body = {
      schemaVersion: 1 as const,
      mode: 'raw' as const,
      language: 'json' as const,
      text: '{}',
      allowComments: false,
    };
    const reply = await generate(
      await setup(),
      message({ method: 'POST', body, generated: { contentType: true, contentLength: true } }),
    );
    expect(reply.text).toContain('Content-Type: application/json');
    expect(reply.text).toContain("--data '{}'");
  });

  it('answers with the reason when a target has no snippet', async () => {
    const reply = await generate(await setup(), message(), { target: 'nope:x' });
    expect(reply).toEqual({ ok: false, message: 'Unknown target nope:x.' });
  });

  it('remembers the language and the settings of the profile', async () => {
    const s = await setup();
    const first = (await s.invoke(snippetStateGetChannel.name, {})) as { target: string };
    expect(first.target).toBe('curl:cURL');
    const state = {
      target: 'python:Requests',
      settings: { ...DEFAULT_SNIPPET_SETTINGS, indentCount: 4, timeoutMs: 3000 },
    };
    await s.invoke(snippetStateSetChannel.name, state);
    expect(await s.invoke(snippetStateGetChannel.name, {})).toEqual(state);
  });
});
