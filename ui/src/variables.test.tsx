// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CompletionContext, type Completion } from '@codemirror/autocomplete';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CodeEditor } from './code-editor.js';
import { VariableInput } from './variable-input.js';
import {
  buildCard,
  completionSource,
  suggestionSource,
  decorate,
  isEditable,
  refreshVariables,
  tooltipAt,
  variableExtension,
} from './variable-extension.js';
import { VariablesProvider } from './variables-context.js';
import {
  rankSuggestions,
  referencesOf,
  type VariableSource,
  type VariableSuggestion,
  type VariableView,
} from './variables.js';

afterEach(cleanup);

const view = (name: string, extra: Partial<VariableView> = {}): VariableView => ({
  name,
  scope: 'global',
  state: 'resolved',
  value: 'v',
  secret: false,
  ...extra,
});

function sourceOf(
  views: Record<string, VariableView>,
  suggestions: readonly VariableSuggestion[] = [],
  edit?: VariableSource['edit'],
): VariableSource {
  return {
    lookup: (name) => views[name] ?? view(name, { scope: undefined, state: 'undefined', value: '' }),
    suggestions: () => suggestions,
    ...(edit === undefined ? {} : { edit }),
  };
}

const SOURCE = sourceOf({
  ok: view('ok'),
  none: view('none', { state: 'empty', value: '' }),
});

function editorWith(doc: string, source: VariableSource | undefined): EditorView {
  const parent = document.createElement('div');
  document.body.append(parent);
  return new EditorView({
    doc,
    parent,
    extensions: [
      variableExtension(
        () => source,
        () => undefined,
      ),
    ],
  });
}

describe('references of a text', () => {
  it('Given references with spaces and an offset, when scanned, then names and positions are right', () => {
    expect(referencesOf('a {{ x }} b {{y}}', 10)).toEqual([
      { from: 12, to: 19, name: 'x' },
      { from: 22, to: 27, name: 'y' },
    ]);
  });

  it('Given no references or broken braces, when scanned, then nothing is found', () => {
    expect(referencesOf('plain {{ }} {x}')).toEqual([]);
  });
});

describe('autocomplete ranking', () => {
  const all: VariableSuggestion[] = [
    { name: 'host', scope: 'global', preview: 'g' },
    { name: 'hostname', scope: 'collection', preview: 'c' },
    { name: 'ghost', scope: 'environment', preview: 'e' },
    { name: 'host', scope: 'environment', preview: 'e' },
    { name: '$guid', scope: 'dynamic', preview: 'A guid' },
    { name: '$randomInt', scope: 'dynamic', preview: 'An int' },
  ];

  it('Given a typed prefix, when ranked, then names that start with it come first, then the stronger scope, then the name', () => {
    expect(rankSuggestions('ho', all).map((s) => `${s.name}:${s.scope}`)).toEqual([
      'host:environment',
      'hostname:collection',
      'host:global',
      'ghost:environment',
    ]);
  });

  it('Given nothing typed, when ranked, then every scope variable is offered and no dynamic one', () => {
    expect(rankSuggestions('', all).map((s) => s.name)).not.toContain('$guid');
    expect(rankSuggestions('', all)).toHaveLength(4);
  });

  it('Given {{$ typed, when ranked, then only dynamic variables are offered, filtered by what follows', () => {
    expect(rankSuggestions('$', all).map((s) => s.name)).toEqual(['$guid', '$randomInt']);
    expect(rankSuggestions('$r', all).map((s) => s.name)).toEqual(['$randomInt']);
  });

  it('Given the same name and scope twice, when ranked, then both are kept in a stable order', () => {
    const twice: VariableSuggestion[] = [
      { name: 'b', scope: 'global', preview: '' },
      { name: 'a', scope: 'global', preview: '' },
    ];
    expect(rankSuggestions('', twice).map((s) => s.name)).toEqual(['a', 'b']);
  });
});

