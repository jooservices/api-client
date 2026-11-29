import { decodeSelection, encodeSelection, ensureScheme } from '@api-client/requests';
import { Menu, useI18n } from '@api-client/ui';
import { useState, type ReactNode } from 'react';

export interface UrlBarProps {
  readonly url: string;
  readonly onChange: (url: string) => void;
}

/**
 * The URL box. A missing scheme is completed with http:// when the box loses the focus (and shown), and the right-click
 * menu on selected text offers EncodeURIComponent and DecodeURIComponent.
 */
export function UrlBar({ url, onChange }: UrlBarProps): ReactNode {
  const { t } = useI18n();
  const [selection, setSelection] = useState<{ start: number; end: number } | undefined>(undefined);
  const convert = (range: { start: number; end: number }, convertText: (text: string) => string): void => {
    onChange(url.slice(0, range.start) + convertText(url.slice(range.start, range.end)) + url.slice(range.end));
  };
  return (
    <span style={{ position: 'relative', flex: 1 }}>
      <input
        type="text"
        aria-label={t('request.url')}
        placeholder={t('request.urlPlaceholder')}
        spellCheck={false}
        value={url}
        style={{ width: '100%' }}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        onBlur={() => {
          const completed = ensureScheme(url);
          if (completed !== url) onChange(completed);
        }}
        onContextMenu={(event) => {
          const { selectionStart, selectionEnd } = event.currentTarget;
          if (selectionStart === null || selectionEnd === null || selectionStart === selectionEnd) return;
          event.preventDefault();
          setSelection({ start: selectionStart, end: selectionEnd });
        }}
      />
      {selection === undefined ? null : (
        <Menu
          label={t('request.selectedText')}
          items={[
            {
              label: 'EncodeURIComponent',
              onSelect: () => {
                convert(selection, encodeSelection);
              },
            },
            {
              label: 'DecodeURIComponent',
              onSelect: () => {
                convert(selection, decodeSelection);
              },
            },
          ]}
          onClose={() => {
            setSelection(undefined);
          }}
        />
      )}
    </span>
  );
}
