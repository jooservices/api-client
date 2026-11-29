import { useState, type ReactNode } from 'react';
import type { RunState } from '../request/run-status.js';
import type { Engine } from './engine.js';
import { ErrorPanel } from './error-panel.js';
import { ResponseActions } from './response-actions.js';
import { ResponseSummary, type ResponseView } from './response-summary.js';
import { ResponseTabs } from './response-tabs.js';
import type { BodyApi } from './use-body.js';

interface ResponsePaneProps {
  readonly run: RunState;
  readonly api: BodyApi;
  readonly engine: Engine;
  /** True while certificate verification is on for the request. */
  readonly verifyTls: boolean;
  readonly onDisableVerification: () => void;
  readonly onOpenLink: (url: string) => void;
  /** The address that was requested: the default domain and path of the response cookies. */
  readonly requestUrl: string;
  /** Empties the response pane of the tab. */
  readonly onClear: () => void;
  /** Opens the console; without it the Console button of a certificate error stays disabled. */
  readonly onOpenConsole?: (() => void) | undefined;
  /** Save Response > Save as example; without it the item is listed as unavailable. */
  readonly onSaveAsExample?: ((response: ResponseView, body: string) => void) | undefined;
  /** More actions after Clear response, such as Compare with previous. */
  readonly actionsExtra?: ReactNode;
  /** Set as variable for the text selected in the body; without it the button is not offered. */
  readonly onSetAsVariable?: ((text: string) => void) | undefined;
}

function Content({
  run,
  api,
  engine,
  verifyTls,
  onDisableVerification,
  onOpenLink,
  requestUrl,
  onClear,
  onOpenConsole,
  onSaveAsExample,
  actionsExtra,
  onSetAsVariable,
}: ResponsePaneProps): ReactNode {
  if (run.status === 'idle') return <p aria-live="polite">Enter the URL and click Send to get a response</p>;
  if (run.status === 'sending')
    return <p aria-live="polite">{run.receiving === undefined ? 'Sending…' : `Receiving ${run.receiving}…`}</p>;
  const { outcome } = run;
  if (outcome.outcome === 'cancelled') return <p aria-live="polite">Request cancelled</p>;
  if (outcome.response !== undefined) {
    return (
      <>
        <ResponseSummary response={outcome.response} />
        <ResponseActions
          api={api}
          requestId={outcome.requestId}
          response={outcome.response}
          onClear={onClear}
          onSaveAsExample={onSaveAsExample}
          extra={actionsExtra}
        />
        <ResponseTabs
          api={api}
          requestId={outcome.requestId}
          response={outcome.response}
          engine={engine}
          onOpenLink={onOpenLink}
          requestUrl={requestUrl}
          onSetAsVariable={onSetAsVariable}
        />
      </>
    );
  }
  const error = outcome.error ?? { kind: 'network' as const, message: '' };
  return (
    <ErrorPanel
      error={error}
      verifyTls={verifyTls}
      onDisableVerification={onDisableVerification}
      onOpenConsole={onOpenConsole}
    />
  );
}

export interface ResponseLayoutProps extends ResponsePaneProps {
  /** The request builder, shown beside or above the response. */
  readonly children: ReactNode;
}

/** The request builder and its response: the response can be collapsed and placed below or beside the request. */
export function ResponseLayout({ children, ...pane }: ResponseLayoutProps): ReactNode {
  const [collapsed, setCollapsed] = useState(false);
  const [side, setSide] = useState(false);
  return (
    <div style={{ display: 'grid', gap: 'var(--space-3)', gridTemplateColumns: side ? '1fr 1fr' : '1fr' }}>
      <div>{children}</div>
      <section aria-label="Response">
        <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: 14 }}>Response</h2>
          <button
            type="button"
            aria-expanded={!collapsed}
            onClick={() => {
              setCollapsed(!collapsed);
            }}
          >
            {collapsed ? 'Expand response' : 'Collapse response'}
          </button>
          <button
            type="button"
            aria-pressed={side}
            onClick={() => {
              setSide(!side);
            }}
          >
            {side ? 'Show response below' : 'Show response beside the request'}
          </button>
        </div>
        {collapsed ? null : <Content {...pane} />}
      </section>
    </div>
  );
}
