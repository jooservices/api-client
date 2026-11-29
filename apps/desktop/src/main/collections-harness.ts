import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Router } from '@api-client/ipc';
import { vi } from 'vitest';
import type { KeychainStore } from '@api-client/profiles';
import { createCollections, createSession, createWorkspaces, type CollectionServices } from './composition.js';

const noKeychain = {} as unknown as KeychainStore;

export interface CollectionHarness {
  readonly workspaceId: string;
  readonly services: CollectionServices;
  readonly router: Router;
  /** The inner answer of a call: the value on success, otherwise the refusal. */
  call(channel: string, request: unknown): Promise<{ ok: boolean; value?: unknown; code?: string }>;
}

/** A migrated database with a guest profile and a workspace, the collection services and a router to register on. */
export async function collectionHarness(): Promise<CollectionHarness> {
  const env = { APICLIENT_DB: join(mkdtempSync(join(tmpdir(), 'apic-collections-')), 'app.db') };
  const session = await createSession(env, noKeychain);
  const profileId = String(session.startGuest().profile?.id);
  const workspaceId = createWorkspaces(env).create(profileId, { name: 'Alpha', description: '', template: 'blank' }).id;
  const router = new Router({ isTrustedSender: () => true, onRejected: vi.fn() });
  return {
    workspaceId,
    services: createCollections(env),
    router,
    call: async (channel, request) => {
      const reply = (await router.handle(channel, 'app://bundle/', request)) as { ok: true; value: never };
      return reply.value;
    },
  };
}
