// Runs the quality gates, collects every failure and prints one digest.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SKIP = new Set(['node_modules', '.git', 'dist', 'out', 'coverage', 'fixtures']);
const BIN = (name) => join('node_modules', '.bin', name);

export function hasTypeScript(root, dir = root) {
  return readdirSync(dir).some((name) => {
    if (SKIP.has(name)) return false;
    const full = join(dir, name);
    return statSync(full).isDirectory() ? hasTypeScript(root, full) : /\.tsx?$/.test(name);
  });
}

export function precheckChecks(root, hasTs = hasTypeScript(root)) {
  const always = [
    { name: 'versions', cmd: 'node', args: ['tools/check-exact-versions.mjs'] },
    { name: 'contrast', cmd: 'node', args: ['tools/check-contrast.mjs'] },
    { name: 'suppressions', cmd: 'node', args: ['tools/check-suppressions.mjs'] },
    { name: 'spikes', cmd: 'node', args: ['tools/check-no-spikes.mjs'] },
    { name: 'format', cmd: BIN('prettier'), args: ['--check', '.'] },
    { name: 'markdown', cmd: BIN('markdownlint-cli2'), args: [] },
    { name: 'secrets', cmd: 'gitleaks', args: ['git', '--no-banner', '--redact', '.'] },
    { name: 'duplication', cmd: BIN('jscpd'), args: ['--silent'] },
    { name: 'unused', cmd: BIN('knip'), args: [] },
  ];
  const typed = [
    { name: 'codegen', cmd: BIN('tsx'), args: ['tools/codegen.ts', '--check'] },
    { name: 'types', cmd: BIN('tsc'), args: ['-p', 'tsconfig.json'] },
    { name: 'lint', cmd: BIN('eslint'), args: ['.', '--ignore-pattern', 'tests/fixtures/**'] },
    {
      name: 'architecture',
      cmd: BIN('depcruise'),
      args: ['--config', '.dependency-cruiser.cjs', 'apps', 'modules', 'platform', 'ui'],
    },
  ];
  return hasTs ? [...always, ...typed] : always;
}

export function runChecks(checks, root, spawn = spawnSync) {
  return checks.map((check) => {
    const out = spawn(check.cmd, check.args, { cwd: root, encoding: 'utf8' });
    const ok = out.status === 0;
    const text = `${out.stdout ?? ''}${out.stderr ?? ''}`.trim().split('\n').slice(-12).join('\n');
    return { name: check.name, ok, output: ok ? '' : text };
  });
}

export function digest(results) {
  const failed = results.filter((r) => !r.ok);
  const lines = results.map((r) => `${r.ok ? 'ok    ' : 'FAILED'} ${r.name}`);
  for (const f of failed) lines.push('', `--- ${f.name} ---`, f.output);
  lines.push('', failed.length === 0 ? 'OK' : `FAILED: ${failed.map((f) => f.name).join(', ')}`);
  return lines.join('\n');
}

export function main(root, log = console.log, spawn = spawnSync) {
  const results = runChecks(precheckChecks(root), root, spawn);
  log(digest(results));
  return results.every((r) => r.ok) ? 0 : 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exit(existsSync('versions.json') ? main(process.cwd()) : 2);
}
