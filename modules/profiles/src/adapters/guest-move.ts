import { decryptField, encryptField } from '@api-client/crypto';
import type { Connection } from '@api-client/storage';
import type { IdGenerator, MoveRequest, Resolution } from '../application/index.js';
import { conflicts, splitConflictId, type ClashTable } from './guest-content.js';
import { WORKSPACE_SCOPED_TABLES, type EncryptedColumn } from './scoped-tables.js';

export interface MoveEnvironment {
  readonly connection: Connection;
  readonly ids: IdGenerator;
  readonly now: () => Date;
  readonly encrypted: readonly EncryptedColumn[];
}

/** How a clash is found and resolved for one table; the scope is a profile (workspaces, presets) or a workspace. */
interface ClashSpec {
  readonly column: 'name' | 'title';
  /** Ids of the rows in the scope that clash with the guest row: named parameters row and scope. */
  readonly clashing: string;
  /** A row with the candidate name exists in the scope: named parameters row, scope and candidate. */
  readonly taken: string;
  readonly scope: 'profile' | 'workspace';
}

const SPECS: Readonly<Record<ClashTable, ClashSpec>> = {
  workspace: {
    column: 'name',
    scope: 'profile',
    clashing: `SELECT t.id FROM workspace t JOIN workspace g ON g.id = @row
      WHERE t.profile_id = @scope AND t.name = g.name COLLATE NOCASE`,
    taken: `SELECT 1 AS found FROM workspace t WHERE @row IS NOT NULL AND t.profile_id = @scope AND t.name = @candidate COLLATE NOCASE`,
  },
  header_preset: {
    column: 'name',
    scope: 'profile',
    clashing: `SELECT t.id FROM header_preset t JOIN header_preset g ON g.id = @row
      WHERE t.profile_id = @scope AND lower(t.name) = lower(g.name)`,
    taken: `SELECT 1 AS found FROM header_preset t WHERE @row IS NOT NULL AND t.profile_id = @scope AND lower(t.name) = lower(@candidate)`,
  },
  collection_node: {
    column: 'name',
    scope: 'workspace',
    clashing: `SELECT t.id FROM collection_node t JOIN collection_node g ON g.id = @row
      WHERE t.workspace_id = @scope AND t.parent_id IS NULL AND t.kind = g.kind AND t.name = g.name COLLATE NOCASE`,
    taken: `SELECT 1 AS found FROM collection_node t JOIN collection_node g ON g.id = @row
      WHERE t.workspace_id = @scope AND t.parent_id IS NULL AND t.kind = g.kind AND t.name = @candidate COLLATE NOCASE`,
  },
  workspace_element: {
    column: 'name',
    scope: 'workspace',
    clashing: `SELECT t.id FROM workspace_element t JOIN workspace_element g ON g.id = @row
      WHERE t.workspace_id = @scope AND t.kind = g.kind AND t.name = g.name COLLATE NOCASE`,
    taken: `SELECT 1 AS found FROM workspace_element t JOIN workspace_element g ON g.id = @row
      WHERE t.workspace_id = @scope AND t.kind = g.kind AND t.name = @candidate COLLATE NOCASE`,
  },
  workspace_document: {
    column: 'title',
    scope: 'workspace',
    clashing: `SELECT t.id FROM workspace_document t JOIN workspace_document g ON g.id = @row
      WHERE t.workspace_id = @scope AND t.title = g.title COLLATE NOCASE`,
    taken: `SELECT 1 AS found FROM workspace_document t WHERE @row IS NOT NULL AND t.workspace_id = @scope AND t.title = @candidate COLLATE NOCASE`,
  },
};

interface IdRow {
  id: string;
}

/** The first name of the form "name (guest)", "name (guest 2)", ... that is free in the scope. */
function freeName(connection: Connection, spec: ClashSpec, rowId: string, scopeId: string, name: string): string {
  for (let attempt = 1; ; attempt++) {
    const candidate = attempt === 1 ? `${name} (guest)` : `${name} (guest ${String(attempt)})`;
    if (connection.prepare(spec.taken).get({ row: rowId, scope: scopeId, candidate }) === undefined) return candidate;
  }
}

function resolve(
  env: MoveEnvironment,
  table: ClashTable,
  rowId: string,
  scopeId: string,
  resolution: Resolution,
): void {
  const { connection } = env;
  const spec = SPECS[table];
  if (resolution === 'skip') {
    connection.prepare(`DELETE FROM ${table} WHERE id = ?`).run(rowId);
  } else if (resolution === 'replace') {
    for (const clash of connection.prepare(spec.clashing).all({ row: rowId, scope: scopeId }) as IdRow[]) {
      connection.prepare(`DELETE FROM ${table} WHERE id = ?`).run(clash.id);
    }
  } else {
    const current = connection.prepare(`SELECT ${spec.column} AS value FROM ${table} WHERE id = ?`).get(rowId) as {
      value: string;
    };
    const renamed = freeName(connection, spec, rowId, scopeId, current.value);
    connection.prepare(`UPDATE ${table} SET ${spec.column} = ? WHERE id = ?`).run(renamed, rowId);
  }
}

function resolveConflicts(env: MoveEnvironment, request: MoveRequest, workspaceScope: string): void {
  for (const entry of conflicts(env.connection, request.guestId, request.profileId, request.target)) {
    const { table, rowId } = splitConflictId(entry.id);
    const scope = SPECS[table].scope === 'profile' ? request.profileId : workspaceScope;
    resolve(env, table, rowId, scope, request.resolutions[entry.id] ?? request.fallback);
  }
}

