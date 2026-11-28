import type { ReactNode } from 'react';

/**
 * The content policy of every preview: nothing runs and nothing is fetched. Images and styles must be inline (data
 * URLs); a script, a form, a frame or a request to a server is refused by the browser.
 */
export const PREVIEW_POLICY =
  "default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:; media-src data:";

/** Wraps untrusted markup with the preview policy as its first element. */
export function previewDocument(markup: string): string {
  return `<meta http-equiv="Content-Security-Policy" content="${PREVIEW_POLICY}"><base target="_blank">${markup}`;
}

export interface UntrustedFrameProps {
  /** The markup to show: a web page, or an image or media element built from a data URL. */
  readonly markup: string;
  readonly title: string;
}

/**
 * An untrusted view (architecture 14.3). The sandbox attribute is empty, so the content has an opaque origin: it cannot
 * run scripts, submit forms, open windows, read the application, or reach the main process or its IPC.
 */
export function UntrustedFrame({ markup, title }: UntrustedFrameProps): ReactNode {
  return (
    <iframe
      title={title}
      sandbox=""
      referrerPolicy="no-referrer"
      srcDoc={previewDocument(markup)}
      style={{ width: '100%', height: '50vh', border: '1px solid var(--color-border)', background: '#fff' }}
    />
  );
}
