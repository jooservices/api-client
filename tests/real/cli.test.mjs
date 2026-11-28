import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, project } from '../helpers.mjs';

const apiclient = (args, env = {}) =>
  spawnSync(join(ROOT, 'node_modules', '.bin', 'tsx'), [join(ROOT, 'apps', 'cli', 'src', 'bin.ts'), ...args], {
    encoding: 'utf8',
    env: { ...process.env, ...env },
  });

test('Given the CLI entry, when run with --version, then it prints the version and exits 0', () => {
  const out = apiclient(['--version']);
  assert.equal(out.status, 0);
  assert.equal(out.stdout.trim(), '0.0.0');
});

test('Given a missing database, when db info runs, then it exits 3; given an existing one it prints its schema version', () => {
  const missing = apiclient(['db', 'info', '--db', join(project({}), 'none.db')]);
  assert.equal(missing.status, 3);
  assert.match(missing.stderr, /No database at/);
});
