import { useI18n } from '@api-client/ui';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { CertificateEntry, CertificateForm, CertificatesApi } from './api.js';

/** The form of a certificate: empty for a new one, filled from the list entry for an edit. */
interface Draft {
  readonly id?: string;
  readonly host: string;
  readonly port: string;
  readonly crtPath: string;
  readonly keyPath: string;
  readonly pfxPath: string;
  readonly passphrase: string;
  /** Edit only: the stored passphrase is taken away. */
  readonly removePassphrase: boolean;
  readonly hadPassphrase: boolean;
}

const EMPTY: Draft = {
  host: '',
  port: '',
  crtPath: '',
  keyPath: '',
  pfxPath: '',
  passphrase: '',
  removePassphrase: false,
  hadPassphrase: false,
};

const draftOf = (entry: CertificateEntry): Draft => ({
  id: entry.id,
  host: entry.host,
  port: entry.port === undefined ? '' : String(entry.port),
  crtPath: entry.crtPath ?? '',
  keyPath: entry.keyPath ?? '',
  pfxPath: entry.pfxPath ?? '',
  passphrase: '',
  removePassphrase: false,
  hadPassphrase: entry.hasPassphrase,
});

/** What the form sends: an empty port or file is left out; the passphrase follows the rule of an edit. */
function formOf(draft: Draft): CertificateForm {
  const passphrase = draft.removePassphrase ? '' : draft.passphrase === '' ? undefined : draft.passphrase;
  return {
    host: draft.host,
    ...(draft.port.trim() === '' ? {} : { port: Number(draft.port) }),
    ...(draft.crtPath.trim() === '' ? {} : { crtPath: draft.crtPath }),
    ...(draft.keyPath.trim() === '' ? {} : { keyPath: draft.keyPath }),
    ...(draft.pfxPath.trim() === '' ? {} : { pfxPath: draft.pfxPath }),
    ...(passphrase === undefined ? {} : { passphrase }),
  };
}

type FileField = 'crtPath' | 'keyPath' | 'pfxPath';

function FileInput({
  label,
  value,
  onChange,
  onBrowse,
}: {
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onBrowse: () => void;
}): ReactNode {
  const { t } = useI18n();
  return (
    <div style={{ display: 'flex', gap: 'var(--space-1)', alignItems: 'end' }}>
      <label style={{ flex: 1 }}>
        {label}
        <input
          type="text"
          value={value}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        />
      </label>
      <button type="button" aria-label={`${t('certificates.browse')} ${label}`} onClick={onBrowse}>
        {t('certificates.browse')}
      </button>
    </div>
  );
}

function CertificateEditor({
  draft,
  problem,
  api,
  onChange,
  onSave,
  onCancel,
}: {
  readonly draft: Draft;
  readonly problem: string;
  readonly api: CertificatesApi;
  readonly onChange: (draft: Draft) => void;
  readonly onSave: () => void;
  readonly onCancel: () => void;
}): ReactNode {
  const { t } = useI18n();
  const browse = (field: FileField): void => {
    void api.chooseFile().then((path) => {
      if (path !== undefined) onChange({ ...draft, [field]: path });
    });
  };
  return (
    <section aria-label={t('certificates.title')}>
      <label>
        {t('certificates.host')}
        <input
          type="text"
          data-autofocus
          value={draft.host}
          onChange={(event) => {
            onChange({ ...draft, host: event.target.value });
          }}
        />
      </label>
      <small>{t('certificates.hostHint')}</small>
      <label>
        {t('certificates.port')}
        <input
          type="number"
          min={1}
          max={65535}
          value={draft.port}
          onChange={(event) => {
            onChange({ ...draft, port: event.target.value });
          }}
        />
      </label>
      <small>{t('certificates.filesHint')}</small>
      <FileInput
        label={t('certificates.crt')}
        value={draft.crtPath}
        onChange={(crtPath) => {
          onChange({ ...draft, crtPath });
        }}
        onBrowse={() => {
          browse('crtPath');
        }}
      />
      <FileInput
        label={t('certificates.key')}
        value={draft.keyPath}
        onChange={(keyPath) => {
          onChange({ ...draft, keyPath });
        }}
        onBrowse={() => {
          browse('keyPath');
        }}
      />
      <FileInput
        label={t('certificates.pfx')}
        value={draft.pfxPath}
        onChange={(pfxPath) => {
          onChange({ ...draft, pfxPath });
        }}
        onBrowse={() => {
          browse('pfxPath');
        }}
      />
      <label>
        {t('certificates.passphrase')}
        <input
          type="password"
          autoComplete="off"
          value={draft.passphrase}
          onChange={(event) => {
            onChange({ ...draft, passphrase: event.target.value });
          }}
        />
      </label>
      {draft.hadPassphrase ? (
        <>
          <small>{t('certificates.passphraseKeep')}</small>
          <label>
            <input
              type="checkbox"
              checked={draft.removePassphrase}
              onChange={(event) => {
                onChange({ ...draft, removePassphrase: event.target.checked });
              }}
            />
            {t('certificates.removePassphrase')}
          </label>
        </>
      ) : null}
      {problem === '' ? null : <p role="alert">{problem}</p>}
      <button type="button" onClick={onSave}>
        {t('certificates.save')}
      </button>
      <button type="button" onClick={onCancel}>
        {t('action.cancel')}
      </button>
    </section>
  );
}

