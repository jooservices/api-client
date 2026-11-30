import type { Extension } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { refreshVariables, variableExtension } from './variable-extension.js';
import type { VariableSource } from './variables.js';

const Context = createContext<VariableSource | undefined>(undefined);

export interface VariablesProviderProps {
  /** What the editors below know about variables; give a new object when it changes so they redraw. */
  readonly source: VariableSource | undefined;
  readonly children: ReactNode;
}

/** Makes the variables of the open request known to every editor and input below it. */
export function VariablesProvider({ source, children }: VariablesProviderProps): ReactNode {
  return <Context.Provider value={source}>{children}</Context.Provider>;
}

/**
 * The marks, hover cards and completion of variables for one editor. The extension is created once; when the source
 * changes the editor is told to draw its marks again.
 */
export function useVariableExtension(editor: EditorView | null): Extension {
  const source = useContext(Context);
  const current = useRef(source);
  const [extension] = useState(() => variableExtension(() => current.current));
  useEffect(() => {
    current.current = source;
    editor?.dispatch({ effects: refreshVariables.of(null) });
  }, [source, editor]);
  return extension;
}
