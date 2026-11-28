import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findSpikes } from '../tools/check-no-spikes.mjs';
import { project, tool } from './helpers.mjs';

test('Given a spike folder and a spike workflow, when searched, then both are reported', () => {
  const root = project({ 'spike/a.mjs': '', '.github/workflows/spikes.yml': '', '.github/workflows/ci.yml': '' });
  assert.deepEqual(findSpikes(root), ['spike/', '.github/workflows/spikes.yml']);
});

test('Given a tree without spikes, with or without workflows, when searched, then nothing is reported', () => {
  assert.deepEqual(findSpikes(project({ 'a.txt': '' })), []);
  assert.deepEqual(findSpikes(project({ '.github/workflows/ci.yml': '' })), []);
});

test('Given the command line, when a spike exists then it exits 1, otherwise 0, and the current directory is the default', () => {
  assert.equal(tool('check-no-spikes.mjs', [project({ 'spike/a.mjs': '' })]).status, 1);
  assert.equal(tool('check-no-spikes.mjs', [], project({ 'a.txt': '' })).status, 0);
});
