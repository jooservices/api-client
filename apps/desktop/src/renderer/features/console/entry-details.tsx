import type { ReactNode } from 'react';
import type { ConsoleView } from './api.js';
import { bodyText } from './filter.js';

function Headers({
  title,
  headers,
}: {
  readonly title: string;
  readonly headers: readonly { name: string; value: string }[];
}): ReactNode {
  return (
    <section aria-label={title}>
      <h4>{title}</h4>
      {headers.length === 0 ? (
        <p>None</p>
      ) : (
        <ul style={{ listStyle: 'none', padding: 0, fontFamily: 'monospace' }}>
          {headers.map((header, index) => (
            <li key={`${header.name}-${String(index)}`}>
              <strong>{header.name}</strong>: {header.value}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Body({ title, text }: { readonly title: string; readonly text: string }): ReactNode {
  return (
    <section aria-label={title}>
      <h4>{title}</h4>
      <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>{text === '' ? 'Empty' : text}</pre>
    </section>
  );
}

/** The network details line of an entry: addresses, protocol and cipher, as far as they are known. */
function networkLines(view: ConsoleView): string[] {
  const { network } = view.entry;
  const lines: [string, string | undefined][] = [
    ['HTTP version', network.httpVersion],
    ['Local address', network.localAddress],
    ['Remote address', network.remoteAddress],
    ['TLS protocol', network.tlsProtocol],
    ['Cipher', network.cipher],
  ];
  return lines.flatMap(([label, value]) => (value === undefined ? [] : [`${label}: ${value}`]));
}

/** What an expanded entry shows: network details, both sides of the exchange and the raw request message. */
export function EntryDetails({ view }: { readonly view: ConsoleView }): ReactNode {
  const { entry } = view;
  const details = networkLines(view);
  return (
    <div style={{ padding: 'var(--space-2) var(--space-4)' }}>
      <section aria-label="Network details">
        <h4>Network</h4>
        {details.length === 0 ? <p>No network details</p> : details.map((line) => <div key={line}>{line}</div>)}
        {entry.errorMessage === undefined ? null : <p role="alert">{entry.errorMessage}</p>}
        {(entry.warnings ?? []).map((warning) => (
          <p key={warning} role="status">
            {warning}
          </p>
        ))}
      </section>
      <Headers title="Request headers" headers={entry.requestHeaders} />
      <Body title="Request body" text={bodyText(entry.requestBody)} />
      <Headers title="Response headers" headers={entry.responseHeaders} />
      <Body title="Response body" text={bodyText(entry.responseBody)} />
      <Body title="Raw request" text={view.rawRequest} />
    </div>
  );
}
