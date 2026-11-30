import {
  bodyHeaderInfo,
  httpSendOptions,
  resolveHeaders,
  settingsOf,
  urlToSend,
  type HttpRequest,
} from '@api-client/requests';
import { useEffect, useRef, useState } from 'react';
import type { ExecutionApi } from '../features/request/execution-api.js';
import { IDLE, type RunState } from '../features/request/run-status.js';
import type { ExecutionResultMessage } from '../../shared/execution-channels.js';

export interface Executions {
  /** The run of a tab; a tab that never sent has the idle run. */
  readonly runOf: (tabId: string) => RunState;
  /** Sends the request of a tab; with `download` the body is saved to a file chosen by the user when it arrives. */
  readonly send: (tabId: string, request: HttpRequest, download: boolean) => void;
  readonly cancel: (tabId: string) => void;
  /** Shows a finished result in a tab, as if the tab had sent the request (a history entry that was opened). */
  readonly restore: (tabId: string, outcome: ExecutionResultMessage) => void;
  /** How many requests have finished since the window opened; it changes whenever one does. */
  readonly finished: number;
  /** Empties the response of a tab that has finished; a request in flight is not touched. */
  readonly clear: (tabId: string) => void;
  /** Asks the user for files (form-data parts and binary bodies). */
  readonly chooseFiles: (multiple: boolean) => Promise<readonly string[]>;
}

/** Used when the window has no way to execute requests: Send reports that instead of doing nothing. */
export const unavailableExecution: ExecutionApi = {
  send: (input) =>
    Promise.resolve({
      requestId: input.requestId,
      outcome: 'failed',
      error: { kind: 'invalid', message: 'Sending is not available in this window.' },
    }),
  cancel: () => Promise.resolve(false),
  saveBody: () => Promise.resolve(false),
  chooseFiles: () => Promise.resolve([]),
  readBody: () => Promise.resolve({ status: 'missing' }),
  onProgress: () => () => undefined,
};

/** The run of each tab: several tabs can have a request in flight at the same time. */
export function useExecutions(
  execution?: ExecutionApi,
  workspaceId?: string,
  elementOf?: (tabId: string) => string | undefined,
  /** The environment the selector holds; the main process lets the pin of the collection take its place. */
  environmentOf?: () => string | undefined,
): Executions {
  const api = execution ?? unavailableExecution;
  const [runs, setRuns] = useState<Readonly<Record<string, RunState>>>({});
  const tabOfRequest = useRef(new Map<string, string>());
  const requestOfTab = useRef(new Map<string, string>());
  const counter = useRef(0);
  const [finished, setFinished] = useState(0);
  const set = (tabId: string, run: RunState): void => {
    setRuns((current) => ({ ...current, [tabId]: run }));
  };
  useEffect(
    () =>
      api.onProgress((requestId, event) => {
        const tabId = tabOfRequest.current.get(requestId);
        if (tabId === undefined || event.type !== 'headers') return;
        const receiving = `${String(event.statusCode)} ${String(event.statusMessage)}`;
        setRuns((current) => ({ ...current, [tabId]: { status: 'sending', requestId, receiving } }));
      }),
    [api],
  );
  return {
    finished,
    restore: (tabId, outcome) => {
      set(tabId, { status: 'finished', outcome });
    },
    runOf: (tabId) => runs[tabId] ?? IDLE,
    send: (tabId, request, download) => {
      counter.current += 1;
      const requestId = `${tabId}-${String(counter.current)}`;
      tabOfRequest.current.set(requestId, tabId);
      requestOfTab.current.set(tabId, requestId);
      set(tabId, { status: 'sending', requestId });
      const elementId = elementOf?.(tabId);
      const environmentId = environmentOf?.();
      const url = urlToSend(request);
      const settings = settingsOf(request);
      const { entries } = resolveHeaders(request, {
        url,
        token: globalThis.crypto.randomUUID(),
        body: bodyHeaderInfo(request.body),
      });
      const sentEntries = entries.filter((entry) => entry.status === 'sent');
      // The main process makes the Content-Type (with the multipart boundary) and the Content-Length of the body.
      const generated = (name: string): boolean =>
        sentEntries.some((entry) => entry.origin === 'body' && entry.name === name);
      void api
        .send({
          requestId,
          method: request.method,
          url,
          headers: sentEntries.filter((entry) => entry.origin !== 'body').map(({ name, value }) => ({ name, value })),
          body: request.body,
          generated: { contentType: generated('Content-Type'), contentLength: generated('Content-Length') },
          verifyTls: request.verifyTls,
          http: httpSendOptions(settings),
          ...(settings.timeoutMs > 0 ? { timeoutMs: settings.timeoutMs } : {}),
          ...(workspaceId === undefined ? {} : { workspaceId }),
          ...(elementId === undefined ? {} : { elementId }),
          ...(environmentId === undefined ? {} : { environmentId }),
        })
        .then(async (outcome) => {
          tabOfRequest.current.delete(requestId);
          set(tabId, { status: 'finished', outcome });
          setFinished((count) => count + 1);
          if (download && outcome.outcome === 'completed') await api.saveBody(requestId);
        });
    },
    cancel: (tabId) => {
      void api.cancel(String(requestOfTab.current.get(tabId)));
    },
    clear: (tabId) => {
      setRuns((current) => (current[tabId]?.status === 'finished' ? { ...current, [tabId]: IDLE } : current));
    },
    chooseFiles: (multiple) => api.chooseFiles(multiple),
  };
}