describe('marks in an editor', () => {
  it('Given resolved, empty and undefined variables, when drawn, then each state has its own mark with an accessible title', () => {
    const editor = editorWith('{{ok}} {{none}} {{lost}}', SOURCE);
    const marks = [...editor.dom.querySelectorAll('.apic-var')];
    expect(marks.map((m) => m.getAttribute('data-state'))).toEqual(['resolved', 'empty', 'undefined']);
    expect(marks.map((m) => m.className)).toEqual([
      'apic-var apic-var-resolved',
      'apic-var apic-var-empty',
      'apic-var apic-var-undefined',
    ]);
    expect(marks[2]?.getAttribute('title')).toBe('{{lost}} is not defined');
    expect(marks[0]?.getAttribute('data-variable')).toBe('ok');
    editor.destroy();
  });

  it('Given the three states, when their styles are read, then each has its own icon and line, so colour is never the only sign', () => {
    const css = readFileSync(join(process.cwd(), 'ui/src/tokens.css'), 'utf8');
    const rule = (state: string, part: string): string =>
      new RegExp(`\\.apic-var-${state}${part} \\{([^}]*)\\}`).exec(css)?.[1] ?? '';
    const icons = ['resolved', 'empty', 'undefined'].map(
      (state) => /content: '([^']+)'/.exec(rule(state, '::before'))?.[1],
    );
    const lines = ['resolved', 'empty', 'undefined'].map((state) => /underline (\w+)/.exec(rule(state, ''))?.[1]);
    expect(icons).toEqual(['\\2713', '\\25CB', '\\26A0']);
    expect(lines).toEqual(['solid', 'dotted', 'wavy']);
  });

  it('Given no source, when drawn, then nothing is marked', () => {
    const editor = editorWith('{{ok}}', undefined);
    expect(editor.dom.querySelectorAll('.apic-var')).toHaveLength(0);
    editor.destroy();
  });

  it('Given a source that changes, when the editor is told to refresh, then the marks follow; typing marks new references', () => {
    let source = sourceOf({ a: view('a', { state: 'empty', value: '' }) });
    const parent = document.createElement('div');
    document.body.append(parent);
    const editor = new EditorView({
      doc: '{{a}}',
      parent,
      extensions: [
        variableExtension(
          () => source,
          () => undefined,
        ),
      ],
    });
    expect(editor.dom.querySelector('.apic-var')?.getAttribute('data-state')).toBe('empty');
    source = sourceOf({ a: view('a') });
    editor.dispatch({ effects: refreshVariables.of(null) });
    expect(editor.dom.querySelector('.apic-var')?.getAttribute('data-state')).toBe('resolved');
    editor.dispatch({ changes: { from: 5, insert: ' {{b}}' } });
    expect(editor.dom.querySelectorAll('.apic-var')).toHaveLength(2);
    editor.destroy();
  });

  it('Given a transaction that changes nothing relevant, when the editor updates, then the marks are kept', () => {
    const editor = editorWith('{{ok}}', SOURCE);
    editor.dispatch({ selection: { anchor: 2 } });
    expect(editor.dom.querySelectorAll('.apic-var')).toHaveLength(1);
    editor.destroy();
  });

  it('Given a state, when decorated directly, then a view without source has no decorations', () => {
    const editor = editorWith('{{ok}}', SOURCE);
    expect(decorate(editor, undefined).size).toBe(0);
    editor.destroy();
  });
});

