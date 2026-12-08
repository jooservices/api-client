import { useI18n } from '@api-client/ui';
import { useState } from 'react';
import type { NodeView, Outcome } from './api.js';

/** Reads a saved request as a cURL command. */
export type CurlSource = (node: NodeView) => Promise<Outcome<string>>;

/** "Copy as cURL" of the context menu: puts the command on the clipboard and keeps the note to show the person. */
export function useCopyAsCurl(source: CurlSource | undefined): {
  readonly copy: ((node: NodeView) => void) | undefined;
  readonly note: string;
} {
  const { t } = useI18n();
  const [note, setNote] = useState('');
  if (source === undefined) return { copy: undefined, note };
  const run = async (node: NodeView): Promise<void> => {
    try {
      const result = await source(node);
      if (!result.ok) {
        setNote(t('curl.copyFailed', { name: node.name, message: result.message }));
        return;
      }
      await navigator.clipboard.writeText(result.value);
      setNote(t('curl.copied', { name: node.name }));
    } catch (error) {
      setNote(t('curl.copyFailed', { name: node.name, message: (error as Error).message }));
    }
  };
  return {
    copy: (node) => {
      void run(node);
    },
    note,
  };
}
