import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { bodyFileWriter } from './body-files.js';

describe('body files', () => {
  it('Given a folder that does not exist yet, when bodies are written, then each lands in its own new file in it', async () => {
    const directory = join(mkdtempSync(join(tmpdir(), 'apic-bodies-')), 'nested');
    const write = bodyFileWriter(directory);
    const first = await write(new TextEncoder().encode('one'));
    const second = await write(new TextEncoder().encode('two'));
    expect(first).not.toBe(second);
    expect(first.startsWith(directory)).toBe(true);
    expect(readFileSync(first, 'utf8')).toBe('one');
    expect(readFileSync(second, 'utf8')).toBe('two');
  });
});
