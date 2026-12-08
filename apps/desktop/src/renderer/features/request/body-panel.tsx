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
import { CodeEditor, useI18n } from '@api-client/ui';
import type { ReactNode } from 'react';
import { useFieldMenu } from '../variables/selection-menu.js';
import { OutsideWarning, useFileActions } from './file-actions.js';
import { FormDataTable } from './form-data-table.js';
import { KeyValueTable } from './key-value-table.js';

export interface BodyPanelProps {
  readonly body: Body;
  readonly onChange: (body: Body) => void;
  readonly chooseFiles: (multiple: boolean) => Promise<readonly string[]>;
}

/** The line under a JSON editor that says what is wrong and where. */
function ProblemLine({ problem }: { readonly problem: JsonProblem | undefined }): ReactNode {
  const { t, formatNumber } = useI18n();
  return problem === undefined ? null : (
    <p role="alert">
      {t('body.problemLine', {
        line: formatNumber(problem.line),
        column: formatNumber(problem.column),
        message: problem.message,
      })}
    </p>
  );
}

function RawEditor({
  body,
  onChange,
}: {
  readonly body: Extract<Body, { mode: 'raw' }>;
  readonly onChange: (body: Body) => void;
}): ReactNode {
  const { t } = useI18n();
  const problem = bodyProblem(body);
  const isJson = body.language === 'json';
  const menu = useFieldMenu();
  return (
    <div>
      <label>
        {t('body.language')}
        <select
          aria-label={t('body.rawLanguage')}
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
          {t('body.allowComments')}
        </label>
      ) : null}
      <button
        type="button"
        disabled={!isJson || problem !== undefined}
        onClick={() => {
          onChange(beautifyBody(body));
        }}
      >
        {t('body.beautify')}
      </button>
      <CodeEditor
        label={t('body.rawBody')}
        language={body.language}
        value={body.text}
        onSelectionMenu={menu}
        onChange={(text) => {
          onChange({ ...body, text });
        }}
      />
      {isJson ? <ProblemLine problem={problem} /> : null}
      {validationSkipped(body) ? <p role="status">{t('body.validationSkipped')}</p> : null}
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
  const { t } = useI18n();
  const menu = useFieldMenu();
  return (
    <div>
      <h3>{t('body.graphqlQueryHeading')}</h3>
      <CodeEditor
        label={t('body.graphqlQueryLabel')}
        language="text"
        value={body.query}
        onSelectionMenu={menu}
        onChange={(query) => {
          onChange({ ...body, query });
        }}
      />
      <h3>{t('body.graphqlVariablesHeading')}</h3>
      <CodeEditor
        label={t('body.graphqlVariablesLabel')}
        language="json"
        value={body.variables}
        onSelectionMenu={menu}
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
  const { t } = useI18n();
  const actions = useFileActions();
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
        {t('body.selectFile')}
      </button>
      {actions === undefined ? null : (
        <button
          type="button"
          onClick={() => {
            void actions.embedFiles(false).then(([path]) => {
              if (path !== undefined) onChange({ ...body, path });
            });
          }}
        >
          {t('body.embedFile')}
        </button>
      )}
      {body.path === '' ? (
        <p>{t('body.noFileSelected')}</p>
      ) : (
        <p>
          <span title={body.path}>{fileName(body.path)}</span>
          <OutsideWarning path={body.path} scope="body" />
          <button
            type="button"
            aria-label={t('body.removeFile')}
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
  const { t } = useI18n();
  switch (body.mode) {
    case 'none':
      return <p>{t('body.none')}</p>;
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
          label={t('body.formFields')}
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
  const { t } = useI18n();
  return (
    <div>
      <div role="radiogroup" aria-label={t('body.type')}>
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
