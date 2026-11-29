import type { Connection } from '@api-client/storage';
import type { ScopeRef, ScopeVariableStore, Variable } from '@api-client/variables';

interface Key {
  readonly workspaceId: string;
  readonly scope: ScopeRef['kind'];
  readonly ownerId: string;
}

export class UnknownScopeError extends Error {
  public constructor() {
    super('The collection of the scope does not exist.');
    this.name = 'UnknownScopeError';
  }
}

/**
 * The variables of the global and the collection scopes, one row per scope. The globals belong to a workspace (owner id
 * empty); a collection's variables belong to the workspace of the collection and are found by its id, so they stay
 * with the collection when it goes to the trash and comes back. After a guest session is saved into a workspace that
 * already exists a scope can hold several rows; reading merges them and writing leaves one.
 */
export class SqliteScopeVariables implements ScopeVariableStore {
  public constructor(
    private readonly connection: Connection,
    private readonly newId: () => string,
  ) {}

  public list(scope: ScopeRef): Variable[] {
    const key = this.keyOf(scope);
    if (key === undefined) return [];
    const rows = this.connection
      .prepare(
        'SELECT variables FROM scope_variable WHERE workspace_id = ? AND scope = ? AND owner_id = ? ORDER BY rowid',
      )
      .all(key.workspaceId, key.scope, key.ownerId) as { variables: string }[];
    const seen = new Set<string>();
    return rows
      .flatMap((row) => JSON.parse(row.variables) as Variable[])
      .filter((variable) => !seen.has(variable.name) && seen.add(variable.name));
  }

  public save(scope: ScopeRef, variables: readonly Variable[]): void {
    const key = this.keyOf(scope);
    if (key === undefined) throw new UnknownScopeError();
    this.connection.transaction(() => {
      this.connection
        .prepare('DELETE FROM scope_variable WHERE workspace_id = ? AND scope = ? AND owner_id = ?')
        .run(key.workspaceId, key.scope, key.ownerId);
      if (variables.length === 0) return;
      this.connection
        .prepare('INSERT INTO scope_variable (id, workspace_id, scope, owner_id, variables) VALUES (?, ?, ?, ?, ?)')
        .run(this.newId(), key.workspaceId, key.scope, key.ownerId, JSON.stringify(variables));
    })();
  }

  /** Where the scope is stored; a collection that does not exist has no place. */
  private keyOf(scope: ScopeRef): Key | undefined {
    if (scope.kind === 'global') return { workspaceId: scope.workspaceId, scope: 'global', ownerId: '' };
    const row = this.connection
      .prepare("SELECT workspace_id AS workspaceId FROM collection_node WHERE id = ? AND kind = 'collection'")
      .get(scope.collectionId) as { workspaceId: string } | undefined;
    return row === undefined
      ? undefined
      : { workspaceId: row.workspaceId, scope: 'collection', ownerId: scope.collectionId };
  }
}