describe('hover card', () => {
  it('Given a stored value, when the card is built, then it names the variable, its scope and value and offers an inline editor that saves', async () => {
    const edit = vi.fn(() => Promise.resolve(true));
    const saved = vi.fn();
    const card = buildCard(view('host', { value: 'a.test' }), sourceOf({}, [], edit), saved);
    expect(card.textContent).toContain('{{host}}');
    expect(card.textContent).toContain('Scope: global');
    expect(card.textContent).toContain('a.test');
    const input = card.querySelector('input');
    if (input === null) throw new Error('No editor');
    expect(input.getAttribute('aria-label')).toBe('Current value host');
    input.value = 'b.test';
    card.querySelector('button')?.click();
    await Promise.resolve();
    await Promise.resolve();
    expect(edit).toHaveBeenCalledWith('host', 'b.test');
    expect(saved).toHaveBeenCalledOnce();
  });

  it('Given an edit that fails, when saved, then the owner is not told it changed', async () => {
    const saved = vi.fn();
    const card = buildCard(
      view('host'),
      sourceOf({}, [], () => Promise.resolve(false)),
      saved,
    );
    card.querySelector('button')?.click();
    await Promise.resolve();
    await Promise.resolve();
    expect(saved).not.toHaveBeenCalled();
  });

  it('Given states that cannot be edited or a source without an editor, when built, then only the facts are shown', () => {
    const edit = (): Promise<boolean> => Promise.resolve(true);
    const withEdit = (info: VariableView): HTMLElement => buildCard(info, sourceOf({}, [], edit), () => undefined);
    expect(withEdit(view('x', { scope: undefined, state: 'undefined', value: '' })).textContent).toContain(
      'Not defined',
    );
    expect(withEdit(view('$guid', { scope: 'dynamic' })).textContent).toContain('Generated when the request is sent');
    expect(withEdit(view('k', { secret: true, value: '' })).textContent).toContain('(secret)');
    expect(withEdit(view('e', { state: 'empty', value: '' })).textContent).toContain('(empty)');
    expect(withEdit(view('x', { scope: undefined, state: 'undefined', value: '' })).querySelector('input')).toBeNull();
    expect(buildCard(view('h'), sourceOf({}), () => undefined).querySelector('input')).toBeNull();
    expect(withEdit(view('x', { scope: undefined, state: 'undefined', value: '' })).textContent).toContain('Scope: –');
  });

  it('Given the rules of editing, when asked, then only a visible stored value is editable', () => {
    expect(isEditable(view('a'))).toBe(true);
    expect(isEditable(view('a', { state: 'undefined' }))).toBe(false);
    expect(isEditable(view('a', { secret: true }))).toBe(false);
    expect(isEditable(view('a', { scope: 'dynamic' }))).toBe(false);
  });

  it('Given a pointer on a reference, when the tooltip is asked, then a card is offered; elsewhere or without a source nothing is', () => {
    const editor = editorWith('x {{ok}} y', SOURCE);
    const at = tooltipAt(() => SOURCE);
    const tooltip = at(editor, 4);
    expect(tooltip).toMatchObject({ pos: 2, end: 8, above: true });
    expect(at(editor, 0)).toBeNull();
    expect(at(editor, 9)).toBeNull();
    expect(tooltipAt(() => undefined)(editor, 4)).toBeNull();
    editor.destroy();
  });

  it('Given a card saved from a tooltip, when it reports, then the editor is told to redraw its marks', async () => {
    let source = sourceOf({ ok: view('ok') }, [], () => Promise.resolve(true));
    const parent = document.createElement('div');
    document.body.append(parent);
    const editor = new EditorView({
      doc: '{{ok}}',
      parent,
      extensions: [
        variableExtension(
          () => source,
          () => undefined,
        ),
      ],
    });
    const tooltip = tooltipAt(() => source)(editor, 3);
    const dom = tooltip?.create(editor).dom;
    source = sourceOf({ ok: view('ok', { state: 'empty', value: '' }) });
    dom?.querySelector('button')?.click();
    await Promise.resolve();
    await Promise.resolve();
    expect(editor.dom.querySelector('.apic-var')?.getAttribute('data-state')).toBe('empty');
    editor.destroy();
  });
});

const firstOf = (options: Completion[]): Completion => {
  const [first] = options;
  if (first === undefined) throw new Error('No option was offered.');
  return first;
};

describe('completion', () => {
  const suggestions: VariableSuggestion[] = [
    { name: 'host', scope: 'global', preview: 'a.test' },
    { name: '$guid', scope: 'dynamic', preview: 'A guid' },
  ];
  const source = sourceOf({}, suggestions);

  const resultFor = (doc: string, pos = doc.length, found: VariableSource | undefined = source) =>
    completionSource(() => found)(new CompletionContext(EditorState.create({ doc }), pos, true));
  const withoutSource = (doc: string) =>
    completionSource(() => undefined)(new CompletionContext(EditorState.create({ doc }), doc.length, true));

  it('Given {{ho typed, when completing, then the variables are listed with scope and value preview', () => {
    const result = resultFor('x {{ho');
    expect(result?.from).toBe(4);
    expect(result?.options.map((o) => [o.label, o.detail, o.info])).toEqual([['host', 'global', 'a.test']]);
  });

  it('Given {{$ typed, when completing, then the dynamic variables are listed', () => {
    expect(resultFor('{{$')?.options.map((o) => o.label)).toEqual(['$guid']);
  });

  it('Given no {{ before the cursor or no source, when completing, then nothing is offered', () => {
    expect(resultFor('plain')).toBeNull();
    expect(withoutSource('{{ho')).toBeNull();
  });

  it('Given an accepted suggestion, when applied, then the closing braces are added once', () => {
    const parent = document.createElement('div');
    document.body.append(parent);
    const editor = new EditorView({ doc: '{{ho', parent });
    const options = resultFor('{{ho')?.options as Completion[];
    const apply = options[0]?.apply as (view: EditorView, completion: Completion, from: number, to: number) => void;
    apply(editor, firstOf(options), 2, 4);
    expect(editor.state.doc.toString()).toBe('{{host}}');
    expect(editor.state.selection.main.head).toBe(8);
    editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: '{{ho}}' } });
    apply(editor, firstOf(options), 2, 4);
    expect(editor.state.doc.toString()).toBe('{{host}}');
    expect(editor.state.selection.main.head).toBe(8);
    editor.destroy();
  });
});

