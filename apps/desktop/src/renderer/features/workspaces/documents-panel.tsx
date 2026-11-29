import { Markdown, useI18n } from '@api-client/ui';
import { useState, type ReactNode } from 'react';
import type { DocumentView } from './api.js';

export interface DocumentsProps {
  readonly documents: readonly DocumentView[];
  readonly onCreate: (title: string, body: string) => Promise<void>;
  readonly onUpdate: (id: string, title: string, body: string) => Promise<void>;
  readonly onPin: (id: string) => Promise<void>;
}

function Editor({
  document,
  onUpdate,
  onPin,
}: {
  readonly document: DocumentView;
  readonly onUpdate: DocumentsProps['onUpdate'];
  readonly onPin: DocumentsProps['onPin'];
}): ReactNode {
  const { t } = useI18n();
  const [title, setTitle] = useState(document.title);
  const [body, setBody] = useState(document.body);
  return (
    <section aria-label={t('documents.aria', { title: document.title })}>
      <label>
        {t('documents.titleField')}
        <input
          value={title}
          onChange={(event) => {
            setTitle(event.target.value);
          }}
        />
      </label>
      <label>
        {t('documents.textField')}
        <textarea
          value={body}
          onChange={(event) => {
            setBody(event.target.value);
          }}
        />
      </label>
      <button
        type="button"
        onClick={() => {
          void onUpdate(document.id, title, body);
        }}
      >
        {t('documents.save')}
      </button>
      <button
        type="button"
        aria-pressed={document.pinned}
        onClick={() => {
          void onPin(document.id);
        }}
      >
        {document.pinned ? t('documents.pinned') : t('documents.pin')}
      </button>
      <section aria-label={t('documents.preview')}>
        <Markdown source={body} />
      </section>
    </section>
  );
}

/** The documents of a workspace: create, edit with a Markdown preview, and pin one. */
export function DocumentsPanel({ documents, onCreate, onUpdate, onPin }: DocumentsProps): ReactNode {
  const { t } = useI18n();
  const [title, setTitle] = useState('');
  const [openId, setOpenId] = useState('');
  const open = documents.find((document) => document.id === openId);
  return (
    <section aria-label={t('documents.heading')}>
      <h3>{t('documents.heading')}</h3>
      <ul>
        {documents.map((document) => (
          <li key={document.id}>
            <button
              type="button"
              onClick={() => {
                setOpenId(document.id);
              }}
            >
              {document.title}
              {document.pinned ? t('documents.pinnedSuffix') : ''}
            </button>
          </li>
        ))}
      </ul>
      <label>
        {t('documents.newTitle')}
        <input
          value={title}
          onChange={(event) => {
            setTitle(event.target.value);
          }}
        />
      </label>
      <button
        type="button"
        onClick={() => {
          void onCreate(title, '').then(() => {
            setTitle('');
          });
        }}
      >
        {t('documents.create')}
      </button>
      {open === undefined ? null : (
        <Editor key={open.id + String(open.pinned)} document={open} onUpdate={onUpdate} onPin={onPin} />
      )}
    </section>
  );
}
