import { describe, expect, it } from 'vitest';
import { SETTING_DEFINITIONS, SettingsIndex, type SettingDefinition, type SettingText } from './index.js';

const TABS = [
  { id: 'general', title: 'General' },
  { id: 'themes', title: 'Themes' },
  { id: 'update', title: 'Update' },
  { id: 'about', title: 'About' },
];

const text = (definition: SettingDefinition): SettingText => ({
  label: `Label of ${definition.key}`,
  hint: definition.key === 'request.timeoutMs' ? 'Zero means no limit' : '',
  choices: definition.kind.kind === 'choice' ? definition.kind.options : [],
  section: definition.section,
});

const index = new SettingsIndex(SETTING_DEFINITIONS, text, TABS);

describe('settings index', () => {
  it('Given an empty search, when searched, then every tab is listed and nothing is filtered', () => {
    expect(index.search('')).toEqual({ tabs: ['general', 'themes', 'update', 'about'], keys: undefined });
    expect(index.search('   ')).toEqual({ tabs: ['general', 'themes', 'update', 'about'], keys: undefined });
  });

  it('Given a word of a label, when searched, then only the options with it and their tabs remain', () => {
    const match = index.search('verifyTls');
    expect([...(match.keys ?? [])]).toEqual(['request.verifyTls']);
    expect(match.tabs).toEqual(['general']);
  });

  it('Given a word of a hint or of a choice, when searched, then the option is found', () => {
    expect(index.search('no limit').keys).toEqual(new Set(['request.timeoutMs']));
    expect(index.search('http2').keys).toEqual(new Set(['request.httpVersion']));
  });

  it('Given several words, when searched, then every word must match, in any order and case', () => {
    expect(index.search('LABEL verifytls').keys).toEqual(new Set(['request.verifyTls']));
    expect(index.search('verifyTls banana').keys).toEqual(new Set());
  });

  it('Given the title of a tab, when searched, then the tab matches even with no option, and the options of a tab with options match', () => {
    expect(index.search('about')).toEqual({ tabs: ['about'], keys: new Set() });
    const themes = index.search('themes');
    expect(themes.tabs).toEqual(['themes']);
    expect(themes.keys).toEqual(new Set(['theme.sync', 'theme.light', 'theme.dark', 'theme.fixed']));
  });

  it('Given a word that nothing has, when searched, then no tab remains', () => {
    expect(index.search('zzz')).toEqual({ tabs: [], keys: new Set() });
  });

  it('Given the internal state tab, when searched, then its values are never found', () => {
    expect(index.search('coach').keys).toEqual(new Set());
    expect(index.haystackOf('coach.search')).toBeUndefined();
  });

  it('Given a definition on a tab the window does not list, when indexed, then its own tab id is used as the title', () => {
    const odd = new SettingsIndex(SETTING_DEFINITIONS.slice(0, 1), text, []);
    expect(odd.haystackOf('request.httpVersion')).toContain('general');
  });

  it('Given every option of the schema, when its words are read, then the label, the hint and every choice are indexed', () => {
    for (const definition of SETTING_DEFINITIONS.filter((entry) => entry.tab !== 'state')) {
      const words = text(definition);
      const haystack = index.haystackOf(definition.key) ?? '';
      expect(haystack).toContain(words.label.toLowerCase());
      expect(haystack).toContain(words.hint.toLowerCase());
      for (const choice of words.choices) expect(haystack).toContain(choice.toLowerCase());
    }
  });
});
