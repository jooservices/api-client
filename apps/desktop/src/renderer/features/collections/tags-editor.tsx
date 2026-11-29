import { TagChip } from '@api-client/ui';
import { useState, type ReactNode } from 'react';

export interface TagsEditorProps {
  readonly tags: readonly string[];
  /** Called with the new list of tags; the main process normalises it. */
  readonly onChange: (tags: readonly string[]) => void;
}

/** The tags of a collection as coloured chips with a remove button, and a field that adds a tag on Enter or comma. */
export function TagsEditor({ tags, onChange }: TagsEditorProps): ReactNode {
  const [draft, setDraft] = useState('');
  const add = (): void => {
    const text = draft.trim();
    setDraft('');
    if (text !== '') onChange([...tags, text]);
  };
  return (
    <div role="group" aria-label="Tags">
      {tags.length === 0 ? <span>No tags</span> : null}
      {tags.map((tag) => (
        <TagChip
          key={tag}
          tag={tag}
          onRemove={() => {
            onChange(tags.filter((own) => own !== tag));
          }}
        />
      ))}
      <input
        aria-label="Add tag"
        placeholder="Add tag"
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' && event.key !== ',') return;
          event.preventDefault();
          add();
        }}
        onBlur={add}
      />
    </div>
  );
}
