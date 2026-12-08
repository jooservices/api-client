import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { EditorState, Transaction } from '@codemirror/state';
import { EditorView, keymap, placeholder as placeholderOf } from '@codemirror/view';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Suggest } from './variable-extension.js';
import { useVariableExtension } from './variables-context.js';

export interface SelectionMenuRequest {
  readonly text: string;
  /** Where the selection starts and ends in the field. */
  readonly from: number;
  readonly to: number;
  readonly x: number;
  readonly y: number;
}

export interface VariableInputProps {
  /** Names the input for assistive technology. */
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly placeholder?: string | undefined;
  readonly onBlur?: (() => void) | undefined;
  /** Values the field can be completed to while typing (header names, common values). */
  readonly suggest?: Suggest | undefined;
  /** Asked for when the user right-clicks selected text. */
  readonly onSelectionMenu?: ((request: SelectionMenuRequest) => void) | undefined;
  /** Asked for with the text the user pastes; answering true takes the paste over, so the field is not changed. */
  readonly onPaste?: ((text: string) => boolean) | undefined;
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
  suggest,
  onSelectionMenu,
  onPaste,
}: VariableInputProps): ReactNode {
  const [host, setHost] = useState<HTMLSpanElement | null>(null);
  const [editor, setEditor] = useState<EditorView | null>(null);
  const variables = useVariableExtension(editor, suggest);
  const callbacks = useRef({ onChange, onBlur, onSelectionMenu, onPaste });
  const first = useRef({ value, label, placeholder, variables });
  useEffect(() => {
    callbacks.current = { onChange, onBlur, onSelectionMenu, onPaste };
  }, [onChange, onBlur, onSelectionMenu, onPaste]);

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
          const typed = update.transactions.some((transaction) => transaction.annotation(Transaction.remote) !== true);
          if (update.docChanged && typed) callbacks.current.onChange(update.state.doc.toString());
        }),
        EditorView.domEventHandlers({
          blur: () => {
            callbacks.current.onBlur?.();
          },
          paste: (event) => {
            const text = event.clipboardData?.getData('text/plain') ?? '';
            if (callbacks.current.onPaste?.(text) !== true) return false;
            event.preventDefault();
            return true;
          },
          contextmenu: (event, view) => {
            const range = view.state.selection.main;
            if (range.empty || callbacks.current.onSelectionMenu === undefined) return false;
            event.preventDefault();
            callbacks.current.onSelectionMenu({
              text: view.state.sliceDoc(range.from, range.to),
              from: range.from,
              to: range.to,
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
    editor.dispatch({
      changes: { from: 0, to: editor.state.doc.length, insert: value },
      annotations: Transaction.remote.of(true),
    });
  }, [editor, value]);

  return <span ref={setHost} className="apic-input" style={{ display: 'block' }} />;
}
