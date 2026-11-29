import { useEffect, useState } from 'react';

/** The text that is selected in the window, kept up to date while the selection changes. */
export function useSelectedText(): string {
  const [text, setText] = useState('');
  useEffect(() => {
    const update = (): void => {
      setText(window.getSelection()?.toString() ?? '');
    };
    document.addEventListener('selectionchange', update);
    return () => {
      document.removeEventListener('selectionchange', update);
    };
  }, []);
  return text;
}
