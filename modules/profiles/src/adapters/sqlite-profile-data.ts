import { unitOfWork, type Connection } from '@api-client/storage';
import type { ProfileData, ProfileDataStore } from '../application/index.js';

type Row = Record<string, unknown>;

interface Link {
  readonly child: string;
  readonly parent: string;
  readonly from: string;
  readonly to: string;
}

/** Tables that are never exported: sessions belong to a running installation, not to the profile. */
const LEFT_OUT = new Set(['profile_session']);

const BYTES = '$base64';

/** A value of a row as JSON: bytes become `{ "$base64": ... }`. */
const encodeValue = (value: unknown): unknown =>
  Buffer.isBuffer(value) ? { [BYTES]: value.toString('base64') } : value;

const decodeValue = (value: unknown): unknown => {
  const bytes = (value as Record<string, unknown> | null)?.[BYTES];
  return typeof bytes === 'string' ? Buffer.from(bytes, 'base64') : value;
};

const quote = (name: string): string => `"${name}"`;

/**
 * Reads and writes everything that belongs to one profile by following the foreign keys of the schema from the
 * `profile` table: a table that a module adds later, and that points at the profile or at its content, is included
 * without a change here.
 */
export class SqliteProfileData implements ProfileDataStore {
  public constructor(private readonly connection: Connection) {}

  public read(profileId: string): ProfileData {
    const links = this.links();
    const found = new Map<string, Map<string, Row>>();
    const add = (table: string, rows: Row[]): boolean => {
      const known = found.get(table) ?? new Map<string, Row>();
      found.set(table, known);
      const before = known.size;
      for (const row of rows) known.set(JSON.stringify(row), row);
      return known.size > before;
    };
    add('profile', this.connection.prepare('SELECT * FROM profile WHERE id = ?').all(profileId) as Row[]);
    for (let changed = true; changed;) {
      changed = false;
      for (const link of links) {
        const parents = [...(found.get(link.parent)?.values() ?? [])].map((row) => row[link.to]);
        if (parents.length === 0) continue;
        const rows = this.connection
          .prepare(`SELECT * FROM ${quote(link.child)} WHERE ${quote(link.from)} IN (SELECT value FROM json_each(?))`)
          .all(JSON.stringify(parents)) as Row[];
        changed = add(link.child, rows) || changed;
      }
    }
    const tables: Record<string, Row[]> = {};
    for (const [table, rows] of found) {
      const kept = [...rows.values()].filter((row) => table !== 'profile_key' || row['kind'] !== 'device');
      tables[table] = kept.map((row) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, encodeValue(v)])));
    }
    return { tables };
  }

  public restore(data: ProfileData): void {
    const schema = this.columns();
    const order = this.insertionOrder(Object.keys(data.tables));
    unitOfWork(this.connection, () => {
      this.connection.pragma('defer_foreign_keys = ON');
      for (const table of order) {
        const known = schema.get(table);
        if (known === undefined) throw new Error(`The archive has a table this version does not know: ${table}.`);
        for (const row of data.tables[table] as readonly Row[]) this.insert(table, known, row);
      }
    });
  }

  private insert(table: string, known: ReadonlySet<string>, row: Readonly<Record<string, unknown>>): void {
    const names = Object.keys(row);
    const unknown = names.find((name) => !known.has(name));
    if (unknown !== undefined)
      throw new Error(`The archive has a column this version does not know: ${table}.${unknown}.`);
    this.connection
      .prepare(
        `INSERT INTO ${quote(table)} (${names.map(quote).join(', ')}) VALUES (${names.map(() => '?').join(', ')})`,
      )
      .run(...names.map((name) => decodeValue(row[name])));
  }

  /** Every table with its columns; names from an archive are checked against this before they reach SQL. */
  private columns(): Map<string, Set<string>> {
    const tables = this.tableNames();
    return new Map(
      tables.map((table) => [
        table,
        new Set(
          (this.connection.prepare(`SELECT name FROM pragma_table_info(?)`).all(table) as { name: string }[]).map(
            (column) => column.name,
          ),
        ),
      ]),
    );
  }

  private tableNames(): string[] {
    return (
      this.connection
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
        .all() as { name: string }[]
    )
      .map((row) => row.name)
      .filter((name) => !LEFT_OUT.has(name));
  }

  private links(): Link[] {
    return this.tableNames().flatMap((child) =>
      (
        this.connection
          .prepare('SELECT "table" AS parent, "from", "to" FROM pragma_foreign_key_list(?) WHERE "to" IS NOT NULL')
          .all(child) as Omit<Link, 'child'>[]
      )
        .filter((link) => !LEFT_OUT.has(link.parent))
        .map((link) => ({ ...link, child })),
    );
  }

  /** The tables a parent first: a table comes after every other table it points at. */
  private insertionOrder(tables: readonly string[]): string[] {
    const links = this.links();
    const wanted = new Set(tables);
    const ordered: string[] = [];
    const visit = (table: string, path: ReadonlySet<string>): void => {
      if (ordered.includes(table) || path.has(table)) return;
      for (const link of links) {
        if (link.child === table && link.parent !== table && wanted.has(link.parent))
          visit(link.parent, new Set([...path, table]));
      }
      ordered.push(table);
    };
    for (const table of tables) visit(table, new Set());
    return ordered;
  }
}
