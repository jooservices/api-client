import { Dialog, useI18n } from '@api-client/ui';
import { useState, type ReactNode } from 'react';
import type { FoundPreviousComparison, HistoryApi, PreviousComparison } from './api.js';
import { DifferenceTable } from './compare-dialog.js';

const SETTING = 'Save responses in history';

const NOTHING_TO_COMPARE = {
  'no-previous': `There is no previous response of this request in the history. Turn on "${SETTING}" in the history settings to keep responses.`,
  'body-not-stored': `The previous response was not kept with its body. Turn on "${SETTING}" in the history settings; bodies over 1 MB are never kept.`,
} as const;

const signed = (ms: number, formatNumber: (value: number) => string): string =>
  `${ms > 0 ? '+' : ''}${formatNumber(ms)} ms`;

function Summary({ found }: { readonly found: FoundPreviousComparison }): ReactNode {
  const { t, formatNumber } = useI18n();
  const { summary } = found;
  const lines =
    summary.removedLines === undefined || summary.addedLines === undefined
      ? t('compare.tooLong')
      : t('compare.lineCounts', {
          removed: formatNumber(summary.removedLines),
          added: formatNumber(summary.addedLines),
        });
  const state = summary.statusChanged ? t('compare.changed') : t('compare.unchanged');
  return (
    <section aria-label={t('compare.summary')}>
      <h3>{t('compare.summary')}</h3>
      <p>{t('compare.linesSummary', { lines })}</p>
      <p>
        {t('compare.statusSummary', {
          prev: summary.previousStatus,
          curr: summary.currentStatus,
          state,
        })}
      </p>
      <p>
        {t('compare.timeSummary', {
          prev: formatNumber(summary.previousMs),
          curr: formatNumber(summary.currentMs),
          delta: signed(summary.deltaMs, formatNumber),
        })}
      </p>
    </section>
  );
}

const MARK = { same: ' ', removed: '-', added: '+' } as const;

function SideBySide({ lines }: { readonly lines: FoundPreviousComparison['body'] }): ReactNode {
  const { t } = useI18n();
  if (lines === undefined) return <p>{t('compare.tooLong')}</p>;
  return (
    <div
      role="table"
      aria-label={t('compare.bodyDiff')}
      style={{
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        overflow: 'auto',
        maxHeight: 240,
        fontFamily: 'monospace',
      }}
    >
      <div role="columnheader">{t('compare.previousCol')}</div>
      <div role="columnheader">{t('compare.currentCol')}</div>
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
  const { t } = useI18n();
  return (
    <Dialog title={t('compare.previousTitle')} onEscape={onClose}>
      <p>{t('compare.previousCurrent', { prev: found.left.sentAt, curr: found.right.sentAt })}</p>
      <Summary found={found} />
      <label>
        <input
          type="checkbox"
          checked={!includeVolatile}
          onChange={(event) => {
            onIncludeVolatile(!event.target.checked);
          }}
        />
        {t('compare.ignoreVolatile')}
      </label>
      <DifferenceTable title={t('compare.responseDiff')} rows={found.response} />
      <section aria-label={t('compare.body')}>
        <h3>{t('compare.body')}</h3>
        <SideBySide lines={found.body} />
      </section>
      <button type="button" data-autofocus onClick={onClose}>
        {t('action.close')}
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
  const { t } = useI18n();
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
        {t('compare.previous')}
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
        <Dialog title={t('compare.nothingTitle')} onEscape={close}>
          <p>{NOTHING_TO_COMPARE[result.reason]}</p>
          <button type="button" data-autofocus onClick={close}>
            {t('action.close')}
          </button>
        </Dialog>
      ) : null}
    </>
  );
}
