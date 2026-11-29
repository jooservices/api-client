import { useI18n } from '@api-client/ui';
import { useMemo, useState, type ReactNode } from 'react';
import type { VariableRow } from './api.js';

export interface VariablesTableProps {
  /** The variables as they are stored; the table keeps its own edits until Save. */
  readonly variables: readonly VariableRow[];
  /** Saves the table; the answer is the reason it was refused, or undefined when it was saved. */
  readonly onSave: (variables: readonly VariableRow[]) => Promise<string | undefined>;
  readonly onPersistAll: () => Promise<void>;
  readonly onResetAll: () => Promise<void>;
  /** Names the table in the page: "Environment Staging", "Globals". */
  readonly label: string;
}

const PROBLEMS: Readonly<Record<string, string>> = {
  NAME_INVALID: 'A variable name cannot be empty or contain spaces or braces.',
  NAME_TAKEN: 'Two variables have the same name.',
  NO_SCOPE: 'There is nowhere to store these variables.',
  NOT_FOUND: 'This item no longer exists.',
};

const blank = (): VariableRow => ({
  name: '',
  initialValue: '',
  currentValue: '',
  enabled: true,
  description: '',
  type: 'default',
});

/** The text of the bulk edit: one `name: value` line for each variable. */
export function toBulk(rows: readonly VariableRow[]): string {
  return rows.map((row) => `${row.name}: ${row.initialValue}`).join('\n');
}

/** The variables of a bulk edit: a line is a name, a colon and the value; blank lines are skipped. Rows that stay keep their other fields. */
export function fromBulk(text: string, existing: readonly VariableRow[]): VariableRow[] {
  return text
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => {
      const colon = line.indexOf(':');
      const name = (colon < 0 ? line : line.slice(0, colon)).trim();
      const value = colon < 0 ? '' : line.slice(colon + 1).trim();
      const kept = existing.find((row) => row.name === name);
      return kept === undefined
        ? { ...blank(), name, initialValue: value, currentValue: value }
        : {
            ...kept,
            initialValue: value,
            currentValue: kept.currentValue === kept.initialValue ? value : kept.currentValue,
          };
    });
}

const cell = { padding: 'var(--space-1)' } as const;

