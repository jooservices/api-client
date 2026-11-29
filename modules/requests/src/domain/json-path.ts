export type PathSegment = string | number;

const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

const quote = (key: string): string => `'${key.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`;

/**
 * The JSONPath of a node: keys that are plain identifiers use dot notation, every other key (spaces, dots, quotes,
 * digits first, empty) uses a quoted bracket, and array indices use `[n]`.
 */
export function jsonPathOf(segments: readonly PathSegment[]): string {
  return segments.reduce<string>((path, segment) => {
    if (typeof segment === 'number') return `${path}[${String(segment)}]`;
    return IDENTIFIER.test(segment) ? `${path}.${segment}` : `${path}[${quote(segment)}]`;
  }, '$');
}
