import {
  CALCULATED,
  ORIGIN_SOURCES,
  bodyHeaderInfo,
  resolveHeaders,
  urlToSend,
  type HttpRequest,
} from '@api-client/requests';
import type { ReactNode } from 'react';

export interface HiddenHeadersProps {
  readonly request: HttpRequest;
  readonly onToggle: (name: string, disabled: boolean) => void;
}

/**
 * The headers the client generates, with who sets each one (shown when hovering the origin), a switch to leave one out,
 * and a mark when a header written by the user wins over the generated one.
 */
export function HiddenHeaders({ request, onToggle }: HiddenHeadersProps): ReactNode {
  const generated = resolveHeaders(request, {
    url: urlToSend(request),
    token: CALCULATED,
    body: bodyHeaderInfo(request.body),
  }).entries.filter((entry) => entry.origin !== 'user');
  return (
    <table aria-label="Hidden headers">
      <thead>
        <tr>
          <th scope="col">
            <span className="visually-hidden">Sent</span>
          </th>
          <th scope="col">Key</th>
          <th scope="col">Value</th>
          <th scope="col">Set by</th>
          <th scope="col">Status</th>
        </tr>
      </thead>
      <tbody>
        {generated.map((entry) => (
          <tr key={entry.name}>
            <td>
              <input
                type="checkbox"
                aria-label={`Send ${entry.name}`}
                checked={entry.status === 'sent'}
                disabled={entry.status === 'overridden'}
                onChange={(event) => {
                  onToggle(entry.name, !event.target.checked);
                }}
              />
            </td>
            <td>{entry.name}</td>
            <td>{entry.value}</td>
            <td title={`Set by ${entry.origin}: ${ORIGIN_SOURCES[entry.origin]}`}>
              <button type="button" disabled title={`${ORIGIN_SOURCES[entry.origin]} (opens when it is available)`}>
                {ORIGIN_SOURCES[entry.origin]}
              </button>
            </td>
            <td>
              {entry.status === 'overridden' ? 'Overridden by your header' : null}
              {entry.status === 'disabled' ? 'Not sent' : null}
              {entry.status === 'sent' ? 'Sent' : null}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
