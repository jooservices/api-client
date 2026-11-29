import { Dialog, useI18n } from '@api-client/ui';
import { useState, type ReactNode } from 'react';
import type { Template, WorkspaceLists, WorkspaceView } from './api.js';

export interface MenuProps {
  readonly lists: WorkspaceLists;
  readonly selectedId: string;
  readonly filter: string;
  readonly message: string;
  readonly onFilter: (filter: string) => void;
  readonly onSelect: (id: string) => void;
  readonly onCreate: (input: { name: string; description: string; template: Template }) => Promise<boolean>;
}

const TEMPLATE_CHOICES: readonly { readonly id: Template; readonly label: string }[] = [
  { id: 'blank', label: 'Blank' },
  { id: 'api-testing', label: 'API testing' },
  { id: 'api-design', label: 'API design' },
  { id: 'mock-first', label: 'Mock-first' },
];

function Entries({
  title,
  items,
  selectedId,
  onSelect,
}: {
  readonly title: string;
  readonly items: readonly WorkspaceView[];
  readonly selectedId: string;
  readonly onSelect: (id: string) => void;
}): ReactNode {
  return (
    <section aria-label={title}>
      <h3>{title}</h3>
      <ul>
        {items.map((workspace) => (
          <li key={workspace.id}>
            <button
              type="button"
              aria-current={workspace.id === selectedId}
              onClick={() => {
                onSelect(workspace.id);
              }}
            >
              {workspace.favourite ? '★ ' : ''}
              {workspace.name}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function CreateDialog({
  message,
  onCreate,
  onClose,
}: {
  readonly message: string;
  readonly onCreate: MenuProps['onCreate'];
  readonly onClose: () => void;
}): ReactNode {
  const { t } = useI18n();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [template, setTemplate] = useState<Template>('blank');
  return (
    <Dialog title={t('workspaces.create')} onEscape={onClose}>
      <label>
        {t('common.name')}
        <input
          value={name}
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
      </label>
      <label>
        {t('workspaces.descriptionOptional')}
        <input
          value={description}
          onChange={(event) => {
            setDescription(event.target.value);
          }}
        />
      </label>
      <label>
        {t('workspaces.template')}
        <select
          value={template}
          onChange={(event) => {
            setTemplate(event.target.value as Template);
          }}
        >
          {TEMPLATE_CHOICES.map((choice) => (
            <option key={choice.id} value={choice.id}>
              {choice.label}
            </option>
          ))}
        </select>
      </label>
      {message === '' ? null : <p role="alert">{message}</p>}
      <button
        type="button"
        onClick={() => {
          void onCreate({ name, description, template }).then((ok) => {
            if (ok) onClose();
          });
        }}
      >
        {t('action.create')}
      </button>
      <button type="button" onClick={onClose}>
        {t('action.cancel')}
      </button>
    </Dialog>
  );
}

/** The Workspaces menu: recent and all workspaces with a filter, and Create workspace. */
export function WorkspaceMenu(props: MenuProps): ReactNode {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const choose = (id: string): void => {
    props.onSelect(id);
    setOpen(false);
  };
  return (
    <nav aria-label={t('workspaces.title')}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
        }}
      >
        {t('workspaces.title')}
      </button>
      {open ? (
        <div role="group" aria-label={t('workspaces.menu')}>
          <label>
            {t('workspaces.filter')}
            <input
              value={props.filter}
              onChange={(event) => {
                props.onFilter(event.target.value);
              }}
            />
          </label>
          <Entries
            title={t('home.recent')}
            items={props.lists.recent}
            selectedId={props.selectedId}
            onSelect={choose}
          />
          <Entries
            title={t('workspaces.all')}
            items={props.lists.all}
            selectedId={props.selectedId}
            onSelect={choose}
          />
          <button
            type="button"
            onClick={() => {
              setCreating(true);
              setOpen(false);
            }}
          >
            {t('workspaces.create')}
          </button>
        </div>
      ) : null}
      {creating ? (
        <CreateDialog
          message={props.message}
          onCreate={props.onCreate}
          onClose={() => {
            setCreating(false);
          }}
        />
      ) : null}
    </nav>
  );
}