describe('field suggestions', () => {
  const names = ['Accept', 'Accept-Language', 'Authorization'];
  const suggest = (): readonly string[] => names;
  const ask = (doc: string, explicit = false, getSuggest: typeof suggest | undefined = suggest) =>
    suggestionSource(() => getSuggest)(new CompletionContext(EditorState.create({ doc }), doc.length, explicit));

  it('Given part of a name typed, when completing, then the names that start with it are offered for the whole field', () => {
    const result = ask('acc');
    expect(result?.from).toBe(0);
    expect(result?.to).toBe(3);
    expect(result?.options.map((o) => o.label)).toEqual(['Accept', 'Accept-Language']);
  });

  it('Given an exact name, a variable being typed, an empty field or no match, when completing, then nothing is offered', () => {
    expect(ask('Authorization')).toBeNull();
    expect(ask('{{ho')).toBeNull();
    expect(ask('')).toBeNull();
    expect(ask('zzz')).toBeNull();
  });

  it('Given an empty field and an explicit request, when completing, then every name is offered', () => {
    expect(ask('', true)?.options).toHaveLength(3);
  });

  it('Given no suggestions for the field, when completing, then nothing is offered', () => {
    const none = suggestionSource(() => undefined);
    expect(none(new CompletionContext(EditorState.create({ doc: 'a' }), 1, true))).toBeNull();
  });
});

const contentOf = (container: HTMLElement): HTMLElement => {
  const content = container.querySelector<HTMLElement>('.cm-content');
  if (content === null) throw new Error('No editor');
  return content;
};

const viewOf = (container: HTMLElement): EditorView => {
  const editor = EditorView.findFromDOM(container);
  if (editor === null) throw new Error('No editor view');
  return editor;
};

