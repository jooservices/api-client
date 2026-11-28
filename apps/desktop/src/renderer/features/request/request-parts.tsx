import { headerCount, type DraftChange, type HttpRequest, type Param } from '@api-client/requests';
import { useState, type ReactNode } from 'react';
import { HeadersPanel } from './headers-panel.js';
import { KeyValueTable } from './key-value-table.js';
import type { PresetsApi } from './presets-api.js';

type Part = 'params' | 'path' | 'headers';

export interface RequestPartsProps {
  readonly request: HttpRequest;
  readonly edit: (change: DraftChange) => void;
  readonly presets?: PresetsApi | undefined;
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

/** The tabs under the URL bar: Params, Headers and (when the URL has `:name` segments) Path Variables. */
export function RequestParts({ request, edit, presets }: RequestPartsProps): ReactNode {
  const [part, setPart] = useState<Part>('params');
  const hasParams = request.params.some((param) => param.enabled && (param.key !== '' || param.value !== ''));
  const headers = headerCount(request.headers);
  const showPath = part === 'path' && request.pathVariables.length > 0;
  return (
    <>
      <div role="tablist" aria-label="Request parts">
        <Tab part="params" current={part} onChoose={setPart}>
          {hasParams ? 'Params •' : 'Params'}
        </Tab>
        <Tab part="headers" current={part} onChoose={setPart}>
          {headers > 0 ? `Headers (${String(headers)})` : 'Headers'}
        </Tab>
        {request.pathVariables.length > 0 ? (
          <Tab part="path" current={part} onChoose={setPart}>
            Path Variables
          </Tab>
        ) : null}
      </div>
      {part === 'headers' ? <HeadersPanel request={request} edit={edit} presets={presets} /> : null}
      {showPath ? <PathVariables request={request} edit={edit} /> : null}
      {part === 'params' || (part === 'path' && !showPath) ? (
        <KeyValueTable
          label="Query Params"
          rows={request.params}
          onChange={(params: readonly Param[]) => {
            edit({ kind: 'params', params });
          }}
        />
      ) : null}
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
