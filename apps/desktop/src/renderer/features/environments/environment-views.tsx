import { useI18n } from '@api-client/ui';
import { useState, type ReactNode } from 'react';
import type { EnvironmentView, Pin } from './api.js';
import { ColorDot, ProtectedBadge } from './environment-parts.js';

export interface SelectorProps {
  readonly environments: readonly EnvironmentView[];
  /** The environment the requests use now: the pinned one of the open collection, else the selected one. */
  readonly effectiveId: string | undefined;
  readonly pin: Pin | undefined;
  readonly onSelect: (id: string | undefined) => void;
  readonly onQuickLook: () => void;
}

/** The environment selector of the header: a searchable list, the pin of the open collection and the quick look. */
export function EnvironmentSelector({
  environments,
  effectiveId,
  pin,
  onSelect,
  onQuickLook,
}: SelectorProps): ReactNode {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const active = environments.find((environment) => environment.id === effectiveId);
  const wanted = search.trim().toLowerCase();
  const shown = environments.filter((environment) => wanted === '' || environment.name.toLowerCase().includes(wanted));
  const choose = (id: string | undefined): void => {
    onSelect(id);
    setOpen(false);
    setSearch('');
  };
  return (
    <div role="group" aria-label={t('env.singular')} style={{ display: 'inline-flex', position: 'relative' }}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
        }}
      >
        {active === undefined ? null : <ColorDot color={active.color} protectedEnv={active.protected} />}
        {active === undefined ? t('env.noneSelected') : active.name}
        {active === undefined ? null : <ProtectedBadge environment={active} />}
        {pin === undefined ? null : <span title={t('env.pinnedHint')}>{t('env.pinnedSuffix')}</span>}
      </button>
      <button type="button" aria-label={t('env.quickLook')} onClick={onQuickLook}>
        👁
      </button>
      {open ? (
        <div
          role="listbox"
          aria-label={t('env.title')}
          style={{
            position: 'absolute',
            top: '100%',
            zIndex: 10,
            background: 'var(--color-bg)',
            border: '1px solid var(--color-border)',
            minWidth: 220,
          }}
        >
          <input
            type="search"
            aria-label={t('env.search')}
            placeholder={t('env.search')}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
            }}
          />
          <button
            type="button"
            role="option"
            aria-selected={effectiveId === undefined}
            onClick={() => {
              choose(undefined);
            }}
          >
            {t('env.noneSelected')}
          </button>
          {shown.map((environment) => (
            <button
              key={environment.id}
              type="button"
              role="option"
              aria-selected={environment.id === effectiveId}
              onClick={() => {
                choose(environment.id);
              }}
            >
              <ColorDot color={environment.color} protectedEnv={environment.protected} />
              {environment.name}
              <ProtectedBadge environment={environment} />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export interface PaneProps {
  readonly environments: readonly EnvironmentView[];
  readonly activeId: string | undefined;
  readonly problem: string | undefined;
  readonly onCreate: (name: string) => void;
  readonly onActivate: (id: string) => void;
  readonly onEdit: (id: string) => void;
  readonly onDuplicate: (id: string) => void;
  readonly onDelete: (id: string) => void;
}

/** The Environments panel of the sidebar: create, open, duplicate and delete; export and import come with import and export. */
export function EnvironmentsPane({
  environments,
  activeId,
  problem,
  onCreate,
  onActivate,
  onEdit,
  onDuplicate,
  onDelete,
}: PaneProps): ReactNode {
  const { t } = useI18n();
  const [name, setName] = useState('');
  const [confirming, setConfirming] = useState<string | undefined>(undefined);
  return (
    <section aria-label={t('env.title')}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onCreate(name);
          setName('');
        }}
      >
        <input
          aria-label={t('env.newNameAria')}
          placeholder={t('env.newNamePlaceholder')}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
        <button type="submit">{t('env.create')}</button>
      </form>
      {problem === undefined ? null : <p role="alert">{problem}</p>}
      <button type="button" disabled title={t('env.importExportHint')}>
        {t('action.import')}
      </button>
      {environments.length === 0 ? <p>{t('env.empty')}</p> : null}
      <ul style={{ listStyle: 'none', padding: 0 }}>
        {environments.map((environment) => (
          <li key={environment.id}>
            <button
              type="button"
              aria-pressed={environment.id === activeId}
              onClick={() => {
                onActivate(environment.id);
              }}
            >
              <ColorDot color={environment.color} protectedEnv={environment.protected} />
              {environment.name}
              <ProtectedBadge environment={environment} />
            </button>
            <button
              type="button"
              aria-label={t('env.editAria', { name: environment.name })}
              onClick={() => {
                onEdit(environment.id);
              }}
            >
              {t('action.edit')}
            </button>
            <button
              type="button"
              aria-label={t('env.duplicateAria', { name: environment.name })}
              onClick={() => {
                onDuplicate(environment.id);
              }}
            >
              {t('action.duplicate')}
            </button>
            <button
              type="button"
              aria-label={t('env.exportAria', { name: environment.name })}
              disabled
              title={t('env.importExportHint')}
            >
              {t('action.export')}
            </button>
            {confirming === environment.id ? (
              <button
                type="button"
                aria-label={t('env.confirmDeleteAria', { name: environment.name })}
                onClick={() => {
                  setConfirming(undefined);
                  onDelete(environment.id);
                }}
              >
                {t('env.confirmDelete')}
              </button>
            ) : (
              <button
                type="button"
                aria-label={t('env.deleteAria', { name: environment.name })}
                onClick={() => {
                  setConfirming(environment.id);
                }}
              >
                {t('action.delete')}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
