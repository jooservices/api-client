import {
  switchRequestType,
  updateRequestDraft,
  type DraftChange,
  type HttpRequest,
  type ProtocolType,
} from '@api-client/requests';
import { MenuButton, useCommandTitle, useI18n, type MenuItem } from '@api-client/ui';
import { withoutReference } from '@api-client/variables';
import { useState, type ReactNode } from 'react';
import { CurlNoticeLine, useCurlPaste } from './curl-import.js';
import { useRequestAuth, type AuthTarget } from '../auth/request-auth.js';
import { RequestParts } from './request-parts.js';
import type { PresetsApi } from './presets-api.js';
import { MethodSelector } from './method-selector.js';
import { describeRun, IDLE, type RunState } from './run-status.js';
import { UrlBar } from './url-bar.js';
import type { VariablesApi, Where } from '../variables/api.js';
import { VariablesPanel } from '../variables/panel.js';
import { VariablesScope, type Scope } from '../variables/scope.js';
import { SelectionMenuHost } from '../variables/selection-menu.js';
import { EmptyVariablesDialog, emptyVariables } from '../variables/send-warning.js';
import { UndefinedVariables } from '../variables/undefined-variables.js';
import { variableTexts } from '../variables/texts.js';

export interface RequestEditorProps {
  readonly request: HttpRequest;
  readonly customMethods: readonly string[];
  readonly onChange: (request: HttpRequest) => void;
  readonly onRememberMethod: (method: string) => void;
  /** The last Send of this request; without it the request cannot be sent. */
  readonly run?: RunState;
  readonly onSend?: (download: boolean) => void;
  readonly onCancel?: () => void;
  /** The header presets of the profile (Headers tab). */
  readonly presets?: PresetsApi | undefined;
  /** Asks the user for files (Body tab). */
  readonly chooseFiles?: ((multiple: boolean) => Promise<readonly string[]>) | undefined;
  /** The variables of the workspace: names without a value are flagged under the URL and can be created from there. */
  readonly variables?: VariablesNotice | undefined;
  /** The saved request and workspace of this tab, for its Authorization tab. */
  readonly authTarget?: AuthTarget | undefined;
}

/** What the notice of undefined variables needs. */
interface VariablesNotice {
  readonly api: VariablesApi;
  readonly where: Where;
  readonly refreshKey: number;
  readonly onCreate: (name: string) => void;
  /** Opens the dialog that makes the selected text a variable. */
  readonly onSetAsVariable: (text: string) => void;
}

const LABELS: Readonly<Record<ProtocolType, string>> = {
  http: 'HTTP',
  graphql: 'GraphQL',
  grpc: 'gRPC',
  websocket: 'WebSocket',
  socketio: 'Socket.IO',
  mqtt: 'MQTT',
  kafka: 'Kafka',
  mcp: 'MCP',
  data: 'Data',
};

const PROTOCOLS = Object.entries(LABELS) as [ProtocolType, string][];

const labelOf = (protocol: ProtocolType): string => LABELS[protocol];

/** The request builder, with the variables of the request known to every field in it. */
export function RequestEditor(props: RequestEditorProps): ReactNode {
  const { variables } = props;
  return (
    <SelectionMenuHost onSetAsVariable={variables?.onSetAsVariable}>
      {variables === undefined ? (
        <Builder {...props} scope={undefined} />
      ) : (
        <VariablesScope api={variables.api} where={variables.where} refreshKey={variables.refreshKey}>
          {(scope) => <Builder {...props} scope={scope} />}
        </VariablesScope>
      )}
    </SelectionMenuHost>
  );
}

/** Send that first warns about the variables that have no value: it asks, and the choice goes on or stops. */
function useSendGuard(
  request: HttpRequest,
  scope: Scope | undefined,
  onSend: ((download: boolean) => void) | undefined,
): { readonly send: (download: boolean) => void; readonly dialog: ReactNode } {
  const [pending, setPending] = useState<boolean | undefined>();
  const empties = scope === undefined ? [] : emptyVariables(variableTexts(request), scope.overview);
  const send = (download: boolean): void => {
    if (empties.length > 0) setPending(download);
    else onSend?.(download);
  };
  const dialog =
    scope === undefined || pending === undefined ? null : (
      <EmptyVariablesDialog
        names={empties}
        onSetValue={scope.setValue}
        onSendAnyway={() => {
          setPending(undefined);
          onSend?.(pending);
        }}
        onCancel={() => {
          setPending(undefined);
        }}
      />
    );
  return { send, dialog };
}

