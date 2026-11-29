import type { Invoke } from '@api-client/ipc';
import { describe, expect, it } from 'vitest';
import { createSavedApi } from './saved-api.js';

const node = {
  id: 'r1',
  workspaceId: 'w',
  kind: 'request',
  name: 'Get',
  position: 0,
  description: '',
  tags: [],
  status: 'draft',
  createdAt: 't',
  modifiedAt: 't',
};

describe('saved request api', () => {
  it('Given the main process, when a request is read, saved and updated, then each call goes to its channel', async () => {
    const seen: string[] = [];
    const invoke: Invoke = (channel) => {
      seen.push(channel);
      if (channel === 'requests.read') {
        return Promise.resolve({ ok: true, value: { ok: true, value: { node, content: '{}' } } });
      }
      if (channel === 'requests.save') return Promise.resolve({ ok: true, value: { ok: true, value: node } });
      return Promise.resolve({ ok: true, value: { ok: false, code: 'NOT_FOUND', message: 'No.' } });
    };
    const api = createSavedApi(invoke);
    expect(await api.read('r1')).toMatchObject({ ok: true, value: { content: '{}' } });
    expect(await api.save({ parentId: 'c', name: 'Get', description: '', method: 'GET', content: '{}' })).toMatchObject(
      { ok: true },
    );
    expect(await api.update('r1', { name: 'Get', method: 'GET', content: '{}' })).toEqual({
      ok: false,
      message: 'No.',
    });
    expect(seen).toEqual(['requests.read', 'requests.save', 'requests.update']);
  });
});
