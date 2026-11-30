import {
  autocompletion,
  type Completion,
  type CompletionContext,
  type CompletionResult,
} from '@codemirror/autocomplete';
import { StateEffect, type Extension, type Range } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, hoverTooltip, type DecorationSet, type Tooltip } from '@codemirror/view';
import {
  rankSuggestions,
  referencesOf,
  type VariableSource,
  type VariableState,
  type VariableView,
} from './variables.js';

/** What the cards and the marks say; kept together so they can move to the message catalogue. */
const VARIABLE_TEXT = {
  scope: 'Scope',
  current: 'Current value',
  save: 'Save',
  empty: '(empty)',
  undefined: 'Not defined',
  secret: '(secret)',
  dynamic: 'Generated when the request is sent',
  states: { resolved: 'has a value', empty: 'is empty', undefined: 'is not defined' } satisfies Record<
    VariableState,
    string
  >,
} as const;

/** Tells the editors that the variables changed, so the marks are drawn again. */
export const refreshVariables = StateEffect.define();

const mark = (view: VariableView): Decoration =>
  Decoration.mark({
    class: `apic-var apic-var-${view.state}`,
    attributes: {
      'data-variable': view.name,
      'data-state': view.state,
      title: `{{${view.name}}} ${VARIABLE_TEXT.states[view.state]}`,
    },
  });

/** The marks of the `{{names}}` in the visible part of the document, coloured and iconed by how each stands. */
export function decorate(view: EditorView, source: VariableSource | undefined): DecorationSet {
  if (source === undefined) return Decoration.none;
  const { from, to } = view.viewport;
  const marks: Range<Decoration>[] = referencesOf(view.state.sliceDoc(from, to), from).map((reference) =>
    mark(source.lookup(reference.name)).range(reference.from, reference.to),
  );
  return Decoration.set(marks, true);
}

const text = (tag: string, content: string, className?: string): HTMLElement => {
  const element = document.createElement(tag);
  element.textContent = content;
  if (className !== undefined) element.className = className;
  return element;
};

const shown = (info: VariableView): string => {
  if (info.state === 'undefined') return VARIABLE_TEXT.undefined;
  if (info.secret) return VARIABLE_TEXT.secret;
  if (info.scope === 'dynamic') return VARIABLE_TEXT.dynamic;
  return info.state === 'empty' ? VARIABLE_TEXT.empty : info.value;
};

/** Whether the card offers to change the value: only a stored, visible value can be changed. */
export const isEditable = (info: VariableView): boolean =>
  info.state !== 'undefined' && !info.secret && info.scope !== 'dynamic';

/** The hover card of a variable: its name, scope and value, and for a stored value an inline editor of the current value. */
export function buildCard(info: VariableView, source: VariableSource, onSaved: () => void): HTMLElement {
  const card = document.createElement('div');
  card.className = 'apic-var-card';
  card.append(text('strong', `{{${info.name}}}`));
  card.append(text('div', `${VARIABLE_TEXT.scope}: ${info.scope ?? '–'}`, 'apic-var-scope'));
  card.append(text('div', shown(info), 'apic-var-value'));
  if (source.edit === undefined || !isEditable(info)) return card;
  const edit = source.edit.bind(source);
  const input = document.createElement('input');
  input.setAttribute('aria-label', `${VARIABLE_TEXT.current} ${info.name}`);
  input.value = info.value;
  const save = text('button', VARIABLE_TEXT.save);
  save.setAttribute('type', 'button');
  save.addEventListener('click', () => {
    void edit(info.name, input.value).then((saved) => {
      if (saved) onSaved();
    });
  });
  card.append(input, save);
  return card;
}

/** The hover handler: a card for the `{{name}}` under the pointer, or nothing. */
export function tooltipAt(getSource: () => VariableSource | undefined) {
  return (view: EditorView, position: number): Tooltip | null => {
    const source = getSource();
    if (source === undefined) return null;
    const line = view.state.doc.lineAt(position);
    const reference = referencesOf(line.text, line.from).find((r) => r.from <= position && position <= r.to);
    if (reference === undefined) return null;
    const info = source.lookup(reference.name);
    return {
      pos: reference.from,
      end: reference.to,
      above: true,
      create: () => ({
        dom: buildCard(info, source, () => {
          view.dispatch({ effects: refreshVariables.of(null) });
        }),
      }),
    };
  };
}

const TYPED = /\{\{\s*[^{}\s]*$/;

/** Asked for the whole text of a field: the values it could be completed to (header names, common values). */
export type Suggest = (typed: string) => readonly string[];

/** Completes a whole field from a list, like a browser's datalist, but only while no variable is being typed. */
export function suggestionSource(getSuggest: () => Suggest | undefined) {
  return (context: CompletionContext): CompletionResult | null => {
    const suggest = getSuggest();
    const typed = context.state.doc.toString();
    if (suggest === undefined || context.matchBefore(TYPED) !== null || (typed === '' && !context.explicit))
      return null;
    const options = suggest(typed)
      .filter((candidate) => candidate !== typed && candidate.toLowerCase().startsWith(typed.toLowerCase()))
      .map((label) => ({ label }));
    return options.length === 0 ? null : { from: 0, to: typed.length, options, filter: false };
  };
}

/** The completion source: after `{{` the variables of the request, after `{{$` the dynamic ones. */
export function completionSource(getSource: () => VariableSource | undefined) {
  return (context: CompletionContext): CompletionResult | null => {
    const source = getSource();
    const match = context.matchBefore(TYPED);
    if (source === undefined || match === null) return null;
    const typed = match.text.replace(/^\{\{\s*/, '');
    const from = match.to - typed.length;
    const options: Completion[] = rankSuggestions(typed, source.suggestions()).map((suggestion) => ({
      label: suggestion.name,
      detail: suggestion.scope,
      info: suggestion.preview,
      apply: (view, _completion, start, end) => {
        const closed = view.state.sliceDoc(end, end + 2) === '}}';
        const insert = closed ? suggestion.name : `${suggestion.name}}}`;
        view.dispatch({
          changes: { from: start, to: end, insert },
          selection: { anchor: start + insert.length + (closed ? 2 : 0) },
        });
      },
    }));
    return { from, options, filter: false };
  };
}

/** The marks, the hover cards and the completion of variables for an editor; `getSource` is read each time it is needed. */
export function variableExtension(
  getSource: () => VariableSource | undefined,
  getSuggest: () => Suggest | undefined,
): Extension {
  const marks = ViewPlugin.fromClass(
    class {
      public decorations: DecorationSet;
      public constructor(view: EditorView) {
        this.decorations = decorate(view, getSource());
      }
      public update(update: {
        view: EditorView;
        docChanged: boolean;
        viewportChanged: boolean;
        transactions: readonly { effects: readonly StateEffect<unknown>[] }[];
      }): void {
        const refreshed = update.transactions.some((t) => t.effects.some((effect) => effect.is(refreshVariables)));
        if (update.docChanged || update.viewportChanged || refreshed)
          this.decorations = decorate(update.view, getSource());
      }
    },
    { decorations: (plugin) => plugin.decorations },
  );
  return [
    marks,
    hoverTooltip(tooltipAt(getSource), { hideOnChange: true }),
    autocompletion({ override: [completionSource(getSource), suggestionSource(getSuggest)], icons: false }),
  ];
}
