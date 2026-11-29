import { CodeView, useI18n, type CodeLanguage } from '@api-client/ui';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Engine } from './engine.js';
import { FilterBar } from './filter-bar.js';
import type { FilterOutcome } from './filters.js';
import { FindBar } from './find-bar.js';
import type { Match } from './find.js';
import { decodeBody, detectFormat, headerValue, toBase64, type BodyFormat } from './format.js';
import { Preview } from './previews.js';
import { ResponseTree } from './response-tree.js';
import type { ResponseView } from './response-summary.js';
import { formatBytes } from './stats.js';
import { DEFAULT_MAX_BODY_BYTES, useBody, type BodyApi } from './use-body.js';
import { ViewerToolbar, type ViewName } from './viewer-toolbar.js';
import { filterXml } from './xpath.js';
import { useSelectedText } from './use-selected-text.js';

export interface BodyPanelProps {
  readonly api: BodyApi;
  readonly requestId: string;
  readonly response: ResponseView;
  readonly engine: Engine;
  /** A link of the body was clicked: it opens as a new GET request. */
  readonly onOpenLink: (url: string) => void;
  /** Set as variable for the text selected in the body; without it the button is not offered. */
  readonly onSetAsVariable?: ((text: string) => void) | undefined;
}

function TooLarge(props: {
  readonly sizeBytes: number;
  readonly onRaise: () => void;
  readonly onSave: () => void;
  readonly onCancel: () => void;
}): ReactNode {
  const { t } = useI18n();
  return (
    <section role="alert" aria-label={t('response.largeTitle')}>
      <p>
        {t('response.largeMessage', {
          size: formatBytes(props.sizeBytes),
          max: formatBytes(DEFAULT_MAX_BODY_BYTES),
        })}
      </p>
      <button type="button" onClick={props.onRaise}>
        {t('response.raiseLimit')}
      </button>
      <button type="button" onClick={props.onSave}>
        {t('response.saveToFile')}
      </button>
      <button type="button" onClick={props.onCancel}>
        {t('action.cancel')}
      </button>
    </section>
  );
}

/** Pretty text of a body, computed by the engine (a worker in the window); the previous text shows until it is ready. */
function usePretty(engine: Engine, format: Exclude<BodyFormat, 'auto' | 'base64'>, text: string): string | undefined {
  const [pretty, setPretty] = useState<{ readonly key: string; readonly text: string } | undefined>();
  useEffect(() => {
    let current = true;
    void engine.pretty(format, text).then((formatted) => {
      if (current) setPretty({ key: `${format}:${String(text.length)}`, text: formatted });
    });
    return () => {
      current = false;
    };
  }, [engine, format, text]);
  return pretty?.key === `${format}:${String(text.length)}` ? pretty.text : undefined;
}

type TextFormat = Exclude<BodyFormat, 'auto' | 'base64'>;

/** The text of the body in the chosen format and encoding; Base64 shows the bytes encoded. */
function useBodyText(
  bytes: Uint8Array,
  contentType: string | undefined,
  format: BodyFormat,
  encoding: string | undefined,
) {
  const decoded = useMemo(() => decodeBody(bytes, contentType, encoding), [bytes, contentType, encoding]);
  const asBase64 = format === 'base64';
  const detected: TextFormat = format === 'auto' || asBase64 ? detectFormat(contentType, decoded.text) : format;
  const raw = useMemo(() => (asBase64 ? toBase64(bytes) : decoded.text), [asBase64, bytes, decoded.text]);
  return { decoded, detected, asBase64, raw };
}

const filterKindOf = (format: TextFormat): 'json' | 'xml' | undefined => {
  if (format === 'json') return 'json';
  return format === 'xml' || format === 'html' ? 'xml' : undefined;
};

/** The filter of the body: JSONPath runs in the engine, XPath in the window (it needs a DOM). */
function useFilter(engine: Engine, raw: string, detected: TextFormat) {
  const [filtered, setFiltered] = useState<FilterOutcome | undefined>();
  const apply = (expression: string): void => {
    if (expression.trim() === '') {
      setFiltered(undefined);
    } else if (detected === 'json') {
      void engine.jsonPath(raw, expression).then(setFiltered);
    } else {
      setFiltered(filterXml(raw, expression, detected === 'html' ? 'html' : 'xml'));
    }
  };
  return {
    filtered,
    apply,
    clear: () => {
      setFiltered(undefined);
    },
  };
}

/** What the viewer shows: the filter result, else the pretty text (while it is ready) or the raw text. */
function textToShow(
  filtered: FilterOutcome | undefined,
  view: ViewName,
  pretty: string | undefined,
  raw: string,
): string {
  if (filtered?.ok === true) return filtered.text;
  return view === 'pretty' ? (pretty ?? raw) : raw;
}

/** The Pretty view waits for the formatted text unless a filter result is shown. */
const isFormatting = (view: ViewName, filtered: FilterOutcome | undefined, pretty: string | undefined): boolean =>
  view === 'pretty' && filtered?.ok !== true && pretty === undefined;

interface TextViewProps {
  readonly filter: ReturnType<typeof useFilter>;
  readonly detected: TextFormat;
  readonly shown: string;
  readonly formatting: boolean;
  readonly language: CodeLanguage;
  readonly wrap: boolean;
  readonly reveal: Match | undefined;
  readonly onReveal: (match: Match | undefined) => void;
  readonly onOpenLink: (url: string) => void;
}

