import { useI18n } from '@api-client/ui';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { AppSettingsApi, EmbeddedFileInfo } from './api.js';

type Files = readonly EmbeddedFileInfo[] | undefined;

/** The embedded (test data) files, loaded when the Data tab opens and kept in step with every rename and delete. */
function useEmbeddedFiles(api: AppSettingsApi): {
  readonly files: Files;
  readonly rename: (id: string, name: string) => Promise<string | undefined>;
  readonly remove: (id: string) => Promise<void>;
} {
  const [files, setFiles] = useState<Files>(undefined);
  useEffect(() => {
    let current = true;
    api.embeddedFiles().then(
      (loaded) => {
        if (current) setFiles(loaded);
      },
      () => {
        if (current) setFiles([]);
      },
    );
    return () => {
      current = false;
    };
  }, [api]);
  const rename = useCallback(
    async (id: string, name: string): Promise<string | undefined> => {
      const outcome = await api.renameEmbedded(id, name);
      if (!outcome.ok) return outcome.problem;
      setFiles(outcome.files);
      return undefined;
    },
    [api],
  );
  const remove = useCallback(
    async (id: string): Promise<void> => {
      setFiles(await api.removeEmbedded(id));
    },
    [api],
  );
  return { files, rename, remove };
}

function FileRow({
  file,
  onRename,
  onRemove,
}: {
  readonly file: EmbeddedFileInfo;
  readonly onRename: (name: string) => Promise<string | undefined>;
  readonly onRemove: () => void;
}): ReactNode {
  const { t } = useI18n();
  const [draft, setDraft] = useState<string | undefined>(undefined);
  const [problem, setProblem] = useState<string | undefined>(undefined);
  const save = (name: string): void => {
    void onRename(name).then((refused) => {
      setProblem(refused);
      if (refused === undefined) setDraft(undefined);
    });
  };

  return (
    <li>
      {draft === undefined ? (
        <>
          <span>{file.name}</span> <small>{t('appSettings.data.embeddedSize', { size: String(file.size) })}</small>{' '}
          <button
            type="button"
            aria-label={t('appSettings.data.renameFile', { name: file.name })}
            onClick={() => {
              setDraft(file.name);
            }}
          >
            {t('action.rename')}
          </button>{' '}
          <button type="button" aria-label={t('appSettings.data.deleteFile', { name: file.name })} onClick={onRemove}>
            {t('action.delete')}
          </button>
        </>
      ) : (
        <>
          <input
            aria-label={t('appSettings.data.newName', { name: file.name })}
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') save(draft);
            }}
          />{' '}
          <button
            type="button"
            onClick={() => {
              save(draft);
            }}
          >
            {t('action.save')}
          </button>{' '}
          <button
            type="button"
            onClick={() => {
              setDraft(undefined);
              setProblem(undefined);
            }}
          >
            {t('action.cancel')}
          </button>
          {problem === undefined ? null : <p role="alert">{problem}</p>}
        </>
      )}
    </li>
  );
}

/** Settings > Data: the files embedded in the database for requests, with rename and delete. */
export function EmbeddedFilesSection({ api }: { readonly api: AppSettingsApi }): ReactNode {
  const { t } = useI18n();
  const { files, rename, remove } = useEmbeddedFiles(api);
  return (
    <section aria-label={t('appSettings.data.embeddedTitle')}>
      <h3>{t('appSettings.data.embeddedTitle')}</h3>
      {files === undefined ? (
        <p>{t('appSettings.info.loading')}</p>
      ) : files.length === 0 ? (
        <p>{t('appSettings.data.embeddedEmpty')}</p>
      ) : (
        <ul>
          {files.map((file) => (
            <FileRow
              key={file.id}
              file={file}
              onRename={(name) => rename(file.id, name)}
              onRemove={() => {
                void remove(file.id);
              }}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
