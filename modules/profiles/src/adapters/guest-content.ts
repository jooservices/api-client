import type { Connection } from '@api-client/storage';
import type { Conflict, ConflictKind, ContentSummary, MoveTarget, WorkspaceChoice } from '../application/index.js';

interface Count {
  n: number;
}

const count = (connection: Connection, sql: string, guestId: string): number =>
  (connection.prepare(sql).get(guestId) as Count).n;

/** Counts per kind of element in the guest session. */
export function summarize(connection: Connection, guestId: string): ContentSummary {
  const nodes = (kind: string): number =>
    count(
      connection,
      `SELECT count(*) AS n FROM collection_node c JOIN workspace w ON w.id = c.workspace_id
       WHERE w.profile_id = ? AND c.kind = '${kind}'`,
      guestId,
    );
  const children = (table: string): number =>
    count(
      connection,
      `SELECT count(*) AS n FROM ${table} t JOIN workspace w ON w.id = t.workspace_id WHERE w.profile_id = ?`,
      guestId,
    );
  return {
    workspaces: count(connection, 'SELECT count(*) AS n FROM workspace WHERE profile_id = ?', guestId),
    collections: nodes('collection'),
    folders: nodes('folder'),
    requests: nodes('request'),
    documents: children('workspace_document'),
    elements: children('workspace_element'),
    headerPresets: count(connection, 'SELECT count(*) AS n FROM header_preset WHERE profile_id = ?', guestId),
  };
}

export function workspacesOf(connection: Connection, profileId: string): WorkspaceChoice[] {
  return connection
    .prepare('SELECT id, name FROM workspace WHERE profile_id = ? ORDER BY created_at, id')
    .all(profileId) as WorkspaceChoice[];
}

interface Row {
  id: string;
  name: string;
}

interface NodeRow extends Row {
  kind: ConflictKind;
}

const conflict = (table: string, row: Row, kind: ConflictKind): Conflict => ({
  id: `${table}:${row.id}`,
  kind,
  name: row.name,
});

/** The tables in which `conflicts` finds clashes. */
export type ClashTable = 'workspace' | 'header_preset' | 'collection_node' | 'workspace_element' | 'workspace_document';

/** The table and row id of a conflict id as `conflicts` builds it. */
export function splitConflictId(id: string): { readonly table: ClashTable; readonly rowId: string } {
  const at = id.indexOf(':');
  return { table: id.slice(0, at) as ClashTable, rowId: id.slice(at + 1) };
}

function workspaceConflicts(connection: Connection, guestId: string, profileId: string): Conflict[] {
  return (
    connection
      .prepare(
        `SELECT g.id, g.name FROM workspace g
         WHERE g.profile_id = ? AND EXISTS (SELECT 1 FROM workspace t WHERE t.profile_id = ? AND t.name = g.name COLLATE NOCASE)
         ORDER BY g.created_at, g.id`,
      )
      .all(guestId, profileId) as Row[]
  ).map((row) => conflict('workspace', row, 'workspace'));
}

function presetConflicts(connection: Connection, guestId: string, profileId: string): Conflict[] {
  return (
    connection
      .prepare(
        `SELECT g.id, g.name FROM header_preset g
         WHERE g.profile_id = ? AND EXISTS (SELECT 1 FROM header_preset t WHERE t.profile_id = ? AND lower(t.name) = lower(g.name))
         ORDER BY g.created_at, g.id`,
      )
      .all(guestId, profileId) as Row[]
  ).map((row) => conflict('header_preset', row, 'header preset'));
}

function mergeConflicts(connection: Connection, guestId: string, workspaceId: string): Conflict[] {
  const nodes = connection
    .prepare(
      `SELECT g.id, g.name, g.kind FROM collection_node g JOIN workspace w ON w.id = g.workspace_id
       WHERE w.profile_id = ? AND g.parent_id IS NULL AND EXISTS (
         SELECT 1 FROM collection_node t WHERE t.workspace_id = ? AND t.parent_id IS NULL AND t.kind = g.kind
         AND t.name = g.name COLLATE NOCASE)
       ORDER BY g.created_at, g.id`,
    )
    .all(guestId, workspaceId) as NodeRow[];
  const elements = connection
    .prepare(
      `SELECT g.id, g.name FROM workspace_element g JOIN workspace w ON w.id = g.workspace_id
       WHERE w.profile_id = ? AND EXISTS (
         SELECT 1 FROM workspace_element t WHERE t.workspace_id = ? AND t.kind = g.kind AND t.name = g.name COLLATE NOCASE)
       ORDER BY g.created_at, g.id`,
    )
    .all(guestId, workspaceId) as Row[];
  const documents = connection
    .prepare(
      `SELECT g.id, g.title AS name FROM workspace_document g JOIN workspace w ON w.id = g.workspace_id
       WHERE w.profile_id = ? AND EXISTS (
         SELECT 1 FROM workspace_document t WHERE t.workspace_id = ? AND t.title = g.title COLLATE NOCASE)
       ORDER BY g.created_at, g.id`,
    )
    .all(guestId, workspaceId) as Row[];
  return [
    ...nodes.map((row) => conflict('collection_node', row, row.kind)),
    ...elements.map((row) => conflict('workspace_element', row, 'element')),
    ...documents.map((row) => conflict('workspace_document', row, 'document')),
  ];
}

/** What would clash with the profile when the session is saved into the target. */
export function conflicts(connection: Connection, guestId: string, profileId: string, target: MoveTarget): Conflict[] {
  const presets = presetConflicts(connection, guestId, profileId);
  if (target.kind === 'own') return [...workspaceConflicts(connection, guestId, profileId), ...presets];
  const content = target.kind === 'existing' ? mergeConflicts(connection, guestId, target.workspaceId) : [];
  return [...content, ...presets];
}
