// Composition root of `make codegen`: migrates a scratch database and writes the Kysely schema types.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generateSchemaTypes, migrate, openConnection, platformMigrations } from '../platform/storage/src/index.js';

const OUTPUT = 'platform/storage/src/generated/schema.ts';
const folder = mkdtempSync(join(tmpdir(), 'apic-codegen-'));
try {
  const path = join(folder, 'schema.db');
  await migrate(path, platformMigrations);
  const connection = openConnection(path, { readonly: true });
  const generated = generateSchemaTypes(connection);
  connection.close();
  if (process.argv.includes('--check')) {
    if (readFileSync(OUTPUT, 'utf8') !== generated) {
      console.error(`${OUTPUT} is stale; run make codegen`);
      process.exitCode = 1;
    }
  } else {
    writeFileSync(OUTPUT, generated);
  }
} finally {
  rmSync(folder, { recursive: true, force: true });
}
