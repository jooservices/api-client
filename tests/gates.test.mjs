import { test } from 'node:test';
import assert from 'node:assert/strict';
import { digest, hasTypeScript, main, precheckChecks, runChecks } from '../tools/gates.mjs';
import { project, tool } from './helpers.mjs';

const fake = (statuses) => (cmd) => ({ status: statuses[cmd] ?? 0, stdout: `out of ${cmd}`, stderr: '' });

test('Given a tree with a TypeScript file in a nested folder, when searched, then it is found; fixtures and node_modules are ignored', () => {
  assert.equal(hasTypeScript(project({ 'a/b/c.ts': '' })), true);
  assert.equal(hasTypeScript(project({ 'tests/fixtures/x.ts': '', 'node_modules/y/z.ts': '', 'a.mjs': '' })), false);
});

test('Given no TypeScript yet, when the checks are listed, then the typed checks are left out', () => {
  assert.ok(!precheckChecks('x', false).some((c) => c.name === 'lint'));
  assert.ok(precheckChecks('x', true).some((c) => c.name === 'architecture'));
});

test('Given the default detection, when the checks are listed for a TypeScript project, then the typed checks are included', () => {
  assert.ok(precheckChecks(project({ 'a.ts': '' })).some((c) => c.name === 'types'));
});

test('Given a failing check and a passing one, when run, then the digest names every failure and the output of the failed one only', () => {
  const checks = [
    { name: 'one', cmd: 'a', args: [] },
    { name: 'two', cmd: 'b', args: [] },
    { name: 'three', cmd: 'c', args: [] },
  ];
  const results = runChecks(checks, '.', fake({ b: 1, c: 2 }));
  const text = digest(results);
  assert.match(text, /ok +one/);
  assert.match(text, /FAILED two/);
  assert.match(text, /--- three ---/);
  assert.match(text, /FAILED: two, three/);
  assert.doesNotMatch(text, /out of a/);
});

test('Given a spawn result without output, when run, then the failure still has an empty output', () => {
  const [result] = runChecks([{ name: 'x', cmd: 'x', args: [] }], '.', () => ({ status: 1 }));
  assert.equal(result?.output, '');
});

test('Given all checks pass, when the digest is printed, then it ends with OK', () => {
  assert.match(digest([{ name: 'a', ok: true, output: '' }]), /\nOK$/);
});

test('Given a clean tree, when main runs, then it returns 0 and logs the digest', () => {
  const logs = [];
  const root = project({ 'versions.json': '{}' });
  const code = main(root, (t) => logs.push(t), fake({}));
  assert.equal(code, 0);
  assert.match(logs[0], /OK$/);
});

test('Given a failing check, when main runs, then it returns 1', () => {
  assert.equal(
    main(project({}), () => undefined, fake({ node: 1 })),
    1,
  );
});

test('Given the command line, when versions.json is missing, then it exits 2', () => {
  assert.equal(tool('gates.mjs', [], project({})).status, 2);
});

test('Given the command line, when run in a tree with a bad version pin, then it exits 1 and prints FAILED', () => {
  const root = project({
    'versions.json': '{"node":"1.0.0","pnpm":"1.0.0"}',
    'package.json': '{}',
    '.node-version': '0\n',
  });
  const out = tool('gates.mjs', [], root);
  assert.equal(out.status, 1);
  assert.match(out.stdout, /FAILED/);
});
