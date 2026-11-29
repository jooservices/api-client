import { Markdown } from '@api-client/ui';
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

const when = (iso: string): string => new Date(iso).toLocaleString();

/** The documentation pane (Markdown) and the information of a saved request. */
export function RequestDetails({ description, info, onDescription }: RequestDetailsProps): ReactNode {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(description);
  return (
    <section aria-label="Request details">
      <details>
        <summary>Documentation</summary>
        {editing ? (
          <>
            <textarea
              aria-label="Documentation text"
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
              Save documentation
            </button>
          </>
        ) : (
          <>
            {description === '' ? <p>No documentation yet.</p> : <Markdown source={description} />}
            <button
              type="button"
              onClick={() => {
                setDraft(description);
                setEditing(true);
              }}
            >
              Edit documentation
            </button>
          </>
        )}
      </details>
      <details>
        <summary>Info</summary>
        <dl>
          <dt>ID</dt>
          <dd>{info.id}</dd>
          <dt>Created</dt>
          <dd>{when(info.createdAt)}</dd>
          <dt>Last modified</dt>
          <dd>{when(info.modifiedAt)}</dd>
          <dt>Created by</dt>
          <dd>{info.createdBy === undefined || info.createdBy === '' ? 'Unknown' : info.createdBy}</dd>
        </dl>
      </details>
    </section>
  );
}
