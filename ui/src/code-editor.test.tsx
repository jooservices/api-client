// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { EditorView } from 'codemirror';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CHANGE_DELAY_MS, CodeEditor, type EditorLanguage } from './index.js';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const editorOf = (): EditorView => {
  const content = screen.getByRole('textbox', { name: 'Body editor' });
  const view = EditorView.findFromDOM(content);
  if (view === null) throw new Error('The editor was not mounted.');
  return view;
};

const type = (view: EditorView, text: string): void => {
  act(() => {
    view.dispatch({ changes: { from: view.state.doc.length, insert: text } });
  });
};

describe('CodeEditor', () => {
  it('Given a value, when rendered, then the editor shows it and is named for assistive technology', () => {
    render(<CodeEditor label="Body editor" language="text" value="hello" onChange={() => undefined} />);
    expect(editorOf().state.doc.toString()).toBe('hello');
  });

  it('Given typing, when the pause is over, then the text is reported once', () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    render(<CodeEditor label="Body editor" language="text" value="" onChange={onChange} />);
    const view = editorOf();
    type(view, 'a');
    type(view, 'b');
    expect(onChange).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(CHANGE_DELAY_MS);
    });
    expect(onChange).toHaveBeenCalledExactlyOnceWith('ab');
  });

  it('Given text typed a moment ago, when the editor loses the focus, then the text is reported at once; without a change nothing is reported', () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    render(<CodeEditor label="Body editor" language="text" value="" onChange={onChange} />);
    const content = screen.getByRole('textbox', { name: 'Body editor' });
    fireEvent.blur(content);
    expect(onChange).not.toHaveBeenCalled();
    type(editorOf(), 'x');
    fireEvent.blur(content);
    expect(onChange).toHaveBeenCalledExactlyOnceWith('x');
  });

  it('Given text typed a moment ago, when Ctrl or Cmd with Enter is pressed, then the text is reported at once; other keys do not flush', () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    render(<CodeEditor label="Body editor" language="text" value="" onChange={onChange} />);
    const content = screen.getByRole('textbox', { name: 'Body editor' });
    type(editorOf(), 'y');
    fireEvent.keyDown(content, { key: 'a', ctrlKey: true });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.keyDown(content, { key: 'Enter', metaKey: true });
    expect(onChange).toHaveBeenCalledExactlyOnceWith('y');
  });

  it('Given nothing typed, when Ctrl with Enter is pressed, then nothing is reported', () => {
    const onChange = vi.fn();
    render(<CodeEditor label="Body editor" language="text" value="" onChange={onChange} />);
    const content = screen.getByRole('textbox', { name: 'Body editor' });
    fireEvent.keyDown(content, { key: 'Enter', ctrlKey: true });
    fireEvent.keyDown(content, { key: 'b' });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('Given a new value from outside, when it differs from the text, then the editor shows it; the same value changes nothing', () => {
    const { rerender } = render(
      <CodeEditor label="Body editor" language="text" value="one" onChange={() => undefined} />,
    );
    rerender(<CodeEditor label="Body editor" language="text" value="two" onChange={() => undefined} />);
    expect(editorOf().state.doc.toString()).toBe('two');
    rerender(<CodeEditor label="Body editor" language="text" value="two" onChange={() => undefined} />);
    expect(editorOf().state.doc.toString()).toBe('two');
  });

  it('Given text that is still being typed, when a new value arrives, then the typed text is not overwritten', () => {
    vi.useFakeTimers();
    const { rerender } = render(<CodeEditor label="Body editor" language="text" value="" onChange={() => undefined} />);
    type(editorOf(), 'typing');
    rerender(<CodeEditor label="Body editor" language="text" value="from outside" onChange={() => undefined} />);
    expect(editorOf().state.doc.toString()).toBe('typing');
  });

  it.each(['text', 'javascript', 'json', 'html', 'xml'] satisfies EditorLanguage[])(
    'Given the language %s, when the editor is shown, then it works and the language can change',
    (language) => {
      const { rerender } = render(
        <CodeEditor label="Body editor" language={language} value="a" onChange={() => undefined} />,
      );
      expect(editorOf().state.doc.toString()).toBe('a');
      rerender(<CodeEditor label="Body editor" language="json" value="a" onChange={() => undefined} />);
      expect(editorOf().state.doc.toString()).toBe('a');
    },
  );

  it('Given an unmount with text still pending, when the editor is removed, then nothing is reported and no error is raised', () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    const { unmount } = render(<CodeEditor label="Body editor" language="text" value="" onChange={onChange} />);
    type(editorOf(), 'q');
    unmount();
    act(() => {
      vi.advanceTimersByTime(CHANGE_DELAY_MS * 2);
    });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('Given the editor, when Ctrl+F is pressed, then the search panel opens and finds by regular expression with next and previous', () => {
    render(
      <CodeEditor
        label="Body editor"
        language="text"
        value={'alpha 1\nbeta 22\nalpha 333'}
        onChange={() => undefined}
      />,
    );
    const view = editorOf();
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Body editor' }), { key: 'f', ctrlKey: true });
    const panel = document.querySelector('.cm-search');
    if (panel === null) throw new Error('The search panel did not open.');
    const field = panel.querySelector<HTMLInputElement>('input[name="search"]');
    const regexp = panel.querySelector<HTMLInputElement>('input[name="re"]');
    const next = panel.querySelector<HTMLButtonElement>('button[name="next"]');
    const previous = panel.querySelector<HTMLButtonElement>('button[name="prev"]');
    if (field === null || regexp === null || next === null || previous === null)
      throw new Error('The panel is incomplete.');
    fireEvent.click(regexp);
    fireEvent.change(field, { target: { value: '\\d+' } });
    const found = (): string => view.state.sliceDoc(view.state.selection.main.from, view.state.selection.main.to);
    fireEvent.click(next);
    expect(found()).toBe('1');
    fireEvent.click(next);
    expect(found()).toBe('22');
    fireEvent.click(previous);
    expect(found()).toBe('1');
  });
});
