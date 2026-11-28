import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/** The executable that a packaging run produced in `folder` (`release` or `release-e2e`) for this operating system. */
export function packagedExecutable(folder: 'release' | 'release-e2e'): string {
  const RELEASE = join(import.meta.dirname, '..', folder);
  const unpacked = readdirSync(RELEASE).find((name) => name.endsWith('-unpacked') || name.startsWith('mac'));
  if (unpacked === undefined) throw new Error('Run make package or make package-e2e first.');
  const directory = join(RELEASE, unpacked);
  const candidates = [
    join(directory, 'api-client'),
    join(directory, 'api-client.exe'),
    join(directory, 'API Client.app', 'Contents', 'MacOS', 'API Client'),
  ];
  const found = candidates.find((candidate) => existsSync(candidate));
  if (found === undefined) throw new Error(`No executable in ${directory}`);
  return found;
}
