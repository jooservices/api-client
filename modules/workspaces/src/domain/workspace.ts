export type TemplateId = 'blank' | 'api-testing' | 'api-design' | 'mock-first';

export interface Workspace {
  readonly id: string;
  readonly profileId: string;
  readonly name: string;
  readonly description: string;
  readonly template: TemplateId;
  readonly favourite: boolean;
  readonly tags: readonly string[];
  readonly defaultEnvironment: string | undefined;
  readonly themeColor: string | undefined;
  readonly createdAt: string;
  readonly lastOpenedAt: string;
}

export interface WorkspaceDocument {
  readonly id: string;
  readonly workspaceId: string;
  readonly title: string;
  readonly body: string;
  readonly pinned: boolean;
  readonly createdAt: string;
}

export type ElementKind = 'collection' | 'request' | 'environment' | 'folder';

/** A thing that lives in a workspace; later stories give each kind its own content. */
export interface WorkspaceElement {
  readonly id: string;
  readonly workspaceId: string;
  readonly kind: ElementKind;
  readonly name: string;
  readonly createdAt: string;
}

export interface Activity {
  readonly text: string;
  readonly at: string;
}
