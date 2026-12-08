import { createTestDatabase } from '@api-client/testing';
import { profileMigrations } from '@api-client/profiles';
import { describe, expect, it } from 'vitest';
import { SqliteEmbeddedFileRepository, requestMigrations } from './adapters/index.js';
import { EmbeddedFileNotFoundError, EmbeddedFiles, InvalidFileNameError } from './index.js';

async function setup() {
  const db = await createTestDatabase([...profileMigrations, ...requestMigrations]);
  for (const id of ['a', 'b']) {
    db.connection
      .prepare(
        "INSERT INTO profile (id, name, is_temporary, created_at) VALUES (?, 'x', 1, '2026-01-01T00:00:00.000Z')",
      )
      .run(id);
  }
  let next = 0;
  const files = new EmbeddedFiles(
    new SqliteEmbeddedFileRepository(db.connection),
    () => `f${String((next += 1))}`,
    () => new Date('2026-12-08T10:00:00Z'),
  );
  return { db, files };
}

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);

describe('Embedded files', () => {
  it('Given a file, when embedded, then it is listed with its name and size and its bytes are kept', async () => {
    const { db, files } = await setup();
    const file = files.embed('a', ' data.json ', bytes('{"a":1}'));
    expect(file).toEqual({ id: 'f1', name: 'data.json', size: 7, createdAt: '2026-12-08T10:00:00.000Z' });
    expect(files.list('a')).toEqual([file]);
    const reader = files.readerFor(() => 'a');
    expect(new TextDecoder().decode(reader.read('f1'))).toBe('{"a":1}');
    expect(reader.name('f1')).toBe('data.json');
    expect(reader.read('missing')).toBeUndefined();
    expect(reader.name('missing')).toBeUndefined();
    db.dispose();
  });

  it('Given two profiles, when one embeds a file, then the other cannot see, read, rename or delete it', async () => {
    const { db, files } = await setup();
    files.embed('a', 'secret.txt', bytes('x'));
    expect(files.list('b')).toEqual([]);
    expect(files.readerFor(() => 'b').read('f1')).toBeUndefined();
    expect(() => files.rename('b', 'f1', 'other.txt')).toThrow(EmbeddedFileNotFoundError);
    expect(files.remove('b', 'f1')).toEqual([]);
    expect(files.list('a')).toHaveLength(1);
    db.dispose();
  });

  it('Given an embedded file, when renamed and deleted, then the list follows', async () => {
    const { db, files } = await setup();
    files.embed('a', 'one.txt', bytes('1'));
    files.embed('a', 'two.txt', bytes('22'));
    expect(files.rename('a', 'f1', 'uno.txt').map((file) => file.name)).toEqual(['two.txt', 'uno.txt']);
    expect(files.remove('a', 'f2').map((file) => file.name)).toEqual(['uno.txt']);
    expect(files.remove('a', 'f2').map((file) => file.name)).toEqual(['uno.txt']);
    db.dispose();
  });

  it('Given a bad name, when embedding or renaming, then it is refused', async () => {
    const { db, files } = await setup();
    expect(() => files.embed('a', '  ', bytes('x'))).toThrow(InvalidFileNameError);
    expect(() => files.embed('a', 'a/b.txt', bytes('x'))).toThrow(InvalidFileNameError);
    expect(() => files.embed('a', 'x'.repeat(256), bytes('x'))).toThrow(InvalidFileNameError);
    files.embed('a', 'ok.txt', bytes('x'));
    expect(() => files.rename('a', 'f1', 'a\\b')).toThrow(InvalidFileNameError);
    db.dispose();
  });

  it('Given the default clock, when a file is embedded, then it is stamped now', async () => {
    const { db } = await setup();
    const files = new EmbeddedFiles(new SqliteEmbeddedFileRepository(db.connection), () => 'z');
    expect(Date.parse(files.embed('a', 'now.txt', bytes('x')).createdAt)).toBeGreaterThan(0);
    db.dispose();
  });

  it('Given a profile, when it is removed, then its embedded files go with it', async () => {
    const { db, files } = await setup();
    files.embed('a', 'one.txt', bytes('1'));
    db.connection.prepare("DELETE FROM profile WHERE id = 'a'").run();
    expect(files.list('a')).toEqual([]);
    db.dispose();
  });
});
