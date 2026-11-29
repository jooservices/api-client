import type { SealedText, StoredWrap } from './ports.js';

export const ARCHIVE_FORMAT = 'api-client-profile';
export const ARCHIVE_VERSION = 1;

/**
 * The file of an exported profile. The data is encrypted with the profile's data key; the wraps of that key (by the
 * password and by the recovery key) travel with it, so the password of the profile opens the archive anywhere.
 */
export interface Archive {
  readonly format: typeof ARCHIVE_FORMAT;
  readonly version: typeof ARCHIVE_VERSION;
  readonly wraps: readonly StoredWrap[];
  readonly sealed: SealedText;
}

export const encodeArchive = (wraps: readonly StoredWrap[], sealed: SealedText): string =>
  JSON.stringify({ format: ARCHIVE_FORMAT, version: ARCHIVE_VERSION, wraps, sealed } satisfies Archive);

const isText = (value: unknown): value is string => typeof value === 'string';

const isWrap = (value: unknown): value is StoredWrap => {
  const wrap = value as Partial<Record<keyof StoredWrap, unknown>> | null;
  return (
    typeof wrap === 'object' &&
    wrap !== null &&
    (wrap.kind === 'password' || wrap.kind === 'recovery') &&
    isText(wrap.kdfParams) &&
    isText(wrap.wrappedKey)
  );
};

const isSealed = (value: unknown): value is SealedText => {
  const sealed = value as Partial<Record<keyof SealedText, unknown>> | null;
  return (
    typeof sealed === 'object' &&
    sealed !== null &&
    isText(sealed.nonce) &&
    isText(sealed.tag) &&
    isText(sealed.ciphertext)
  );
};

/** The archive in a text, or none when the text is not an archive of this format and version. */
export function decodeArchive(text: string): Archive | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return undefined;
  }
  const archive = parsed as Partial<Record<keyof Archive, unknown>> | null;
  if (typeof archive !== 'object' || archive === null) return undefined;
  if (archive.format !== ARCHIVE_FORMAT || archive.version !== ARCHIVE_VERSION) return undefined;
  if (!Array.isArray(archive.wraps) || !archive.wraps.every(isWrap) || !isSealed(archive.sealed)) return undefined;
  return {
    format: ARCHIVE_FORMAT,
    version: ARCHIVE_VERSION,
    wraps: archive.wraps,
    sealed: archive.sealed,
  };
}
