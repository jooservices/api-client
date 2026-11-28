import type { Connection } from './connection.js';

export interface ChangeNotice {
  readonly id: number;
  readonly entity: string;
  readonly entityId: string;
  readonly action: string;
}

/** Records a change inside the caller's transaction so every process can learn about it. */
export function recordChange(connection: Connection, change: Omit<ChangeNotice, 'id'>, now: Date = new Date()): void {
  connection
    .prepare('INSERT INTO change_notice (entity, entity_id, action, created_at) VALUES (?, ?, ?, ?)')
    .run(change.entity, change.entityId, change.action, now.toISOString());
}

/** Changes after the given notice id, oldest first and bounded. */
export function changesSince(connection: Connection, afterId: number, limit = 500): ChangeNotice[] {
  return connection
    .prepare('SELECT id, entity, entity_id AS entityId, action FROM change_notice WHERE id > ? ORDER BY id LIMIT ?')
    .all(afterId, limit) as ChangeNotice[];
}

/** SQLite's data version changes when another connection commits; cheap to poll. */
export function dataVersion(connection: Connection): number {
  return connection.pragma('data_version', { simple: true }) as number;
}
