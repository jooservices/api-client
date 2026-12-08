import { decodeSelection, encodeSelection, ensureScheme } from '@api-client/requests';
import { VariableInput, useI18n } from '@api-client/ui';
import type { ReactNode } from 'react';
import { useSelectionMenu } from '../variables/selection-menu.js';

export interface UrlBarProps {
  readonly url: string;
  readonly onChange: (url: string) => void;
  /** Takes over a paste into the box (a cURL command fills the whole request); true when it did. */
  readonly onPasteText?: ((text: string) => boolean) | undefined;
}

/**
 * The URL box. A missing scheme is completed with http:// when the box loses the focus (and shown), and the right-click
 * menu on selected text offers EncodeURIComponent and DecodeURIComponent (and Set as variable). `{{variables}}` in it
 * are marked, explained on hover and completed while typing.
 */
export function UrlBar({ url, onChange, onPasteText }: UrlBarProps): ReactNode {
  const { t } = useI18n();
  const menu = useSelectionMenu();
  return (
    <span style={{ position: 'relative', flex: 1 }}>
      <VariableInput
        label={t('request.url')}
        placeholder={t('request.urlPlaceholder')}
        value={url}
        onChange={onChange}
        onPaste={onPasteText}
        onBlur={() => {
          const completed = ensureScheme(url);
          if (completed !== url) onChange(completed);
        }}
        onSelectionMenu={
          menu === undefined
            ? undefined
            : (request) => {
                const convert = (convertText: (text: string) => string) => (): void => {
                  onChange(url.slice(0, request.from) + convertText(request.text) + url.slice(request.to));
                };
                menu.open(request, [
                  { label: 'EncodeURIComponent', onSelect: convert(encodeSelection) },
                  { label: 'DecodeURIComponent', onSelect: convert(decodeSelection) },
                ]);
              }
        }
      />
    </span>
  );
}
