/** A path split into its root and segments; Windows and POSIX spellings are both understood on every machine. */
interface ParsedPath {
  /** `/` for POSIX, `C:/` for a drive, `//server/share/` for a network share, empty for a relative path. */
  readonly root: string;
  readonly segments: readonly string[];
}

const DRIVE = /^([A-Za-z]):[\\/]*/;
const SHARE = /^[\\/]{2}([^\\/]+)[\\/]+([^\\/]+)[\\/]*/;

function split(rest: string, keepParents: boolean): string[] {
  const segments: string[] = [];
  for (const part of rest.split(/[\\/]+/)) {
    if (part === '' || part === '.') continue;
    if (part !== '..') segments.push(part);
    else if (segments.length > 0 && segments[segments.length - 1] !== '..') segments.pop();
    else if (keepParents) segments.push('..');
  }
  return segments;
}

function parse(path: string): ParsedPath {
  const drive = DRIVE.exec(path);
  if (drive !== null) return { root: `${String(drive[1])}:/`, segments: split(path.slice(drive[0].length), false) };
  const share = SHARE.exec(path);
  if (share !== null) {
    return { root: `//${String(share[1])}/${String(share[2])}/`, segments: split(path.slice(share[0].length), false) };
  }
  if (/^[\\/]/.test(path)) return { root: '/', segments: split(path, false) };
  return { root: '', segments: split(path, true) };
}

/** True for `/dir/file`, `C:\dir\file` and `\\server\share\file`. */
export const isAbsolutePath = (path: string): boolean => parse(path).root !== '';

/** The path with one separator, no `.` and no resolvable `..`; a relative path may keep leading `..`. */
export function normalizePath(path: string): string {
  const { root, segments } = parse(path);
  return root + segments.join('/');
}

const windows = (root: string): boolean => root !== '/' && root !== '';

const same = (left: string, right: string, ignoreCase: boolean): boolean =>
  ignoreCase ? left.toLowerCase() === right.toLowerCase() : left === right;

/** True when the absolute `path` is the directory itself or lies below it (names ignore case on Windows). */
export function isInside(directory: string, path: string): boolean {
  const base = parse(directory);
  const target = parse(path);
  const ignoreCase = windows(base.root);
  if (base.root === '' || !same(base.root, target.root, ignoreCase)) return false;
  return base.segments.every((segment, index) => {
    const other = target.segments[index];
    return other !== undefined && same(segment, other, ignoreCase);
  });
}

/** The path below the directory with `/` separators; undefined when the path is not inside it. */
export function relativeTo(directory: string, path: string): string | undefined {
  if (!isInside(directory, path)) return undefined;
  return parse(path).segments.slice(parse(directory).segments.length).join('/');
}

/** The absolute path of a relative one under a directory; a `..` that leaves the directory shows in the result. */
export const joinPath = (directory: string, relative: string): string => normalizePath(`${directory}/${relative}`);
