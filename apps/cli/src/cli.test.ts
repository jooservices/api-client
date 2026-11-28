import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { migrate, platformMigrations } from '@api-client/storage';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EXIT, EXIT_DESCRIPTIONS, run, type Runtime } from './index.js';
import { formatRecord } from './format.js';
import { toGlobalOptions } from './global-options.js';

function runtime(overrides: Partial<Runtime> = {}): { rt: Runtime; out: string[]; err: string[] } {
  const out: string[] = [];
  const err: string[] = [];
  const rt: Runtime = {
    version: '1.2.3',
    platform: 'linux',
    home: '/home/u',
    env: {},
    stdout: (text) => out.push(text),
    stderr: (text) => err.push(text),
    isTty: true,
    ...overrides,
  };
  return { rt, out, err };
}

const tempDb = (): string => join(mkdtempSync(join(tmpdir(), 'apic-cli-')), 'x.db');

describe('apiclient --version and usage', () => {
  it('Given --version, when run, then it prints the version and exits 0', async () => {
    const { rt, out } = runtime();
    expect(await run(['--version'], rt)).toBe(EXIT.ok);
    expect(out.join('')).toBe('1.2.3\n');
  });

  it('Given -V, when run, then it prints the version too', async () => {
    const { rt, out } = runtime();
    expect(await run(['-V'], rt)).toBe(EXIT.ok);
    expect(out.join('')).toContain('1.2.3');
  });

  it('Given --help, when run, then it prints every global option and exits 0', async () => {
    const { rt, out } = runtime();
    expect(await run(['--help'], rt)).toBe(EXIT.ok);
    const text = out.join('');
    for (const option of ['--json', '--yes', '--db', '--profile', '--guest', '--no-color', '--quiet', '--verbose']) {
      expect(text).toContain(option);
    }
  });

  it('Given an unknown option or command, when run, then it exits with the usage code and explains on stderr', async () => {
    const { rt, err } = runtime();
    expect(await run(['--nope'], rt)).toBe(EXIT.usage);
    expect(await run(['nope'], rt)).toBe(EXIT.usage);
    expect(err.join('')).toContain('unknown');
  });

  it('Given an error that is not a usage error, when thrown inside a command, then it is not swallowed', async () => {
    const { rt } = runtime({
      stdout: () => {
        throw new Error('disk');
      },
    });
    const path = tempDb();
    await migrate(path, platformMigrations);
    await expect(run(['--db', path, 'db', 'info'], rt)).rejects.toThrow();
  });
});

describe('apiclient db info', () => {
  it('Given a migrated database, when run with --db, then it prints path, schema version and size', async () => {
    const path = tempDb();
    await migrate(path, platformMigrations);
    const { rt, out } = runtime();
    expect(await run(['--db', path, 'db', 'info'], rt)).toBe(EXIT.ok);
    const text = out.join('');
    expect(text).toContain(path);
    expect(text).toMatch(/schemaVersion\s+1/);
    expect(text).toMatch(/sizeBytes\s+\d+/);
  });

  it('Given --json, when run, then it prints one JSON document', async () => {
    const path = tempDb();
    await migrate(path, platformMigrations);
    const { rt, out } = runtime();
    await run(['--json', '--db', path, 'db', 'info'], rt);
    expect(JSON.parse(out.join(''))).toMatchObject({ path, schemaVersion: 1 });
  });

  it('Given a database file without the migration table, when run, then the schema version is 0', async () => {
    const path = tempDb();
    const { openConnection } = await import('@api-client/storage');
    openConnection(path).close();
    const { rt, out } = runtime();
    await run(['--json', '--db', path, 'db', 'info'], rt);
    expect(JSON.parse(out.join(''))).toMatchObject({ schemaVersion: 0 });
  });

  it('Given no database file, when run, then it says so on stderr and exits with the database code', async () => {
    const { rt, out, err } = runtime();
    expect(await run(['--db', join(tmpdir(), 'apic-missing', 'none.db'), 'db', 'info'], rt)).toBe(
      EXIT.databaseUnavailable,
    );
    expect(err.join('')).toContain('No database at');
    expect(out).toEqual([]);
  });

  it('Given no --db, when run, then the default path of the platform is used', async () => {
    const { rt, err } = runtime({ home: '/nonexistent-home' });
    await run(['db', 'info'], rt);
    expect(err.join('')).toContain(join('/nonexistent-home', '.local', 'share', 'api-client', 'api-client.db'));
  });
});

describe('global options and formatting', () => {
  it('Given every option, when converted, then each is set; absent options take their defaults', () => {
    expect(
      toGlobalOptions(
        { json: true, yes: true, quiet: true, verbose: true, color: false, guest: true, db: '/d', profile: 'p' },
        false,
      ),
    ).toEqual({ json: true, yes: true, quiet: true, verbose: true, color: false, guest: true, db: '/d', profile: 'p' });
    expect(toGlobalOptions({}, false)).toEqual({
      json: false,
      yes: false,
      quiet: false,
      verbose: false,
      color: true,
      guest: false,
      db: undefined,
      profile: undefined,
    });
  });

  it('Given a terminal that is not interactive, when converted, then --yes is implied so no prompt blocks', () => {
    expect(toGlobalOptions({}, true).yes).toBe(true);
  });

  it('Given a record, when formatted, then JSON is one line and the human form aligns the names', () => {
    expect(formatRecord({ a: 1, bb: 'x' }, true)).toBe('{"a":1,"bb":"x"}');
    expect(formatRecord({ a: 1, bb: 'x' }, false)).toBe('a   1\nbb  x');
  });

  it('Given the exit code table, when read, then every code has a description', () => {
    expect(Object.values(EXIT).every((code) => EXIT_DESCRIPTIONS[code].length > 0)).toBe(true);
  });
});

describe('bin', () => {
  const originalArgv = process.argv;
  afterEach(() => {
    process.argv = originalArgv;
    process.exitCode = undefined;
    vi.restoreAllMocks();
  });

  it('Given the process arguments, when the entry runs, then it prints to the real streams and sets the exit code', async () => {
    const written: string[] = [];
    vi.spyOn(process.stdout, 'write').mockImplementation((text) => {
      written.push(String(text));
      return true;
    });
    vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    process.argv = ['node', 'apiclient', '--version'];
    await import('./bin.js');
    expect(written.join('')).toBe('0.0.0\n');
    expect(process.exitCode).toBe(0);
  });

  it('Given a wrong command line, when the entry runs, then the message goes to the real stderr and the exit code is the usage code', async () => {
    vi.resetModules();
    const errors: string[] = [];
    vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    vi.spyOn(process.stderr, 'write').mockImplementation((text) => {
      errors.push(String(text));
      return true;
    });
    process.argv = ['node', 'apiclient', '--nope'];
    await import('./bin.js');
    expect(errors.join('')).toContain('unknown option');
    expect(process.exitCode).toBe(2);
  });
});
