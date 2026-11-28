import { describe, expect, it } from 'vitest';
import { createTranslator, missingKeys } from './index.js';

const catalogue = { 'app.greeting': 'Hello {name}, you have {count} requests', 'app.title': 'API Client' };

describe('translator', () => {
  it('Given a key with placeholders, when translated, then the parameters are inserted', () => {
    expect(createTranslator(catalogue)('app.greeting', { name: 'Ann', count: 3 })).toBe(
      'Hello Ann, you have 3 requests',
    );
  });

  it('Given a missing parameter, when translated, then the placeholder stays visible', () => {
    expect(createTranslator(catalogue)('app.greeting', { name: 'Ann' })).toBe('Hello Ann, you have {count} requests');
  });

  it('Given a key without parameters, when translated, then the text returns; an unknown key returns itself', () => {
    const t = createTranslator(catalogue);
    expect(t('app.title')).toBe('API Client');
    expect(t('app.unknown')).toBe('app.unknown');
  });
});

describe('missing keys', () => {
  it('Given sources that use keys, when checked, then every key absent from the catalogue is listed once and sorted', () => {
    const sources = ["t('app.title'); t('z.new')", 't("a.new", { x: 1 }); t(\'z.new\')'];
    expect(missingKeys(sources, catalogue)).toEqual(['a.new', 'z.new']);
  });

  it('Given sources that only use known keys or none, when checked, then nothing is missing', () => {
    expect(missingKeys(["t('app.title')", 'no keys here'], catalogue)).toEqual([]);
  });
});
