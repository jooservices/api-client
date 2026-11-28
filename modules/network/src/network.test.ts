import { profileMigrations } from '@api-client/profiles';
import { createTestDatabase } from '@api-client/testing';
import { describe, expect, it } from 'vitest';
import { SqliteHeaderPresetRepository, networkMigrations } from './adapters/index.js';
import {
  HeaderPresets,
  InvalidPresetError,
  MAX_NAME_LENGTH,
  PresetNotFoundError,
  validatePreset,
  type PresetProblem,
} from './index.js';

const THREE = [
  { key: 'X-One', value: '1' },
  { key: 'X-Two', value: '2' },
  { key: 'X-Three', value: '3' },
];

function problem(action: () => unknown): PresetProblem {
  try {
    action();
  } catch (error) {
    if (error instanceof InvalidPresetError) return error.problem;
  }
  throw new Error('An InvalidPresetError was expected.');
}

async function setup(): Promise<{
  readonly presets: HeaderPresets;
  readonly db: Awaited<ReturnType<typeof createTestDatabase>>;
}> {
  const db = await createTestDatabase([...profileMigrations, ...networkMigrations]);
  for (const id of ['a', 'b']) {
    db.connection
      .prepare(
        "INSERT INTO profile (id, name, is_temporary, created_at) VALUES (?, 'x', 1, '2026-01-01T00:00:00.000Z')",
      )
      .run(id);
  }
  let n = 0;
  const presets = new HeaderPresets(new SqliteHeaderPresetRepository(db.connection), {
    next: () => `preset-${String((n += 1))}`,
  });
  return { presets, db };
}

describe('preset validation', () => {
  it('Given a valid name and headers, when validated, then both are trimmed and empty rows are dropped', () => {
    expect(
      validatePreset(
        '  Json  ',
        [
          { key: ' Accept ', value: 'x' },
          { key: '', value: 'ignored' },
        ],
        [],
      ),
    ).toEqual({
      name: 'Json',
      headers: [{ key: 'Accept', value: 'x' }],
    });
  });

  it('Given a bad name or bad headers, when validated, then each rule reports its own problem', () => {
    expect(problem(() => validatePreset('   ', THREE, []))).toBe('NAME_EMPTY');
    expect(problem(() => validatePreset('x'.repeat(MAX_NAME_LENGTH + 1), THREE, []))).toBe('NAME_TOO_LONG');
    expect(problem(() => validatePreset('Json', THREE, ['json']))).toBe('NAME_TAKEN');
    expect(problem(() => validatePreset('Json', [{ key: ' ', value: 'x' }], []))).toBe('NO_HEADERS');
    expect(problem(() => validatePreset('Json', [{ key: 'bad name', value: 'x' }], []))).toBe('HEADER_NAME_INVALID');
  });
});

describe('header presets', () => {
  it('Given a preset with three headers, when it is created and listed, then it is stored for the profile in order', async () => {
    const { presets, db } = await setup();
    const created = presets.create('a', 'Three', THREE);
    presets.create('a', 'Other', [{ key: 'X-Z', value: 'z' }]);
    expect(created).toEqual({ id: 'preset-1', name: 'Three', headers: THREE });
    expect(presets.list('a').map((preset) => preset.name)).toEqual(['Three', 'Other']);
    expect(presets.list('b')).toEqual([]);
    db.dispose();
  });

  it('Given a preset, when it is updated, then name and headers change; a name of another preset is refused; its own name is fine', async () => {
    const { presets, db } = await setup();
    const first = presets.create('a', 'First', THREE);
    presets.create('a', 'Second', THREE);
    expect(presets.update('a', first.id, 'First', [{ key: 'X-New', value: 'n' }]).headers).toEqual([
      { key: 'X-New', value: 'n' },
    ]);
    expect(problem(() => presets.update('a', first.id, 'second', THREE))).toBe('NAME_TAKEN');
    expect(presets.update('a', first.id, 'Renamed', THREE).name).toBe('Renamed');
    db.dispose();
  });

  it('Given an unknown preset or one of another profile, when it is updated or removed, then it is not found', async () => {
    const { presets, db } = await setup();
    const owned = presets.create('a', 'Mine', THREE);
    expect(() => presets.update('a', 'missing', 'X', THREE)).toThrow(PresetNotFoundError);
    expect(() => presets.update('b', owned.id, 'X', THREE)).toThrow(PresetNotFoundError);
    expect(() => {
      presets.remove('b', owned.id);
    }).toThrow('There is no header preset');
    presets.remove('a', owned.id);
    expect(presets.list('a')).toEqual([]);
    db.dispose();
  });

  it('Given a guest session that ends, when its profile is deleted, then its presets go with it', async () => {
    const { presets, db } = await setup();
    presets.create('a', 'Mine', THREE);
    presets.create('b', 'Theirs', THREE);
    db.connection.prepare("DELETE FROM profile WHERE id = 'a'").run();
    expect(presets.list('a')).toEqual([]);
    expect(presets.list('b')).toHaveLength(1);
    db.dispose();
  });
});
