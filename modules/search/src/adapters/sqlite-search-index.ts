import type { Connection } from '@api-client/storage';
import type { SearchHit, SearchIndex } from '../application/index.js';
import {
  fieldsFor,
  matchExpression,
  type ElementKind,
  type ParsedQuery,
  type SearchField,
  type SearchOptions,
} from '../domain/index.js';

interface Row {
  node_id: string;
  kind: ElementKind;
  name: string;
  description: string;
  url: string;
  headers: string;
  body: string;
  scripts: string;
  method: string | null;
  parent_id: string | null;
}

interface Parent {
  parent_id: string | null;
  name: string;
}

const SNIPPET = 60;

/** A short text around the first place the text holds one of the words. */
function snippetOf(text: string, words: readonly string[]): string | undefined {
  const lower = text.toLowerCase();
  const at = words.map((word) => lower.indexOf(word)).filter((index) => index >= 0);
  if (at.length === 0) return undefined;
  const start = Math.max(0, Math.min(...at) - SNIPPET / 2);
  return text.slice(start, start + SNIPPET).replaceAll(/\s+/g, ' ');
}

/** The first searched field that holds a word, with its snippet; the name when none shows (stemming differences). */
function matchOf(
  row: Row,
  fields: readonly SearchField[],
  words: readonly string[],
): { field: SearchField; snippet: string } {
  for (const field of fields) {
    const snippet = snippetOf(row[field], words);
    if (snippet !== undefined) return { field, snippet };
  }
  return { field: 'name', snippet: row.name };
}

/** The search over the FTS5 index of the elements of a workspace. */
export class SqliteSearchIndex implements SearchIndex {
  public constructor(private readonly connection: Connection) {}

  public search(workspaceId: string, query: ParsedQuery, options: SearchOptions, limit: number): SearchHit[] {
    const fields = fieldsFor(options);
    const kinds = query.kinds.length === 0 ? ['collection', 'folder', 'request'] : query.kinds;
    const rows = this.connection
      .prepare(
        `SELECT d.node_id, d.kind, d.name, d.description, d.url, d.headers, d.body, d.scripts, n.method, n.parent_id
         FROM search_fts AS f
         JOIN search_doc AS d ON d.id = f.rowid
         JOIN collection_node AS n ON n.id = d.node_id
         WHERE search_fts MATCH ? AND d.workspace_id = ? AND d.kind IN (${kinds.map(() => '?').join(', ')})
         ORDER BY bm25(search_fts, 10.0, 3.0, 5.0, 2.0, 1.0, 1.0), d.name
         LIMIT ?`,
      )
      .all(matchExpression(query.terms, fields), workspaceId, ...kinds, limit) as Row[];
    const words = query.terms.map((term) => term.text.toLowerCase());
    return rows.map((row) => ({
      id: row.node_id,
      kind: row.kind,
      name: row.name,
      path: this.pathOf(row.parent_id),
      method: row.method ?? undefined,
      ...matchOf(row, fields, words),
    }));
  }

  /** Names of the elements above, outermost first; every parent exists because the tree is a foreign key. */
  private pathOf(parentId: string | null): string[] {
    const lookup = this.connection.prepare('SELECT parent_id, name FROM collection_node WHERE id = ?');
    const names: string[] = [];
    for (let id = parentId; id !== null;) {
      const parent = lookup.get(id) as Parent;
      names.unshift(parent.name);
      id = parent.parent_id;
    }
    return names;
  }
}
