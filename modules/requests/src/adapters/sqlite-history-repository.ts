import type { Connection } from '@api-client/storage';
import type { HistoryRepository, HistoryScope } from '../application/index.js';
import type {
  HistoryEntry,
  HistoryFilter,
  HistoryOutcome,
  HistorySettings,
  SentRequest,
  HistoryResponse,
} from '../domain/index.js';

interface Row {
  id: string;
  workspace_id: string;
  sent_at: string;
  protocol: string;
  outcome: HistoryOutcome;
  error_message: string | null;
  request_json: string;
  response_json: string | null;
  has_body: number;
}

const COLUMNS =
  'id, workspace_id, sent_at, protocol, outcome, error_message, request_json, response_json, (body IS NOT NULL) AS has_body';

const toEntry = (row: Row): HistoryEntry => ({
  id: row.id,
  workspaceId: row.workspace_id,
  sentAt: row.sent_at,
  protocol: row.protocol,
  request: JSON.parse(row.request_json) as SentRequest,
  outcome: row.outcome,
  response: row.response_json === null ? undefined : (JSON.parse(row.response_json) as HistoryResponse),
  errorMessage: row.error_message ?? undefined,
  bodyStored: row.has_body === 1,
});

const STATUS_RANGES = {
  '1xx': [100, 199],
  '2xx': [200, 299],
  '3xx': [300, 399],
  '4xx': [400, 499],
  '5xx': [500, 599],
} as const;

/** The WHERE conditions and parameters that a filter adds to the scope of a query. */
function conditions(filter: HistoryFilter): { clauses: string[]; params: (string | number)[] } {
  const clauses: string[] = [];
  const params: (string | number)[] = [];
  const add = (clause: string, ...values: (string | number)[]): void => {
    clauses.push(clause);
    params.push(...values);
  };
  if (filter.text !== undefined && filter.text !== '') add('instr(lower(url), lower(?)) > 0', filter.text);
  if (filter.method !== undefined) add('method = ?', filter.method);
  if (filter.protocol !== undefined) add('protocol = ?', filter.protocol);
  if (filter.from !== undefined) add('sent_at >= ?', filter.from);
  if (filter.to !== undefined) add('sent_at <= ?', filter.to);
  if (filter.statusClass === 'error') clauses.push('status_code IS NULL');
  else if (filter.statusClass !== undefined) {
    const range = STATUS_RANGES[filter.statusClass];
    add('status_code BETWEEN ? AND ?', range[0], range[1]);
  }
  return { clauses, params };
}

/** History in SQLite; every query is scoped to a profile, and lists to a workspace of it. */
export class SqliteHistoryRepository implements HistoryRepository {
  public constructor(private readonly connection: Connection) {}

  public add(profileId: string, entry: HistoryEntry, body: Uint8Array | undefined): void {
    this.connection
      .prepare(
        `INSERT INTO history_entry (id, profile_id, workspace_id, sent_at, protocol, method, url, outcome, status_code,
           total_ms, error_message, request_json, response_json, body)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        entry.id,
        profileId,
        entry.workspaceId,
        entry.sentAt,
        entry.protocol,
        entry.request.method,
        entry.request.url,
        entry.outcome,
        entry.response?.statusCode ?? null,
        entry.response?.totalMs ?? null,
        entry.errorMessage ?? null,
        JSON.stringify(entry.request),
        entry.response === undefined ? null : JSON.stringify(entry.response),
        body === undefined ? null : Buffer.from(body),
      );
  }

  public list(scope: HistoryScope, filter: HistoryFilter, limit: number, offset: number): HistoryEntry[] {
    const { clauses, params } = conditions(filter);
    const where = ['profile_id = ?', 'workspace_id = ?', ...clauses].join(' AND ');
    return (
      this.connection
        .prepare(`SELECT ${COLUMNS} FROM history_entry WHERE ${where} ORDER BY sent_at DESC, id DESC LIMIT ? OFFSET ?`)
        .all(scope.profileId, scope.workspaceId, ...params, limit, offset) as Row[]
    ).map(toEntry);
  }

  public get(profileId: string, id: string): HistoryEntry | undefined {
    const row = this.connection
      .prepare(`SELECT ${COLUMNS} FROM history_entry WHERE profile_id = ? AND id = ?`)
      .get(profileId, id) as Row | undefined;
    return row === undefined ? undefined : toEntry(row);
  }

  public body(profileId: string, id: string): Uint8Array | undefined {
    const row = this.connection
      .prepare('SELECT body FROM history_entry WHERE profile_id = ? AND id = ?')
      .get(profileId, id) as { body: Buffer | null } | undefined;
    return row?.body ?? undefined;
  }

  public remove(profileId: string, ids: readonly string[]): number {
    const statement = this.connection.prepare('DELETE FROM history_entry WHERE profile_id = ? AND id = ?');
    return this.connection.transaction(() =>
      ids.reduce((count, id) => count + statement.run(profileId, id).changes, 0),
    )();
  }

  public clear(scope: HistoryScope): number {
    return this.connection
      .prepare('DELETE FROM history_entry WHERE profile_id = ? AND workspace_id = ?')
      .run(scope.profileId, scope.workspaceId).changes;
  }

  public ages(profileId: string): { id: string; sentAt: string }[] {
    return this.connection
      .prepare('SELECT id, sent_at AS sentAt FROM history_entry WHERE profile_id = ?')
      .all(profileId) as { id: string; sentAt: string }[];
  }

  public settings(profileId: string): HistorySettings | undefined {
    const row = this.connection
      .prepare('SELECT save_responses, max_entries, max_age_days FROM history_setting WHERE profile_id = ?')
      .get(profileId) as { save_responses: number; max_entries: number; max_age_days: number } | undefined;
    return row === undefined
      ? undefined
      : { saveResponses: row.save_responses === 1, maxEntries: row.max_entries, maxAgeDays: row.max_age_days };
  }

  public saveSettings(profileId: string, settings: HistorySettings): void {
    this.connection
      .prepare(
        `INSERT INTO history_setting (profile_id, save_responses, max_entries, max_age_days) VALUES (?, ?, ?, ?)
         ON CONFLICT (profile_id) DO UPDATE SET save_responses = excluded.save_responses,
           max_entries = excluded.max_entries, max_age_days = excluded.max_age_days`,
      )
      .run(profileId, settings.saveResponses ? 1 : 0, settings.maxEntries, settings.maxAgeDays);
  }
}
