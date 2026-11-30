import type { Migration } from '@api-client/storage';

/** The text of a saved request is `{"version":1,"request":{...}}`; these read the parts that are searched. */
const fields = (content: string): { url: string; headers: string; body: string } => ({
  url: `CASE WHEN json_valid(${content}) THEN COALESCE(json_extract(${content}, '$.request.url'), '') ELSE '' END`,
  headers: `CASE WHEN json_valid(${content}) THEN COALESCE((
    SELECT group_concat(COALESCE(json_extract(h.value, '$.key'), '') || ': ' || COALESCE(json_extract(h.value, '$.value'), ''), char(10))
    FROM json_each(json_extract(${content}, '$.request.headers')) AS h), '') ELSE '' END`,
  body: `CASE WHEN json_valid(${content}) THEN COALESCE(json_extract(${content}, '$.request.body.text'), '') || ' '
    || COALESCE(json_extract(${content}, '$.request.body.query'), '') || ' '
    || COALESCE((
      SELECT group_concat(COALESCE(json_extract(r.value, '$.key'), '') || ' ' || COALESCE(json_extract(r.value, '$.value'), ''), char(10))
      FROM json_each(COALESCE(json_extract(${content}, '$.request.body.rows'), json_extract(${content}, '$.request.body.fields'))) AS r), '')
    ELSE '' END`,
});

const incoming = fields('new.content');

const COLUMNS = 'name, description, url, headers, body, scripts';
const OLD_VALUES = 'old.name, old.description, old.url, old.headers, old.body, old.scripts';
const NEW_VALUES = 'new.name, new.description, new.url, new.headers, new.body, new.scripts';

/**
 * The search index of the elements. `search_doc` holds one row per collection, folder and request, kept up to date by
 * triggers on the element tables, so a create, rename, delete, restore or revert is indexed in the same transaction.
 * It reads `collection_node` and `request_content`, so these migrations run after those of the workspaces module.
 * Module migrations take versions 700 to 799.
 */
export const searchMigrations: readonly Migration[] = [
  {
    version: 700,
    name: 'search_index',
    sql: `CREATE TABLE search_doc (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  node_id TEXT NOT NULL UNIQUE,
  workspace_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  url TEXT NOT NULL DEFAULT '',
  headers TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  scripts TEXT NOT NULL DEFAULT ''
);
CREATE INDEX search_doc_workspace ON search_doc (workspace_id, kind);
CREATE VIRTUAL TABLE search_fts USING fts5(${COLUMNS}, content = 'search_doc', content_rowid = 'id', tokenize = 'unicode61 remove_diacritics 2');
CREATE TRIGGER search_doc_added AFTER INSERT ON search_doc BEGIN
  INSERT INTO search_fts (rowid, ${COLUMNS}) VALUES (new.id, ${NEW_VALUES});
END;
CREATE TRIGGER search_doc_removed AFTER DELETE ON search_doc BEGIN
  INSERT INTO search_fts (search_fts, rowid, ${COLUMNS}) VALUES ('delete', old.id, ${OLD_VALUES});
END;
CREATE TRIGGER search_doc_changed AFTER UPDATE ON search_doc BEGIN
  INSERT INTO search_fts (search_fts, rowid, ${COLUMNS}) VALUES ('delete', old.id, ${OLD_VALUES});
  INSERT INTO search_fts (rowid, ${COLUMNS}) VALUES (new.id, ${NEW_VALUES});
END;
CREATE TRIGGER node_indexed AFTER INSERT ON collection_node BEGIN
  INSERT INTO search_doc (node_id, workspace_id, kind, name, description)
  VALUES (new.id, new.workspace_id, new.kind, new.name, new.description)
  ON CONFLICT (node_id) DO UPDATE SET workspace_id = excluded.workspace_id, kind = excluded.kind,
    name = excluded.name, description = excluded.description;
END;
CREATE TRIGGER node_reindexed AFTER UPDATE ON collection_node BEGIN
  UPDATE search_doc SET workspace_id = new.workspace_id, kind = new.kind, name = new.name, description = new.description
  WHERE node_id = new.id;
END;
CREATE TRIGGER node_unindexed AFTER DELETE ON collection_node BEGIN
  DELETE FROM search_doc WHERE node_id = old.id;
END;
CREATE TRIGGER content_indexed AFTER INSERT ON request_content BEGIN
  UPDATE search_doc SET url = ${incoming.url}, headers = ${incoming.headers}, body = ${incoming.body}
  WHERE node_id = new.node_id;
END;
CREATE TRIGGER content_reindexed AFTER UPDATE ON request_content BEGIN
  UPDATE search_doc SET url = ${incoming.url}, headers = ${incoming.headers}, body = ${incoming.body}
  WHERE node_id = new.node_id;
END;
CREATE TRIGGER content_unindexed AFTER DELETE ON request_content BEGIN
  UPDATE search_doc SET url = '', headers = '', body = '' WHERE node_id = old.node_id;
END;
INSERT INTO search_doc (node_id, workspace_id, kind, name, description, url, headers, body)
SELECT n.id, n.workspace_id, n.kind, n.name, n.description,
  ${fields('c.content').url}, ${fields('c.content').headers}, ${fields('c.content').body}
FROM collection_node AS n LEFT JOIN request_content AS c ON c.node_id = n.id;`,
  },
];
