import { Router } from '@api-client/ipc';
import { HeaderPresets } from '@api-client/network';
import { SqliteHeaderPresetRepository, networkMigrations } from '@api-client/network/adapters';
import { profileMigrations } from '@api-client/profiles';
import { createTestDatabase } from '@api-client/testing';
import { describe, expect, it } from 'vitest';
import { registerNetworkChannels } from './network-ipc.js';

const THREE = [
  { key: 'X-One', value: '1' },
  { key: 'X-Two', value: '2' },
  { key: 'X-Three', value: '3' },
];

async function harness(): Promise<{
  call(channel: string, request: unknown): Promise<unknown>;
  dispose(): void;
}> {
  const db = await createTestDatabase([...profileMigrations, ...networkMigrations]);
  db.connection
    .prepare(
      "INSERT INTO profile (id, name, is_temporary, created_at) VALUES ('p1', 'p1', 0, '2026-01-01T00:00:00.000Z')",
    )
    .run();
  let n = 0;
  const presets = new HeaderPresets(new SqliteHeaderPresetRepository(db.connection), {
    next: () => `id${String((n += 1))}`,
  });
  const router = new Router({ isTrustedSender: () => true, onRejected: () => undefined });
  registerNetworkChannels(router, presets, () => 'p1');
  return {
    call: (channel, request) => router.handle(channel, 'app://bundle/', request),
    dispose: () => {
      db.dispose();
    },
  };
}

describe('header preset channels', () => {
  it('Given a preset with three headers, when it is saved, listed, updated and deleted, then each call answers', async () => {
    const h = await harness();
    expect(await h.call('network.presets.list', {})).toEqual({ ok: true, value: { presets: [] } });
    const saved = (await h.call('network.presets.save', { name: 'Three', headers: THREE })) as {
      value: { ok: boolean; preset: { id: string } };
    };
    expect(saved.value.ok).toBe(true);
    const { id } = saved.value.preset;
    expect(await h.call('network.presets.list', {})).toMatchObject({ value: { presets: [{ id, name: 'Three' }] } });
    expect(await h.call('network.presets.save', { id, name: 'Renamed', headers: THREE })).toMatchObject({
      value: { ok: true, preset: { name: 'Renamed' } },
    });
    expect(await h.call('network.presets.delete', { id })).toEqual({ ok: true, value: { removed: true } });
    expect(await h.call('network.presets.delete', { id })).toEqual({ ok: true, value: { removed: false } });
    h.dispose();
  });

  it('Given an invalid preset or an unknown id, when it is saved, then the answer names the problem instead of failing', async () => {
    const h = await harness();
    expect(await h.call('network.presets.save', { name: '', headers: THREE })).toEqual({
      ok: true,
      value: { ok: false, problem: 'NAME_EMPTY' },
    });
    expect(await h.call('network.presets.save', { id: 'missing', name: 'X', headers: THREE })).toEqual({
      ok: true,
      value: { ok: false, problem: 'NOT_FOUND' },
    });
    h.dispose();
  });

  it('Given a failure that is not a refusal, when a preset is saved or deleted, then it is a real failure', async () => {
    const h = await harness();
    const fail = new Router({ isTrustedSender: () => true, onRejected: () => undefined });
    const broken = new HeaderPresets(
      {
        list: () => {
          throw new Error('disk');
        },
        insert: () => undefined,
        update: () => true,
        remove: () => {
          throw new Error('disk');
        },
      },
      { next: () => 'x' },
    );
    registerNetworkChannels(fail, broken, () => 'p1');
    expect(await fail.handle('network.presets.save', 'app://bundle/', { name: 'A', headers: THREE })).toEqual({
      ok: false,
      code: 'HANDLER_FAILED',
    });
    expect(await fail.handle('network.presets.delete', 'app://bundle/', { id: 'x' })).toEqual({
      ok: false,
      code: 'HANDLER_FAILED',
    });
    h.dispose();
  });
});
