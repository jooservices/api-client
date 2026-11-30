import type { Connection } from '@api-client/storage';
import type { Environment, EnvironmentColor, EnvironmentStore, Pin, Variable } from '@api-client/variables';

interface Row {
  id: string;
  workspace_id: string;
  name: string;
  color: string;
  protected: number;
  variables: string;
}

const COLUMNS = 'id, workspace_id, name, color, protected, variables';

const toEnvironment = (row: Row): Environment => ({
  id: row.id,
  workspaceId: row.workspace_id,
  name: row.name,
  color: row.color as EnvironmentColor,
  protected: row.protected === 1,
  variables: JSON.parse(row.variables) as Variable[],
});

/**
 * The environments of the workspaces and their pins to collections. A workspace made from a template lists its
 * environments as plain elements; the first time its environments are read each one that has no real environment of the
 * same name gets one (same id, no variables). The elements stay, because the overview still moves and copies them.
 */
export class SqliteEnvironments implements EnvironmentStore {
  public constructor(private readonly connection: Connection) {}

  public list(workspaceId: string): Environment[] {
    this.adoptTemplateElements(workspaceId);
    return (
      this.connection
        .prepare(`SELECT ${COLUMNS} FROM environment WHERE workspace_id = ? ORDER BY position, rowid`)
        .all(workspaceId) as Row[]
    ).map(toEnvironment);
  }

  public get(id: string): Environment | undefined {
    const row = this.connection.prepare(`SELECT ${COLUMNS} FROM environment WHERE id = ?`).get(id) as Row | undefined;
    return row === undefined ? undefined : toEnvironment(row);
  }

  public save(environment: Environment): void {
    const variables = JSON.stringify(environment.variables);
    const updated = this.connection
      .prepare('UPDATE environment SET name = ?, color = ?, protected = ?, variables = ? WHERE id = ?')
      .run(environment.name, environment.color, environment.protected ? 1 : 0, variables, environment.id);
    if (updated.changes > 0) return;
    this.connection
      .prepare(
        `INSERT INTO environment (${COLUMNS}, position)
         VALUES (?, ?, ?, ?, ?, ?, (SELECT coalesce(max(position), 0) + 1 FROM environment WHERE workspace_id = ?))`,
      )
      .run(
        environment.id,
        environment.workspaceId,
        environment.name,
        environment.color,
        environment.protected ? 1 : 0,
        variables,
        environment.workspaceId,
      );
  }

  public remove(id: string): void {
    this.connection.prepare('DELETE FROM environment WHERE id = ?').run(id);
  }

  public pinOf(collectionId: string): Pin | undefined {
    const row = this.connection
      .prepare(
        'SELECT environment_id AS environmentId, is_default AS isDefault FROM environment_pin WHERE collection_id = ?',
      )
      .get(collectionId) as { environmentId: string; isDefault: number } | undefined;
    return row === undefined ? undefined : { environmentId: row.environmentId, isDefault: row.isDefault === 1 };
  }

  public setPin(collectionId: string, pin: Pin | undefined): void {
    if (pin === undefined) {
      this.connection.prepare('DELETE FROM environment_pin WHERE collection_id = ?').run(collectionId);
      return;
    }
    const workspace = this.connection
      .prepare('SELECT workspace_id AS workspaceId FROM environment WHERE id = ?')
      .get(pin.environmentId) as { workspaceId: string };
    this.connection
      .prepare(
        `INSERT INTO environment_pin (collection_id, workspace_id, environment_id, is_default) VALUES (?, ?, ?, ?)
         ON CONFLICT (collection_id) DO UPDATE SET workspace_id = excluded.workspace_id,
           environment_id = excluded.environment_id, is_default = excluded.is_default`,
      )
      .run(collectionId, workspace.workspaceId, pin.environmentId, pin.isDefault ? 1 : 0);
  }

  private adoptTemplateElements(workspaceId: string): void {
    this.connection
      .prepare(
        `INSERT INTO environment (${COLUMNS}, position)
         SELECT id, workspace_id, name, 'none', 0, '[]', rowid FROM workspace_element
         WHERE workspace_id = ? AND kind = 'environment'
           AND NOT EXISTS (SELECT 1 FROM environment e WHERE e.workspace_id = workspace_element.workspace_id
                           AND lower(e.name) = lower(workspace_element.name))`,
      )
      .run(workspaceId);
  }
}
