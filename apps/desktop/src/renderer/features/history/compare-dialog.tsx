import { Dialog } from '@api-client/ui';
import type { ReactNode } from 'react';
import type { Comparison } from './api.js';

type Rows = Comparison['request'];

/** The rows of differences (field, left, right, same or different) of a comparison. */
export function DifferenceTable({ title, rows }: { readonly title: string; readonly rows: Rows }): ReactNode {
  return (
    <section aria-label={title}>
      <h3>{title}</h3>
      <table>
        <tbody>
          {rows.map((row) => (
            <tr key={row.field} data-same={row.same}>
              <th scope="row">{row.field}</th>
              <td>{row.left}</td>
              <td>{row.right}</td>
              <td>{row.same ? 'Same' : 'Different'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

const MARK = { same: ' ', removed: '-', added: '+' } as const;

function BodyDiff({ lines }: { readonly lines: Comparison['body'] }): ReactNode {
  if (lines === undefined) {
    return <p>The bodies are not both stored, or are too long to compare line by line.</p>;
  }
  return (
    <pre aria-label="Body differences" style={{ overflow: 'auto', maxHeight: 240 }}>
      {lines.map((line, index) => (
        <div key={index} data-kind={line.kind}>
          {MARK[line.kind]} {line.text}
        </div>
      ))}
    </pre>
  );
}

const describe = (side: Comparison['left']): string => `${side.method} ${side.url}`;

/** The request, response and body differences of two history entries. */
export function CompareDialog({
  comparison,
  onClose,
}: {
  readonly comparison: Comparison;
  readonly onClose: () => void;
}): ReactNode {
  return (
    <Dialog title="Compare history entries" onEscape={onClose}>
      <p>
        Left: {describe(comparison.left)} · Right: {describe(comparison.right)}
      </p>
      <DifferenceTable title="Request differences" rows={comparison.request} />
      <DifferenceTable title="Response differences" rows={comparison.response} />
      <section aria-label="Body">
        <h3>Body</h3>
        <BodyDiff lines={comparison.body} />
      </section>
      <button type="button" data-autofocus onClick={onClose}>
        Close
      </button>
    </Dialog>
  );
}
