import type { BodyIo } from '../domain/index.js';
import { fileName, isAbsolutePath, isInside, joinPath, relativeTo } from '../domain/index.js';

/** Where requests may read files (settings `workingDirectory.path` and `workingDirectory.readOutside`). */
export interface FileAccess {
  /** The absolute working directory: the setting, or the operating system default when the setting is empty. */
  readonly workingDirectory: string;
  /** "Read files outside working directory": off by default. */
  readonly readOutside: boolean;
}

/** The stored form of a chosen file: relative below the working directory, absolute (and flagged) outside it. */
export interface StoredReference {
  readonly path: string;
  readonly outside: boolean;
}

export const EMBEDDED_PREFIX = 'embedded:';

/** `embedded:<id>/<name>`: the name is for display, the id finds the bytes. */
export const embeddedReference = (id: string, name: string): string => `${EMBEDDED_PREFIX}${id}/${name}`;

/** The id of an embedded reference; undefined for an ordinary path. */
export function embeddedId(reference: string): string | undefined {
  if (!reference.startsWith(EMBEDDED_PREFIX)) return undefined;
  return reference.slice(EMBEDDED_PREFIX.length).split('/')[0];
}

/** What a chosen file is stored as: relative inside the working directory, absolute and flagged outside it. */
export function storeReference(chosen: string, access: FileAccess): StoredReference {
  const relative = relativeTo(access.workingDirectory, chosen);
  return relative === undefined || relative === ''
    ? { path: chosen, outside: true }
    : { path: relative, outside: false };
}

export type Resolution =
  | { readonly kind: 'file'; readonly path: string }
  | { readonly kind: 'embedded'; readonly id: string }
  | { readonly kind: 'refused'; readonly message: string };

const refusal = (reference: string, access: FileAccess): Resolution => ({
  kind: 'refused',
  message: `The file "${fileName(reference)}" is outside the working directory "${access.workingDirectory}". Turn on "Read files outside working directory" in Settings > General to allow it.`,
});

/** The file a stored reference means now; a path outside the working directory is refused unless allowed. */
export function resolveReference(reference: string, access: FileAccess): Resolution {
  const id = embeddedId(reference);
  if (id !== undefined) return { kind: 'embedded', id };
  const path = isAbsolutePath(reference) ? reference : joinPath(access.workingDirectory, reference);
  if (isInside(access.workingDirectory, path) || access.readOutside) return { kind: 'file', path };
  return refusal(reference, access);
}

/** The embedded files a body may read: the bytes and the current name by id. */
export interface EmbeddedFileReader {
  read(id: string): Uint8Array | undefined;
  name(id: string): string | undefined;
}

/** A body reader that obeys the working directory and understands embedded files. */
export function guardedIo(io: BodyIo, access: () => FileAccess, embedded: EmbeddedFileReader): BodyIo {
  return {
    boundary: () => io.boundary(),
    displayName: (reference) => {
      const id = embeddedId(reference);
      return id === undefined ? undefined : embedded.name(id);
    },
    readFile: async (reference) => {
      const resolved = resolveReference(reference, access());
      if (resolved.kind === 'refused') throw new Error(resolved.message);
      if (resolved.kind === 'file') return io.readFile(resolved.path);
      const bytes = embedded.read(resolved.id);
      if (bytes === undefined) throw new Error(`The embedded file "${fileName(reference)}" was deleted.`);
      return bytes;
    },
  };
}
