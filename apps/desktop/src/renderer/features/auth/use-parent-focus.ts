import { useCallback, useEffect, useRef, useState } from 'react';

/** The folder or collection that "Edit in parent" opened, and a token that makes its page start on the Authorization tab. */
export interface ParentFocus {
  readonly id: string;
  readonly token: number;
}

/**
 * "Edit in parent": selects the folder or collection that provides the authorization and remembers that its page
 * starts on the Authorization tab. Selecting anything else forgets it, so a later visit starts on the Overview.
 */
export function useParentFocus(
  selectedId: string | undefined,
  select: (id: string) => Promise<void>,
): { readonly focus: ParentFocus | undefined; readonly open: (id: string) => void } {
  const [focus, setFocus] = useState<ParentFocus | undefined>(undefined);
  const counter = useRef(0);
  const previous = useRef(selectedId);
  useEffect(() => {
    if (previous.current === selectedId) return;
    previous.current = selectedId;
    setFocus((current) => (current !== undefined && current.id !== selectedId ? undefined : current));
  }, [selectedId]);
  const open = useCallback(
    (id: string): void => {
      counter.current += 1;
      setFocus({ id, token: counter.current });
      void select(id);
    },
    [select],
  );
  return { focus, open };
}
