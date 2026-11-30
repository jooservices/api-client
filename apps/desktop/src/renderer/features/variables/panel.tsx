import { useI18n } from '@api-client/ui';
import { referencesIn } from '@api-client/variables';
import { useState, type ReactNode } from 'react';
import type { Overview } from './api.js';

/** One name of the request with how it stands; a name no scope defines has no scope. */
interface Row {
  readonly name: string;
  readonly scope: string | undefined;
  readonly state: 'resolved' | 'empty' | 'undefined';
  readonly value: string;
  readonly secret: boolean;
}

const SCOPES = new Set(['local', 'data', 'environment', 'collection', 'global', 'dynamic']);

/** The title of a scope in the active language; a scope this window does not know is shown as it is. */
const scopeTitle = (t: (key: string) => string, scope: string | undefined): string => {
  if (scope === undefined) return t('variables.notDefined');
  return SCOPES.has(scope) ? t(`variables.scope.${scope}`) : scope;
};

export interface VariablesPanelProps {
  /** The strings of the request that may hold `{{names}}`. */
  readonly texts: readonly string[];
  readonly overview: Overview | undefined;
  readonly onSetValue: (name: string, value: string) => Promise<boolean>;
}

const UNKNOWN = (name: string): Row => ({ name, scope: undefined, state: 'undefined', value: '', secret: false });

/** A stored, visible value can be changed; a dynamic, secret or undefined one cannot. */
const editable = (info: Row): boolean => info.state !== 'undefined' && !info.secret && info.scope !== 'dynamic';

function RequestRow({
  info,
  onSetValue,
}: {
  readonly info: Row;
  readonly onSetValue: VariablesPanelProps['onSetValue'];
}): ReactNode {
  const { t } = useI18n();
  const [draft, setDraft] = useState<string | undefined>();
  const shown = draft ?? info.value;
  return (
    <li>
      <strong>{`{{${info.name}}}`}</strong> <span>{scopeTitle(t, info.scope)}</span>
      {editable(info) ? (
        <>
          <input
            aria-label={t('variables.currentValueOf', { name: info.name })}
            value={shown}
            onChange={(event) => {
              setDraft(event.target.value);
            }}
          />
          <button
            type="button"
            aria-label={t('variables.saveAria', { name: info.name })}
            disabled={draft === undefined}
            onClick={() => {
              void onSetValue(info.name, shown).then((saved) => {
                if (saved) setDraft(undefined);
              });
            }}
          >
            {t('action.save')}
          </button>
        </>
      ) : (
        <span>
          {info.secret
            ? t('variables.secretMark')
            : info.state === 'undefined'
              ? t('variables.noValue')
              : t('variables.generated')}
        </span>
      )}
    </li>
  );
}

/** The right sidebar: the variables this request uses, and every variable by scope. */
export function VariablesPanel({ texts, overview, onSetValue }: VariablesPanelProps): ReactNode {
  const { t } = useI18n();
  const [tab, setTab] = useState<'request' | 'all'>('request');
  const effective = new Map((overview?.effective ?? []).map((info) => [info.name, info]));
  const used: Row[] = referencesIn(texts).map((name) =>
    name.startsWith('$')
      ? { ...UNKNOWN(name), scope: 'dynamic', state: 'resolved' }
      : (effective.get(name) ?? UNKNOWN(name)),
  );
  return (
    <aside aria-label={t('variables.title')}>
      <div role="tablist" aria-label={t('variables.views')}>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'request'}
          onClick={() => {
            setTab('request');
          }}
        >
          {t('variables.inRequest')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'all'}
          onClick={() => {
            setTab('all');
          }}
        >
          {t('variables.all')}
        </button>
      </div>
      {tab === 'request' ? (
        <ul aria-label={t('variables.inRequest')}>
          {used.length === 0 ? <li>{t('variables.noneUsed')}</li> : null}
          {used.map((info) => (
            <RequestRow key={info.name} info={info} onSetValue={onSetValue} />
          ))}
        </ul>
      ) : (
        <div aria-label={t('variables.all')}>
          {(overview?.scopes ?? []).map((listing) => (
            <section
              key={listing.scope}
              aria-label={t('variables.scopeSection', { scope: scopeTitle(t, listing.scope) })}
            >
              <h3>{scopeTitle(t, listing.scope)}</h3>
              <ul>
                {listing.variables.map((variable) => (
                  <li key={variable.name}>
                    <strong>{variable.name}</strong>{' '}
                    <span>
                      {variable.type === 'secret'
                        ? t('variables.secretMark')
                        : variable.currentValue === ''
                          ? t('variables.emptyValue')
                          : variable.currentValue}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {(overview?.scopes.length ?? 0) === 0 ? <p>{t('variables.none')}</p> : null}
        </div>
      )}
    </aside>
  );
}