/** The files of an entry on one line: the CRT and KEY files, or the PFX file. */
const filesOf = (entry: CertificateEntry): string =>
  entry.pfxPath ?? [entry.crtPath, entry.keyPath].filter((path) => path !== undefined).join(', ');

type Loaded =
  | { readonly status: 'loading' }
  | { readonly status: 'failed' }
  | {
      readonly status: 'ready';
      readonly entries: readonly CertificateEntry[];
    };

/** Settings > Certificates, client certificates: the list with add, edit and remove (BR FR-NET-03-2). */
export function ClientCertificates({ api }: { readonly api: CertificatesApi }): ReactNode {
  const { t } = useI18n();
  const [loaded, setLoaded] = useState<Loaded>({ status: 'loading' });
  const [draft, setDraft] = useState<Draft | undefined>(undefined);
  const [problem, setProblem] = useState('');
  const reload = useCallback((): void => {
    api.list().then(
      (entries) => {
        setLoaded({ status: 'ready', entries });
      },
      () => {
        setLoaded({ status: 'failed' });
      },
    );
  }, [api]);
  useEffect(reload, [reload]);
  const save = (current: Draft): void => {
    void api.save(formOf(current), current.id).then((outcome) => {
      if (!outcome.ok) {
        setProblem(t(`certificates.problem.${outcome.problem}`));
        return;
      }
      setProblem('');
      setDraft(undefined);
      reload();
    });
  };
  const remove = (id: string): void => {
    void api.remove(id).then(reload);
  };
  if (loaded.status !== 'ready') {
    return <p>{loaded.status === 'loading' ? t('certificates.loading') : t('certificates.failed')}</p>;
  }
  return (
    <section aria-label={t('certificates.title')}>
      <h3>{t('certificates.title')}</h3>
      <p>{t('certificates.intro')}</p>
      {loaded.entries.length === 0 ? <p>{t('certificates.empty')}</p> : null}
      <ul>
        {loaded.entries.map((entry) => (
          <li key={entry.id}>
            <strong>{entry.host}</strong>{' '}
            <span>
              {entry.port === undefined ? t('certificates.anyPort') : `:${String(entry.port)}`} {filesOf(entry)}
            </span>{' '}
            {entry.hasPassphrase ? <em>{t('certificates.passphraseSet')}</em> : null}
            <button
              type="button"
              aria-label={t('certificates.edit', { host: entry.host })}
              onClick={() => {
                setProblem('');
                setDraft(draftOf(entry));
              }}
            >
              {t('action.edit')}
            </button>
            <button
              type="button"
              aria-label={t('certificates.remove', { host: entry.host })}
              onClick={() => {
                remove(entry.id);
              }}
            >
              {t('action.delete')}
            </button>
          </li>
        ))}
      </ul>
      {draft === undefined ? (
        <button
          type="button"
          onClick={() => {
            setProblem('');
            setDraft(EMPTY);
          }}
        >
          {t('certificates.add')}
        </button>
      ) : (
        <CertificateEditor
          draft={draft}
          problem={problem}
          api={api}
          onChange={setDraft}
          onSave={() => {
            save(draft);
          }}
          onCancel={() => {
            setDraft(undefined);
          }}
        />
      )}
    </section>
  );
}