/** The Pretty and Raw views: filter, search and the text of the body. */
function TextView(props: TextViewProps): ReactNode {
  const { t } = useI18n();
  const { filter } = props;
  return (
    <>
      <FilterBar
        kind={filterKindOf(props.detected)}
        error={filter.filtered?.ok === false ? filter.filtered.error : undefined}
        active={filter.filtered !== undefined}
        onApply={filter.apply}
        onClear={filter.clear}
      />
      <FindBar text={props.shown} onReveal={props.onReveal} />
      {props.formatting ? (
        <p aria-live="polite">{t('response.formatting')}</p>
      ) : (
        <CodeView
          text={props.shown}
          language={props.language}
          label={t('examples.responseBody')}
          wrap={props.wrap}
          reveal={props.reveal}
          onOpenLink={props.onOpenLink}
        />
      )}
    </>
  );
}

/** The button that makes the selected text of the body a variable; it needs a selection. */
function SetAsVariable({
  onSet,
  visible,
}: {
  readonly onSet: ((text: string) => void) | undefined;
  readonly visible: boolean;
}): ReactNode {
  const { t } = useI18n();
  const selected = useSelectedText();
  if (onSet === undefined || !visible) return null;
  return (
    <button
      type="button"
      disabled={selected === ''}
      onClick={() => {
        onSet(selected);
      }}
    >
      {t('response.setAsVariable')}
    </button>
  );
}

function LoadedBody({
  bytes,
  ...props
}: Omit<BodyPanelProps, 'api' | 'requestId'> & {
  readonly bytes: Uint8Array;
  readonly onSave: () => void;
}): ReactNode {
  const contentType = headerValue(props.response.headers, 'content-type');
  const [chosenView, setView] = useState<ViewName>('pretty');
  const [format, setFormat] = useState<BodyFormat>('auto');
  const [encoding, setEncoding] = useState<string | undefined>();
  const [wrap, setWrap] = useState(false);
  const [reveal, setReveal] = useState<Match | undefined>();
  const { decoded, detected, asBase64, raw } = useBodyText(bytes, contentType, format, encoding);
  const pretty = usePretty(props.engine, asBase64 ? 'text' : detected, raw);
  const filter = useFilter(props.engine, raw, detected);
  const treeAvailable = detected === 'json' && !asBase64;
  const view = chosenView === 'tree' && !treeAvailable ? 'pretty' : chosenView;
  const shown = textToShow(filter.filtered, view, pretty, raw);
  const formatting = isFormatting(view, filter.filtered, pretty);
  return (
    <div>
      <ViewerToolbar
        view={view}
        treeAvailable={treeAvailable}
        format={format}
        encoding={decoded.encoding}
        wrap={wrap}
        onView={setView}
        onFormat={(next) => {
          setFormat(next);
          filter.clear();
        }}
        onEncoding={setEncoding}
        onWrap={setWrap}
        onCopy={() => {
          void navigator.clipboard.writeText(shown);
        }}
        onSave={props.onSave}
      />
      <SetAsVariable onSet={props.onSetAsVariable} visible={view !== 'tree' && view !== 'preview'} />
      {view === 'tree' ? (
        <ResponseTree text={raw} />
      ) : view === 'preview' ? (
        <Preview bytes={bytes} text={decoded.text} contentType={contentType} onSave={props.onSave} />
      ) : (
        <TextView
          filter={filter}
          detected={detected}
          shown={shown}
          formatting={formatting}
          language={view === 'pretty' && !asBase64 ? detected : 'text'}
          wrap={wrap}
          reveal={reveal}
          onReveal={setReveal}
          onOpenLink={props.onOpenLink}
        />
      )}
    </div>
  );
}

/** The body of a response: views, format, filter, search, encoding, copy and save, or the large-response choices. */
export function BodyPanel({
  api,
  requestId,
  response,
  engine,
  onOpenLink,
  onSetAsVariable,
}: BodyPanelProps): ReactNode {
  const { t } = useI18n();
  const [limit, setLimit] = useState(DEFAULT_MAX_BODY_BYTES);
  const [dismissed, setDismissed] = useState(false);
  const body = useBody(api, requestId, limit);
  const save = (): void => {
    void api.saveBody(requestId);
  };
  if (dismissed) return <p aria-live="polite">{t('response.bodyNotOpened')}</p>;
  if (body.status === 'loading') return <p aria-live="polite">{t('response.loadingBody')}</p>;
  if (body.status === 'missing') return <p aria-live="polite">{t('response.missingBody')}</p>;
  if (body.status === 'tooLarge') {
    return (
      <TooLarge
        sizeBytes={body.sizeBytes}
        onRaise={() => {
          setLimit(body.sizeBytes);
        }}
        onSave={save}
        onCancel={() => {
          setDismissed(true);
        }}
      />
    );
  }
  return (
    <LoadedBody
      bytes={body.bytes}
      response={response}
      engine={engine}
      onOpenLink={onOpenLink}
      onSetAsVariable={onSetAsVariable}
      onSave={save}
    />
  );
}
