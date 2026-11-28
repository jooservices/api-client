export interface HeaderLike {
  readonly name: string;
  readonly value: string;
}

export type BodyFormat = 'auto' | 'json' | 'xml' | 'html' | 'javascript' | 'text' | 'base64';
export type DetectedFormat = Exclude<BodyFormat, 'auto' | 'base64'>;

/** The value of a header (names are case-insensitive); the last one wins when it repeats. */
export function headerValue(headers: readonly HeaderLike[], name: string): string | undefined {
  const wanted = name.toLowerCase();
  return headers.findLast((header) => header.name.toLowerCase() === wanted)?.value;
}

/** The media type of a Content-Type value, lower case and without parameters. */
export function mediaType(contentType: string | undefined): string {
  return (contentType ?? '').split(';', 1).join('').trim().toLowerCase();
}

const SNIFFED: readonly [RegExp, DetectedFormat][] = [
  [/^\s*[[{]/, 'json'],
  [/^\s*<\?xml/i, 'xml'],
  [/^\s*<(!doctype html|html)/i, 'html'],
];

const TYPES: readonly [string, DetectedFormat][] = [
  ['json', 'json'],
  ['html', 'html'],
  ['javascript', 'javascript'],
  ['ecmascript', 'javascript'],
  ['xml', 'xml'],
];

const UNSPECIFIED = (type: string): boolean =>
  type === '' || type === 'application/octet-stream' || type.startsWith('text/plain');

/** The format of a body: the Content-Type decides, and the first characters decide when the type says nothing. */
export function detectFormat(contentType: string | undefined, text: string): DetectedFormat {
  const type = mediaType(contentType);
  const known = TYPES.find(([part]) => type.includes(part));
  if (known !== undefined) return known[1];
  if (!UNSPECIFIED(type)) return 'text';
  return SNIFFED.find(([pattern]) => pattern.test(text.slice(0, 200)))?.[1] ?? 'text';
}

export interface Decoded {
  readonly text: string;
  readonly encoding: string;
}

const BOMS: readonly (readonly [readonly number[], string])[] = [
  [[0xef, 0xbb, 0xbf], 'utf-8'],
  [[0xff, 0xfe], 'utf-16le'],
  [[0xfe, 0xff], 'utf-16be'],
];

/** The encoding of a body: a byte order mark, then the charset of the Content-Type, then UTF-8. */
export function detectEncoding(bytes: Uint8Array, contentType: string | undefined): string {
  const bom = BOMS.find(([marks]) => marks.every((mark, index) => bytes[index] === mark));
  if (bom !== undefined) return bom[1];
  const charset = /charset\s*=\s*"?([^";\s]+)/i.exec(contentType ?? '')?.[1];
  return charset?.toLowerCase() ?? 'utf-8';
}

/** Decodes a body; `override` is the encoding the user chose. An unknown label falls back to UTF-8. */
export function decodeBody(bytes: Uint8Array, contentType: string | undefined, override?: string): Decoded {
  const encoding = override ?? detectEncoding(bytes, contentType);
  try {
    return { text: new TextDecoder(encoding).decode(bytes), encoding };
  } catch {
    return { text: new TextDecoder('utf-8').decode(bytes), encoding: 'utf-8' };
  }
}

export function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return btoa(binary);
}

export type PreviewKind = 'html' | 'image' | 'pdf' | 'media' | 'text' | 'binary';

/** How the Preview view shows a body, from its media type. */
export function previewKind(contentType: string | undefined): PreviewKind {
  const type = mediaType(contentType);
  if (type.includes('html')) return 'html';
  if (type.startsWith('image/')) return 'image';
  if (type === 'application/pdf') return 'pdf';
  if (type.startsWith('audio/') || type.startsWith('video/')) return 'media';
  if (type === 'application/octet-stream' || type.startsWith('application/zip')) return 'binary';
  return 'text';
}
