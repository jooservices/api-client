import {
  newHttpRequest,
  parseSavedRequest,
  serializeRequest,
  updateRequestDraft,
  type DraftChange,
  type HttpRequest,
  type Param,
} from '@api-client/requests';
import { CodeEditor, Dialog, useI18n, type EditorLanguage } from '@api-client/ui';
import { useState, type ReactNode } from 'react';
import { KeyValueTable } from '../request/key-value-table.js';
import { MethodSelector } from '../request/method-selector.js';
import type { PresetsApi } from '../request/presets-api.js';
import { RequestParts } from '../request/request-parts.js';
import { UrlBar } from '../request/url-bar.js';
import type { ExampleDraftView } from './api.js';

type Format = ExampleDraftView['response']['format'];

const FORMATS: readonly Format[] = ['json', 'xml', 'html', 'text', 'raw'];
const LANGUAGES: Readonly<Record<Format, EditorLanguage>> = {
  json: 'json',
  xml: 'xml',
  html: 'html',
  text: 'text',
  raw: 'text',
};

export interface ExampleEditorProps {
  readonly title: string;
  readonly initial: ExampleDraftView;
  readonly customMethods: readonly string[];
  /** Called when a new custom method is typed, so the profile remembers it. */
  readonly onRememberMethod: (method: string) => void;
  readonly presets?: PresetsApi | undefined;
  readonly chooseFiles?: ((multiple: boolean) => Promise<readonly string[]>) | undefined;
  /** Saves the draft; answers the message of a refusal, or nothing when it was saved. */
  readonly onSave: (draft: ExampleDraftView) => Promise<string | undefined>;
  readonly onCancel: () => void;
}

const toRows = (headers: ExampleDraftView['response']['headers']): readonly Param[] =>
  headers.map((header) => ({ enabled: true, key: header.key, value: header.value, description: '' }));

const toHeaders = (rows: readonly Param[]): ExampleDraftView['response']['headers'] =>
  rows.filter((row) => row.enabled && row.key.trim() !== '').map((row) => ({ key: row.key, value: row.value }));

/**
 * The editor of an example: its name and description, the example request with every field of a request, and the
 * example response with status code, headers and a body with a format selector.
 */
export function ExampleEditor({
  title,
  initial,
  customMethods,
  onRememberMethod,
  presets,
  chooseFiles,
  onSave,
  onCancel,
}: ExampleEditorProps): ReactNode {
  const { t } = useI18n();
  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description);
  const [request, setRequest] = useState<HttpRequest>(() => parseSavedRequest(initial.request) ?? newHttpRequest());
  const [status, setStatus] = useState(String(initial.response.status));
  const [statusText, setStatusText] = useState(initial.response.statusText);
  const [headers, setHeaders] = useState<readonly Param[]>(() => toRows(initial.response.headers));
  const [body, setBody] = useState(initial.response.body);
  const [format, setFormat] = useState<Format>(initial.response.format);
  const [message, setMessage] = useState('');
  const edit = (change: DraftChange): void => {
    setRequest((current) => updateRequestDraft(current, change));
  };
  const save = (): void => {
    void onSave({
      name,
      description,
      request: serializeRequest(request),
      response: { status: Number(status), statusText, headers: toHeaders(headers), body, format },
    }).then((refusal) => {
      setMessage(refusal ?? '');
    });
  };
  return (
    <Dialog title={title} onEscape={onCancel}>
      <label>
        {t('examples.name')}
        <input
          value={name}
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
      </label>
      <label>
        {t('examples.description')}
        <textarea
          value={description}
          onChange={(event) => {
            setDescription(event.target.value);
          }}
        />
      </label>
      <section aria-label={t('examples.requestSection')}>
        <h3>{t('examples.requestHeading')}</h3>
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
        </div>
        <RequestParts request={request} edit={edit} presets={presets} chooseFiles={chooseFiles} />
      </section>
      <section aria-label={t('examples.responseSection')}>
        <h3>{t('examples.responseHeading')}</h3>
        <label>
          {t('examples.statusCode')}
          <input
            inputMode="numeric"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
            }}
          />
        </label>
        <label>
          {t('examples.statusText')}
          <input
            value={statusText}
            onChange={(event) => {
              setStatusText(event.target.value);
            }}
          />
        </label>
        <KeyValueTable label={t('examples.responseHeaders')} rows={headers} onChange={setHeaders} />
        <label>
          {t('examples.bodyFormat')}
          <select
            value={format}
            onChange={(event) => {
              setFormat(event.target.value as Format);
            }}
          >
            {FORMATS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
        <CodeEditor label={t('examples.responseBody')} value={body} language={LANGUAGES[format]} onChange={setBody} />
      </section>
      {message === '' ? null : <p role="alert">{message}</p>}
      <button type="button" onClick={save}>
        {t('examples.save')}
      </button>
      <button type="button" onClick={onCancel}>
        {t('action.cancel')}
      </button>
    </Dialog>
  );
}
