import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checkManifest, checkPins, findManifests, run } from '../tools/check-exact-versions.mjs';

const versions = { node: '24.22.3', pnpm: '12.23.0' };

function project(files) {
  const root = mkdtempSync(join(tmpdir(), 'apic-'));
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(join(root, name, '..'), { recursive: true });
    writeFileSync(join(root, name), content);
  }
  return root;
}

const good = {
  'versions.json': JSON.stringify(versions),
  '.node-version': '24.22.3\n',
  'package.json': JSON.stringify({ packageManager: 'pnpm@12.23.0' }),
};

test('Given exact versions and workspace links, when checked, then there are no problems', () => {
  assert.deepEqual(checkManifest({ dependencies: { a: '1.2.3', b: 'workspace:*' }, devDependencies: { c: '2.0.0-rc.1' } }, 'x'), []);
});

test('Given a caret, a tilde or a tag, when checked, then each is reported with its section and name', () => {
  const problems = checkManifest({ dependencies: { a: '^1.2.3' }, peerDependencies: { b: '~1.0.0', c: 'latest' } }, 'p/package.json');
  assert.equal(problems.length, 3);
  assert.match(problems[0], /p\/package\.json: dependencies\.a is "\^1\.2\.3"/);
});

test('Given a manifest without dependency sections, when checked, then there are no problems', () => {
  assert.deepEqual(checkManifest({ name: 'x' }, 'x'), []);
});

test('Given matching pins, when checked, then there are no problems', () => {
  assert.deepEqual(checkPins(versions, { packageManager: 'pnpm@12.23.0' }, '24.22.3\n'), []);
});

test('Given a wrong package manager and node version, when checked, then both are reported', () => {
  assert.equal(checkPins(versions, { packageManager: 'pnpm@1.0.0' }, '20.0.0').length, 2);
});

test('Given nested manifests and ignored folders, when searched, then only real manifests are found', () => {
  const root = project({ 'package.json': '{}', 'a/package.json': '{}', 'node_modules/x/package.json': '{}', 'a/readme.md': '' });
  assert.equal(findManifests(root).length, 2);
});

test('Given a clean project, when run, then no problem is returned', () => {
  assert.deepEqual(run(project(good)), []);
});

test('Given a project with a range in a nested manifest, when run, then it is reported', () => {
  const root = project({ ...good, 'modules/a/package.json': JSON.stringify({ dependencies: { z: '^1.0.0' } }) });
  assert.equal(run(root).length, 1);
});

test('Given the command line, when the project is clean, then it exits 0 and when not, 1, and 2 without versions.json', () => {
  const script = fileURLToPath(new URL('../tools/check-exact-versions.mjs', import.meta.url));
  assert.equal(spawnSync('node', [script, project(good)]).status, 0);
  const bad = project({ ...good, 'package.json': JSON.stringify({ packageManager: 'pnpm@1.0.0' }) });
  assert.equal(spawnSync('node', [script, bad]).status, 1);
  assert.equal(spawnSync('node', [script, project({})]).status, 2);
});

test('Given no path argument, when the command runs, then it checks the current directory', () => {
  const script = fileURLToPath(new URL('../tools/check-exact-versions.mjs', import.meta.url));
  assert.equal(spawnSync('node', [script], { cwd: project(good) }).status, 0);
});
