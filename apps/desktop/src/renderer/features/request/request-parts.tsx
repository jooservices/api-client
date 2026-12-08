import { headerCount, type DraftChange, type HttpRequest, type Param } from '@api-client/requests';
import { useI18n } from '@api-client/ui';
import { useState, type ReactNode } from 'react';
import { BodyPanel } from './body-panel.js';
import { HeadersPanel } from './headers-panel.js';
import { KeyValueTable } from './key-value-table.js';
import { SettingsPanel } from './settings-panel.js';
import type { PresetsApi } from './presets-api.js';
import { RequestAuthTab, authorizationOf, type RequestAuthState } from '../auth/request-auth.js';

type Part = 'params' | 'path' | 'auth' | 'headers' | 'body' | 'settings';

export interface RequestPartsProps {
  readonly request: HttpRequest;
  readonly edit: (change: DraftChange) => void;
  readonly presets?: PresetsApi | undefined;
  /** Asks the user for files (form-data parts, binary body). */
  readonly chooseFiles?: ((multiple: boolean) => Promise<readonly string[]>) | undefined;
  /** The authorization of the request; without it the Authorization tab is not offered. */
  readonly auth?: RequestAuthState | undefined;
}

function Tab({
  part,
  current,
  onChoose,
  children,
}: {
  readonly part: Part;
  readonly current: Part;
  readonly onChoose: (part: Part) => void;
  readonly children: ReactNode;
}): ReactNode {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={current === part}
      onClick={() => {
        onChoose(part);
      }}
    >
      {children}
    </button>
  );
}

const noFiles = (): Promise<readonly string[]> => Promise.resolve([]);

/** What the chosen tab shows. */
function PartContent({
  part,
  request,
  edit,
  presets,
  chooseFiles,
  auth,
}: RequestPartsProps & { readonly part: Part }): ReactNode {
  const { t } = useI18n();
  if (part === 'auth' && auth !== undefined) return <RequestAuthTab state={auth} />;
  if (part === 'settings') return <SettingsPanel request={request} edit={edit} />;
  if (part === 'body') {
    return (
      <BodyPanel
        body={request.body}
        chooseFiles={chooseFiles ?? noFiles}
        onChange={(body) => {
          edit({ kind: 'body', body });
        }}
      />
    );
  }
  if (part === 'headers')
    return <HeadersPanel request={request} edit={edit} presets={presets} authorization={authorizationOf(auth)} />;
  if (part === 'path' && request.pathVariables.length > 0) return <PathVariables request={request} edit={edit} />;
  return (
    <KeyValueTable
      label={t('request.queryParams')}
      rows={request.params}
      onChange={(params: readonly Param[]) => {
        edit({ kind: 'params', params });
      }}
    />
  );
}

/** The tabs under the URL bar: Params, Headers, Body and (when the URL has `:name` segments) Path Variables. */
export function RequestParts(props: RequestPartsProps): ReactNode {
  const { t, formatNumber } = useI18n();
  const { request } = props;
  const [part, setPart] = useState<Part>('params');
  const hasParams = request.params.some((param) => param.enabled && (param.key !== '' || param.value !== ''));
  const headers = headerCount(request.headers);
  return (
    <>
      <div role="tablist" aria-label={t('request.parts')}>
        <Tab part="params" current={part} onChoose={setPart}>
          {hasParams ? t('request.paramsActive') : t('request.params')}
        </Tab>
        {props.auth === undefined ? null : (
          <Tab part="auth" current={part} onChoose={setPart}>
            {t('auth.title')}
          </Tab>
        )}
        <Tab part="headers" current={part} onChoose={setPart}>
          {headers > 0 ? t('request.headersCount', { count: formatNumber(headers) }) : t('headers.title')}
        </Tab>
        <Tab part="body" current={part} onChoose={setPart}>
          {request.body.mode === 'none' ? t('request.body') : t('request.bodyActive')}
        </Tab>
        {request.pathVariables.length > 0 ? (
          <Tab part="path" current={part} onChoose={setPart}>
            {t('request.pathVariables')}
          </Tab>
        ) : null}
        <Tab part="settings" current={part} onChoose={setPart}>
          {t('header.settings')}
        </Tab>
      </div>
      <PartContent {...props} part={part} />
    </>
  );
}

function PathVariables({
  request,
  edit,
}: {
  readonly request: HttpRequest;
  readonly edit: (change: DraftChange) => void;
}): ReactNode {
  const { t } = useI18n();
  return (
    <table aria-label={t('request.pathVariables')}>
      <thead>
        <tr>
          <th scope="col">{t('table.key')}</th>
          <th scope="col">{t('table.value')}</th>
          <th scope="col">{t('common.description')}</th>
        </tr>
      </thead>
      <tbody>
        {request.pathVariables.map((row, index) => (
          <tr key={row.key}>
            <td>{row.key}</td>
            {(['value', 'description'] as const).map((field) => (
              <td key={field}>
                <input
                  aria-label={
                    field === 'value'
                      ? t('request.valueOf', { key: row.key })
                      : t('request.descriptionOf', { key: row.key })
                  }
                  value={row[field]}
                  onChange={(event) => {
                    edit({
                      kind: 'pathVariables',
                      pathVariables: request.pathVariables.map((candidate, position) =>
                        position === index ? { ...candidate, [field]: event.target.value } : candidate,
                      ),
                    });
                  }}
                />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
