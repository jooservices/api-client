import { fromBulkText, toBulkText } from '@api-client/requests';
import { Dialog, useI18n } from '@api-client/ui';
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
  const { t, formatNumber } = useI18n();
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
    <Dialog title={t('presets.manageTitle')} onEscape={onClose}>
      <ul aria-label={t('headers.presets')}>
        {presets.map((preset) => (
          <li key={preset.id}>
            {t('presets.itemSummary', { name: preset.name, count: formatNumber(preset.headers.length) })}
            <button
              type="button"
              onClick={() => {
                setEditing(preset.id);
                setName(preset.name);
                setText(asText(preset));
                setProblem('');
              }}
            >
              {t('presets.edit', { name: preset.name })}
            </button>
            <button
              type="button"
              onClick={() => {
                void api.remove(preset.id).then(onChanged);
              }}
            >
              {t('presets.delete', { name: preset.name })}
            </button>
          </li>
        ))}
      </ul>
      <label>
        {t('presets.nameLabel')}
        <input
          value={name}
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
      </label>
      <label>
        {t('presets.headersLabel')}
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
        {editing === undefined ? t('presets.create') : t('presets.save')}
      </button>
      <button type="button" onClick={onClose}>
        {t('action.close')}
      </button>
    </Dialog>
  );
}
