import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Router } from '@api-client/ipc';
import { profileMigrations } from '@api-client/profiles';
import { EmbeddedFiles, guardedIo, type BodyIo } from '@api-client/requests';
import { SqliteEmbeddedFileRepository, requestMigrations } from '@api-client/requests/adapters';
import { SettingsService } from '@api-client/settings';
import { SqliteSettingsRepository, settingsMigrations } from '@api-client/settings/adapters';
import { createTestDatabase } from '@api-client/testing';
import { afterEach, describe, expect, it } from 'vitest';
import type { ExecutionHost } from './execution-ipc.js';
import { createFileAccess, registerFileChannels } from './files-ipc.js';
import { readFile } from 'node:fs/promises';
import { tryPrepareSend } from './send-body.js';

const ERRORS: Record<string, string> = {
  slash: 'A file name cannot be empty or contain a slash.',
  'no longer exists': 'The embedded file no longer exists.',
};

const cleanup: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const step of cleanup.splice(0)) await step();
});

type Chosen = string[] | ((paths: { root: string; working: string }) => string[]);

async function harness(chosen: Chosen = [], directory?: string) {
  const root = await mkdtemp(join(tmpdir(), 'api-client-files-'));
  cleanup.push(() => rm(root, { recursive: true, force: true }));
  const working = join(root, 'API Client');
  await mkdir(working);
  const db = await createTestDatabase([...profileMigrations, ...settingsMigrations, ...requestMigrations]);
  cleanup.push(() => {
    db.dispose();
  });
  db.connection
    .prepare(
      "INSERT INTO profile (id, name, is_temporary, created_at) VALUES ('p1', 'p1', 0, '2026-01-01T00:00:00.000Z')",
    )
    .run();
  const settings = new SettingsService(new SqliteSettingsRepository(db.connection));
  const embedded = new EmbeddedFiles(
    new SqliteEmbeddedFileRepository(db.connection),
    (() => {
      let next = 0;
      return () => `e${String((next += 1))}`;
    })(),
  );
  const host: ExecutionHost = {
    emit: () => undefined,
    chooseSavePath: () => Promise.resolve(undefined),
    copyFile: () => Promise.resolve(),
    readFile,
    boundary: () => 'B',
    writeBodyFile: () => Promise.resolve(''),
    chooseFiles: () => Promise.resolve(typeof chosen === 'function' ? chosen({ root, working }) : chosen),
    chooseDirectory: () => Promise.resolve(directory),
  };
  const access = createFileAccess(settings, () => 'p1', working);
  const router = new Router({ isTrustedSender: () => true, onRejected: () => undefined });
  registerFileChannels(router, host, { embedded, defaultDirectory: working }, access, () => 'p1');
  const io: BodyIo = guardedIo(
    host,
    access,
    embedded.readerFor(() => 'p1'),
  );
  return {
    root,
    working,
    settings,
    embedded,
    io,
    close: () => {
      db.connection.close();
    },
    call: (channel: string, request: unknown) => router.handle(channel, 'app://bundle/', request),
  };
}

const sendWithFile = (path: string) => ({
  requestId: 'r',
  method: 'POST',
  url: 'http://x/',
  headers: [],
  body: {
    schemaVersion: 1,
    mode: 'formData',
    fields: [{ enabled: true, key: 'f', kind: 'file', value: '', files: [path], contentType: '', description: '' }],
  },
});

describe('file channels', () => {
  it('Given the setting is empty, when the defaults are read, then the operating system default is shown', async () => {
    const h = await harness();
    expect(await h.call('files.defaults', {})).toEqual({ ok: true, value: { workingDirectory: h.working } });
  });

  it('Given a file inside the working directory, when it is chosen, then it is stored as a relative path', async () => {
    const h = await harness(({ working }) => [join(working, 'data', 'a.json')]);
    expect(await h.call('files.choose', { multiple: true })).toEqual({ ok: true, value: { paths: ['data/a.json'] } });
  });

  it('Given a file outside the working directory, when it is chosen, then it is stored as an absolute path', async () => {
    const outside = join(tmpdir(), 'elsewhere.txt');
    const h = await harness([outside]);
    expect(await h.call('files.choose', { multiple: false })).toEqual({ ok: true, value: { paths: [outside] } });
  });

  it('Given a changed working directory, when a file is chosen, then it is relative to the new one', async () => {
    const h = await harness(({ root }) => [join(root, 'other', 'x.txt')]);
    h.settings.update('p1', 'workingDirectory.path', join(h.root, 'other'));
    expect(await h.call('files.choose', { multiple: false })).toEqual({
      ok: true,
      value: { paths: ['x.txt'] },
    });
  });

  it('Given the folder dialog, when it answers or is cancelled, then the path is returned or nothing', async () => {
    expect(await (await harness([], '/data/dir')).call('files.chooseDirectory', {})).toEqual({
      ok: true,
      value: { path: '/data/dir' },
    });
    expect(await (await harness()).call('files.chooseDirectory', {})).toEqual({ ok: true, value: {} });
  });
});

