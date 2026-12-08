import {
  appendHeaders,
  bodyHeaderInfo,
  resolveHeaders,
  suggestHeaderNames,
  suggestHeaderValues,
  urlToSend,
  CALCULATED,
  type DraftChange,
  type HttpRequest,
  type Param,
} from '@api-client/requests';
import { MenuButton, useI18n } from '@api-client/ui';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { HiddenHeaders } from './hidden-headers.js';
import { KeyValueTable, type Suggestions } from './key-value-table.js';
import type { Preset, PresetsApi } from './presets-api.js';
import { PresetsManager } from './presets-manager.js';

const SUGGESTIONS: Suggestions = { keys: suggestHeaderNames(''), values: suggestHeaderValues };

export interface HeadersPanelProps {
  readonly request: HttpRequest;
  readonly edit: (change: DraftChange) => void;
  /** Presets of the profile; without it the Presets menu is not offered. */
  readonly presets?: PresetsApi | undefined;
  /** The Authorization header the authorization generates, shown in the hidden headers. */
  readonly authorization?: string | undefined;
}

/** Lines that say which header wins when the user wrote one that the client also generates. */
function overrides(request: HttpRequest, authorization: string | undefined): string[] {
  return resolveHeaders(request, {
    url: urlToSend(request),
    token: CALCULATED,
    body: bodyHeaderInfo(request.body),
    ...(authorization === undefined ? {} : { authorization }),
  })
    .entries.filter((entry) => entry.status === 'overridden')
    .map((entry) => `${entry.name}: your value wins over the generated one`);
}

/** The Headers tab: the table with suggestions, the hidden headers, the override notes and the presets menu. */
export function HeadersPanel({ request, edit, presets, authorization }: HeadersPanelProps): ReactNode {
  const { t } = useI18n();
  const [hidden, setHidden] = useState(false);
  const [managing, setManaging] = useState(false);
  const [saved, setSaved] = useState<readonly Preset[]>([]);
  const reload = useCallback((): void => {
    void presets?.list().then(setSaved);
  }, [presets]);
  useEffect(reload, [reload]);
  const notes = overrides(request, authorization);
  return (
    <div>
      {presets === undefined ? null : (
        <MenuButton
          label={t('headers.presets')}
          items={[
            ...saved.map((preset) => ({
              label: `Apply ${preset.name}`,
              onSelect: () => {
                edit({ kind: 'headers', headers: appendHeaders(request.headers, preset.headers) });
              },
            })),
            {
              label: 'Manage Presets',
              onSelect: () => {
                setManaging(true);
              },
            },
          ]}
        >
          {t('headers.presets')}
        </MenuButton>
      )}
      <label>
        <input
          type="checkbox"
          checked={hidden}
          onChange={(event) => {
            setHidden(event.target.checked);
          }}
        />
        {t('headers.hidden')}
      </label>
      <KeyValueTable
        label={t('headers.title')}
        rows={request.headers}
        suggestions={SUGGESTIONS}
        onChange={(headers: readonly Param[]) => {
          edit({ kind: 'headers', headers });
        }}
      />
      {notes.length === 0 ? null : (
        <ul aria-label={t('headers.overridden')}>
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
      {hidden ? (
        <HiddenHeaders
          request={request}
          authorization={authorization}
          onToggle={(name, disabled) => {
            edit({ kind: 'generatedHeader', name, disabled });
          }}
        />
      ) : null}
      {managing && presets !== undefined ? (
        <PresetsManager
          api={presets}
          presets={saved}
          onChanged={reload}
          onClose={() => {
            setManaging(false);
          }}
        />
      ) : null}
    </div>
  );
}