/** Decrypts every encrypted value of the guest session with the guest key and encrypts it with the profile key. */
function reencrypt(env: MoveEnvironment, request: MoveRequest): void {
  const { connection } = env;
  for (const { table, column, guestRowsSql } of env.encrypted) {
    const rows = connection
      .prepare(`SELECT id, ${column} AS value FROM ${table} WHERE id IN (${guestRowsSql})`)
      .all(request.guestId) as { id: string; value: string }[];
    for (const row of rows) {
      const where = { table, column, rowId: row.id };
      const plain = decryptField(request.keys.from, row.value, where);
      connection
        .prepare(`UPDATE ${table} SET ${column} = ? WHERE id = ?`)
        .run(encryptField(request.keys.to, plain, where), row.id);
    }
  }
}

/** A workspace named after the session for the content that has no workspace to go to; the name is made unique. */
function createWorkspace(env: MoveEnvironment, profileId: string, name: string): string {
  const { connection } = env;
  const id = env.ids.next();
  const taken = (candidate: string): boolean =>
    connection
      .prepare('SELECT 1 AS found FROM workspace WHERE profile_id = ? AND name = ? COLLATE NOCASE')
      .get(profileId, candidate) !== undefined;
  let unique = name;
  for (let attempt = 2; taken(unique); attempt++) unique = `${name} (${String(attempt)})`;
  const at = env.now().toISOString();
  connection
    .prepare(
      `INSERT INTO workspace (id, profile_id, name, description, template, favourite, tags, default_environment,
       theme_color, created_at, last_opened_at) VALUES (?, ?, ?, '', 'blank', 0, '[]', NULL, NULL, ?, ?)`,
    )
    .run(id, profileId, unique, at, at);
  return id;
}

/** Moves the nodes, elements, documents and activity of every guest workspace into the receiving workspace. */
function mergeWorkspaces(env: MoveEnvironment, guestId: string, workspaceId: string): void {
  const { connection } = env;
  const guests = connection.prepare('SELECT id FROM workspace WHERE profile_id = ?').all(guestId) as IdRow[];
  for (const guest of guests) {
    const next = (
      connection
        .prepare(
          'SELECT coalesce(max(position) + 1, 0) AS n FROM collection_node WHERE workspace_id = ? AND parent_id IS NULL',
        )
        .get(workspaceId) as { n: number }
    ).n;
    connection
      .prepare(
        'UPDATE collection_node SET position = position + ?, workspace_id = ? WHERE workspace_id = ? AND parent_id IS NULL',
      )
      .run(next, workspaceId, guest.id);
    for (const table of WORKSPACE_SCOPED_TABLES) {
      connection.prepare(`UPDATE ${table} SET workspace_id = ? WHERE workspace_id = ?`).run(workspaceId, guest.id);
    }
    connection.prepare('DELETE FROM workspace WHERE id = ?').run(guest.id);
  }
}

/**
 * Saves a guest session into a profile. Everything happens on the caller's transaction: a clash is resolved as the
 * user chose, the content is re-assigned, encrypted values are re-encrypted and the guest profile is deleted. An error
 * leaves the caller to undo everything.
 */
export function moveGuestSession(env: MoveEnvironment, request: MoveRequest): void {
  const { connection } = env;
  const { target, guestId, profileId } = request;
  reencrypt(env, request);
  if (target.kind === 'own') {
    resolveConflicts(env, request, profileId);
    connection.prepare('UPDATE workspace SET profile_id = ? WHERE profile_id = ?').run(profileId, guestId);
  } else {
    const workspaceId = target.kind === 'existing' ? target.workspaceId : createWorkspace(env, profileId, target.name);
    resolveConflicts(env, request, workspaceId);
    mergeWorkspaces(env, guestId, workspaceId);
  }
  connection.prepare('UPDATE header_preset SET profile_id = ? WHERE profile_id = ?').run(profileId, guestId);
  // Cookies and the allowed domains: what the receiving profile already has wins over the guest's copy.
  connection.prepare('UPDATE OR IGNORE cookie SET profile_id = ? WHERE profile_id = ?').run(profileId, guestId);
  connection
    .prepare('UPDATE OR IGNORE cookie_allowed_domain SET profile_id = ? WHERE profile_id = ?')
    .run(profileId, guestId);
  // Client certificates: the receiving profile keeps its own certificate for a host and port.
  connection
    .prepare('UPDATE OR IGNORE client_certificate SET profile_id = ? WHERE profile_id = ?')
    .run(profileId, guestId);
  // The proxy password: the receiving profile keeps its own.
  connection
    .prepare('UPDATE OR IGNORE proxy_credential SET profile_id = ? WHERE profile_id = ?')
    .run(profileId, guestId);
  connection.prepare('UPDATE OR IGNORE custom_method SET profile_id = ? WHERE profile_id = ?').run(profileId, guestId);
  connection.prepare('UPDATE history_entry SET profile_id = ? WHERE profile_id = ?').run(profileId, guestId);
  connection.prepare('UPDATE embedded_file SET profile_id = ? WHERE profile_id = ?').run(profileId, guestId);
  // The history settings of the receiving profile win over those of the guest session.
  connection
    .prepare('UPDATE OR IGNORE history_setting SET profile_id = ? WHERE profile_id = ?')
    .run(profileId, guestId);
  // The same for the application settings: the guest's choices are kept only for options the profile never changed.
  connection.prepare('UPDATE OR IGNORE app_setting SET profile_id = ? WHERE profile_id = ?').run(profileId, guestId);
  connection.prepare('DELETE FROM profile WHERE id = ? AND is_temporary = 1').run(guestId);
}
