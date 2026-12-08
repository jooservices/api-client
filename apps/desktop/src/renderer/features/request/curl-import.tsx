import { importText } from '@api-client/interop';
import type { HttpRequest } from '@api-client/requests';
import { useI18n } from '@api-client/ui';
import { useState, type ReactNode } from 'react';

/** What the last paste of a cURL command left to say: the options it did not import, or why it failed. */
export type CurlNotice =
  | { readonly kind: 'skipped'; readonly options: readonly string[] }
  | { readonly kind: 'failed'; readonly message: string };

/** The imported request fills the open one; the open one keeps its name, its type, its saved state and its last-response choice. */
export function fillFrom(current: HttpRequest, imported: HttpRequest): HttpRequest {
  return {
    ...imported,
    name: current.name,
    protocol: current.protocol,
    saved: current.saved,
    persistLastResponse: current.persistLastResponse,
  };
}

/**
 * Pasting a cURL command into the URL box fills the request (FR-INT-01-1). Text that is not a command is pasted as
 * usual; a command that cannot be read is refused with the reason.
 */
export function useCurlPaste(
  request: HttpRequest,
  onChange: (request: HttpRequest) => void,
): {
  readonly paste: (text: string) => boolean;
  readonly notice: CurlNotice | undefined;
  readonly dismiss: () => void;
} {
  const [notice, setNotice] = useState<CurlNotice | undefined>(undefined);
  const paste = (text: string): boolean => {
    const result = importText(text);
    if (result.ok) {
      onChange(fillFrom(request, result.request));
      setNotice(result.unsupported.length === 0 ? undefined : { kind: 'skipped', options: result.unsupported });
      return true;
    }
    if (result.reason === 'notRecognised') return false;
    setNotice({ kind: 'failed', message: result.message });
    return true;
  };
  return {
    paste,
    notice,
    dismiss: () => {
      setNotice(undefined);
    },
  };
}

/** The warning under the URL box: the options of the pasted command that were left out, or why nothing was imported. */
export function CurlNoticeLine({
  notice,
  onDismiss,
}: {
  readonly notice: CurlNotice | undefined;
  readonly onDismiss: () => void;
}): ReactNode {
  const { t } = useI18n();
  if (notice === undefined) return null;
  const text =
    notice.kind === 'skipped'
      ? t('curl.notImported', { options: notice.options.join(', ') })
      : t('curl.failed', { message: notice.message });
  return (
    <p role="status">
      {text}{' '}
      <button type="button" onClick={onDismiss}>
        {t('curl.dismiss')}
      </button>
    </p>
  );
}
