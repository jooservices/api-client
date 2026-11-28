import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { ROOT, bin, project } from '../helpers.mjs';

const GATES = join(ROOT, 'tests', 'fixtures', 'gates');
const depcruise = (dir) => bin('depcruise', ['--config', join(ROOT, '.dependency-cruiser.cjs'), '.'], join(GATES, dir));

test('Given a function with complexity 11, when linted, then it fails and names the function', () => {
  const out = bin('eslint', [join(GATES, 'complexity', 'high.ts')]);
  assert.equal(out.status, 1);
  assert.match(out.stdout, /Function 'f' has a complexity of 12/);
});

test('Given a file with a suppression comment, when linted, then the local rule fails it', () => {
  const root = join(GATES, 'suppression');
  const out = bin('eslint', ['sample.ts'], root);
  assert.equal(out.status, 1);
  assert.match(out.stdout, /Suppression comments are not allowed/);
});

test('Given an import cycle, when architecture is checked, then R3 fails', () => {
  const out = depcruise('cycle');
  assert.notEqual(out.status, 0);
  assert.match(out.stdout, /R3-no-cycles/);
});

test('Given a domain importing an adapter and a module importing the internals of another, when checked, then R1 and R2 fail', () => {
  const out = depcruise('layering');
  assert.notEqual(out.status, 0);
  assert.match(out.stdout, /R1-domain-inward/);
  assert.match(out.stdout, /R2-module-boundary/);
});

test('Given modules with a src folder, when a domain imports an adapter and a module imports the internals of another, then R1 and R2 still fail', () => {
  const out = depcruise('layering-src');
  assert.notEqual(out.status, 0);
  assert.match(out.stdout, /R1-domain-inward/);
  assert.match(out.stdout, /R2-module-boundary/);
});

test('Given an application front end that imports module internals and production code that imports test helpers, when checked, then R5 and R8 fail', () => {
  const out = depcruise('frontend');
  assert.notEqual(out.status, 0);
  assert.match(out.stdout, /R5-front-ends-thin/);
  assert.match(out.stdout, /R8-no-test-code-in-production/);
});

test('Given a duplicated block of more than 100 tokens, when checked, then jscpd fails', () => {
  const block = Array.from(
    { length: 12 },
    (_, i) => `export const value${i} = [${i}, ${i + 1}, ${i + 2}].map((n) => n * ${i + 3});`,
  ).join('\n');
  const root = project({ 'a.ts': block, 'b.ts': block });
  const out = bin('jscpd', ['--config', join(ROOT, '.jscpd.json'), root], root);
  assert.equal(out.status, 1);
});

test('Given an unused export, when checked, then knip fails and names it', () => {
  const root = project({
    'package.json': '{"name":"x","type":"module"}',
    'knip.json': '{"entry":["main.ts"],"project":["*.ts"]}',
    'main.ts': 'export const used = 1;',
    'dead.ts': 'export const unused = 2;',
  });
  const out = bin('knip', ['--directory', root], root);
  assert.equal(out.status, 1);
  assert.match(out.stdout, /dead\.ts/);
});

test('Given a commit message that is not conventional, when linted, then commitlint fails; a conventional one passes', () => {
  const lint = (message) =>
    spawnSync(join(ROOT, 'node_modules', '.bin', 'commitlint'), ['--config', join(ROOT, 'commitlint.config.mjs')], {
      input: message,
      encoding: 'utf8',
    });
  assert.equal(lint('fixed stuff').status, 1);
  assert.equal(lint('fix(ci): Repair the matrix (APIC-9)').status, 0);
});

test('Given a committed secret, when scanned, then gitleaks fails', () => {
  const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const token = 'ghp_' + Array.from({ length: 36 }, (_, i) => alphabet[(i * 7 + 3) % alphabet.length]).join('');
  const root = project({ 'config.txt': `token = ${token}\n` });
  const out = spawnSync('gitleaks', ['dir', '--no-banner', '--redact', root], { encoding: 'utf8' });
  assert.equal(out.status, 1);
});

test('Given a file below 100 percent coverage, when tested, then vitest fails the threshold', () => {
  const root = project({
    'package.json': '{"name":"x","type":"module"}',
    'src/a.ts': 'export const a = (x: number): number => (x > 0 ? 1 : 2);\n',
    'src/a.test.ts':
      "import { expect, test } from 'vitest';\nimport { a } from './a.ts';\ntest('a', () => { expect(a(1)).toBe(1); });\n",
  });
  const config = join(root, 'vitest.config.mjs');
  const out = bin(
    'vitest',
    [
      'run',
      '--root',
      root,
      '--coverage.enabled',
      '--coverage.provider=v8',
      '--coverage.include=src/**',
      '--coverage.thresholds.branches=100',
      '--coverage.thresholds.perFile',
    ],
    root,
  );
  assert.equal(out.status, 1, config + out.stdout + out.stderr);
});
