import {
  switchRequestType,
  updateRequestDraft,
  type DraftChange,
  type HttpRequest,
  type ProtocolType,
} from '@api-client/requests';
import { MenuButton, type MenuItem } from '@api-client/ui';
import type { ReactNode } from 'react';
import { RequestParts } from './request-parts.js';
import type { PresetsApi } from './presets-api.js';
import { MethodSelector } from './method-selector.js';
import { describeRun, IDLE, type RunState } from './run-status.js';
import { UrlBar } from './url-bar.js';
import type { VariablesApi, Where } from '../variables/api.js';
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
}

/** What the notice of undefined variables needs. */
interface VariablesNotice {
  readonly api: VariablesApi;
  readonly where: Where;
  readonly refreshKey: number;
  readonly onCreate: (name: string) => void;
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

/** The request builder: name, protocol, method, URL, Params and Path Variables. */
export function RequestEditor({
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
}: RequestEditorProps): ReactNode {
  const edit = (change: DraftChange): void => {
    onChange(updateRequestDraft(request, change));
  };
  const switchItems: MenuItem[] = PROTOCOLS.map(([id, label]) => ({
    label,
    onSelect: () => {
      onChange(switchRequestType(request, id));
    },
  }));
  return (
    <div>
      <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center' }}>
        <span aria-label="Protocol">{labelOf(request.protocol)}</span>
        <input
          aria-label="Request name"
          value={request.name}
          onChange={(event) => {
            edit({ kind: 'name', name: event.target.value });
          }}
        />
        {request.saved ? null : (
          <MenuButton label="Switch request type" items={switchItems}>
            Switch type
          </MenuButton>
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
            />
            {run.status === 'sending' ? (
              <button type="button" onClick={onCancel}>
                Cancel
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onSend?.(false);
                  }}
                >
                  Send
                </button>
                <MenuButton
                  label="Send options"
                  items={[
                    {
                      label: 'Send and Download',
                      onSelect: () => {
                        onSend?.(true);
                      },
                    },
                  ]}
                >
                  ▾
                </MenuButton>
              </>
            )}
          </div>
          {variables === undefined ? null : <UndefinedVariables {...variables} texts={variableTexts(request)} />}
          <p role="status">{describeRun(run)}</p>
          <label>
            <input
              type="checkbox"
              checked={request.encodeUrlAutomatically}
              onChange={(event) => {
                edit({ kind: 'encoding', encodeUrlAutomatically: event.target.checked });
              }}
            />
            Encode URL automatically
          </label>
          <label>
            <input
              type="checkbox"
              checked={request.verifyTls}
              onChange={(event) => {
                edit({ kind: 'verifyTls', verifyTls: event.target.checked });
              }}
            />
            Verify the SSL certificate
          </label>
          {request.verifyTls ? null : <p role="status">SSL certificate verification is off for this request.</p>}
          <label>
            <input
              type="checkbox"
              checked={request.persistLastResponse}
              onChange={(event) => {
                edit({ kind: 'persistLastResponse', persistLastResponse: event.target.checked });
              }}
            />
            Save the last response with the request
          </label>
          <RequestParts request={request} edit={edit} presets={presets} chooseFiles={chooseFiles} />
        </>
      ) : (
        <p>The {labelOf(request.protocol)} editor arrives in a later phase.</p>
      )}
    </div>
  );
}
