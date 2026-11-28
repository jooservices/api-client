import { MenuButton } from '@api-client/ui';
import { fromBulkText, toBulkText, type Param } from '@api-client/requests';
import { useState, type ReactNode } from 'react';

const BLANK: Param = { enabled: true, key: '', value: '', description: '' };

export interface KeyValueTableProps {
  /** Names the table for assistive technology, for example "Query Params". */
  readonly label: string;
  readonly rows: readonly Param[];
  readonly onChange: (rows: readonly Param[]) => void;
  /** Names and common values offered while typing (the Headers tab). */
  readonly suggestions?: Suggestions;
}

export interface Suggestions {
  readonly keys: readonly string[];
  readonly values: (key: string) => readonly string[];
}

const isBlank = (row: Param): boolean => row.key === '' && row.value === '' && row.description === '';

/**
 * The table of key-value pairs shared by params, headers and form data: enable checkbox, key, value and description
 * (hideable), a row that is always empty at the end, and a bulk edit view of `key:value` lines.
 */
export function KeyValueTable({ label, rows, onChange, suggestions }: KeyValueTableProps): ReactNode {
  const keyList = `${label}-names`;
  const [bulk, setBulk] = useState(false);
  const [text, setText] = useState('');
  const [description, setDescription] = useState(true);
  const view = [...rows, BLANK];
  const update = (index: number, patch: Partial<Param>): void => {
    const changed = view.map((row, position) => (position === index ? { ...row, ...patch } : row));
    onChange(changed.filter((row, position) => position < rows.length || !isBlank(row)));
  };
  const toggle = (): void => {
    setText(toBulkText(rows));
    setBulk(!bulk);
  };
  const columns = (
    <MenuButton
      label={`${label} columns`}
      items={[
        {
          label: description ? 'Hide the Description column' : 'Show the Description column',
          onSelect: () => {
            setDescription(!description);
          },
        },
      ]}
    >
      …
    </MenuButton>
  );
  if (bulk) {
    return (
      <section aria-label={label}>
        <button type="button" onClick={toggle}>
          Key-Value Edit
        </button>
        <textarea
          aria-label={`${label} bulk edit`}
          rows={8}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            onChange(fromBulkText(event.target.value, rows));
          }}
        />
      </section>
    );
  }
  return (
    <section aria-label={label}>
      <button type="button" onClick={toggle}>
        Bulk Edit
      </button>
      {columns}
      {suggestions === undefined ? null : (
        <datalist id={keyList}>
          {suggestions.keys.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      )}
      <table>
        <thead>
          <tr>
            <th scope="col">
              <span className="visually-hidden">Enabled</span>
            </th>
            <th scope="col">Key</th>
            <th scope="col">Value</th>
            {description ? <th scope="col">Description</th> : null}
            <th scope="col">
              <span className="visually-hidden">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {view.map((row, index) => (
            <tr key={index}>
              <td>
                <input
                  type="checkbox"
                  aria-label={`Enable row ${String(index + 1)}`}
                  checked={row.enabled}
                  onChange={(event) => {
                    update(index, { enabled: event.target.checked });
                  }}
                />
              </td>
              <td>
                <input
                  aria-label={`Key ${String(index + 1)}`}
                  placeholder="Key"
                  value={row.key}
                  {...(suggestions === undefined ? {} : { list: keyList })}
                  onChange={(event) => {
                    update(index, { key: event.target.value });
                  }}
                />
              </td>
              <td>
                <input
                  aria-label={`Value ${String(index + 1)}`}
                  placeholder="Value"
                  value={row.value}
                  {...(suggestions === undefined ? {} : { list: `${label}-values-${String(index)}` })}
                  onChange={(event) => {
                    update(index, { value: event.target.value });
                  }}
                />
                {suggestions === undefined ? null : (
                  <datalist id={`${label}-values-${String(index)}`}>
                    {suggestions.values(row.key).map((value) => (
                      <option key={value} value={value} />
                    ))}
                  </datalist>
                )}
              </td>
              {description ? (
                <td>
                  <input
                    aria-label={`Description ${String(index + 1)}`}
                    placeholder="Description"
                    value={row.description}
                    onChange={(event) => {
                      update(index, { description: event.target.value });
                    }}
                  />
                </td>
              ) : null}
              <td>
                {index < rows.length ? (
                  <>
                    <button
                      type="button"
                      aria-label={`Delete row ${String(index + 1)}`}
                      onClick={() => {
                        onChange(rows.filter((_, position) => position !== index));
                      }}
                    >
                      ×
                    </button>
                    <button
                      type="button"
                      aria-label={`Duplicate row ${String(index + 1)}`}
                      onClick={() => {
                        const copy = [...rows];
                        copy.splice(index + 1, 0, row);
                        onChange(copy);
                      }}
                    >
                      ⧉
                    </button>
                  </>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
