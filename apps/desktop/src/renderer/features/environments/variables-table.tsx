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
      <section aria-label={`${label} bulk edit`}>
        <textarea
          aria-label="Bulk edit"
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
          Apply
        </button>
        <button
          type="button"
          onClick={() => {
            setBulk(undefined);
            setProblem(undefined);
          }}
        >
          Key-value edit
        </button>
      </section>
    );
  }
  return (
    <section aria-label={`${label} variables`}>
      <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
        <input
          type="search"
          aria-label="Filter variables"
          placeholder="Filter variables"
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
          Bulk edit
        </button>
        <button
          type="button"
          onClick={() => {
            void onPersistAll();
          }}
        >
          Persist all
        </button>
        <button
          type="button"
          onClick={() => {
            void onResetAll();
          }}
        >
          Reset all
        </button>
      </div>
      <table>
        <thead>
          <tr>
            <th scope="col">Enabled</th>
            <th scope="col">Variable</th>
            <th scope="col">Type</th>
            <th scope="col">Initial value</th>
            <th scope="col">Current value</th>
            <th scope="col">Description</th>
            <th scope="col" aria-label="Delete" />
          </tr>
        </thead>
        <tbody>
          {shown.map(({ row, index }) => (
            <tr key={index}>
              <td style={cell}>
                <input
                  type="checkbox"
                  aria-label={`Enabled ${row.name}`}
                  checked={row.enabled}
                  onChange={(event) => {
                    edit(index, { enabled: event.target.checked });
                  }}
                />
              </td>
              <td style={cell}>
                <input
                  aria-label={`Variable ${String(index + 1)}`}
                  value={row.name}
                  onChange={(event) => {
                    edit(index, { name: event.target.value });
                  }}
                />
              </td>
              <td style={cell}>
                <select
                  aria-label={`Type ${row.name}`}
                  value={row.type}
                  disabled
                  title="Secret variables arrive with the vault"
                >
                  <option value="default">default</option>
                  <option value="secret">secret</option>
                </select>
              </td>
              <td style={cell}>
                <input
                  aria-label={`Initial value ${row.name}`}
                  value={row.initialValue}
                  onChange={(event) => {
                    edit(index, { initialValue: event.target.value });
                  }}
                />
              </td>
              <td style={cell}>
                <input
                  aria-label={`Current value ${row.name}`}
                  value={row.currentValue}
                  onChange={(event) => {
                    edit(index, { currentValue: event.target.value });
                  }}
                />
              </td>
              <td style={cell}>
                <input
                  aria-label={`Description ${row.name}`}
                  value={row.description}
                  onChange={(event) => {
                    edit(index, { description: event.target.value });
                  }}
                />
              </td>
              <td style={cell}>
                <button
                  type="button"
                  aria-label={`Delete ${row.name}`}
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
        Add variable
      </button>
      <button
        type="button"
        disabled={!dirty}
        onClick={() => {
          void save(rows);
        }}
      >
        Save
      </button>
      {dirty ? <span role="status">Unsaved changes</span> : null}
    </section>
  );
}
