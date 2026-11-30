import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EN_CATALOGUE, missingKeys } from './index.js';

const ROOT = resolve(import.meta.dirname, '../../..');

function collectSources(dir: string): string[] {
  const sources: string[] = [];
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === 'dist' || entry === 'out') continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      sources.push(...collectSources(full));
    } else if (/\.tsx?$/.test(entry) && !/\.test\.tsx?$/.test(entry)) {
      sources.push(readFileSync(full, 'utf8'));
    }
  }
  return sources;
}

describe('English catalogue', () => {
  it('Given the UI and renderer source files, when checked, then every message key exists in EN_CATALOGUE', () => {
    const sources = [
      ...collectSources(join(ROOT, 'ui', 'src')),
      ...collectSources(join(ROOT, 'apps', 'desktop', 'src', 'renderer')),
    ];
    expect(sources.length).toBeGreaterThan(0);
    expect(missingKeys(sources, EN_CATALOGUE)).toEqual([]);
  });
});
