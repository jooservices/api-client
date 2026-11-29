/** A collection or request as the Home page lists it, newest change first. */
export interface RecentElement {
  readonly id: string;
  readonly name: string;
  readonly kind: 'collection' | 'request';
  readonly method: string | undefined;
  readonly workspaceId: string;
  readonly workspaceName: string;
  readonly modifiedAt: string;
}

/** The result of one collection run, supplied by the runner once it exists. */
export interface RunSummary {
  readonly id: string;
  readonly name: string;
  readonly at: string;
  readonly passed: number;
  readonly failed: number;
}

/** Something that needs the user: a failed scheduled run, a mock that stopped, a folder-sync conflict. */
export interface AttentionItem {
  readonly id: string;
  readonly kind: 'scheduled-run' | 'mock' | 'folder-sync';
  readonly text: string;
  /** Where the user goes to deal with it. */
  readonly link: string;
}

export const HOME_ELEMENT_LIMIT = 10;
export const HOME_RUN_LIMIT = 5;
