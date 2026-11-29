import { headerCount, type DraftChange, type HttpRequest, type Param } from '@api-client/requests';
import { useState, type ReactNode } from 'react';
import { BodyPanel } from './body-panel.js';
import { HeadersPanel } from './headers-panel.js';
import { KeyValueTable } from './key-value-table.js';
import { SettingsPanel } from './settings-panel.js';
import type { PresetsApi } from './presets-api.js';

type Part = 'params' | 'path' | 'headers' | 'body' | 'settings';

export interface RequestPartsProps {
  readonly request: HttpRequest;
  readonly edit: (change: DraftChange) => void;
  readonly presets?: PresetsApi | undefined;
  /** Asks the user for files (form-data parts, binary body). */
  readonly chooseFiles?: ((multiple: boolean) => Promise<readonly string[]>) | undefined;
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
}: RequestPartsProps & { readonly part: Part }): ReactNode {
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
  if (part === 'headers') return <HeadersPanel request={request} edit={edit} presets={presets} />;
  if (part === 'path' && request.pathVariables.length > 0) return <PathVariables request={request} edit={edit} />;
  return (
    <KeyValueTable
      label="Query Params"
      rows={request.params}
      onChange={(params: readonly Param[]) => {
        edit({ kind: 'params', params });
      }}
    />
  );
}

/** The tabs under the URL bar: Params, Headers, Body and (when the URL has `:name` segments) Path Variables. */
export function RequestParts(props: RequestPartsProps): ReactNode {
  const { request } = props;
  const [part, setPart] = useState<Part>('params');
  const hasParams = request.params.some((param) => param.enabled && (param.key !== '' || param.value !== ''));
  const headers = headerCount(request.headers);
  return (
    <>
      <div role="tablist" aria-label="Request parts">
        <Tab part="params" current={part} onChoose={setPart}>
          {hasParams ? 'Params •' : 'Params'}
        </Tab>
        <Tab part="headers" current={part} onChoose={setPart}>
          {headers > 0 ? `Headers (${String(headers)})` : 'Headers'}
        </Tab>
        <Tab part="body" current={part} onChoose={setPart}>
          {request.body.mode === 'none' ? 'Body' : 'Body •'}
        </Tab>
        {request.pathVariables.length > 0 ? (
          <Tab part="path" current={part} onChoose={setPart}>
            Path Variables
          </Tab>
        ) : null}
        <Tab part="settings" current={part} onChoose={setPart}>
          Settings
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
