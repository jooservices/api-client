import { Dialog, useI18n } from '@api-client/ui';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { CookieEntry, CookieJarView, CookiesApi } from './api.js';

/** The cookie that is open in the editor: a new one for a domain, or the one `previous` names. */
interface CookieKey {
  readonly name: string;
  readonly path: string;
}

interface Editing {
  readonly domain: string;
  readonly previous?: CookieKey;
  readonly raw: string;
}

const NO_COOKIES: CookieJarView = { domains: [], allowed: [] };

export interface CookiesManagerProps {
  readonly api: CookiesApi;
  /** The workspace whose jar is shown when the profile keeps one jar per workspace. */
  readonly workspaceId: string | undefined;
  readonly onClose: () => void;
}

function useProblems(): (problem: string) => string {
  const { t } = useI18n();
  return (problem) => {
    switch (problem) {
      case 'DOMAIN_INVALID':
        return t('cookies.problem.DOMAIN_INVALID');
      case 'NO_NAME':
        return t('cookies.problem.NO_NAME');
      case 'DOMAIN_MISMATCH':
        return t('cookies.problem.DOMAIN_MISMATCH');
      default:
        return t('cookies.problem.ALREADY_EXPIRED');
    }
  };
}

function CookieEditor({
  editing,
  problem,
  onChange,
  onSave,
  onDelete,
  onCancel,
}: {
  readonly editing: Editing;
  readonly problem: string;
  readonly onChange: (raw: string) => void;
  readonly onSave: () => void;
  readonly onDelete: (previous: CookieKey) => void;
  readonly onCancel: () => void;
}): ReactNode {
  const { t } = useI18n();
  const { previous } = editing;
  return (
    <section aria-label={editing.domain}>
      <label>
        {t('cookies.cookieLabel')}
        <textarea
          rows={3}
          data-autofocus
          value={editing.raw}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        />
      </label>
      {problem === '' ? null : <p role="alert">{problem}</p>}
      <button type="button" onClick={onSave}>
        {t('cookies.save')}
      </button>
      {previous === undefined ? null : (
        <button
          type="button"
          onClick={() => {
            onDelete(previous);
          }}
        >
          {t('cookies.deleteCookie')}
        </button>
      )}
      <button type="button" onClick={onCancel}>
        {t('action.cancel')}
      </button>
    </section>
  );
}

function DomainSection({
  domain,
  cookies,
  onEdit,
  onAdd,
  onDeleteAll,
}: {
  readonly domain: string;
  readonly cookies: readonly CookieEntry[];
  readonly onEdit: (cookie: CookieEntry) => void;
  readonly onAdd: () => void;
  readonly onDeleteAll: () => void;
}): ReactNode {
  const { t, formatNumber } = useI18n();
  return (
    <li>
      <h4>{t('cookies.domainHeading', { domain, count: formatNumber(cookies.length) })}</h4>
      {cookies.length === 0 ? <p>{t('cookies.domainEmpty')}</p> : null}
      <ul aria-label={domain}>
        {cookies.map((cookie) => (
          <li key={`${cookie.path}\u0000${cookie.name}`}>
            <button
              type="button"
              aria-label={t('cookies.editCookie', { name: cookie.name })}
              onClick={() => {
                onEdit(cookie);
              }}
            >
              {cookie.name}
            </button>
          </li>
        ))}
      </ul>
      <button type="button" onClick={onAdd}>
        {t('cookies.addCookie')}
      </button>
      <button type="button" onClick={onDeleteAll}>
        {t('cookies.deleteAll', { domain })}
      </button>
    </li>
  );
}

function Allowlist({
  allowed,
  problem,
  onAllow,
  onRemove,
}: {
  readonly allowed: readonly string[];
  readonly problem: string;
  readonly onAllow: (domain: string) => void;
  readonly onRemove: (domain: string) => void;
}): ReactNode {
  const { t } = useI18n();
  const [domain, setDomain] = useState('');
  return (
    <section aria-label={t('cookies.allowTitle')}>
      <h3>{t('cookies.allowTitle')}</h3>
      <p>{t('cookies.allowHint')}</p>
      {allowed.length === 0 ? <p>{t('cookies.noAllowed')}</p> : null}
      <ul aria-label={t('cookies.allowTitle')}>
        {allowed.map((name) => (
          <li key={name}>
            {name}
            <button
              type="button"
              aria-label={t('cookies.disallow', { domain: name })}
              onClick={() => {
                onRemove(name);
              }}
            >
              {t('action.delete')}
            </button>
          </li>
        ))}
      </ul>
      <label>
        {t('cookies.allowLabel')}
        <input
          value={domain}
          onChange={(event) => {
            setDomain(event.target.value);
          }}
        />
      </label>
      <button
        type="button"
        onClick={() => {
          onAllow(domain);
          setDomain('');
        }}
      >
        {t('cookies.allow')}
      </button>
      {problem === '' ? null : <p role="alert">{problem}</p>}
    </section>
  );
}