describe('request files and the working directory', () => {
  it('Given a file inside the working directory, when a request is prepared, then its bytes are sent', async () => {
    const h = await harness();
    await writeFile(join(h.working, 'in.txt'), 'inside');
    const prepared = await tryPrepareSend(sendWithFile('in.txt') as never, h.io);
    expect(new TextDecoder().decode('input' in prepared ? prepared.input.body : undefined)).toContain('inside');
  });

  it('Given an outside file and the option off, when a request is prepared, then it fails with a clear message', async () => {
    const h = await harness();
    const outside = join(h.root, 'outside.txt');
    await writeFile(outside, 'secret');
    const prepared = await tryPrepareSend(sendWithFile(outside) as never, h.io);
    expect(JSON.stringify(prepared)).toContain('outside the working directory');
    expect(JSON.stringify(prepared)).not.toContain('secret');
  });

  it('Given an imported request that climbs out with .., when it is prepared, then it cannot read the file', async () => {
    const h = await harness();
    await writeFile(join(h.root, 'outside.txt'), 'secret');
    const prepared = await tryPrepareSend(sendWithFile('../outside.txt') as never, h.io);
    expect(JSON.stringify(prepared)).toContain('outside the working directory');
  });

  it('Given an outside file and the option on, when a request is prepared, then it is read', async () => {
    const h = await harness();
    const outside = join(h.root, 'outside.txt');
    await writeFile(outside, 'allowed');
    h.settings.update('p1', 'workingDirectory.readOutside', true);
    const prepared = await tryPrepareSend(sendWithFile(outside) as never, h.io);
    expect(new TextDecoder().decode('input' in prepared ? prepared.input.body : undefined)).toContain('allowed');
  });
});

describe('embedded files', () => {
  it('Given Embed file, when files are chosen, then they are stored in the database and listed', async () => {
    const h = await harness(({ root }) => [join(root, 'test-data.csv')]);
    await writeFile(join(h.root, 'test-data.csv'), 'a,b');
    const answer = (await h.call('files.choose', { multiple: false, embed: true })) as {
      value: { paths: string[] };
    };
    expect(answer.value.paths).toEqual(['embedded:e1/test-data.csv']);
    expect(await h.call('files.listEmbedded', {})).toMatchObject({
      value: { files: [{ id: 'e1', name: 'test-data.csv', size: 3 }] },
    });
  });

  it('Given an embedded file, when it is renamed, then the request keeps working with the new name', async () => {
    const h = await harness();
    h.embedded.embed('p1', 'old.csv', new TextEncoder().encode('a,b'));
    expect(await h.call('files.renameEmbedded', { id: 'e1', name: 'new.csv' })).toMatchObject({
      value: { ok: true, files: [{ name: 'new.csv' }] },
    });
    const prepared = await tryPrepareSend(sendWithFile('embedded:e1/old.csv') as never, h.io);
    const text = new TextDecoder().decode('input' in prepared ? prepared.input.body : undefined);
    expect(text).toContain('filename="new.csv"');
    expect(text).toContain('a,b');
  });

  it('Given a bad name or an unknown file, when renamed, then the reason is returned', async () => {
    const h = await harness();
    h.embedded.embed('p1', 'old.csv', new Uint8Array());
    expect(await h.call('files.renameEmbedded', { id: 'e1', name: 'a/b' })).toMatchObject({
      value: { ok: false, problem: ERRORS['slash'] },
    });
    expect(await h.call('files.renameEmbedded', { id: 'zzz', name: 'x' })).toMatchObject({
      value: { ok: false, problem: ERRORS['no longer exists'] },
    });
  });

  it('Given an embedded file, when it is deleted, then it leaves the list and a request that used it fails clearly', async () => {
    const h = await harness();
    h.embedded.embed('p1', 'old.csv', new Uint8Array());
    expect(await h.call('files.removeEmbedded', { id: 'e1' })).toEqual({ ok: true, value: { files: [] } });
    expect(await h.call('files.removeEmbedded', { id: 'e1' })).toEqual({ ok: true, value: { files: [] } });
    const prepared = await tryPrepareSend(sendWithFile('embedded:e1/old.csv') as never, h.io);
    expect(JSON.stringify(prepared)).toContain('was deleted');
  });
});

describe('a failing database', () => {
  it('Given a database that fails, when a file is renamed, then the failure is not reported as a refused name', async () => {
    const h = await harness();
    h.embedded.embed('p1', 'old.csv', new Uint8Array());
    h.close();
    expect(await h.call('files.renameEmbedded', { id: 'e1', name: 'new.csv' })).toMatchObject({
      ok: false,
      code: 'HANDLER_FAILED',
    });
  });
});

describe('the file access', () => {
  it('Given settings without the working directory keys, when the access is read, then the default folder is used and outside reads are off', () => {
    const settings = { get: () => ({}) } as unknown as SettingsService;
    expect(createFileAccess(settings, () => 'p1', '/default')()).toEqual({
      workingDirectory: '/default',
      readOutside: false,
    });
  });
});
