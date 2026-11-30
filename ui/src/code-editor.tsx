import { html } from '@codemirror/lang-html';
import { javascript } from '@codemirror/lang-javascript';
import { json } from '@codemirror/lang-json';
import { xml } from '@codemirror/lang-xml';
import { Compartment, type Extension } from '@codemirror/state';
import { EditorView, basicSetup } from 'codemirror';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { SelectionMenuRequest } from './variable-input.js';
import { useVariableExtension } from './variables-context.js';

export type EditorLanguage = 'text' | 'javascript' | 'json' | 'html' | 'xml';

export interface CodeEditorProps {
  /** Names the editor for assistive technology. */
  readonly label: string;
  readonly value: string;
  readonly language: EditorLanguage;
  readonly onChange: (value: string) => void;
  /** Asked for when the user right-clicks selected text. */
  readonly onSelectionMenu?: ((request: SelectionMenuRequest) => void) | undefined;
}

/** How long typing must pause before the text is handed to the owner; the document of a big body is not copied per key. */
export const CHANGE_DELAY_MS = 150;

const LANGUAGES: Readonly<Record<EditorLanguage, () => Extension>> = {
  text: () => [],
  javascript: () => javascript(),
  json: () => json(),
  html: () => html(),
  xml: () => xml(),
};

/**
 * A CodeMirror 6 editor (ADR-008). Only the visible lines are rendered, so a body of 10 MB stays editable. The text is
 * reported after a short pause, when the editor loses the focus and on Ctrl/Cmd+Enter, so a Send never misses an edit.
 */
export function CodeEditor({ label, value, language, onChange, onSelectionMenu }: CodeEditorProps): ReactNode {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const [editor, setEditor] = useState<EditorView | null>(null);
  const mode = useRef(new Compartment());
  const report = useRef(onChange);
  const pending = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const variables = useVariableExtension(editor);
  const menu = useRef(onSelectionMenu);
  const first = useRef({ value, language, label, variables });
  useEffect(() => {
    report.current = onChange;
    menu.current = onSelectionMenu;
  }, [onChange, onSelectionMenu]);

  useEffect(() => {
    if (host === null) return undefined;
    const created: EditorView = new EditorView({
      doc: first.current.value,
      parent: host,
      extensions: [
        basicSetup,
        first.current.variables,
        mode.current.of(LANGUAGES[first.current.language]()),
        EditorView.contentAttributes.of({ 'aria-label': first.current.label }),
        EditorView.updateListener.of((update) => {
          if (!update.docChanged) return;
          clearTimeout(pending.current);
          pending.current = setTimeout(flush, CHANGE_DELAY_MS);
        }),
        EditorView.domEventHandlers({
          contextmenu: (event, view) => {
            const range = view.state.selection.main;
            if (range.empty || menu.current === undefined) return false;
            event.preventDefault();
            menu.current({
              text: view.state.sliceDoc(range.from, range.to),
              from: range.from,
              to: range.to,
              x: event.clientX,
              y: event.clientY,
            });
            return true;
          },
          blur: () => {
            if (pending.current !== undefined) flush();
          },
          keydown: (event) => {
            if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && pending.current !== undefined) flush();
          },
        }),
      ],
    });
    function flush(): void {
      clearTimeout(pending.current);
      pending.current = undefined;
      report.current(created.state.doc.toString());
    }
    setEditor(created);
    return () => {
      clearTimeout(pending.current);
      pending.current = undefined;
      created.destroy();
      setEditor(null);
    };
  }, [host]);

  useEffect(() => {
    editor?.dispatch({ effects: mode.current.reconfigure(LANGUAGES[language]()) });
  }, [editor, language]);

  useEffect(() => {
    if (editor === null || pending.current !== undefined || editor.state.doc.toString() === value) return;
    editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: value } });
  }, [editor, value]);

  return <div ref={setHost} />;
}
