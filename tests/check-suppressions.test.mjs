import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findSuppressions, sourceFiles } from '../tools/check-suppressions.mjs';
import { project, tool } from './helpers.mjs';

test('Given each kind of suppression comment, when searched, then every one is reported with file and line', () => {
  const lines = [
    '// eslint-disable-next-line',
    '// @ts-ignore',
    '// @ts-expect-error',
    '// NOSONAR',
    '/* istanbul ignore next */',
    '// v8 ignore next',
    '//nolint',
  ];
  const root = project({ 'src/a.ts': lines.join('\n') });
  const found = findSuppressions(root);
  assert.equal(found.length, lines.length);
  assert.match(found[0] ?? '', /^src\/a\.ts:1:/);
});

test('Given clean files, documents and fixtures, when searched, then nothing is reported and only source files are listed', () => {
  const root = project({
    'a.ts': 'export const a = 1;\n',
    'docs/x.md': 'eslint-disable',
    'tests/fixtures/f.ts': '// @ts-ignore',
    'readme.txt': 'NOSONAR',
  });
  assert.deepEqual(findSuppressions(root), []);
  assert.equal(sourceFiles(root).length, 1);
});

test('Given the files that define the patterns, when searched, then they are not reported', () => {
  const root = project({
    'tools/check-suppressions.mjs': '// eslint-disable',
    'eslint.config.mjs': '// eslint-disable',
  });
  assert.deepEqual(findSuppressions(root), []);
});

test('Given the command line, when a suppression exists then it exits 1, otherwise 0, and the current directory is the default', () => {
  assert.equal(tool('check-suppressions.mjs', [project({ 'a.ts': '// @ts-ignore' })]).status, 1);
  assert.equal(tool('check-suppressions.mjs', [], project({ 'a.ts': 'export {};' })).status, 0);
});
