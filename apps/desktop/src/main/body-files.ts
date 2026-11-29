import { randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/** A function that writes a stored response body to a new file in `directory` and returns the path. */
export function bodyFileWriter(directory: string): (bytes: Uint8Array) => Promise<string> {
  return async (bytes) => {
    await mkdir(directory, { recursive: true });
    const file = join(directory, `history-${randomBytes(8).toString('hex')}`);
    await writeFile(file, bytes);
    return file;
  };
}
