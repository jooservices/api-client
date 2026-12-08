import { useI18n } from '@api-client/ui';
import { referencesIn } from '@api-client/variables';
import { useEffect, useState, type ReactNode } from 'react';
import type { VariablesApi, Where } from './api.js';

/** How long the request has to stay unchanged before it is checked again. */
const CHECK_DELAY_MS = 300;

export interface UndefinedVariablesProps {
  readonly api: VariablesApi;
  readonly where: Where;
  /** The strings of the request that may hold `{{names}}`. */
  readonly texts: readonly string[];
  /** Changes when a variable was created, so the check runs again. */
  readonly refreshKey: number;
  readonly onCreate: (name: string) => void;
  /** The names that exist but have no value; they are listed after the undefined ones. */
  readonly empty?: readonly string[];
  /** The URL of the request, so that Remove from URL is offered only for a name that is in it. */
  readonly url?: string;
  readonly onRemoveFromUrl?: (name: string) => void;
}

interface Row {
  readonly name: string;
  readonly empty: boolean;
}

/**
 * The warning line under the URL bar: every `{{name}}` that no scope defines and every one that has no value. The
 * request is still sent as written; a name can be created (when undefined) or removed from the URL.
 */
export function UndefinedVariables({
  api,
  where,
  texts,
  refreshKey,
  onCreate,
  empty = [],
  url = '',
  onRemoveFromUrl,
}: UndefinedVariablesProps): ReactNode {
  const { t } = useI18n();
  const [names, setNames] = useState<readonly string[]>([]);
  const key = JSON.stringify(texts);
  const { workspaceId, elementId } = where;
  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => {
      void api.undefinedIn({ workspaceId, elementId }, JSON.parse(key) as string[]).then((found) => {
        if (current) setNames(found);
      });
    }, CHECK_DELAY_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [api, workspaceId, elementId, key, refreshKey]);
  const rows: Row[] = [
    ...names.map((name) => ({ name, empty: false })),
    ...empty.map((name) => ({ name, empty: true })),
  ];
  if (rows.length === 0) return null;
  const inUrl = new Set(referencesIn([url]));
  return (
    <section aria-label={t('variables.undefinedLabel')} role="status">
      {rows.map((row) => {
        const token = `{{${row.name}}}`;
        return (
          <p key={`${row.empty ? 'empty' : 'undefined'}:${row.name}`}>
            <strong>{t('variables.warningPrefix')}</strong>{' '}
            <span>{t(row.empty ? 'variables.emptyNotice' : 'variables.undefinedNotice', { token })}</span>{' '}
            {row.empty ? null : (
              <button
                type="button"
                aria-label={t('variables.createAria', { name: row.name })}
                onClick={() => {
                  onCreate(row.name);
                }}
              >
                {t('action.create')}
              </button>
            )}
            {inUrl.has(row.name) && onRemoveFromUrl !== undefined ? (
              <button
                type="button"
                aria-label={t('variables.removeAria', { token })}
                onClick={() => {
                  onRemoveFromUrl(row.name);
                }}
              >
                {t('variables.removeFromUrl')}
              </button>
            ) : null}
          </p>
        );
      })}
    </section>
  );
}
