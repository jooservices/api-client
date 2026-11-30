import { Dialog, useI18n } from '@api-client/ui';
import { useState, type ReactNode } from 'react';
import { ENVIRONMENT_COLOR_NAMES, type EnvironmentView, type VariableRow } from './api.js';
import { colorOf } from './colors.js';
import { VariablesTable } from './variables-table.js';

type Save = (variables: readonly VariableRow[]) => Promise<string | undefined>;

/** A protected environment always shows the danger colour, whatever colour it was given. */
export const PROTECTED_COLOR = colorOf('red');

export function ColorDot({
  color,
  protectedEnv = false,
}: {
  readonly color: EnvironmentView['color'];
  readonly protectedEnv?: boolean;
}): ReactNode {
  const css = protectedEnv ? PROTECTED_COLOR : colorOf(color);
  return (
    <span
      aria-hidden="true"
      style={{
        display: 'inline-block',
        width: 10,
        height: 10,
        borderRadius: 5,
        marginRight: 6,
        background: css ?? 'transparent',
        border: `1px solid ${css ?? 'var(--color-border)'}`,
      }}
    />
  );
}

/** The word that says an environment is protected, so the colour is not the only sign. */
export function ProtectedBadge({ environment }: { readonly environment: EnvironmentView }): ReactNode {
  const { t } = useI18n();
  return environment.protected ? (
    <span style={{ color: PROTECTED_COLOR, marginLeft: 6, fontWeight: 600 }}>{t('env.protectedBadge')}</span>
  ) : null;
}

export interface EditorProps {
  readonly environment: EnvironmentView;
  readonly onRename: (name: string) => Promise<string | undefined>;
  readonly onColor: (color: string) => void;
  readonly onProtected: (value: boolean) => void;
  readonly onSave: Save;
  readonly onPersistAll: () => Promise<void>;
  readonly onResetAll: () => Promise<void>;
  readonly onClose: () => void;
}

/** One environment: its name, its colour and the table of its variables. */
export function EnvironmentEditor({
  environment,
  onRename,
  onColor,
  onProtected,
  onSave,
  onPersistAll,
  onResetAll,
  onClose,
}: EditorProps): ReactNode {
  const { t } = useI18n();
  const [name, setName] = useState(environment.name);
  const [problem, setProblem] = useState<string | undefined>(undefined);
  const heading = t('env.heading', { name: environment.name });
  return (
    <Dialog title={heading} onEscape={onClose}>
      <label>
        {t('common.name')}
        <input
          value={name}
          onChange={(event) => {
            setName(event.target.value);
          }}
          onBlur={() => {
            if (name === environment.name) return;
            void onRename(name).then((refused) => {
              setProblem(refused);
            });
          }}
        />
      </label>
      <label>
        {t('env.colour')}
        <select
          value={environment.color}
          onChange={(event) => {
            onColor(event.target.value);
          }}
        >
          {ENVIRONMENT_COLOR_NAMES.map((color) => (
            <option key={color} value={color}>
              {color}
            </option>
          ))}
        </select>
      </label>
      <label>
        <input
          type="checkbox"
          checked={environment.protected}
          onChange={(event) => {
            onProtected(event.target.checked);
          }}
        />
        {t('env.protectedCheckbox')}
      </label>
      {problem === undefined ? null : <p role="alert">{problem}</p>}
      <VariablesTable
        key={JSON.stringify(environment.variables)}
        label={heading}
        variables={environment.variables}
        onSave={onSave}
        onPersistAll={onPersistAll}
        onResetAll={onResetAll}
      />
      <button type="button" onClick={onClose}>
        {t('action.close')}
      </button>
    </Dialog>
  );
}

export interface GlobalsEditorProps {
  readonly variables: readonly VariableRow[];
  readonly onSave: Save;
  readonly onPersistAll: () => Promise<void>;
  readonly onResetAll: () => Promise<void>;
  readonly onClose: () => void;
}

/** The globals of the workspace, edited like an environment. */
export function GlobalsEditor({ variables, onSave, onPersistAll, onResetAll, onClose }: GlobalsEditorProps): ReactNode {
  const { t } = useI18n();
  const label = t('env.globals');
  return (
    <Dialog title={label} onEscape={onClose}>
      <VariablesTable
        key={JSON.stringify(variables)}
        label={label}
        variables={variables}
        onSave={onSave}
        onPersistAll={onPersistAll}
        onResetAll={onResetAll}
      />
      <button type="button" onClick={onClose}>
        {t('action.close')}
      </button>
    </Dialog>
  );
}

function QuickRows({
  title,
  rows,
  onSave,
}: {
  readonly title: string;
  readonly rows: readonly VariableRow[];
  readonly onSave: Save;
}): ReactNode {
  const { t } = useI18n();
  const [drafts, setDrafts] = useState<Readonly<Record<string, string>>>({});
  return (
    <section aria-label={title}>
      <h3>{title}</h3>
      {rows.length === 0 ? <p>{t('env.noVariables')}</p> : null}
      {rows.map((row) => (
        <label key={row.name} style={{ display: 'block' }}>
          {row.name}
          <input
            aria-label={t('env.quickRowAria', { title, name: row.name })}
            value={drafts[row.name] ?? row.currentValue}
            onChange={(event) => {
              setDrafts((current) => ({ ...current, [row.name]: event.target.value }));
            }}
            onBlur={() => {
              const value = drafts[row.name];
              if (value === undefined || value === row.currentValue) return;
              void onSave(rows.map((other) => (other.name === row.name ? { ...other, currentValue: value } : other)));
            }}
          />
        </label>
      ))}
    </section>
  );
}

export interface QuickLookProps {
  /** The active environment and how to save it; none when no environment is active. */
  readonly environment: { readonly view: EnvironmentView; readonly onSave: Save } | undefined;
  readonly globals: readonly VariableRow[];
  readonly onSaveGlobals: Save;
  readonly onClose: () => void;
}

/** The active environment and the globals at a glance, with the current values editable in place. */
export function QuickLook({ environment, globals, onSaveGlobals, onClose }: QuickLookProps): ReactNode {
  const { t } = useI18n();
  return (
    <Dialog title={t('env.quickLookTitle')} onEscape={onClose}>
      {environment === undefined ? (
        <p>{t('env.noActive')}</p>
      ) : (
        <QuickRows
          title={t('env.heading', { name: environment.view.name })}
          rows={environment.view.variables}
          onSave={environment.onSave}
        />
      )}
      <QuickRows title={t('env.globals')} rows={globals} onSave={onSaveGlobals} />
      <button type="button" onClick={onClose}>
        {t('action.close')}
      </button>
    </Dialog>
  );
}
