import { useI18n } from '@api-client/ui';
import { useState, type ReactNode } from 'react';
import type { SettingDefinition, SettingValue } from './api.js';
import { settingsLabels } from './copy.js';
import { WorkingDirectoryControl, type WorkingDirectoryAccess } from './working-directory-control.js';

export interface OptionControlProps {
  readonly definition: SettingDefinition;
  readonly value: SettingValue;
  /** Resolves to whether the value was accepted. */
  readonly onChange: (value: SettingValue) => Promise<boolean>;
}

/** An option typed in a box: it applies when the box loses the focus or Enter is pressed; a refused value is undone. */
function TypedControl({ definition, value, onChange }: OptionControlProps): ReactNode {
  const { t } = useI18n();
  const { key, kind } = definition;
  const text = settingsLabels(t)[key]?.label ?? key;
  const [draft, setDraft] = useState<string | undefined>(undefined);
  const shown = draft ?? String(value);
  const commit = (): void => {
    if (draft === undefined) return;
    const next = kind.kind === 'integer' ? Number(draft) : draft;
    void onChange(next).then(() => {
      setDraft(undefined);
    });
  };
  return (
    <label>
      {text}
      <input
        type={kind.kind === 'integer' ? 'number' : 'text'}
        value={shown}
        min={kind.kind === 'integer' ? kind.min : undefined}
        max={kind.kind === 'integer' ? kind.max : undefined}
        onChange={(event) => {
          setDraft(event.target.value);
        }}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') commit();
        }}
      />
    </label>
  );
}

/** One option of the General or Update tab with the control of its kind; toggles and choices apply at once. */
export function OptionControl(
  props: OptionControlProps & { readonly workingDirectory?: WorkingDirectoryAccess | undefined },
): ReactNode {
  const { t } = useI18n();
  const { definition, value, onChange } = props;
  const label = settingsLabels(t)[definition.key];
  const text = label?.label ?? definition.key;
  const hint = label?.hint;
  const { kind } = definition;
  let control: ReactNode;
  if (kind.kind === 'boolean') {
    control = (
      <label>
        <input
          type="checkbox"
          checked={value === true}
          onChange={(event) => {
            void onChange(event.target.checked);
          }}
        />
        {text}
      </label>
    );
  } else if (kind.kind === 'choice') {
    control = (
      <label>
        {text}
        <select
          value={String(value)}
          onChange={(event) => {
            void onChange(event.target.value);
          }}
        >
          {kind.options.map((option) => (
            <option key={option} value={option}>
              {label?.choices?.[option] ?? option}
            </option>
          ))}
        </select>
      </label>
    );
  } else if (definition.key === 'workingDirectory.path' && props.workingDirectory !== undefined) {
    control = <WorkingDirectoryControl {...props} access={props.workingDirectory} />;
  } else {
    control = <TypedControl {...props} />;
  }
  return (
    <div style={{ display: 'grid', gap: 'var(--space-1)', marginBottom: 'var(--space-2)' }}>
      {control}
      {hint === undefined ? null : <small style={{ color: 'var(--color-muted)' }}>{hint}</small>}
    </div>
  );
}
