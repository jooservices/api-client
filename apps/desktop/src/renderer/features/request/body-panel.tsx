import {
  BODY_MODES,
  RAW_LANGUAGES,
  beautifyBody,
  bodyProblem,
  fileName,
  validationSkipped,
  withBodyMode,
  type Body,
  type JsonProblem,
  type Param,
  type RawLanguage,
} from '@api-client/requests';
import { CodeEditor } from '@api-client/ui';
import type { ReactNode } from 'react';
import { FormDataTable } from './form-data-table.js';
import { KeyValueTable } from './key-value-table.js';

export interface BodyPanelProps {
  readonly body: Body;
  readonly onChange: (body: Body) => void;
  readonly chooseFiles: (multiple: boolean) => Promise<readonly string[]>;
}

/** The line under a JSON editor that says what is wrong and where. */
function ProblemLine({ problem }: { readonly problem: JsonProblem | undefined }): ReactNode {
  return problem === undefined ? null : (
    <p role="alert">{`Line ${String(problem.line)}, column ${String(problem.column)}: ${problem.message}`}</p>
  );
}

function RawEditor({
  body,
  onChange,
}: {
  readonly body: Extract<Body, { mode: 'raw' }>;
  readonly onChange: (body: Body) => void;
}): ReactNode {
  const problem = bodyProblem(body);
  const isJson = body.language === 'json';
  return (
    <div>
      <label>
        Language
        <select
          aria-label="Raw language"
          value={body.language}
          onChange={(event) => {
            onChange({ ...body, language: event.target.value as RawLanguage });
          }}
        >
          {RAW_LANGUAGES.map((item) => (
            <option key={item.language} value={item.language}>
              {item.label}
            </option>
          ))}
        </select>
      </label>
      {isJson ? (
        <label>
          <input
            type="checkbox"
            checked={body.allowComments}
            onChange={(event) => {
              onChange({ ...body, allowComments: event.target.checked });
            }}
          />
          Allow comments
        </label>
      ) : null}
      <button
        type="button"
        disabled={!isJson || problem !== undefined}
        onClick={() => {
          onChange(beautifyBody(body));
        }}
      >
        Beautify
      </button>
      <CodeEditor
        label="Raw body"
        language={body.language}
        value={body.text}
        onChange={(text) => {
          onChange({ ...body, text });
        }}
      />
      {isJson ? <ProblemLine problem={problem} /> : null}
      {validationSkipped(body) ? <p role="status">The body is too long to be checked while you edit.</p> : null}
    </div>
  );
}

function GraphqlEditor({
  body,
  onChange,
}: {
  readonly body: Extract<Body, { mode: 'graphql' }>;
  readonly onChange: (body: Body) => void;
}): ReactNode {
  return (
    <div>
      <h3>Query</h3>
      <CodeEditor
        label="GraphQL query"
        language="text"
        value={body.query}
        onChange={(query) => {
          onChange({ ...body, query });
        }}
      />
      <h3>Variables (JSON)</h3>
      <CodeEditor
        label="GraphQL variables"
        language="json"
        value={body.variables}
        onChange={(variables) => {
          onChange({ ...body, variables });
        }}
      />
      <ProblemLine problem={bodyProblem(body)} />
    </div>
  );
}

function BinaryPicker({
  body,
  onChange,
  chooseFiles,
}: BodyPanelProps & { readonly body: Extract<Body, { mode: 'binary' }> }): ReactNode {
  return (
    <div>
      <button
        type="button"
        onClick={() => {
          void chooseFiles(false).then(([path]) => {
            if (path !== undefined) onChange({ ...body, path });
          });
        }}
      >
        Select file
      </button>
      {body.path === '' ? (
        <p>No file selected.</p>
      ) : (
        <p>
          <span title={body.path}>{fileName(body.path)}</span>
          <button
            type="button"
            aria-label="Remove the file"
            onClick={() => {
              onChange({ ...body, path: '' });
            }}
          >
            ×
          </button>
        </p>
      )}
    </div>
  );
}

function Content({ body, onChange, chooseFiles }: BodyPanelProps): ReactNode {
  switch (body.mode) {
    case 'none':
      return <p>This request does not have a body</p>;
    case 'formData':
      return (
        <FormDataTable
          fields={body.fields}
          chooseFiles={chooseFiles}
          onChange={(fields) => {
            onChange({ ...body, fields });
          }}
        />
      );
    case 'urlEncoded':
      return (
        <KeyValueTable
          label="Form fields"
          rows={body.rows}
          onChange={(rows: readonly Param[]) => {
            onChange({ ...body, rows });
          }}
        />
      );
    case 'raw':
      return <RawEditor body={body} onChange={onChange} />;
    case 'binary':
      return <BinaryPicker body={body} onChange={onChange} chooseFiles={chooseFiles} />;
    case 'graphql':
      return <GraphqlEditor body={body} onChange={onChange} />;
  }
}

/** The Body tab: the mode selector and the editor of the chosen mode. */
export function BodyPanel({ body, onChange, chooseFiles }: BodyPanelProps): ReactNode {
  return (
    <div>
      <div role="radiogroup" aria-label="Body type">
        {BODY_MODES.map((item) => (
          <label key={item.mode}>
            <input
              type="radio"
              name="body-mode"
              checked={body.mode === item.mode}
              onChange={() => {
                onChange(withBodyMode(body, item.mode));
              }}
            />
            {item.label}
          </label>
        ))}
      </div>
      <Content body={body} onChange={onChange} chooseFiles={chooseFiles} />
    </div>
  );
}