/** The one table for environments, globals and the variables of a collection: variable, type, initial and current value. */
export function VariablesTable({ variables, onSave, onPersistAll, onResetAll, label }: VariablesTableProps): ReactNode {
  const { t, formatNumber } = useI18n();
  const [rows, setRows] = useState<readonly VariableRow[]>(variables);
  const [filter, setFilter] = useState('');
  const [bulk, setBulk] = useState<string | undefined>(undefined);
  const [problem, setProblem] = useState<string | undefined>(undefined);
  const dirty = JSON.stringify(rows) !== JSON.stringify(variables);
  const shown = useMemo(() => {
    const wanted = filter.trim().toLowerCase();
    return rows
      .map((row, index) => ({ row, index }))
      .filter(({ row }) => wanted === '' || `${row.name} ${row.description}`.toLowerCase().includes(wanted));
  }, [rows, filter]);
  const edit = (index: number, change: Partial<VariableRow>): void => {
    setRows((current) => current.map((row, i) => (i === index ? { ...row, ...change } : row)));
  };
  const save = async (next: readonly VariableRow[]): Promise<void> => {
    const refused = await onSave(next);
    setProblem(refused === undefined ? undefined : (PROBLEMS[refused] ?? 'The variables could not be saved.'));
    if (refused === undefined) setBulk(undefined);
  };
  if (bulk !== undefined) {
    return (
      <section aria-label={t('table.bulkEditAria', { label })}>
        <textarea
          aria-label={t('env.bulkEdit')}
          value={bulk}
          rows={10}
          style={{ width: '100%' }}
          onChange={(event) => {
            setBulk(event.target.value);
          }}
        />
        {problem === undefined ? null : <p role="alert">{problem}</p>}
        <button
          type="button"
          onClick={() => {
            const next = fromBulk(bulk, rows);
            setRows(next);
            void save(next);
          }}
        >
          {t('env.apply')}
        </button>
        <button
          type="button"
          onClick={() => {
            setBulk(undefined);
            setProblem(undefined);
          }}
        >
          {t('env.keyValueEdit')}
        </button>
      </section>
    );
  }
  return (
    <section aria-label={t('env.variablesOf', { label })}>
      <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
        <input
          type="search"
          aria-label={t('env.filterVariables')}
          placeholder={t('env.filterVariables')}
          value={filter}
          onChange={(event) => {
            setFilter(event.target.value);
          }}
        />
        <button
          type="button"
          onClick={() => {
            setBulk(toBulk(rows));
          }}
        >
          {t('env.bulkEdit')}
        </button>
        <button
          type="button"
          onClick={() => {
            void onPersistAll();
          }}
        >
          {t('env.persistAll')}
        </button>
        <button
          type="button"
          onClick={() => {
            void onResetAll();
          }}
        >
          {t('env.resetAll')}
        </button>
      </div>
      <table>
        <thead>
          <tr>
            <th scope="col">{t('table.enabled')}</th>
            <th scope="col">{t('env.colVariable')}</th>
            <th scope="col">{t('env.colType')}</th>
            <th scope="col">{t('env.colInitialValue')}</th>
            <th scope="col">{t('env.colCurrentValue')}</th>
            <th scope="col">{t('common.description')}</th>
            <th scope="col" aria-label={t('action.delete')} />
          </tr>
        </thead>
        <tbody>
          {shown.map(({ row, index }) => (
            <tr key={index}>
              <td style={cell}>
                <input
                  type="checkbox"
                  aria-label={t('env.enabledRow', { name: row.name })}
                  checked={row.enabled}
                  onChange={(event) => {
                    edit(index, { enabled: event.target.checked });
                  }}
                />
              </td>
              <td style={cell}>
                <input
                  aria-label={t('env.variableRow', { row: formatNumber(index + 1) })}
                  value={row.name}
                  onChange={(event) => {
                    edit(index, { name: event.target.value });
                  }}
                />
              </td>
              <td style={cell}>
                <select
                  aria-label={t('env.typeRow', { name: row.name })}
                  value={row.type}
                  disabled
                  title={t('env.secretHint')}
                >
                  <option value="default">{t('env.typeDefault')}</option>
                  <option value="secret">{t('env.typeSecret')}</option>
                </select>
              </td>
              <td style={cell}>
                <input
                  aria-label={t('env.initialValueRow', { name: row.name })}
                  value={row.initialValue}
                  onChange={(event) => {
                    edit(index, { initialValue: event.target.value });
                  }}
                />
              </td>
              <td style={cell}>
                <input
                  aria-label={t('env.currentValueRow', { name: row.name })}
                  value={row.currentValue}
                  onChange={(event) => {
                    edit(index, { currentValue: event.target.value });
                  }}
                />
              </td>
              <td style={cell}>
                <input
                  aria-label={t('env.descriptionRow', { name: row.name })}
                  value={row.description}
                  onChange={(event) => {
                    edit(index, { description: event.target.value });
                  }}
                />
              </td>
              <td style={cell}>
                <button
                  type="button"
                  aria-label={t('env.deleteAria', { name: row.name })}
                  onClick={() => {
                    setRows((current) => current.filter((_, i) => i !== index));
                  }}
                >
                  ×
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {problem === undefined ? null : <p role="alert">{problem}</p>}
      <button
        type="button"
        onClick={() => {
          setRows((current) => [...current, blank()]);
        }}
      >
        {t('env.addVariable')}
      </button>
      <button
        type="button"
        disabled={!dirty}
        onClick={() => {
          void save(rows);
        }}
      >
        {t('action.save')}
      </button>
      {dirty ? <span role="status">{t('tabs.unsaved')}</span> : null}
    </section>
  );
}
