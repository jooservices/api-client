import { describe, expect, it } from 'vitest';
import {
  EMBEDDED_PREFIX,
  embeddedId,
  embeddedReference,
  guardedIo,
  isAbsolutePath,
  isInside,
  joinPath,
  normalizePath,
  relativeTo,
  resolveReference,
  serializeBody,
  storeReference,
  emptyBody,
  type BodyIo,
  type FileAccess,
} from './index.js';

const posix: FileAccess = { workingDirectory: '/home/ann/API Client', readOutside: false };
const windows: FileAccess = { workingDirectory: 'C:\\Users\\Ann\\Documents\\API Client', readOutside: false };

describe('path normalisation across Windows and POSIX', () => {
  it('recognises absolute paths of both systems', () => {
    expect(isAbsolutePath('/a/b')).toBe(true);
    expect(isAbsolutePath('C:\\a\\b')).toBe(true);
    expect(isAbsolutePath('c:/a')).toBe(true);
    expect(isAbsolutePath('\\\\server\\share\\a')).toBe(true);
    expect(isAbsolutePath('a/b')).toBe(false);
    expect(isAbsolutePath('..\\a')).toBe(false);
  });

  it('uses one separator and removes dots', () => {
    expect(normalizePath('C:\\a\\.\\b\\..\\c')).toBe('C:/a/c');
    expect(normalizePath('/a//b/./c/')).toBe('/a/b/c');
    expect(normalizePath('\\\\srv\\share\\x\\..\\y')).toBe('//srv/share/y');
    expect(normalizePath('../a/../../b')).toBe('../../b');
    expect(normalizePath('/../a')).toBe('/a');
    expect(normalizePath('a/b/..')).toBe('a');
  });

  it('finds what is inside a directory', () => {
    expect(isInside('/home/ann', '/home/ann/a/b.txt')).toBe(true);
    expect(isInside('/home/ann', '/home/ann')).toBe(true);
    expect(isInside('/home/ann', '/home/anna/b.txt')).toBe(false);
    expect(isInside('/home/ann', '/home/ann/../bob/b.txt')).toBe(false);
    expect(isInside('/home/ann', 'C:/home/ann/b.txt')).toBe(false);
    expect(isInside('relative', '/relative/a')).toBe(false);
    expect(isInside('/a/b', '/a')).toBe(false);
  });

  it('ignores case on Windows but not on POSIX', () => {
    expect(isInside('C:\\Users\\Ann', 'c:/users/ann/file.txt')).toBe(true);
    expect(isInside('/home/Ann', '/home/ann/file.txt')).toBe(false);
  });

  it('gives the relative path with forward slashes', () => {
    expect(relativeTo('C:\\Users\\Ann', 'C:\\Users\\Ann\\data\\a.json')).toBe('data/a.json');
    expect(relativeTo('/home/ann', '/home/bob/a.json')).toBeUndefined();
    expect(relativeTo('/home/ann', '/home/ann')).toBe('');
  });

  it('joins a relative path under the directory', () => {
    expect(joinPath('/home/ann', 'data/a.json')).toBe('/home/ann/data/a.json');
    expect(joinPath('C:\\Users\\Ann', '..\\Bob\\a.json')).toBe('C:/Users/Bob/a.json');
  });
});

describe('storing a chosen file', () => {
  it('stores a relative path inside the working directory', () => {
    expect(storeReference('/home/ann/API Client/data/a.json', posix)).toEqual({ path: 'data/a.json', outside: false });
    expect(storeReference('C:\\Users\\Ann\\Documents\\API Client\\a.png', windows)).toEqual({
      path: 'a.png',
      outside: false,
    });
  });

  it('stores an absolute path and flags it outside the working directory', () => {
    expect(storeReference('/tmp/a.json', posix)).toEqual({ path: '/tmp/a.json', outside: true });
    expect(storeReference('/home/ann/API Client', posix)).toEqual({ path: '/home/ann/API Client', outside: true });
  });
});

