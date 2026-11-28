// Fails when a dependency range is not an exact version or a runtime pin disagrees with versions.json.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const EXACT = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const SECTIONS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];
const SKIP = new Set(['node_modules', '.git', 'dist', 'out', 'coverage']);

export function findManifests(root, dir = root) {
  const found = [];
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) found.push(...findManifests(root, full));
    else if (name === 'package.json') found.push(full);
  }
  return found;
}

export function checkManifest(manifest, label) {
  const problems = [];
  for (const section of SECTIONS) {
    for (const [name, range] of Object.entries(manifest[section] ?? {})) {
      if (range.startsWith('workspace:')) continue;
      if (!EXACT.test(range)) problems.push(`${label}: ${section}.${name} is "${range}", not an exact version`);
    }
  }
  return problems;
}

export function checkPins(versions, rootManifest, nodeVersionFile) {
  const problems = [];
  if (rootManifest.packageManager !== `pnpm@${versions.pnpm}`) {
    problems.push(`package.json packageManager is "${rootManifest.packageManager}", expected "pnpm@${versions.pnpm}"`);
  }
  if (nodeVersionFile.trim() !== versions.node) {
    problems.push(`.node-version is "${nodeVersionFile.trim()}", expected "${versions.node}"`);
  }
  return problems;
}

export function run(root) {
  const read = (file) => readFileSync(join(root, file), 'utf8');
  const problems = checkPins(
    JSON.parse(read('versions.json')),
    JSON.parse(read('package.json')),
    read('.node-version'),
  );
  for (const file of findManifests(root)) {
    problems.push(...checkManifest(JSON.parse(readFileSync(file, 'utf8')), relative(root, file)));
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = process.argv[2] ?? process.cwd();
  if (!existsSync(join(root, 'versions.json'))) {
    console.error('versions.json not found');
    process.exit(2);
  }
  const problems = run(root);
  for (const p of problems) console.error(p);
  console.log(problems.length === 0 ? 'versions ok' : `${problems.length} problem(s)`);
  process.exit(problems.length === 0 ? 0 : 1);
}
