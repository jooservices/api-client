import { useI18n } from '@api-client/ui';
import { useEffect, useState, type ReactNode } from 'react';
import type { Outcome } from '../collections/api.js';
import type { PresetsApi } from '../request/presets-api.js';
import type { ExampleDraftView, ExampleView, ExamplesApi } from './api.js';
import { ExampleEditor } from './example-editor.js';

export interface ExamplesPanelProps {
  readonly api: ExamplesApi;
  readonly requestId: string;
  /** Changes when an example was added elsewhere (Save as example), so that the list is read again. */
  readonly refreshKey: number;
  readonly customMethods: readonly string[];
  readonly onRememberMethod: (method: string) => void;
  readonly presets?: PresetsApi | undefined;
  readonly chooseFiles?: ((multiple: boolean) => Promise<readonly string[]>) | undefined;
  /** Opens the request of an example in a new tab and sends it. */
  readonly onTry: (example: { readonly title: string; readonly request: string }) => void;
}

interface Editing {
  /** The example being edited; none for a new one. */
  readonly id: string | undefined;
  readonly draft: ExampleDraftView;
}

interface RowActions {
  readonly onEdit: () => void;
  readonly onRename: () => void;
  readonly onDuplicate: () => void;
  readonly onDelete: () => void;
  readonly onTry: () => void;
}

function Button({
  label,
  name,
  onClick,
}: {
  readonly label: string;
  readonly name: string;
  readonly onClick: () => void;
}): ReactNode {
  return (
    <button type="button" aria-label={`${label} ${name}`} onClick={onClick}>
      {label}
    </button>
  );
}

/** One example: its name, status and description with the actions on it. */
function Row({ example, actions }: { readonly example: ExampleView; readonly actions: RowActions }): ReactNode {
  const { t } = useI18n();
  const { name } = example;
  return (
    <>
      <strong>{name}</strong> {String(example.response.status)} {example.response.statusText}
      {example.description === '' ? null : <em> {example.description}</em>}
      <Button label={t('action.edit')} name={name} onClick={actions.onEdit} />
      <Button label={t('action.rename')} name={name} onClick={actions.onRename} />
      <Button label={t('action.duplicate')} name={name} onClick={actions.onDuplicate} />
      <Button label={t('action.delete')} name={name} onClick={actions.onDelete} />
      <Button label={t('examples.try')} name={name} onClick={actions.onTry} />
    </>
  );
}

/** The name of an example being renamed, with Save and Cancel. */
function RenameRow({
  name,
  onChange,
  onSave,
  onCancel,
}: {
  readonly name: string;
  readonly onChange: (name: string) => void;
  readonly onSave: () => void;
  readonly onCancel: () => void;
}): ReactNode {
  const { t } = useI18n();
  return (
    <>
      <input
        aria-label={t('examples.newName')}
        value={name}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
      <button type="button" onClick={onSave}>
        {t('examples.saveName')}
      </button>
      <button type="button" onClick={onCancel}>
        {t('examples.cancelRename')}
      </button>
    </>
  );
}

/** The examples of a saved request: add, edit, rename, duplicate, delete and Try. */
export function ExamplesPanel(props: ExamplesPanelProps): ReactNode {
  const { t } = useI18n();
  const { api, requestId, refreshKey } = props;
  const [examples, setExamples] = useState<readonly ExampleView[]>([]);
  const [version, setVersion] = useState(0);
  const [editing, setEditing] = useState<Editing | undefined>(undefined);
  const [renaming, setRenaming] = useState<{ readonly id: string; readonly name: string } | undefined>(undefined);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    let current = true;
    void api.list(requestId).then((listed) => {
      if (current && listed.ok) setExamples(listed.value);
    });
    return () => {
      current = false;
    };
  }, [api, requestId, refreshKey, version]);
  const reload = (): void => {
    setVersion((value) => value + 1);
  };
  /** Runs an action, shows the refusal if there is one, and reads the list again; true when it was done. */
  const run = async (action: () => Promise<Outcome<unknown>>): Promise<boolean> => {
    const result = await action();
    setNotice(result.ok ? '' : result.message);
    reload();
    return result.ok;
  };
  const save = async (draft: ExampleDraftView): Promise<string | undefined> => {
    const result = await (editing?.id === undefined ? api.create(requestId, draft) : api.update(editing.id, draft));
    if (!result.ok) return result.message;
    setEditing(undefined);
    reload();
    return undefined;
  };
  const actionsOf = (example: ExampleView): RowActions => ({
    onEdit: () => {
      setEditing({ id: example.id, draft: example });
    },
    onRename: () => {
      setRenaming({ id: example.id, name: example.name });
    },
    onDuplicate: () => {
      void run(() => api.duplicate(example.id));
    },
    onDelete: () => {
      void run(() => api.remove(example.id));
    },
    onTry: () => {
      void api.tryExample(example.id).then((tried) => {
        if (tried.ok) props.onTry(tried.value);
        else setNotice(tried.message);
      });
    },
  });
  return (
    <section aria-label={t('examples.title')}>
      <h3>{t('examples.title')}</h3>
      <button
        type="button"
        onClick={() => {
          void api.blank(requestId).then((blank) => {
            if (blank.ok) setEditing({ id: undefined, draft: blank.value });
            else setNotice(blank.message);
          });
        }}
      >
        {t('examples.add')}
      </button>
      {examples.length === 0 ? <p>{t('examples.empty')}</p> : null}
      <ul>
        {examples.map((example) => (
          <li key={example.id}>
            {renaming?.id === example.id ? (
              <RenameRow
                name={renaming.name}
                onChange={(name) => {
                  setRenaming({ id: example.id, name });
                }}
                onSave={() => {
                  void run(() => api.rename(example.id, renaming.name)).then((done) => {
                    if (done) setRenaming(undefined);
                  });
                }}
                onCancel={() => {
                  setRenaming(undefined);
                }}
              />
            ) : (
              <Row example={example} actions={actionsOf(example)} />
            )}
          </li>
        ))}
      </ul>
      {notice === '' ? null : <p role="alert">{notice}</p>}
      {editing === undefined ? null : (
        <ExampleEditor
          title={editing.id === undefined ? t('examples.add') : t('examples.edit')}
          initial={editing.draft}
          customMethods={props.customMethods}
          onRememberMethod={props.onRememberMethod}
          presets={props.presets}
          chooseFiles={props.chooseFiles}
          onSave={save}
          onCancel={() => {
            setEditing(undefined);
          }}
        />
      )}
    </section>
  );
}
