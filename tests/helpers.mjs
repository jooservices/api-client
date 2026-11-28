import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));

export function project(files) {
  const root = mkdtempSync(join(tmpdir(), 'apic-'));
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, name)), { recursive: true });
    writeFileSync(join(root, name), content);
  }
  return root;
}

export function tool(script, args = [], cwd = ROOT) {
  return spawnSync('node', [join(ROOT, 'tools', script), ...args], { cwd, encoding: 'utf8' });
}

export function bin(name, args, cwd = ROOT) {
  return spawnSync(join(ROOT, 'node_modules', '.bin', name), args, { cwd, encoding: 'utf8' });
}
