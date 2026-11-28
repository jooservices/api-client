export interface Versions {
  readonly app: string;
  readonly electron: string;
  readonly node: string;
  readonly chromium: string;
  readonly sqlite: string;
}

/** The text of Help > About. */
export function aboutText(versions: Versions): string {
  return [
    `API Client ${versions.app}`,
    `Electron ${versions.electron}`,
    `Node.js ${versions.node}`,
    `Chromium ${versions.chromium}`,
    `SQLite ${versions.sqlite}`,
  ].join('\n');
}
