import type { Extension } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { refreshVariables, variableExtension, type Suggest } from './variable-extension.js';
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

/** What the extension of one editor reads when it needs the current source and suggestions. */
class Latest {
  source: VariableSource | undefined;
  suggest: Suggest | undefined;

  constructor(source: VariableSource | undefined, suggest: Suggest | undefined) {
    this.source = source;
    this.suggest = suggest;
  }

  /** Remembers the source the editor should use from now on. */
  setSource(source: VariableSource | undefined): void {
    this.source = source;
  }

  /** Remembers the suggestions the editor should offer from now on. */
  setSuggest(suggest: Suggest | undefined): void {
    this.suggest = suggest;
  }
}

/**
 * The marks, hover cards and completion of variables for one editor. The extension is created once; when the source
 * changes the editor is told to draw its marks again.
 */
export function useVariableExtension(editor: EditorView | null, suggest?: Suggest): Extension {
  const source = useContext(Context);
  const [latest] = useState(() => new Latest(source, suggest));
  const [extension] = useState(() =>
    variableExtension(
      () => latest.source,
      () => latest.suggest,
    ),
  );
  useEffect(() => {
    latest.setSuggest(suggest);
  }, [latest, suggest]);
  useEffect(() => {
    latest.setSource(source);
    editor?.dispatch({ effects: refreshVariables.of(null) });
  }, [latest, source, editor]);
  return extension;
}
