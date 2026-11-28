import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stage, stageManifest } from '../tools/stage-desktop.mjs';
import { project, tool } from './helpers.mjs';

const desktop = {
  version: '1.0.0',
  description: 'd',
  author: 'a',
  main: 'out/main/index.js',
  dependencies: { 'better-sqlite3': '13.2.0', react: '19.3.1' },
};

const tree = () =>
  project({ 'package.json': JSON.stringify(desktop), 'out/main/index.js': 'x', 'out/renderer/index.html': '<p/>' });

test('Given the desktop manifest, when staged, then only the native dependency is kept and the entry point is the built main file', () => {
  assert.deepEqual(stageManifest(desktop), {
    name: 'api-client',
    version: '1.0.0',
    description: 'd',
    author: 'a',
    type: 'module',
    main: 'out/main/index.js',
    dependencies: { 'better-sqlite3': '13.2.0' },
  });
});

test('Given a built desktop folder, when staged twice, then the output is copied and a stale stage is replaced', () => {
  const dir = tree();
  stage(dir);
  stage(dir);
  assert.ok(existsSync(join(dir, 'stage', 'out', 'renderer', 'index.html')));
  assert.equal(
    JSON.parse(readFileSync(join(dir, 'stage', 'package.json'), 'utf8')).dependencies['better-sqlite3'],
    '13.2.0',
  );
});

test('Given the command line, when run with a folder, then it stages it and prints the path', () => {
  const dir = tree();
  const out = tool('stage-desktop.mjs', [dir]);
  assert.equal(out.status, 0);
  assert.match(out.stdout, /staged .*stage/);
});
