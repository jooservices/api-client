import { UntrustedFrame, useI18n } from '@api-client/ui';
import { useEffect, useMemo, type ReactNode } from 'react';
import { mediaType, previewKind, toBase64 } from './format.js';

export interface PreviewProps {
  readonly bytes: Uint8Array;
  readonly text: string;
  readonly contentType: string | undefined;
  readonly onSave: () => void;
}

const escapeAttribute = (value: string): string =>
  value.replace(/[&"<>]/g, (char) => `&#${String(char.charCodeAt(0))};`);

function PdfObject({ bytes, label }: { readonly bytes: Uint8Array; readonly label: string }): ReactNode {
  const url = useMemo(() => URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' })), [bytes]);
  useEffect(
    () => () => {
      URL.revokeObjectURL(url);
    },
    [url],
  );
  return <object data={url} type="application/pdf" aria-label={label} style={{ width: '100%', height: '60vh' }} />;
}

/**
 * The Preview view. Web pages, images and media are shown in a sandboxed frame that cannot run scripts or reach the
 * application; PDF uses the built-in viewer on a blob; anything else offers Save to file.
 */
export function Preview({ bytes, text, contentType, onSave }: PreviewProps): ReactNode {
  const { t } = useI18n();
  const kind = previewKind(contentType);
  const type = escapeAttribute(mediaType(contentType));
  if (kind === 'html') return <UntrustedFrame title={t('preview.html')} markup={text} />;
  if (kind === 'image') {
    const source = `data:${type};base64,${toBase64(bytes)}`;
    return <UntrustedFrame title={t('preview.image')} markup={`<img alt="" style="max-width:100%" src="${source}">`} />;
  }
  if (kind === 'media') {
    const tag = type.startsWith('video/') ? 'video' : 'audio';
    const markup = `<${tag} controls style="max-width:100%" src="data:${type};base64,${toBase64(bytes)}"></${tag}>`;
    return <UntrustedFrame title={t('preview.media')} markup={markup} />;
  }
  if (kind === 'pdf') return <PdfObject bytes={bytes} label={t('preview.pdf')} />;
  return (
    <div aria-live="polite">
      <p>{t('preview.unsupported')}</p>
      <button type="button" onClick={onSave}>
        {t('response.saveToFile')}
      </button>
    </div>
  );
}
