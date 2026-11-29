import { Dialog, useI18n } from '@api-client/ui';
import { useState, type ReactNode } from 'react';
import type { NodeView } from '../collections/api.js';
import { filterPlaces, places } from '../collections/paths.js';

interface SaveChoice {
  readonly parentId: string;
  readonly name: string;
  readonly description: string;
}

export interface SaveDialogProps {
  readonly title: string;
  readonly initialName: string;
  readonly nodes: readonly NodeView[];
  /** Creates a collection (no parent) or a folder; answers the new id. */
  readonly createContainer: (parentId: string | undefined, name: string) => Promise<string | undefined>;
  readonly onSave: (choice: SaveChoice) => void;
  readonly onCancel: () => void;
}

/** Save and Save As: the name, a description and a place in a searchable tree of collections and folders. */
export function SaveDialog({
  title,
  initialName,
  nodes,
  createContainer,
  onSave,
  onCancel,
}: SaveDialogProps): ReactNode {
  const { t } = useI18n();
  const [name, setName] = useState(initialName);
  const [description, setDescription] = useState('');
  const [query, setQuery] = useState('');
  const [target, setTarget] = useState<string | undefined>(undefined);
  const shown = filterPlaces(places(nodes), query);
  const create = async (kind: 'collection' | 'folder'): Promise<void> => {
    const created = await createContainer(
      kind === 'collection' ? undefined : target,
      kind === 'collection' ? 'New Collection' : 'New Folder',
    );
    if (created !== undefined) setTarget(created);
  };
  return (
    <Dialog title={title} onEscape={onCancel}>
      <label>
        {t('request.name')}
        <input
          data-autofocus
          value={name}
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
      </label>
      <label>
        {t('common.description')}
        <textarea
          value={description}
          onChange={(event) => {
            setDescription(event.target.value);
          }}
        />
      </label>
      <input
        type="search"
        aria-label={t('saveDialog.searchPlaces')}
        placeholder={t('saveDialog.searchPlaceholder')}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
        }}
      />
      <div role="radiogroup" aria-label={t('saveDialog.saveTo')}>
        {shown.map((place) => (
          <label key={place.id} style={{ display: 'block', paddingLeft: place.depth * 16 }}>
            <input
              type="radio"
              name="place"
              checked={target === place.id}
              onChange={() => {
                setTarget(place.id);
              }}
            />
            {place.path.join(' / ')}
          </label>
        ))}
        {shown.length === 0 ? <p>{t('saveDialog.noMatch')}</p> : null}
      </div>
      <button type="button" onClick={() => void create('collection')}>
        {t('collections.newCollection')}
      </button>
      <button
        type="button"
        disabled={target === undefined}
        title={target === undefined ? t('saveDialog.chooseFirst') : undefined}
        onClick={() => void create('folder')}
      >
        {t('saveDialog.newFolder')}
      </button>
      <button type="button" onClick={onCancel}>
        {t('action.cancel')}
      </button>
      {target === undefined ? (
        <button type="button" disabled>
          {t('action.save')}
        </button>
      ) : (
        <button
          type="button"
          disabled={name.trim() === ''}
          onClick={() => {
            onSave({ parentId: target, name, description });
          }}
        >
          {t('action.save')}
        </button>
      )}
    </Dialog>
  );
}
