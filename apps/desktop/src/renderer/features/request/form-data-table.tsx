import { BLANK_FIELD, fileName, type FormField } from '@api-client/requests';
import type { ReactNode } from 'react';

export interface FormDataTableProps {
  readonly fields: readonly FormField[];
  readonly onChange: (fields: readonly FormField[]) => void;
  /** Asks the user for files; several can be chosen when `multiple` is set. */
  readonly chooseFiles: (multiple: boolean) => Promise<readonly string[]>;
}

const isBlank = (field: FormField): boolean =>
  field.key === '' && field.value === '' && field.files.length === 0 && field.contentType === '';

/**
 * The form-data table: a key, a type (text or file), a value or the chosen files (several per key), an optional content
 * type for the part, and a row that is always empty at the end.
 */
export function FormDataTable({ fields, onChange, chooseFiles }: FormDataTableProps): ReactNode {
  const view = [...fields, BLANK_FIELD];
  const update = (index: number, patch: Partial<FormField>): void => {
    const changed = view.map((field, position) => (position === index ? { ...field, ...patch } : field));
    onChange(changed.filter((field, position) => position < fields.length || !isBlank(field)));
  };
  return (
    <table aria-label="Form data">
      <thead>
        <tr>
          <th scope="col">
            <span className="visually-hidden">Enabled</span>
          </th>
          <th scope="col">Key</th>
          <th scope="col">Type</th>
          <th scope="col">Value</th>
          <th scope="col">Content-Type</th>
          <th scope="col">
            <span className="visually-hidden">Actions</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {view.map((field, index) => {
          const row = String(index + 1);
          return (
            <tr key={index}>
              <td>
                <input
                  type="checkbox"
                  aria-label={`Enable row ${row}`}
                  checked={field.enabled}
                  onChange={(event) => {
                    update(index, { enabled: event.target.checked });
                  }}
                />
              </td>
              <td>
                <input
                  aria-label={`Key ${row}`}
                  placeholder="Key"
                  value={field.key}
                  onChange={(event) => {
                    update(index, { key: event.target.value });
                  }}
                />
              </td>
              <td>
                <select
                  aria-label={`Type ${row}`}
                  value={field.kind}
                  onChange={(event) => {
                    update(index, { kind: event.target.value === 'file' ? 'file' : 'text' });
                  }}
                >
                  <option value="text">Text</option>
                  <option value="file">File</option>
                </select>
              </td>
              <td>
                {field.kind === 'text' ? (
                  <input
                    aria-label={`Value ${row}`}
                    placeholder="Value"
                    value={field.value}
                    onChange={(event) => {
                      update(index, { value: event.target.value });
                    }}
                  />
                ) : (
                  <>
                    <button
                      type="button"
                      aria-label={`Select files ${row}`}
                      onClick={() => {
                        void chooseFiles(true).then((paths) => {
                          if (paths.length > 0) update(index, { files: [...field.files, ...paths] });
                        });
                      }}
                    >
                      Select files
                    </button>
                    <ul aria-label={`Files ${row}`}>
                      {field.files.map((path) => (
                        <li key={path} title={path}>
                          {fileName(path)}
                          <button
                            type="button"
                            aria-label={`Remove ${fileName(path)}`}
                            onClick={() => {
                              update(index, { files: field.files.filter((candidate) => candidate !== path) });
                            }}
                          >
                            ×
                          </button>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </td>
              <td>
                <input
                  aria-label={`Content-Type ${row}`}
                  placeholder="Auto"
                  value={field.contentType}
                  onChange={(event) => {
                    update(index, { contentType: event.target.value });
                  }}
                />
              </td>
              <td>
                {index < fields.length ? (
                  <button
                    type="button"
                    aria-label={`Delete row ${row}`}
                    onClick={() => {
                      onChange(fields.filter((_, position) => position !== index));
                    }}
                  >
                    ×
                  </button>
                ) : null}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
