import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkParity, makeTargets, run, runCommands } from '../tools/check-parity.mjs';
import { ROOT, project, tool } from './helpers.mjs';

const makefile = 'precheck:\n\tx\nverify: precheck\n\ty\n.PHONY: precheck\n';
const workflow = (command) => `jobs:\n  a:\n    steps:\n      - run: ${command}\n`;

test('Given a Makefile, when the targets are read, then names with dashes and dependencies are found', () => {
  assert.deepEqual([...makeTargets('a-b: c\n\tx\nd:\n')], ['a-b', 'd']);
});

test('Given a CI command that calls an existing make target, when checked, then there are no problems', () => {
  assert.deepEqual(checkParity(workflow('make precheck'), makefile), []);
});

test('Given a CI command that calls a missing make target, when checked, then it is reported with its line', () => {
  assert.match(
    checkParity(workflow('make nothing'), makefile, 'ci.yml')[0] ?? '',
    /ci\.yml:4: make target "nothing" does not exist/,
  );
});

test('Given a CI command that calls a gate tool or a secret scan directly, when checked, then it is reported', () => {
  for (const command of ['npx eslint .', 'node --test tests/', 'gitleaks git .']) {
    assert.equal(checkParity(workflow(command), makefile).length, 1, command);
  }
});

test('Given plain setup commands, when checked, then they are allowed', () => {
  assert.deepEqual(checkParity(workflow('echo hello >> "$GITHUB_OUTPUT"'), makefile), []);
});

test('Given a multi-line run block, when read, then every line is a command and blank lines are skipped', () => {
  const text = 'steps:\n  - run: |\n      echo a\n\n      make verify\n  - name: next\n';
  assert.deepEqual(
    runCommands(text).map((c) => c.text),
    ['echo a', 'make verify'],
  );
});

test('Given a run block at the end of the file without lines, when read, then it has no commands', () => {
  assert.deepEqual(runCommands('steps:\n  - run: |'), []);
});

test('Given a project, when run, then every workflow file is checked and other files are ignored', () => {
  const root = project({
    Makefile: makefile,
    '.github/workflows/ci.yml': workflow('make nothing'),
    '.github/workflows/notes.txt': 'make bad',
  });
  assert.equal(run(root).length, 1);
});

test('Given the command line, when the parity is broken then it exits 1, otherwise 0, and the current directory is the default', () => {
  const bad = project({ Makefile: makefile, '.github/workflows/ci.yml': workflow('npx eslint .') });
  assert.equal(tool('check-parity.mjs', [bad]).status, 1);
  const good = project({ Makefile: makefile, '.github/workflows/ci.yml': workflow('make verify') });
  assert.equal(tool('check-parity.mjs', [], good).status, 0);
});

test('Given the real CI definition of this repository, when checked, then it only calls make targets', () => {
  assert.deepEqual(run(ROOT), []);
});
