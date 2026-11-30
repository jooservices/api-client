/** How a `{{name}}` stands: it has a value, it is defined without one, or no scope defines it. */
export type VariableState = 'resolved' | 'empty' | 'undefined';

export interface VariableView {
  readonly name: string;
  /** The scope the value comes from (`dynamic` for `{{$guid}}`); undefined when no scope defines the name. */
  readonly scope: string | undefined;
  readonly state: VariableState;
  readonly value: string;
  readonly secret: boolean;
}

export interface VariableSuggestion {
  readonly name: string;
  readonly scope: string;
  /** What to preview next to the name: the value, or the description of a dynamic variable. */
  readonly preview: string;
}

/** What an editor needs to know about variables; the window supplies it and keeps it up to date. */
export interface VariableSource {
  lookup(name: string): VariableView;
  suggestions(): readonly VariableSuggestion[];
  /** Changes the current value of a variable; resolves with whether it worked. Without it hover cards are read-only. */
  edit?(name: string, value: string): Promise<boolean>;
}

export interface Reference {
  readonly from: number;
  readonly to: number;
  readonly name: string;
}

/** The same shape as the references the variable engine resolves: `{{name}}`, spaces inside the braces allowed. */
const REFERENCE = /\{\{\s*([^{}\s]+)\s*\}\}/g;

/** The `{{names}}` of a text with their positions. */
export function referencesOf(text: string, offset = 0): Reference[] {
  const found: Reference[] = [];
  text.replace(REFERENCE, (whole: string, name: string, index: number) => {
    found.push({ from: offset + index, to: offset + index + whole.length, name });
    return whole;
  });
  return found;
}

/** From the strongest scope to the weakest; dynamic variables come last. */
const SCOPE_ORDER = ['local', 'data', 'environment', 'collection', 'global', 'dynamic'];

const rankOf = (scope: string): number => SCOPE_ORDER.indexOf(scope);

/**
 * The suggestions for what was typed after `{{`: names that start with it before names that only contain it, then the
 * stronger scope, then the name. Dynamic variables are offered only after `{{$`, and scope variables only before it.
 */
export function rankSuggestions(typed: string, all: readonly VariableSuggestion[]): VariableSuggestion[] {
  const wanted = typed.toLowerCase();
  const dynamic = wanted.startsWith('$');
  const found = all.filter((suggestion) => {
    const name = suggestion.name.toLowerCase();
    return name.startsWith('$') === dynamic && name.includes(wanted);
  });
  const starts = (suggestion: VariableSuggestion): number => (suggestion.name.toLowerCase().startsWith(wanted) ? 0 : 1);
  return found.sort(
    (a, b) => starts(a) - starts(b) || rankOf(a.scope) - rankOf(b.scope) || a.name.localeCompare(b.name),
  );
}
