import { Dialog, useI18n } from '@api-client/ui';
import type { ReactNode } from 'react';
import type { Comparison } from './api.js';

type Rows = Comparison['request'];

/** The rows of differences (field, left, right, same or different) of a comparison. */
export function DifferenceTable({ title, rows }: { readonly title: string; readonly rows: Rows }): ReactNode {
  const { t } = useI18n();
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
              <td>{row.same ? t('compare.same') : t('compare.different')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

const MARK = { same: ' ', removed: '-', added: '+' } as const;

function BodyDiff({ lines }: { readonly lines: Comparison['body'] }): ReactNode {
  const { t } = useI18n();
  if (lines === undefined) {
    return <p>{t('compare.bodyUnavailable')}</p>;
  }
  return (
    <pre aria-label={t('compare.bodyDiff')} style={{ overflow: 'auto', maxHeight: 240 }}>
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
  const { t } = useI18n();
  return (
    <Dialog title={t('compare.title')} onEscape={onClose}>
      <p>{t('compare.sides', { left: describe(comparison.left), right: describe(comparison.right) })}</p>
      <DifferenceTable title={t('compare.requestDiff')} rows={comparison.request} />
      <DifferenceTable title={t('compare.responseDiff')} rows={comparison.response} />
      <section aria-label={t('compare.body')}>
        <h3>{t('compare.body')}</h3>
        <BodyDiff lines={comparison.body} />
      </section>
      <button type="button" data-autofocus onClick={onClose}>
        {t('action.close')}
      </button>
    </Dialog>
  );
}
