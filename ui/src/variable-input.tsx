import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { EditorState } from '@codemirror/state';
import { EditorView, keymap, placeholder as placeholderOf } from '@codemirror/view';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useVariableExtension } from './variables-context.js';

export interface SelectionMenuRequest {
  readonly text: string;
  readonly x: number;
  readonly y: number;
}

export interface VariableInputProps {
  /** Names the input for assistive technology. */
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly placeholder?: string;
  readonly onBlur?: () => void;
  /** Asked for when the user right-clicks selected text. */
  readonly onSelectionMenu?: (request: SelectionMenuRequest) => void;
}

/** One line only: a change that would add a line is refused. */
const singleLine = EditorState.transactionFilter.of((transaction) =>
  transaction.docChanged && transaction.newDoc.lines > 1 ? [] : transaction,
);

/**
 * A single-line input in which `{{variables}}` are marked, explained on hover and completed while typing. It is a
 * CodeMirror editor, so it works like the body editor and every other field.
 */
export function VariableInput({
  label,
  value,
  onChange,
  placeholder,
  onBlur,
  onSelectionMenu,
}: VariableInputProps): ReactNode {
  const [host, setHost] = useState<HTMLSpanElement | null>(null);
  const [editor, setEditor] = useState<EditorView | null>(null);
  const variables = useVariableExtension(editor);
  const callbacks = useRef({ onChange, onBlur, onSelectionMenu });
  const first = useRef({ value, label, placeholder, variables });
  useEffect(() => {
    callbacks.current = { onChange, onBlur, onSelectionMenu };
  }, [onChange, onBlur, onSelectionMenu]);

  useEffect(() => {
    if (host === null) return undefined;
    const initial = first.current;
    const created = new EditorView({
      doc: initial.value,
      parent: host,
      extensions: [
        history(),
        keymap.of([...defaultKeymap, ...historyKeymap]),
        singleLine,
        initial.variables,
        placeholderOf(initial.placeholder ?? ''),
        EditorView.contentAttributes.of({ 'aria-label': initial.label, 'aria-multiline': 'false' }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) callbacks.current.onChange(update.state.doc.toString());
        }),
        EditorView.domEventHandlers({
          blur: () => {
            callbacks.current.onBlur?.();
          },
          contextmenu: (event, view) => {
            const range = view.state.selection.main;
            if (range.empty || callbacks.current.onSelectionMenu === undefined) return false;
            event.preventDefault();
            callbacks.current.onSelectionMenu({
              text: view.state.sliceDoc(range.from, range.to),
              x: event.clientX,
              y: event.clientY,
            });
            return true;
          },
        }),
      ],
    });
    setEditor(created);
    return () => {
      created.destroy();
      setEditor(null);
    };
  }, [host]);

  useEffect(() => {
    if (editor === null || editor.state.doc.toString() === value) return;
    editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: value } });
  }, [editor, value]);

  return <span ref={setHost} className="apic-input" style={{ display: 'block' }} />;
}
