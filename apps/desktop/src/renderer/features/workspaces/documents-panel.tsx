import { Markdown } from '@api-client/ui';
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
  const [title, setTitle] = useState(document.title);
  const [body, setBody] = useState(document.body);
  return (
    <section aria-label={`Document ${document.title}`}>
      <label>
        Document title
        <input
          value={title}
          onChange={(event) => {
            setTitle(event.target.value);
          }}
        />
      </label>
      <label>
        Document text (Markdown)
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
        Save document
      </button>
      <button
        type="button"
        aria-pressed={document.pinned}
        onClick={() => {
          void onPin(document.id);
        }}
      >
        {document.pinned ? 'Pinned' : 'Pin'}
      </button>
      <section aria-label="Preview">
        <Markdown source={body} />
      </section>
    </section>
  );
}

/** The documents of a workspace: create, edit with a Markdown preview, and pin one. */
export function DocumentsPanel({ documents, onCreate, onUpdate, onPin }: DocumentsProps): ReactNode {
  const [title, setTitle] = useState('');
  const [openId, setOpenId] = useState('');
  const open = documents.find((document) => document.id === openId);
  return (
    <section aria-label="Documents">
      <h3>Documents</h3>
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
              {document.pinned ? ' (pinned)' : ''}
            </button>
          </li>
        ))}
      </ul>
      <label>
        New document title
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
        Create document
      </button>
      {open === undefined ? null : (
        <Editor key={open.id + String(open.pinned)} document={open} onUpdate={onUpdate} onPin={onPin} />
      )}
    </section>
  );
}
