// Spike code is deleted or promoted: a spike folder or a spike workflow must not be on a protected branch.
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export function findSpikes(root) {
  const workflows = join(root, '.github', 'workflows');
  const found = existsSync(join(root, 'spike')) ? ['spike/'] : [];
  if (existsSync(workflows)) {
    found.push(
      ...readdirSync(workflows)
        .filter((name) => /^spike/.test(name))
        .map((name) => `.github/workflows/${name}`),
    );
  }
  return found;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const found = findSpikes(process.argv[2] ?? process.cwd());
  for (const path of found) console.error(`${path}: spike code must be deleted or promoted`);
  console.log(found.length === 0 ? 'no spike code' : `${found.length} spike path(s)`);
  process.exit(found.length === 0 ? 0 : 1);
}
