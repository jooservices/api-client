import type { Connection } from '@api-client/storage';
import type {
  ActivityLog,
  DocumentRepository,
  ElementRepository,
  ExampleRepository,
  NodeRepository,
  RecentElements,
  RequestContentRepository,
  StoredRequest,
  WorkspaceRepository,
} from '../application/index.js';
import type {
  Activity,
  RecentElement,
  BodyFormat,
  ElementKind,
  Example,
  ExampleHeader,
  Placement,
  TemplateId,
  TreeNode,
  Workspace,
  WorkspaceDocument,
  WorkspaceElement,
} from '../domain/index.js';

interface WorkspaceRow {
  id: string;
  profile_id: string;
  name: string;
  description: string;
  template: string;
  favourite: number;
  tags: string;
  default_environment: string | null;
  theme_color: string | null;
  created_at: string;
  last_opened_at: string;
}

const WORKSPACE_COLUMNS =
  'id, profile_id, name, description, template, favourite, tags, default_environment, theme_color, created_at, last_opened_at';

const toWorkspace = (row: WorkspaceRow): Workspace => ({
  id: row.id,
  profileId: row.profile_id,
  name: row.name,
  description: row.description,
  template: row.template as TemplateId,
  favourite: row.favourite === 1,
  tags: JSON.parse(row.tags) as string[],
  defaultEnvironment: row.default_environment ?? undefined,
  themeColor: row.theme_color ?? undefined,
  createdAt: row.created_at,
  lastOpenedAt: row.last_opened_at,
});

export class SqliteWorkspaceRepository implements WorkspaceRepository {
  public constructor(private readonly connection: Connection) {}

  public list(profileId: string): Workspace[] {
    return (
      this.connection
        .prepare(`SELECT ${WORKSPACE_COLUMNS} FROM workspace WHERE profile_id = ? ORDER BY created_at, id`)
        .all(profileId) as WorkspaceRow[]
    ).map(toWorkspace);
  }

  public find(id: string): Workspace | undefined {
    const row = this.connection.prepare(`SELECT ${WORKSPACE_COLUMNS} FROM workspace WHERE id = ?`).get(id) as
      WorkspaceRow | undefined;
    return row === undefined ? undefined : toWorkspace(row);
  }

