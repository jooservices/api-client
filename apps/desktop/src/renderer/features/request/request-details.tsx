import { Markdown, useI18n } from '@api-client/ui';
import { useState, type ReactNode } from 'react';

export interface RequestInfo {
  readonly id: string;
  readonly createdAt: string;
  readonly modifiedAt: string;
  readonly createdBy: string | undefined;
}

export interface RequestDetailsProps {
  readonly description: string;
  readonly info: RequestInfo;
  readonly onDescription: (text: string) => void;
}

/** The documentation pane (Markdown) and the information of a saved request. */
export function RequestDetails({ description, info, onDescription }: RequestDetailsProps): ReactNode {
  const { t, formatDateTime } = useI18n();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(description);
  return (
    <section aria-label={t('requestDetails.title')}>
      <details>
        <summary>{t('requestDetails.documentation')}</summary>
        {editing ? (
          <>
            <textarea
              aria-label={t('requestDetails.documentationText')}
              value={draft}
              onChange={(event) => {
                setDraft(event.target.value);
              }}
            />
            <button
              type="button"
              onClick={() => {
                onDescription(draft);
                setEditing(false);
              }}
            >
              {t('requestDetails.saveDocumentation')}
            </button>
          </>
        ) : (
          <>
            {description === '' ? <p>{t('requestDetails.noDocumentation')}</p> : <Markdown source={description} />}
            <button
              type="button"
              onClick={() => {
                setDraft(description);
                setEditing(true);
              }}
            >
              {t('requestDetails.editDocumentation')}
            </button>
          </>
        )}
      </details>
      <details>
        <summary>{t('requestDetails.info')}</summary>
        <dl>
          <dt>{t('common.id')}</dt>
          <dd>{info.id}</dd>
          <dt>{t('common.created')}</dt>
          <dd>{formatDateTime(info.createdAt)}</dd>
          <dt>{t('requestDetails.lastModified')}</dt>
          <dd>{formatDateTime(info.modifiedAt)}</dd>
          <dt>{t('requestDetails.createdBy')}</dt>
          <dd>{info.createdBy === undefined || info.createdBy === '' ? t('common.unknown') : info.createdBy}</dd>
        </dl>
      </details>
    </section>
  );
}
