import type { Router } from '@api-client/ipc';
import {
  EmbeddedFileNotFoundError,
  InvalidFileNameError,
  embeddedReference,
  fileName,
  storeReference,
  type EmbeddedFiles,
  type FileAccess,
} from '@api-client/requests';
import type { SettingsService } from '@api-client/settings';
import { filesChooseChannel } from '../shared/execution-channels.js';
import {
  filesChooseDirectoryChannel,
  filesDefaultsChannel,
  filesListEmbeddedChannel,
  filesRemoveEmbeddedChannel,
  filesRenameEmbeddedChannel,
} from '../shared/file-channels.js';
import type { ExecutionHost } from './execution-ipc.js';

/** What the file channels and the request body reader share: the files of the open session. */
export interface FileServices {
  readonly embedded: EmbeddedFiles;
  /** The folder used while the working directory setting is empty (the default of the operating system). */
  readonly defaultDirectory: string;
}

/** The working directory and the "read files outside" option of the open session, read fresh at every use. */
export function createFileAccess(
  settings: SettingsService,
  profileId: () => string,
  defaultDirectory: string,
): () => FileAccess {
  return () => {
    const values = settings.get(profileId());
    const configured = String(values['workingDirectory.path'] ?? '').trim();
    return {
      workingDirectory: configured === '' ? defaultDirectory : configured,
      readOutside: values['workingDirectory.readOutside'] === true,
    };
  };
}

/** The channels of file references: choosing files, the working directory and the embedded (test data) files. */
export function registerFileChannels(
  router: Router,
  host: ExecutionHost,
  services: FileServices,
  access: () => FileAccess,
  profileId: () => string,
): void {
  const { embedded } = services;
  router.register(filesChooseChannel, async ({ multiple, embed }) => {
    const chosen = await host.chooseFiles(multiple);
    if (embed !== true) return { paths: chosen.map((path) => storeReference(path, access()).path) };
    const paths: string[] = [];
    for (const path of chosen) {
      const file = embedded.embed(profileId(), fileName(path), await host.readFile(path));
      paths.push(embeddedReference(file.id, file.name));
    }
    return { paths };
  });
  router.register(filesDefaultsChannel, () => Promise.resolve({ workingDirectory: services.defaultDirectory }));
  router.register(filesChooseDirectoryChannel, async () => {
    const path = await host.chooseDirectory();
    return path === undefined ? {} : { path };
  });
  router.register(filesListEmbeddedChannel, () => Promise.resolve({ files: embedded.list(profileId()) }));
  router.register(filesRenameEmbeddedChannel, ({ id, name }) => {
    try {
      return Promise.resolve({ ok: true as const, files: embedded.rename(profileId(), id, name) });
    } catch (error) {
      if (error instanceof InvalidFileNameError || error instanceof EmbeddedFileNotFoundError)
        return Promise.resolve({ ok: false as const, problem: error.message });
      throw error;
    }
  });
  router.register(filesRemoveEmbeddedChannel, ({ id }) => Promise.resolve({ files: embedded.remove(profileId(), id) }));
}