  public insert(workspace: Workspace): void {
    this.connection
      .prepare(`INSERT INTO workspace (${WORKSPACE_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(
        workspace.id,
        workspace.profileId,
        workspace.name,
        workspace.description,
        workspace.template,
        workspace.favourite ? 1 : 0,
        JSON.stringify(workspace.tags),
        workspace.defaultEnvironment ?? null,
        workspace.themeColor ?? null,
        workspace.createdAt,
        workspace.lastOpenedAt,
      );
  }

  public update(workspace: Workspace): void {
    this.connection
      .prepare(
        `UPDATE workspace SET name = ?, description = ?, favourite = ?, tags = ?, default_environment = ?,
         theme_color = ?, last_opened_at = ? WHERE id = ?`,
      )
      .run(
        workspace.name,
        workspace.description,
        workspace.favourite ? 1 : 0,
        JSON.stringify(workspace.tags),
        workspace.defaultEnvironment ?? null,
        workspace.themeColor ?? null,
        workspace.lastOpenedAt,
        workspace.id,
      );
  }

  public delete(id: string): void {
    this.connection.prepare('DELETE FROM workspace WHERE id = ?').run(id);
  }

  public nameTaken(profileId: string, name: string, exceptId = ''): boolean {
    return (
      this.connection
        .prepare('SELECT 1 AS found FROM workspace WHERE profile_id = ? AND name = ? COLLATE NOCASE AND id <> ?')
        .get(profileId, name, exceptId) !== undefined
    );
  }
}

interface DocumentRow {
  id: string;
  workspace_id: string;
  title: string;
  body: string;
  pinned: number;
  created_at: string;
}

const toDocument = (row: DocumentRow): WorkspaceDocument => ({
  id: row.id,
  workspaceId: row.workspace_id,
  title: row.title,
  body: row.body,
  pinned: row.pinned === 1,
  createdAt: row.created_at,
});

export class SqliteDocumentRepository implements DocumentRepository {
  public constructor(private readonly connection: Connection) {}

  public list(workspaceId: string): WorkspaceDocument[] {
    return (
      this.connection
        .prepare(
          'SELECT id, workspace_id, title, body, pinned, created_at FROM workspace_document WHERE workspace_id = ? ORDER BY created_at, id',
        )
        .all(workspaceId) as DocumentRow[]
    ).map(toDocument);
  }

  public find(id: string): WorkspaceDocument | undefined {
    const row = this.connection
      .prepare('SELECT id, workspace_id, title, body, pinned, created_at FROM workspace_document WHERE id = ?')
      .get(id) as DocumentRow | undefined;
    return row === undefined ? undefined : toDocument(row);
  }

  public insert(document: WorkspaceDocument): void {
    this.connection
      .prepare(
        'INSERT INTO workspace_document (id, workspace_id, title, body, pinned, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run(
        document.id,
        document.workspaceId,
        document.title,
        document.body,
        document.pinned ? 1 : 0,
        document.createdAt,
      );
  }

  public update(document: WorkspaceDocument): void {
    this.connection
      .prepare('UPDATE workspace_document SET title = ?, body = ?, pinned = ? WHERE id = ?')
      .run(document.title, document.body, document.pinned ? 1 : 0, document.id);
  }

  public unpinAll(workspaceId: string): void {
    this.connection.prepare('UPDATE workspace_document SET pinned = 0 WHERE workspace_id = ?').run(workspaceId);
  }
}

interface ElementRow {
  id: string;
  workspace_id: string;
  kind: string;
  name: string;
  created_at: string;
}

const toElement = (row: ElementRow): WorkspaceElement => ({
  id: row.id,
  workspaceId: row.workspace_id,
  kind: row.kind as ElementKind,
  name: row.name,
  createdAt: row.created_at,
});

export class SqliteElementRepository implements ElementRepository {
  public constructor(private readonly connection: Connection) {}

  public list(workspaceId: string): WorkspaceElement[] {
    return (
      this.connection
        .prepare(
          'SELECT id, workspace_id, kind, name, created_at FROM workspace_element WHERE workspace_id = ? ORDER BY created_at, id',
        )
        .all(workspaceId) as ElementRow[]
    ).map(toElement);
  }

  public findMany(ids: readonly string[]): WorkspaceElement[] {
    const statement = this.connection.prepare(
      'SELECT id, workspace_id, kind, name, created_at FROM workspace_element WHERE id = ?',
    );
    return ids.flatMap((id) => {
      const row = statement.get(id) as ElementRow | undefined;
      return row === undefined ? [] : [toElement(row)];
    });
  }

  public insert(element: WorkspaceElement): void {
    this.connection
      .prepare('INSERT INTO workspace_element (id, workspace_id, kind, name, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(element.id, element.workspaceId, element.kind, element.name, element.createdAt);
  }

  public move(ids: readonly string[], workspaceId: string): void {
    const statement = this.connection.prepare('UPDATE workspace_element SET workspace_id = ? WHERE id = ?');
    for (const id of ids) statement.run(workspaceId, id);
  }

  public counts(workspaceId: string): Partial<Record<ElementKind, number>> {
    const rows = this.connection
      .prepare('SELECT kind, count(*) AS n FROM workspace_element WHERE workspace_id = ? GROUP BY kind')
      .all(workspaceId) as { kind: ElementKind; n: number }[];
    return Object.fromEntries(rows.map((row) => [row.kind, row.n]));
  }
}

export class SqliteActivityLog implements ActivityLog {
  public constructor(private readonly connection: Connection) {}

  public record(workspaceId: string, text: string, at: string): void {
    this.connection
      .prepare('INSERT INTO workspace_activity (workspace_id, text, at) VALUES (?, ?, ?)')
      .run(workspaceId, text, at);
  }

  public recent(workspaceId: string, limit: number): Activity[] {
    return this.connection
      .prepare('SELECT text, at FROM workspace_activity WHERE workspace_id = ? ORDER BY id DESC LIMIT ?')
      .all(workspaceId, limit) as Activity[];
  }
}

interface NodeRow {
  id: string;
  workspace_id: string;
  parent_id: string | null;
  kind: string;
  name: string;
  position: number;
  description: string;
  tags: string;
  status: string;
  method: string | null;
  protocol: string | null;
  created_at: string;
  modified_at: string;
}

const NODE_COLUMNS =
  'id, workspace_id, parent_id, kind, name, position, description, tags, status, method, protocol, created_at, modified_at';

const toNode = (row: NodeRow): TreeNode => ({
  id: row.id,
  workspaceId: row.workspace_id,
  parentId: row.parent_id ?? undefined,
  kind: row.kind as TreeNode['kind'],
  name: row.name,
  position: row.position,
  description: row.description,
  tags: JSON.parse(row.tags) as string[],
  status: row.status,
  method: row.method ?? undefined,
  protocol: row.protocol ?? undefined,
  createdAt: row.created_at,
  modifiedAt: row.modified_at,
});

/** The tree of collections in SQLite; the order of a level is stored explicitly in `position`. */
export class SqliteNodeRepository implements NodeRepository {
  public constructor(private readonly connection: Connection) {}

  public list(workspaceId: string): TreeNode[] {
    return (
      this.connection
        .prepare(`SELECT ${NODE_COLUMNS} FROM collection_node WHERE workspace_id = ? ORDER BY parent_id, position`)
        .all(workspaceId) as NodeRow[]
    ).map(toNode);
  }

  public find(id: string): TreeNode | undefined {
    const row = this.connection.prepare(`SELECT ${NODE_COLUMNS} FROM collection_node WHERE id = ?`).get(id) as
      NodeRow | undefined;
    return row === undefined ? undefined : toNode(row);
  }

  public insert(node: TreeNode): void {
    this.connection
      .prepare(`INSERT INTO collection_node (${NODE_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(
        node.id,
        node.workspaceId,
        node.parentId ?? null,
        node.kind,
        node.name,
        node.position,
        node.description,
        JSON.stringify(node.tags),
        node.status,
        node.method ?? null,
        node.protocol ?? null,
        node.createdAt,
        node.modifiedAt,
      );
  }

  public update(node: TreeNode): void {
    this.connection
      .prepare(
        `UPDATE collection_node SET name = ?, description = ?, tags = ?, status = ?, method = ?, modified_at = ?
         WHERE id = ?`,
      )
      .run(
        node.name,
        node.description,
        JSON.stringify(node.tags),
        node.status,
        node.method ?? null,
        node.modifiedAt,
        node.id,
      );
  }

  public delete(id: string): void {
    this.connection.prepare('DELETE FROM collection_node WHERE id = ?').run(id);
  }

  public upsert(node: TreeNode): void {
    this.connection
      .prepare(
        `INSERT INTO collection_node (${NODE_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET workspace_id = excluded.workspace_id, parent_id = excluded.parent_id,
           kind = excluded.kind, name = excluded.name, position = excluded.position,
           description = excluded.description, tags = excluded.tags, status = excluded.status,
           method = excluded.method, protocol = excluded.protocol, created_at = excluded.created_at,
           modified_at = excluded.modified_at`,
      )
      .run(
        node.id,
        node.workspaceId,
        node.parentId ?? null,
        node.kind,
        node.name,
        node.position,
        node.description,
        JSON.stringify(node.tags),
        node.status,
        node.method ?? null,
        node.protocol ?? null,
        node.createdAt,
        node.modifiedAt,
      );
  }

  public place(placements: readonly Placement[]): void {
    const statement = this.connection.prepare('UPDATE collection_node SET parent_id = ?, position = ? WHERE id = ?');
    this.connection.transaction(() => {
      for (const placement of placements) statement.run(placement.parentId ?? null, placement.position, placement.id);
    })();
  }
}

export class SqliteRequestContentRepository implements RequestContentRepository {
  public constructor(private readonly connection: Connection) {}

  public find(nodeId: string): StoredRequest | undefined {
    const row = this.connection
      .prepare('SELECT content, created_by AS createdBy FROM request_content WHERE node_id = ?')
      .get(nodeId) as StoredRequest | undefined;
    return row;
  }

  public save(nodeId: string, content: string, createdBy: string): void {
    this.connection
      .prepare(
        `INSERT INTO request_content (node_id, content, created_by) VALUES (?, ?, ?)
         ON CONFLICT (node_id) DO UPDATE SET content = excluded.content`,
      )
      .run(nodeId, content, createdBy);
  }
}

interface ExampleRow {
  id: string;
  node_id: string;
  name: string;
  description: string;
  request: string;
  status: number;
  status_text: string;
  headers: string;
  body: string;
  body_format: string;
  created_at: string;
  modified_at: string;
}

const EXAMPLE_COLUMNS =
  'id, node_id, name, description, request, status, status_text, headers, body, body_format, created_at, modified_at';

const toExample = (row: ExampleRow): Example => ({
  id: row.id,
  requestId: row.node_id,
  name: row.name,
  description: row.description,
  request: row.request,
  response: {
    status: row.status,
    statusText: row.status_text,
    headers: JSON.parse(row.headers) as ExampleHeader[],
    body: row.body,
    format: row.body_format as BodyFormat,
  },
  createdAt: row.created_at,
  modifiedAt: row.modified_at,
});

export class SqliteExampleRepository implements ExampleRepository {
  public constructor(private readonly connection: Connection) {}

  public listFor(requestId: string): Example[] {
    return this.listForMany([requestId]);
  }

  public listForMany(requestIds: readonly string[]): Example[] {
    const marks = requestIds.map(() => '?').join(', ');
    const rows = this.connection
      .prepare(`SELECT ${EXAMPLE_COLUMNS} FROM request_example WHERE node_id IN (${marks}) ORDER BY created_at, id`)
      .all(...requestIds) as ExampleRow[];
    return rows.map(toExample);
  }

  public find(id: string): Example | undefined {
    const row = this.connection.prepare(`SELECT ${EXAMPLE_COLUMNS} FROM request_example WHERE id = ?`).get(id) as
      ExampleRow | undefined;
    return row === undefined ? undefined : toExample(row);
  }

  public insert(example: Example): void {
    this.connection
      .prepare(`INSERT INTO request_example (${EXAMPLE_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(
        example.id,
        example.requestId,
        example.name,
        example.description,
        example.request,
        example.response.status,
        example.response.statusText,
        JSON.stringify(example.response.headers),
        example.response.body,
        example.response.format,
        example.createdAt,
        example.modifiedAt,
      );
  }

  public update(example: Example): void {
    this.connection
      .prepare(
        `UPDATE request_example SET name = ?, description = ?, request = ?, status = ?, status_text = ?, headers = ?,
           body = ?, body_format = ?, modified_at = ? WHERE id = ?`,
      )
      .run(
        example.name,
        example.description,
        example.request,
        example.response.status,
        example.response.statusText,
        JSON.stringify(example.response.headers),
        example.response.body,
        example.response.format,
        example.modifiedAt,
        example.id,
      );
  }

  public delete(id: string): void {
    this.connection.prepare('DELETE FROM request_example WHERE id = ?').run(id);
  }
}

interface RecentRow {
  id: string;
  name: string;
  kind: 'collection' | 'request';
  method: string | null;
  workspace_id: string;
  workspace_name: string;
  modified_at: string;
}

/** The elements that changed last, found through the index on the modification time. */
export class SqliteRecentElements implements RecentElements {
  public constructor(private readonly connection: Connection) {}

  public recent(profileId: string, limit: number): RecentElement[] {
    return (
      this.connection
        .prepare(
          `SELECT n.id, n.name, n.kind, n.method, n.workspace_id, w.name AS workspace_name, n.modified_at
           FROM collection_node n INDEXED BY collection_node_recent JOIN workspace w ON w.id = n.workspace_id
           WHERE w.profile_id = ? AND n.kind IN ('collection', 'request')
           ORDER BY n.modified_at DESC, n.id DESC LIMIT ?`,
        )
        .all(profileId, limit) as RecentRow[]
    ).map((row) => ({
      id: row.id,
      name: row.name,
      kind: row.kind,
      method: row.method ?? undefined,
      workspaceId: row.workspace_id,
      workspaceName: row.workspace_name,
      modifiedAt: row.modified_at,
    }));
  }
}
