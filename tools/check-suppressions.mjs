// Fails when a source file contains a suppression comment (hard gate of the engineering principles).
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const PATTERNS = [
  /eslint-disable/,
  /@ts-ignore/,
  /@ts-expect-error/,
  /@ts-nocheck/,
  /NOSONAR/,
  /istanbul ignore/,
  /[cv]8 ignore/,
  /\/\/\s*nolint/,
];
const SKIP = new Set(['node_modules', '.git', 'dist', 'out', 'coverage', 'fixtures', 'plan', 'docs', 'design']);
const SOURCE = /\.(ts|tsx|mjs|js|cjs)$/;
const posix = (root, file) => relative(root, file).split(sep).join('/');
const SELF = new Set(['tools/check-suppressions.mjs', 'tests/check-suppressions.test.mjs', 'eslint.config.mjs']);

export function sourceFiles(root, dir = root) {
  return readdirSync(dir).flatMap((name) => {
    if (SKIP.has(name)) return [];
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return sourceFiles(root, full);
    return SOURCE.test(name) && !SELF.has(posix(root, full)) ? [full] : [];
  });
}

export function findSuppressions(root) {
  const found = [];
  for (const file of sourceFiles(root)) {
    readFileSync(file, 'utf8')
      .split('\n')
      .forEach((line, index) => {
        if (PATTERNS.some((p) => p.test(line))) found.push(`${posix(root, file)}:${index + 1}: suppression comment`);
      });
  }
  return found;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const problems = findSuppressions(process.argv[2] ?? process.cwd());
  for (const p of problems) console.error(p);
  console.log(problems.length === 0 ? 'no suppressions' : `${problems.length} suppression(s)`);
  process.exit(problems.length === 0 ? 0 : 1);
}
