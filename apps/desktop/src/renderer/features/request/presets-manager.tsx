import { fromBulkText, toBulkText } from '@api-client/requests';
import { Dialog } from '@api-client/ui';
import { useState, type ReactNode } from 'react';
import type { Preset, PresetsApi } from './presets-api.js';

const MESSAGES: Readonly<Record<string, string>> = {
  NAME_EMPTY: 'Give the preset a name.',
  NAME_TOO_LONG: 'The name is too long.',
  NAME_TAKEN: 'Another preset already has this name.',
  NO_HEADERS: 'Add at least one header.',
  HEADER_NAME_INVALID: 'A header name has characters that are not allowed.',
  NOT_FOUND: 'The preset no longer exists.',
};

const asText = (preset: Preset): string =>
  toBulkText(preset.headers.map((header) => ({ enabled: true, description: '', ...header })));

export interface PresetsManagerProps {
  readonly api: PresetsApi;
  readonly presets: readonly Preset[];
  readonly onChanged: () => void;
  readonly onClose: () => void;
}

/** Manage Presets: create, edit and delete the header presets of the profile. */
export function PresetsManager({ api, presets, onChanged, onClose }: PresetsManagerProps): ReactNode {
  const [editing, setEditing] = useState<string | undefined>(undefined);
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const [problem, setProblem] = useState('');
  const reset = (): void => {
    setEditing(undefined);
    setName('');
    setText('');
    setProblem('');
  };
  const save = (): void => {
    const headers = fromBulkText(text, [])
      .filter((row) => row.enabled)
      .map(({ key, value }) => ({ key, value }));
    void api.save({ ...(editing === undefined ? {} : { id: editing }), name, headers }).then((outcome) => {
      if (outcome.ok) {
        reset();
        onChanged();
      } else {
        setProblem(MESSAGES[outcome.problem] ?? outcome.problem);
      }
    });
  };
  return (
    <Dialog title="Manage Presets" onEscape={onClose}>
      <ul aria-label="Presets">
        {presets.map((preset) => (
          <li key={preset.id}>
            {preset.name} ({String(preset.headers.length)} headers)
            <button
              type="button"
              onClick={() => {
                setEditing(preset.id);
                setName(preset.name);
                setText(asText(preset));
                setProblem('');
              }}
            >
              Edit {preset.name}
            </button>
            <button
              type="button"
              onClick={() => {
                void api.remove(preset.id).then(onChanged);
              }}
            >
              Delete {preset.name}
            </button>
          </li>
        ))}
      </ul>
      <label>
        Preset name
        <input
          value={name}
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
      </label>
      <label>
        Preset headers (one key:value per line)
        <textarea
          rows={5}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
          }}
        />
      </label>
      {problem === '' ? null : <p role="alert">{problem}</p>}
      <button type="button" onClick={save}>
        {editing === undefined ? 'Create preset' : 'Save preset'}
      </button>
      <button type="button" onClick={onClose}>
        Close
      </button>
    </Dialog>
  );
}
