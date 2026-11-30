import { describe, expect, it } from 'vitest';
import { DYNAMIC_NAMES, dynamicNames } from './dynamic-names.js';

describe('dynamic variable names', () => {
  it('Given the provider, when asked, then every name starts with $ and has a description', () => {
    const names = dynamicNames();
    expect(names).toBe(DYNAMIC_NAMES);
    expect(names.length).toBeGreaterThan(0);
    for (const { name, description } of names) {
      expect(name.startsWith('$')).toBe(true);
      expect(description).not.toBe('');
    }
  });
});