/**
 * Manage Cookies (UC-NET-01): the domains of the jar with their cookies as chips, a raw-text editor for adding and
 * changing a cookie, "delete all" for a domain, and the domains scripts may reach.
 */
export function CookiesManager({ api, workspaceId, onClose }: CookiesManagerProps): ReactNode {
  const { t } = useI18n();
  const describe = useProblems();
  const [jar, setJar] = useState<CookieJarView>(NO_COOKIES);
  const [added, setAdded] = useState<readonly string[]>([]);
  const [newDomain, setNewDomain] = useState('');
  const [editing, setEditing] = useState<Editing | undefined>(undefined);
  const [problem, setProblem] = useState('');
  const [allowProblem, setAllowProblem] = useState('');
  const reload = useCallback((): void => {
    void api.list(workspaceId).then(setJar);
  }, [api, workspaceId]);
  useEffect(reload, [reload]);
  const listed = new Set(jar.domains.map((entry) => entry.domain));
  const domains = [
    ...jar.domains,
    ...[...new Set(added)]
      .filter((domain) => !listed.has(domain))
      .map((domain) => ({ domain, cookies: [] as CookieEntry[] })),
  ].sort((a, b) => a.domain.localeCompare(b.domain));
  const save = (editing: Editing): void => {
    void api
      .save({
        workspaceId,
        domain: editing.domain,
        raw: editing.raw,
        ...(editing.previous === undefined ? {} : { previous: editing.previous }),
      })
      .then((outcome) => {
        if (outcome.ok) {
          setEditing(undefined);
          setProblem('');
          reload();
        } else {
          setProblem(describe(outcome.problem));
        }
      });
  };
  const keepAllowed = (outcome: Awaited<ReturnType<CookiesApi['allow']>>): void => {
    if (outcome.ok) setJar((current) => ({ ...current, allowed: outcome.value }));
  };
  const open = (next: Editing): void => {
    setEditing(next);
    setProblem('');
  };
  return (
    <Dialog title={t('cookies.title')} onEscape={onClose}>
      <section aria-label={t('cookies.domains')}>
        <h3>{t('cookies.domains')}</h3>
        <label>
          {t('cookies.addDomainLabel')}
          <input
            value={newDomain}
            onChange={(event) => {
              setNewDomain(event.target.value);
            }}
          />
        </label>
        <button
          type="button"
          onClick={() => {
            const domain = newDomain.trim().toLowerCase();
            if (domain !== '') setAdded((current) => [...current, domain]);
            setNewDomain('');
          }}
        >
          {t('cookies.addDomain')}
        </button>
        {domains.length === 0 ? <p>{t('cookies.noDomains')}</p> : null}
        <ul aria-label={t('cookies.domains')}>
          {domains.map(({ domain, cookies }) => (
            <DomainSection
              key={domain}
              domain={domain}
              cookies={cookies}
              onEdit={(cookie) => {
                open({ domain, previous: { name: cookie.name, path: cookie.path }, raw: cookie.raw });
              }}
              onAdd={() => {
                open({ domain, raw: '' });
              }}
              onDeleteAll={() => {
                setAdded((current) => current.filter((name) => name !== domain));
                void api.removeDomain(workspaceId, domain).then(reload);
              }}
            />
          ))}
        </ul>
      </section>
      {editing === undefined ? null : (
        <CookieEditor
          editing={editing}
          problem={problem}
          onChange={(raw) => {
            setEditing({ ...editing, raw });
          }}
          onSave={() => {
            save(editing);
          }}
          onDelete={(previous) => {
            void api.remove(workspaceId, editing.domain, previous).then(() => {
              setEditing(undefined);
              reload();
            });
          }}
          onCancel={() => {
            setEditing(undefined);
          }}
        />
      )}
      <Allowlist
        allowed={jar.allowed}
        problem={allowProblem}
        onAllow={(domain) => {
          void api.allow(domain, true).then((outcome) => {
            setAllowProblem(outcome.ok ? '' : describe(outcome.problem));
            keepAllowed(outcome);
          });
        }}
        onRemove={(domain) => {
          void api.allow(domain, false).then(keepAllowed);
        }}
      />
      <button type="button" onClick={onClose}>
        {t('action.close')}
      </button>
    </Dialog>
  );
}
