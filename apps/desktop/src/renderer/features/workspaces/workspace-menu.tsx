import { Dialog } from '@api-client/ui';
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
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [template, setTemplate] = useState<Template>('blank');
  return (
    <Dialog title="Create workspace" onEscape={onClose}>
      <label>
        Name
        <input
          value={name}
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
      </label>
      <label>
        Description (optional)
        <input
          value={description}
          onChange={(event) => {
            setDescription(event.target.value);
          }}
        />
      </label>
      <label>
        Template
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
        Create
      </button>
      <button type="button" onClick={onClose}>
        Cancel
      </button>
    </Dialog>
  );
}

/** The Workspaces menu: recent and all workspaces with a filter, and Create workspace. */
export function WorkspaceMenu(props: MenuProps): ReactNode {
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const choose = (id: string): void => {
    props.onSelect(id);
    setOpen(false);
  };
  return (
    <nav aria-label="Workspaces">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
        }}
      >
        Workspaces
      </button>
      {open ? (
        <div role="group" aria-label="Workspaces menu">
          <label>
            Filter workspaces
            <input
              value={props.filter}
              onChange={(event) => {
                props.onFilter(event.target.value);
              }}
            />
          </label>
          <Entries title="Recent" items={props.lists.recent} selectedId={props.selectedId} onSelect={choose} />
          <Entries title="All workspaces" items={props.lists.all} selectedId={props.selectedId} onSelect={choose} />
          <button
            type="button"
            onClick={() => {
              setCreating(true);
              setOpen(false);
            }}
          >
            Create workspace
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
