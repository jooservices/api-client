import {
  switchRequestType,
  updateRequestDraft,
  type DraftChange,
  type HttpRequest,
  type Param,
  type ProtocolType,
} from '@api-client/requests';
import { MenuButton, type MenuItem } from '@api-client/ui';
import { useState, type ReactNode } from 'react';
import { KeyValueTable } from './key-value-table.js';
import { MethodSelector } from './method-selector.js';
import { describeRun, IDLE, type RunState } from './run-status.js';
import { UrlBar } from './url-bar.js';

export interface RequestEditorProps {
  readonly request: HttpRequest;
  readonly customMethods: readonly string[];
  readonly onChange: (request: HttpRequest) => void;
  readonly onRememberMethod: (method: string) => void;
  /** The last Send of this request; without it the request cannot be sent. */
  readonly run?: RunState;
  readonly onSend?: (download: boolean) => void;
  readonly onCancel?: () => void;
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
}: RequestEditorProps): ReactNode {
  const [tab, setTab] = useState<'params' | 'path'>('params');
  const edit = (change: DraftChange): void => {
    onChange(updateRequestDraft(request, change));
  };
  const switchItems: MenuItem[] = PROTOCOLS.map(([id, label]) => ({
    label,
    onSelect: () => {
      onChange(switchRequestType(request, id));
    },
  }));
  const hasParams = request.params.some((param) => param.enabled && (param.key !== '' || param.value !== ''));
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
          <div role="tablist" aria-label="Request parts">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'params'}
              onClick={() => {
                setTab('params');
              }}
            >
              {hasParams ? 'Params •' : 'Params'}
            </button>
            {request.pathVariables.length > 0 ? (
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'path'}
                onClick={() => {
                  setTab('path');
                }}
              >
                Path Variables
              </button>
            ) : null}
          </div>
          {tab === 'path' && request.pathVariables.length > 0 ? (
            <PathVariables request={request} edit={edit} />
          ) : (
            <KeyValueTable
              label="Query Params"
              rows={request.params}
              onChange={(params: readonly Param[]) => {
                edit({ kind: 'params', params });
              }}
            />
          )}
        </>
      ) : (
        <p>The {labelOf(request.protocol)} editor arrives in a later phase.</p>
      )}
    </div>
  );
}

function PathVariables({
  request,
  edit,
}: {
  readonly request: HttpRequest;
  readonly edit: (change: DraftChange) => void;
}): ReactNode {
  return (
    <table aria-label="Path Variables">
      <thead>
        <tr>
          <th scope="col">Key</th>
          <th scope="col">Value</th>
          <th scope="col">Description</th>
        </tr>
      </thead>
      <tbody>
        {request.pathVariables.map((row, index) => (
          <tr key={row.key}>
            <td>{row.key}</td>
            {(['value', 'description'] as const).map((field) => (
              <td key={field}>
                <input
                  aria-label={`${field === 'value' ? 'Value' : 'Description'} of ${row.key}`}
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