/** Send and its options, or Cancel while the request is running. */
function SendButtons({
  run,
  send,
  onCancel,
}: {
  readonly run: RunState;
  readonly send: (download: boolean) => void;
  readonly onCancel: (() => void) | undefined;
}): ReactNode {
  const { t } = useI18n();
  const sendTitle = useCommandTitle('sendRequest', t('request.send'));
  if (run.status === 'sending') {
    return (
      <button type="button" onClick={onCancel}>
        {t('action.cancel')}
      </button>
    );
  }
  return (
    <>
      <button
        type="button"
        title={sendTitle}
        onClick={() => {
          send(false);
        }}
      >
        {t('request.send')}
      </button>
      <MenuButton
        label={t('request.sendOptions')}
        items={[
          {
            label: 'Send and Download',
            onSelect: () => {
              send(true);
            },
          },
        ]}
      >
        ▾
      </MenuButton>
    </>
  );
}

/** The request builder: name, protocol, method, URL, Params and Path Variables. */
function Builder({
  request,
  customMethods,
  onChange,
  onRememberMethod,
  run = IDLE,
  onSend,
  onCancel,
  presets,
  chooseFiles,
  variables,
  authTarget,
  scope,
}: RequestEditorProps & { readonly scope: Scope | undefined }): ReactNode {
  const { t } = useI18n();
  const [panel, setPanel] = useState(false);
  const { send, dialog } = useSendGuard(request, scope, onSend);
  const curl = useCurlPaste(request, onChange);
  const edit = (change: DraftChange): void => {
    onChange(updateRequestDraft(request, change));
  };
  const auth = useRequestAuth(request, edit, authTarget);
  const switchItems: MenuItem[] = PROTOCOLS.map(([id, label]) => ({
    label,
    onSelect: () => {
      onChange(switchRequestType(request, id));
    },
  }));
  return (
    <div style={{ display: 'flex', gap: 'var(--space-3)' }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center' }}>
          <span aria-label={t('history.protocol')}>{labelOf(request.protocol)}</span>
          <input
            aria-label={t('request.name')}
            value={request.name}
            onChange={(event) => {
              edit({ kind: 'name', name: event.target.value });
            }}
          />
          {request.saved ? null : (
            <MenuButton label={t('request.switchTypeLabel')} items={switchItems}>
              {t('request.switchType')}
            </MenuButton>
          )}
          {scope === undefined ? null : (
            <button
              type="button"
              aria-pressed={panel}
              onClick={() => {
                setPanel(!panel);
              }}
            >
              {t('variables.title')}
            </button>
          )}
        </div>
        {request.protocol === 'http' ? (
          <>
            <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
              <MethodSelector
                value={request.method}
                custom={customMethods}
                onChange={(method) => {
                  edit({ kind: 'method', method });
                }}
                onRemember={onRememberMethod}
              />
              <UrlBar
                url={request.url}
                onChange={(url) => {
                  edit({ kind: 'url', url });
                }}
                onPasteText={curl.paste}
              />
              <SendButtons run={run} send={send} onCancel={onCancel} />
            </div>
            <CurlNoticeLine notice={curl.notice} onDismiss={curl.dismiss} />
            {variables === undefined ? null : (
              <UndefinedVariables
                {...variables}
                texts={variableTexts(request)}
                empty={emptyVariables(variableTexts(request), scope?.overview).map((info) => info.name)}
                url={request.url}
                onRemoveFromUrl={(name) => {
                  edit({ kind: 'url', url: withoutReference(request.url, name) });
                }}
              />
            )}
            <p role="status">{describeRun(run)}</p>
            {request.verifyTls ? null : <p role="status">{t('request.tlsOffNotice')}</p>}
            <label>
              <input
                type="checkbox"
                checked={request.persistLastResponse}
                onChange={(event) => {
                  edit({ kind: 'persistLastResponse', persistLastResponse: event.target.checked });
                }}
              />
              {t('request.persistLastResponse')}
            </label>
            <RequestParts request={request} edit={edit} presets={presets} chooseFiles={chooseFiles} auth={auth} />
          </>
        ) : (
          <p>{t('request.protocolLater', { protocol: labelOf(request.protocol) })}</p>
        )}
      </div>
      {scope === undefined || !panel ? null : (
        <VariablesPanel texts={variableTexts(request)} overview={scope.overview} onSetValue={scope.setValue} />
      )}
      {dialog}
    </div>
  );
}
