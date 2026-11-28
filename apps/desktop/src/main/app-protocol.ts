import { join, normalize, sep } from 'node:path';

export const APP_SCHEME = 'app';
export const APP_ORIGIN = `${APP_SCHEME}://bundle`;

/** Maps an `app://bundle/...` URL to a file inside the renderer folder; anything that escapes it is refused. */
export function resolveAppFile(root: string, url: string): string | undefined {
  const parsed = new URL(url);
  if (parsed.protocol !== `${APP_SCHEME}:` || parsed.host !== 'bundle') return undefined;
  const relative = decodeURIComponent(parsed.pathname === '/' ? '/index.html' : parsed.pathname);
  const base = normalize(root);
  const file = normalize(join(base, relative));
  return file.startsWith(base + sep) ? file : undefined;
}