describe('single-line variable input', () => {
  it('Given the input, when typed into, then the owner is told and the field has an accessible name', () => {
    const onChange = vi.fn();
    const { container } = render(
      <VariableInput label="Request URL" value="" onChange={onChange} placeholder="Enter a URL" />,
    );
    expect(contentOf(container).getAttribute('aria-label')).toBe('Request URL');
    expect(contentOf(container).getAttribute('aria-multiline')).toBe('false');
    viewOf(container).dispatch({ changes: { from: 0, insert: 'a' } });
    expect(onChange).toHaveBeenCalledWith('a');
  });

  it('Given text with a new line, when it is pasted, then the change is refused', () => {
    const onChange = vi.fn();
    const { container } = render(<VariableInput label="L" value="x" onChange={onChange} />);
    viewOf(container).dispatch({ changes: { from: 1, insert: '\ny' } });
    expect(viewOf(container).state.doc.toString()).toBe('x');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('Given a new value from the owner, when rendered again, then the text follows and an equal value changes nothing', () => {
    const onChange = vi.fn();
    const { container, rerender } = render(<VariableInput label="L" value="a" onChange={onChange} />);
    rerender(<VariableInput label="L" value="b" onChange={onChange} />);
    expect(viewOf(container).state.doc.toString()).toBe('b');
    rerender(<VariableInput label="L" value="b" onChange={onChange} />);
    expect(viewOf(container).state.doc.toString()).toBe('b');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('Given a blur, when the field loses the focus, then the owner is told; without a handler nothing happens', () => {
    const onBlur = vi.fn();
    const { container, rerender } = render(
      <VariableInput label="L" value="a" onChange={() => undefined} onBlur={onBlur} />,
    );
    contentOf(container).dispatchEvent(new FocusEvent('blur'));
    expect(onBlur).toHaveBeenCalledOnce();
    rerender(<VariableInput label="L" value="a" onChange={() => undefined} />);
    contentOf(container).dispatchEvent(new FocusEvent('blur'));
    expect(onBlur).toHaveBeenCalledOnce();
  });

  it('Given a paste, when the owner takes it over, then the field is left alone; otherwise the paste goes on', () => {
    const onPaste = vi.fn((text: string) => text.startsWith('curl'));
    const onChange = vi.fn();
    const { container, rerender } = render(<VariableInput label="L" value="" onChange={onChange} onPaste={onPaste} />);
    const paste = (text: string | undefined): void => {
      const event = new Event('paste', { bubbles: true, cancelable: true });
      if (text !== undefined) Object.defineProperty(event, 'clipboardData', { value: { getData: () => text } });
      contentOf(container).dispatchEvent(event);
    };
    paste('curl https://a.test');
    expect(onPaste).toHaveBeenLastCalledWith('curl https://a.test');
    expect(onChange).not.toHaveBeenCalled();
    paste('plain');
    expect(onChange).toHaveBeenLastCalledWith('plain');
    paste(undefined);
    expect(onPaste).toHaveBeenLastCalledWith('');
    rerender(<VariableInput label="L" value="" onChange={onChange} />);
    onChange.mockClear();
    paste('curl x');
    expect(onChange).toHaveBeenLastCalledWith('plaincurl x');
  });

  it('Given selected text, when the right button is used, then the menu is asked for with the text and the position; without a selection or a handler the default menu stays', () => {
    const onSelectionMenu = vi.fn();
    const { container, rerender } = render(
      <VariableInput label="L" value="hello" onChange={() => undefined} onSelectionMenu={onSelectionMenu} />,
    );
    const menu = (): boolean =>
      contentOf(container).dispatchEvent(
        new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 5, clientY: 6 }),
      );
    expect(menu()).toBe(true);
    expect(onSelectionMenu).not.toHaveBeenCalled();
    viewOf(container).dispatch({ selection: { anchor: 0, head: 5 } });
    expect(menu()).toBe(false);
    expect(onSelectionMenu).toHaveBeenCalledWith({ text: 'hello', from: 0, to: 5, x: 5, y: 6 });
    rerender(<VariableInput label="L" value="hello" onChange={() => undefined} />);
    expect(menu()).toBe(true);
  });

  it('Given variables from the provider, when the input shows a reference, then it is marked and follows changes of the source', () => {
    const first = sourceOf({ a: view('a', { state: 'empty', value: '' }) });
    const { container, rerender } = render(
      <VariablesProvider source={first}>
        <VariableInput label="L" value="{{a}}" onChange={() => undefined} />
      </VariablesProvider>,
    );
    expect(container.querySelector('.apic-var')?.getAttribute('data-state')).toBe('empty');
    rerender(
      <VariablesProvider source={sourceOf({ a: view('a') })}>
        <VariableInput label="L" value="{{a}}" onChange={() => undefined} />
      </VariablesProvider>,
    );
    expect(container.querySelector('.apic-var')?.getAttribute('data-state')).toBe('resolved');
  });
});

describe('code editor with variables', () => {
  it('Given a body with references, when drawn inside the provider, then they are marked', () => {
    const { container } = render(
      <VariablesProvider source={SOURCE}>
        <CodeEditor label="Body" language="text" value="{{ok}} {{lost}}" onChange={() => undefined} />
      </VariablesProvider>,
    );
    expect([...container.querySelectorAll('.apic-var')].map((m) => m.getAttribute('data-state'))).toEqual([
      'resolved',
      'undefined',
    ]);
  });

  it('Given selected text in the body, when the right button is used, then the menu is asked for; otherwise the default menu stays', () => {
    const onSelectionMenu = vi.fn();
    const { container, rerender } = render(
      <CodeEditor
        label="Body"
        language="text"
        value="hello"
        onChange={() => undefined}
        onSelectionMenu={onSelectionMenu}
      />,
    );
    const menu = (): boolean =>
      contentOf(container).dispatchEvent(
        new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 1, clientY: 2 }),
      );
    expect(menu()).toBe(true);
    act(() => {
      viewOf(container).dispatch({ selection: { anchor: 0, head: 5 } });
    });
    expect(menu()).toBe(false);
    expect(onSelectionMenu).toHaveBeenCalledWith({ text: 'hello', from: 0, to: 5, x: 1, y: 2 });
    rerender(<CodeEditor label="Body" language="text" value="hello" onChange={() => undefined} />);
    expect(menu()).toBe(true);
  });
});
