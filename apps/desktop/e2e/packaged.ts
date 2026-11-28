import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/** The first file of a folder, or undefined when the folder is missing or empty. */
function firstFile(folder: string): string | undefined {
  return existsSync(folder) ? readdirSync(folder).map((name) => join(folder, name))[0] : undefined;
}

/** The executable that a packaging run produced in `folder` (`release` or `release-e2e`) for this operating system. */
export function packagedExecutable(folder: 'release' | 'release-e2e'): string {
  const root = join(import.meta.dirname, '..', folder);
  const unpacked = readdirSync(root).find((name) => name.endsWith('-unpacked') || name.startsWith('mac'));
  if (unpacked === undefined) throw new Error('Run make package or make package-e2e first.');
  const directory = join(root, unpacked);
  const bundle = readdirSync(directory).find((name) => name.endsWith('.app'));
  const found =
    bundle === undefined
      ? [join(directory, 'api-client'), join(directory, 'api-client.exe')].find((candidate) => existsSync(candidate))
      : firstFile(join(directory, bundle, 'Contents', 'MacOS'));
  if (found === undefined) throw new Error(`No executable in ${directory}`);
  return found;
}