describe('resolving a stored reference', () => {
  it('resolves a relative reference below the working directory', () => {
    expect(resolveReference('data/a.json', posix)).toEqual({ kind: 'file', path: '/home/ann/API Client/data/a.json' });
  });

  it('refuses a path outside the working directory with a clear message', () => {
    const result = resolveReference('/etc/passwd', posix);
    expect(result.kind).toBe('refused');
    expect(JSON.stringify(result)).toContain('outside the working directory');
    expect(JSON.stringify(result)).toContain('Read files outside working directory');
  });

  it('refuses a relative reference that climbs out of the working directory', () => {
    expect(resolveReference('../../secret.txt', posix).kind).toBe('refused');
  });

  it('allows an outside path when the setting is on', () => {
    expect(resolveReference('/etc/hosts', { ...posix, readOutside: true })).toEqual({
      kind: 'file',
      path: '/etc/hosts',
    });
  });

  it('recognises an embedded reference', () => {
    const reference = embeddedReference('e1', 'a b.json');
    expect(reference).toBe(`${EMBEDDED_PREFIX}e1/a b.json`);
    expect(embeddedId(reference)).toBe('e1');
    expect(embeddedId('/a/b')).toBeUndefined();
    expect(resolveReference(reference, posix)).toEqual({ kind: 'embedded', id: 'e1' });
  });
});

describe('guarded body reading', () => {
  const reads: string[] = [];
  const io: BodyIo = {
    boundary: () => 'B',
    readFile: (path) => {
      reads.push(path);
      return Promise.resolve(new TextEncoder().encode(`file:${path}`));
    },
  };
  const embedded = {
    read: (id: string) => (id === 'e1' ? new TextEncoder().encode('embedded bytes') : undefined),
    name: (id: string) => (id === 'e1' ? 'Renamed.json' : undefined),
  };
  const guarded = (access: FileAccess): BodyIo => guardedIo(io, () => access, embedded);
  const text = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);

  it('reads a file inside the working directory through its absolute path', async () => {
    reads.length = 0;
    expect(text(await guarded(posix).readFile('data/a.json'))).toBe('file:/home/ann/API Client/data/a.json');
    expect(reads).toEqual(['/home/ann/API Client/data/a.json']);
  });

  it('fails to send a request that references an outside file', async () => {
    reads.length = 0;
    await expect(guarded(posix).readFile('/etc/passwd')).rejects.toThrow('outside the working directory');
    expect(reads).toEqual([]);
  });

  it('reads an outside file when the setting is on', async () => {
    expect(text(await guarded({ ...posix, readOutside: true }).readFile('/etc/hosts'))).toBe('file:/etc/hosts');
  });

  it('reads an embedded file from the database and reports its current name', async () => {
    const io2 = guarded(posix);
    expect(text(await io2.readFile(embeddedReference('e1', 'Old.json')))).toBe('embedded bytes');
    expect(io2.displayName?.(embeddedReference('e1', 'Old.json'))).toBe('Renamed.json');
    expect(io2.displayName?.('data/a.json')).toBeUndefined();
    expect(io2.boundary()).toBe('B');
  });

  it('says so when an embedded file was deleted', async () => {
    await expect(guarded(posix).readFile(embeddedReference('gone', 'x.json'))).rejects.toThrow('was deleted');
  });

  it('sends the current name of an embedded file in a form-data part', async () => {
    const body = {
      ...emptyBody('formData'),
      fields: [
        {
          key: 'f',
          value: '',
          enabled: true,
          kind: 'file' as const,
          files: [embeddedReference('e1', 'Old.json')],
          contentType: '',
          description: '',
        },
      ],
    };
    const sent = await serializeBody(body, guarded(posix));
    expect(text(sent?.bytes ?? new Uint8Array())).toContain('filename="Renamed.json"');
  });
});
