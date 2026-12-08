import type { Invoke } from '@api-client/ipc';
import type { Bridge } from '../app.js';

const profile = { id: 'p1', name: 'Guest', isTemporary: true, createdAt: '2026-11-28T10:00:00.000Z' };

const workspace = {
  id: 'w1',
  profileId: 'p1',
  name: 'My Workspace',
  description: '',
  template: 'blank',
  favourite: false,
  tags: [],
  createdAt: '2026-11-28T10:00:00.000Z',
  lastOpenedAt: '2026-11-28T10:00:00.000Z',
};

const node = (id: string, kind: string, name: string, parentId?: string) => ({
  id,
  workspaceId: 'w1',
  ...(parentId === undefined ? {} : { parentId }),
  kind,
  name,
  position: 0,
  description: '',
  tags: [],
  status: 'draft',
  ...(kind === 'request' ? { method: 'GET', protocol: 'http' } : {}),
  createdAt: '2026-11-28T10:00:00.000Z',
  modifiedAt: '2026-11-28T10:00:00.000Z',
});

export type Answers = Record<string, (request: unknown) => unknown>;

/** A bridge with one workspace and a tree that grows when a collection is created; `extra` adds or replaces answers. */
export function bridge(extra: Answers = {}): { bridge: Bridge; calls: string[] } {
  const calls: string[] = [];
  const nodes = [node('c1', 'collection', 'Orders'), node('r1', 'request', 'List orders', 'c1')];
  const answers: Answers = {
    'session.get': () => ({ state: 'guest', profile, abandoned: 0 }),
    'profiles.list': () => ({ profiles: [] }),
    'request.methods.list': () => ({ methods: [] }),
    'auth.types': () => ({ types: [] }),
    'auth.get': () => ({ config: { type: 'inherit', fields: {} } }),
    'auth.effective': () => ({ source: 'none', headers: [] }),
    'workspaces.list': () => ({ recent: [workspace], all: [workspace] }),
    'workspaces.change': () => ({ ok: true, value: workspace }),
    'workspaces.overview': () => ({
      ok: true,
      value: { workspace, documents: [], elements: [], counts: {}, activity: [] },
    }),
    'collections.tree': () => ({ nodes }),
    'collections.create': (request) => {
      const created = node('c2', 'collection', (request as { name: string }).name);
      nodes.push(created);
      return { ok: true, value: created };
    },
    'collections.change': () => ({ ok: true, value: { id: 'x' } }),
    'collections.overview': (request) => {
      const found = nodes.find((n) => n.id === (request as { id: string }).id) ?? node('x', 'collection', 'x');
      return { ok: true, value: { node: found, requestCount: 0, folderCount: 0, recentRuns: [] } };
    },
    ...extra,
  };
  const invoke: Invoke = (channel, request) => {
    calls.push(`${channel} ${JSON.stringify(request)}`);
    return Promise.resolve({ ok: true, value: answers[channel]?.(request) });
  };
  return { bridge: { invoke, onCloseRequested: () => () => undefined }, calls };
}
