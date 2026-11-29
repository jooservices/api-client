import { writeFile } from 'node:fs/promises';
import type { Router } from '@api-client/ipc';
import type { ManageProfile, SessionService } from '@api-client/profiles';
import {
  profileChangePasswordChannel,
  profileDeleteChannel,
  profileEndSessionChannel,
  profileExportChannel,
  profileRecoveryKeyChannel,
  profileSessionsChannel,
  profileUpdateChannel,
  profilesImportChannel,
} from '../shared/manage-profile-channels.js';

/** Where an exported profile is written: the user chooses the path, the text is written there. */
export interface ArchiveFiles {
  choosePath(suggestedName: string): Promise<string | undefined>;
  write(path: string, text: string): Promise<void>;
}

/** Archives on disk: the user chooses the path with `choosePath`, the text is written there. */
export function diskArchiveFiles(choosePath: ArchiveFiles['choosePath']): ArchiveFiles {
  return { choosePath, write: (path, text) => writeFile(path, text, 'utf8') };
}

/** The profile that is signed in; managing a profile needs one. */
function signedInId(session: SessionService): string {
  const { profile, state } = session.snapshot();
  if (profile === undefined || state !== 'signedIn') throw new Error('No profile is signed in.');
  return profile.id;
}

/** The channels with which the owner of the signed in profile manages it, and the one that imports a profile. */
export function registerManageProfileChannels(
  router: Router,
  session: SessionService,
  manage: ManageProfile,
  files: ArchiveFiles,
): void {
  router.register(profileUpdateChannel, (edit) => {
    const result = manage.update(signedInId(session), edit);
    return Promise.resolve(result.ok ? { ok: true as const, snapshot: session.reloadProfile() } : result);
  });
  router.register(profileChangePasswordChannel, ({ current, next }) =>
    Promise.resolve(manage.changePassword(signedInId(session), current, next)),
  );
  router.register(profileRecoveryKeyChannel, ({ password }) =>
    Promise.resolve(manage.regenerateRecoveryKey(signedInId(session), password)),
  );
  router.register(profileDeleteChannel, ({ username, password }) => {
    const result = manage.remove(signedInId(session), username, password);
    return Promise.resolve(result.ok ? { ok: true as const, snapshot: session.afterProfileRemoved() } : result);
  });
  router.register(profileExportChannel, async ({ password }) => {
    const result = manage.exportArchive(signedInId(session), password);
    if (!result.ok) return result;
    const path = await files.choosePath(result.fileName);
    if (path === undefined) return { ok: false as const, reason: 'cancelled' as const };
    await files.write(path, result.text);
    return { ok: true as const, path };
  });
  router.register(profilesImportChannel, ({ archive, password }) =>
    Promise.resolve(manage.importArchive(archive, password)),
  );
  router.register(profileSessionsChannel, () => {
    const own = session.windowSessionId();
    return Promise.resolve({
      sessions: manage.sessionsOf(signedInId(session)).map((entry) => ({
        id: entry.id,
        kind: entry.kind,
        label: entry.label,
        startedAt: entry.startedAt,
        current: entry.id === own,
      })),
    });
  });
  router.register(profileEndSessionChannel, ({ id }) => {
    if (id === session.windowSessionId()) return Promise.resolve({ ok: true as const, snapshot: session.signOut() });
    return Promise.resolve(
      manage.endSession(signedInId(session), id)
        ? { ok: true as const, snapshot: session.snapshot() }
        : { ok: false as const },
    );
  });
}
