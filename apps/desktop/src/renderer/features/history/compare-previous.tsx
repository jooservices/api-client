import { Dialog } from '@api-client/ui';
import { useState, type ReactNode } from 'react';
import type { FoundPreviousComparison, HistoryApi, PreviousComparison } from './api.js';
import { DifferenceTable } from './compare-dialog.js';

const SETTING = 'Save responses in history';

const NOTHING_TO_COMPARE = {
  'no-previous': `There is no previous response of this request in the history. Turn on "${SETTING}" in the history settings to keep responses.`,
  'body-not-stored': `The previous response was not kept with its body. Turn on "${SETTING}" in the history settings; bodies over 1 MB are never kept.`,
} as const;

const signed = (ms: number): string => `${ms > 0 ? '+' : ''}${String(ms)} ms`;

function Summary({ found }: { readonly found: FoundPreviousComparison }): ReactNode {
  const { summary } = found;
  const lines =
    summary.removedLines === undefined || summary.addedLines === undefined
      ? 'The bodies are too long to compare line by line.'
      : `${String(summary.removedLines)} removed, ${String(summary.addedLines)} added`;
  return (
    <section aria-label="Summary">
      <h3>Summary</h3>
      <p>Lines: {lines}</p>
      <p>
        Status: {summary.previousStatus} → {summary.currentStatus} ({summary.statusChanged ? 'changed' : 'unchanged'})
      </p>
      <p>
        Time: {String(summary.previousMs)} ms → {String(summary.currentMs)} ms ({signed(summary.deltaMs)})
      </p>
    </section>
  );
}

const MARK = { same: ' ', removed: '-', added: '+' } as const;

function SideBySide({ lines }: { readonly lines: FoundPreviousComparison['body'] }): ReactNode {
  if (lines === undefined) return <p>The bodies are too long to compare line by line.</p>;
  return (
    <div
      role="table"
      aria-label="Body differences"
      style={{
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        overflow: 'auto',
        maxHeight: 240,
        fontFamily: 'monospace',
      }}
    >
      <div role="columnheader">Previous</div>
      <div role="columnheader">Current</div>
      {lines.map((line, index) => (
        <div key={index} style={{ display: 'contents' }} data-kind={line.kind} role="row">
          <div role="cell" data-side="previous">
            {line.kind === 'added' ? '' : `${MARK[line.kind]} ${line.text}`}
          </div>
          <div role="cell" data-side="current">
            {line.kind === 'removed' ? '' : `${MARK[line.kind]} ${line.text}`}
          </div>
        </div>
      ))}
    </div>
  );
}

function PreviousDialog({
  found,
  includeVolatile,
  onIncludeVolatile,
  onClose,
}: {
  readonly found: FoundPreviousComparison;
  readonly includeVolatile: boolean;
  readonly onIncludeVolatile: (include: boolean) => void;
  readonly onClose: () => void;
}): ReactNode {
  return (
    <Dialog title="Compare with previous response" onEscape={onClose}>
      <p>
        Previous: {found.left.sentAt} · Current: {found.right.sentAt}
      </p>
      <Summary found={found} />
      <label>
        <input
          type="checkbox"
          checked={!includeVolatile}
          onChange={(event) => {
            onIncludeVolatile(!event.target.checked);
          }}
        />
        Ignore volatile headers
      </label>
      <DifferenceTable title="Response differences" rows={found.response} />
      <section aria-label="Body">
        <h3>Body</h3>
        <SideBySide lines={found.body} />
      </section>
      <button type="button" data-autofocus onClick={onClose}>
        Close
      </button>
    </Dialog>
  );
}

export interface ComparePreviousProps {
  readonly api: HistoryApi;
  readonly workspaceId: string;
  /** The request as it was sent: its method and the URL after variables and parameters. */
  readonly method: string;
  readonly url: string;
}

/** "Compare with previous": the latest response of the request against the one before it, side by side. */
export function ComparePrevious({ api, workspaceId, method, url }: ComparePreviousProps): ReactNode {
  const [result, setResult] = useState<PreviousComparison | undefined>(undefined);
  const [includeVolatile, setIncludeVolatile] = useState(false);
  const run = (include: boolean): void => {
    void api.comparePrevious(workspaceId, { method, url }, include).then(setResult);
  };
  const close = (): void => {
    setResult(undefined);
  };
  return (
    <>
      <button
        type="button"
        onClick={() => {
          run(includeVolatile);
        }}
      >
        Compare with previous
      </button>
      {result?.found === true ? (
        <PreviousDialog
          found={result}
          includeVolatile={includeVolatile}
          onIncludeVolatile={(include) => {
            setIncludeVolatile(include);
            run(include);
          }}
          onClose={close}
        />
      ) : null}
      {result?.found === false ? (
        <Dialog title="Nothing to compare" onEscape={close}>
          <p>{NOTHING_TO_COMPARE[result.reason]}</p>
          <button type="button" data-autofocus onClick={close}>
            Close
          </button>
        </Dialog>
      ) : null}
    </>
  );
}
