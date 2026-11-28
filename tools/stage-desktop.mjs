// Prepares the folder electron-builder packages: the built output plus a plain npm manifest.
// pnpm's symlinked layout is not walked reliably by the packager on every operating system.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export function stageManifest(desktop) {
  return {
    name: 'api-client',
    version: desktop.version,
    description: desktop.description,
    author: desktop.author,
    type: 'module',
    main: desktop.main,
    dependencies: { 'better-sqlite3': desktop.dependencies['better-sqlite3'] },
  };
}

export function stage(desktopDir) {
  const target = join(desktopDir, 'stage');
  rmSync(target, { recursive: true, force: true });
  mkdirSync(target, { recursive: true });
  cpSync(join(desktopDir, 'out'), join(target, 'out'), { recursive: true });
  const desktop = JSON.parse(readFileSync(join(desktopDir, 'package.json'), 'utf8'));
  writeFileSync(join(target, 'package.json'), `${JSON.stringify(stageManifest(desktop), null, 2)}\n`);
  return target;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(`staged ${stage(process.argv[2])}`);
}
