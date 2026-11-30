export interface Notice {
  readonly name: string;
  readonly version: string;
  readonly licence: string;
}

/**
 * The third-party components shipped in the application with the licence they come under (BR FR-APP-07-11). The
 * versions are the ones pinned in the manifests; a unit test compares them with the manifests so they cannot drift.
 */
export const NOTICES: readonly Notice[] = [
  { name: 'Electron', version: '45.5.0', licence: 'MIT' },
  { name: 'React and React DOM', version: '19.3.1', licence: 'MIT' },
  { name: 'XState', version: '5.33.4', licence: 'MIT' },
  { name: 'zod', version: '4.6.7', licence: 'MIT' },
  { name: 'Kysely', version: '0.29.9', licence: 'MIT' },
  { name: 'better-sqlite3', version: '13.2.0', licence: 'MIT' },
  { name: 'CodeMirror', version: '6.0.2', licence: 'MIT' },
  { name: 'jsonpath-plus', version: '11.3.0', licence: 'MIT' },
  { name: 'markdown-it', version: '15.0.3', licence: 'MIT' },
];
