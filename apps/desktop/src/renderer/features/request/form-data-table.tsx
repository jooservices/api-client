import { BLANK_FIELD, fileName, type FormField } from '@api-client/requests';
import { useI18n } from '@api-client/ui';
import type { ReactNode } from 'react';
import { OutsideWarning, useFileActions } from './file-actions.js';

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
  const { t } = useI18n();
  const actions = useFileActions();
  const view = [...fields, BLANK_FIELD];
  const update = (index: number, patch: Partial<FormField>): void => {
    const changed = view.map((field, position) => (position === index ? { ...field, ...patch } : field));
    onChange(changed.filter((field, position) => position < fields.length || !isBlank(field)));
  };
  return (
    <table aria-label={t('formData.title')}>
      <thead>
        <tr>
          <th scope="col">
            <span className="visually-hidden">{t('table.enabled')}</span>
          </th>
          <th scope="col">{t('table.key')}</th>
          <th scope="col">{t('formData.type')}</th>
          <th scope="col">{t('table.value')}</th>
          <th scope="col">{t('formData.contentType')}</th>
          <th scope="col">
            <span className="visually-hidden">{t('table.actions')}</span>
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
                  aria-label={t('table.enableRow', { row })}
                  checked={field.enabled}
                  onChange={(event) => {
                    update(index, { enabled: event.target.checked });
                  }}
                />
              </td>
              <td>
                <input
                  aria-label={t('table.keyRow', { row })}
                  placeholder={t('table.key')}
                  value={field.key}
                  onChange={(event) => {
                    update(index, { key: event.target.value });
                  }}
                />
              </td>
              <td>
                <select
                  aria-label={t('formData.typeRow', { row })}
                  value={field.kind}
                  onChange={(event) => {
                    update(index, { kind: event.target.value === 'file' ? 'file' : 'text' });
                  }}
                >
                  <option value="text">{t('formData.text')}</option>
                  <option value="file">{t('formData.file')}</option>
                </select>
              </td>
              <td>
                {field.kind === 'text' ? (
                  <input
                    aria-label={t('table.valueRow', { row })}
                    placeholder={t('table.value')}
                    value={field.value}
                    onChange={(event) => {
                      update(index, { value: event.target.value });
                    }}
                  />
                ) : (
                  <>
                    <button
                      type="button"
                      aria-label={t('formData.selectFilesRow', { row })}
                      onClick={() => {
                        void chooseFiles(true).then((paths) => {
                          if (paths.length > 0) update(index, { files: [...field.files, ...paths] });
                        });
                      }}
                    >
                      {t('formData.selectFiles')}
                    </button>
                    {actions === undefined ? null : (
                      <button
                        type="button"
                        aria-label={t('formData.embedFileRow', { row })}
                        onClick={() => {
                          void actions.embedFiles(true).then((paths) => {
                            if (paths.length > 0) update(index, { files: [...field.files, ...paths] });
                          });
                        }}
                      >
                        {t('formData.embedFile')}
                      </button>
                    )}
                    <ul aria-label={t('formData.filesRow', { row })}>
                      {field.files.map((path) => (
                        <li key={path} title={path}>
                          {fileName(path)}
                          <OutsideWarning path={path} scope="formData" />
                          <button
                            type="button"
                            aria-label={t('formData.removeFile', { name: fileName(path) })}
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
                  aria-label={t('formData.contentTypeRow', { row })}
                  placeholder={t('common.auto')}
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
                    aria-label={t('table.deleteRow', { row })}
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
