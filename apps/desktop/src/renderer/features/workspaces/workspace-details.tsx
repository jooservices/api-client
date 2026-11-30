import { Dialog, useI18n } from '@api-client/ui';
import { useState, type ReactNode } from 'react';
import type { Change, WorkspaceView } from './api.js';

export interface DetailsProps {
  readonly workspace: WorkspaceView;
  readonly message: string;
  readonly onChange: (change: Change) => Promise<boolean>;
  readonly onDuplicate: () => Promise<void>;
  readonly onRemove: (confirmation: string) => Promise<boolean>;
}

function DeleteDialog({
  name,
  message,
  onRemove,
  onClose,
}: {
  readonly name: string;
  readonly message: string;
  readonly onRemove: DetailsProps['onRemove'];
  readonly onClose: () => void;
}): ReactNode {
  const { t } = useI18n();
  const [typed, setTyped] = useState('');
  return (
    <Dialog title={t('workspaces.deleteTitle')} onEscape={onClose}>
      <p>{t('workspaces.deleteConfirm', { name })}</p>
      <label>
        {t('workspaces.nameField')}
        <input
          value={typed}
          onChange={(event) => {
            setTyped(event.target.value);
          }}
        />
      </label>
      {message === '' ? null : <p role="alert">{message}</p>}
      <button
        type="button"
        onClick={() => {
          void onRemove(typed).then((ok) => {
            if (ok) onClose();
          });
        }}
      >
        {t('workspaces.deleteTitle')}
      </button>
      <button type="button" data-autofocus onClick={onClose}>
        {t('action.cancel')}
      </button>
    </Dialog>
  );
}

/** Name, description, favourite and tags of the workspace, with duplicate and delete. */
export function WorkspaceDetails({ workspace, message, onChange, onDuplicate, onRemove }: DetailsProps): ReactNode {
  const { t } = useI18n();
  const [name, setName] = useState(workspace.name);
  const [description, setDescription] = useState(workspace.description);
  const [tags, setTags] = useState(workspace.tags.join(', '));
  const [deleting, setDeleting] = useState(false);
  return (
    <section aria-label={t('workspaces.details')}>
      <h2>{workspace.name}</h2>
      {message === '' || deleting ? null : <p role="alert">{message}</p>}
      <label>
        {t('workspaces.nameField')}
        <input
          value={name}
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
      </label>
      <button
        type="button"
        onClick={() => {
          void onChange({ kind: 'rename', name });
        }}
      >
        {t('action.rename')}
      </button>
      <label>
        {t('common.description')}
        <textarea
          value={description}
          onChange={(event) => {
            setDescription(event.target.value);
          }}
        />
      </label>
      <button
        type="button"
        onClick={() => {
          void onChange({ kind: 'description', description });
        }}
      >
        {t('workspaces.saveDescription')}
      </button>
      <button
        type="button"
        aria-pressed={workspace.favourite}
        onClick={() => {
          void onChange({ kind: 'favourite', favourite: !workspace.favourite });
        }}
      >
        {t('workspaces.favourite')}
      </button>
      <label>
        {t('workspaces.tagsComma')}
        <input
          value={tags}
          onChange={(event) => {
            setTags(event.target.value);
          }}
        />
      </label>
      <button
        type="button"
        onClick={() => {
          void onChange({ kind: 'tags', tags: tags.split(',') });
        }}
      >
        {t('workspaces.saveTags')}
      </button>
      <button
        type="button"
        onClick={() => {
          void onDuplicate();
        }}
      >
        {t('action.duplicate')}
      </button>
      <button
        type="button"
        onClick={() => {
          setDeleting(true);
        }}
      >
        {t('action.delete')}
      </button>
      {deleting ? (
        <DeleteDialog
          name={workspace.name}
          message={message}
          onRemove={onRemove}
          onClose={() => {
            setDeleting(false);
          }}
        />
      ) : null}
    </section>
  );
}
