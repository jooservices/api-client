import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FakeClock, createTestDatabase, runContract } from './index.js';

describe('fake clock', () => {
  it('Given a clock, when advanced, then now moves by exactly that much', () => {
    const clock = new FakeClock('2026-11-28T10:00:00.000Z');
    clock.advance(1500);
    expect(clock.now().toISOString()).toBe('2026-11-28T10:00:01.500Z');
  });

  it('Given the default start, when read, then it is fixed', () => {
    expect(new FakeClock().now().toISOString()).toBe('2026-01-01T00:00:00.000Z');
  });
});

describe('test database', () => {
  it('Given a test database, when created, then the platform migrations are applied and dispose removes the files', async () => {
    const db = await createTestDatabase([{ version: 2, name: 'x', sql: 'CREATE TABLE x (id INTEGER);' }]);
    expect(db.connection.prepare('SELECT count(*) AS n FROM schema_migration').get()).toEqual({ n: 2 });
    db.dispose();
    expect(existsSync(db.path)).toBe(false);
  });

  it('Given no extra migrations, when created, then only the platform migrations exist', async () => {
    const db = await createTestDatabase();
    expect(db.connection.prepare('SELECT count(*) AS n FROM schema_migration').get()).toEqual({ n: 1 });
    db.dispose();
  });
});

describe('contract harness', () => {
  const cases = [
    {
      name: 'doubles',
      run: (f: (n: number) => number): void => {
        expect(f(2)).toBe(4);
      },
    },
    {
      name: 'async ok',
      run: async (f: (n: number) => number): Promise<void> => {
        await Promise.resolve();
        expect(f(3)).toBe(6);
      },
    },
  ];

  it('Given implementations that all satisfy the cases, when run, then there are no failures', async () => {
    expect(
      await runContract({ a: () => (n: number) => n * 2, b: () => Promise.resolve((n: number) => n + n) }, cases),
    ).toEqual([]);
  });

  it('Given an implementation that breaks a case, when run, then the failure names the implementation and the case', async () => {
    const failures = await runContract({ good: () => (n: number) => n * 2, bad: () => (n: number) => n + 1 }, cases);
    expect(failures).toHaveLength(2);
    expect(failures[0]).toMatch(/^bad: doubles:/);
  });
});
