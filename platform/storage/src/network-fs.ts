const NETWORK_TYPES = new Set(['nfs', 'nfs4', 'cifs', 'smbfs', 'smb3', 'afpfs', 'afs', '9p', 'fuse.sshfs', 'webdav']);

export type Platform = 'darwin' | 'linux' | 'win32';

interface Mount {
  readonly point: string;
  readonly type: string;
}

function parseLinuxMounts(text: string): Mount[] {
  return text.split('\n').flatMap((line) => {
    const [, point, type] = line.split(' ');
    return point !== undefined && type !== undefined ? [{ point, type }] : [];
  });
}

function parseDarwinMounts(text: string): Mount[] {
  return [...text.matchAll(/ on (.+) \((\w+)[,)]/g)].map((m) => ({ point: String(m[1]), type: String(m[2]) }));
}

/**
 * True when the database file lives on a network file system, where SQLite locking is unreliable (NFR-OPS-04).
 * `mountTable` is `/proc/mounts` on Linux and the output of `mount` on macOS; Windows is decided by the path.
 */
export function isOnNetworkFileSystem(path: string, platform: Platform, mountTable: string): boolean {
  if (platform === 'win32') return path.startsWith('\\\\') && !path.startsWith('\\\\?\\');
  const mounts = platform === 'linux' ? parseLinuxMounts(mountTable) : parseDarwinMounts(mountTable);
  const owner = mounts
    .filter((m) => path === m.point || path.startsWith(m.point.endsWith('/') ? m.point : `${m.point}/`))
    .sort((a, b) => b.point.length - a.point.length)[0];
  return owner !== undefined && NETWORK_TYPES.has(owner.type);
}
