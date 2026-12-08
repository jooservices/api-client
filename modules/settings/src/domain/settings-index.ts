import type { SettingDefinition } from './definitions.js';

/** The words the user sees for one option; the index searches exactly these. */
export interface SettingText {
  readonly label: string;
  readonly hint: string;
  /** The captions of the choices of a choice option; empty for the other kinds. */
  readonly choices: readonly string[];
  readonly section: string;
}

export interface SettingsTabText {
  readonly id: string;
  readonly title: string;
}

export interface SettingsMatch {
  /** The tabs that hold a match, in display order. */
  readonly tabs: readonly string[];
  /** The keys of the options that match; undefined when the search is empty and nothing is filtered. */
  readonly keys: ReadonlySet<string> | undefined;
}

interface Row {
  readonly key: string;
  readonly tab: string;
  readonly haystack: string;
}

/** The tab that holds only internal state (such as the coach mark): it has no option on screen, so it is never searched. */
const INTERNAL_TAB = 'state';

const termsOf = (query: string): string[] =>
  query
    .toLowerCase()
    .split(/\s+/)
    .filter((term) => term !== '');

const matches = (haystack: string, terms: readonly string[]): boolean => terms.every((term) => haystack.includes(term));

/**
 * The search index of the settings window, built from the typed schema and the words shown for it: typing filters
 * the tabs and the options and tells which tab to jump to (BR FR-UX-01-8). A tab matches by its title or by any option.
 */
export class SettingsIndex {
  private readonly rows: readonly Row[];

  public constructor(
    definitions: readonly SettingDefinition[],
    textOf: (definition: SettingDefinition) => SettingText,
    private readonly tabs: readonly SettingsTabText[],
  ) {
    const titleOf = new Map(tabs.map((tab) => [tab.id, tab.title]));
    this.rows = definitions
      .filter((definition) => definition.tab !== INTERNAL_TAB)
      .map((definition) => {
        const text = textOf(definition);
        const title = titleOf.get(definition.tab) ?? definition.tab;
        return {
          key: definition.key,
          tab: definition.tab,
          haystack: [title, text.section, text.label, text.hint, ...text.choices].join(' ').toLowerCase(),
        };
      });
  }

  /** Every word indexed for an option, for tests that check nothing a user can read is missing. */
  public haystackOf(key: string): string | undefined {
    return this.rows.find((row) => row.key === key)?.haystack;
  }

  public search(query: string): SettingsMatch {
    const terms = termsOf(query);
    if (terms.length === 0) return { tabs: this.tabs.map((tab) => tab.id), keys: undefined };
    const keys = new Set(this.rows.filter((row) => matches(row.haystack, terms)).map((row) => row.key));
    const withMatch = new Set(this.rows.filter((row) => keys.has(row.key)).map((row) => row.tab));
    const tabs = this.tabs
      .filter((tab) => withMatch.has(tab.id) || matches(tab.title.toLowerCase(), terms))
      .map((tab) => tab.id);
    return { tabs, keys };
  }
}
