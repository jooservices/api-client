import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Database = require('better-sqlite3') as new (
  path: string,
  options: { readonly: boolean },
) => {
  prepare(sql: string): { all(): unknown[]; run(...values: unknown[]): unknown };
  close(): void;
};

/** Reads rows from the application database while the app may still be running. */
export function rows(databasePath: string, sql: string): unknown[] {
  const database = new Database(databasePath, { readonly: true });
  try {
    return database.prepare(sql).all();
  } finally {
    database.close();
  }
}

/** Changes rows of the application database while the app may still be running (to age data in a test). */
export function change(databasePath: string, sql: string, ...values: unknown[]): void {
  const database = new Database(databasePath, { readonly: false });
  try {
    database.prepare(sql).run(...values);
  } finally {
    database.close();
  }
}
