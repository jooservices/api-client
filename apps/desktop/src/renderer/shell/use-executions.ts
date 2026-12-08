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
  /** Asks the user for files and keeps a copy of each in the database (the Embed file action). */
  readonly embedFiles: (multiple: boolean) => Promise<readonly string[]>;
  /** The question of a write in a protected environment that waits for the person; undefined when there is none. */
  readonly protection: ProtectionPrompt | undefined;
  /** The person's answer: send (and maybe not ask again today for this request) or do not send. */
  readonly answerProtection: (send: boolean, skipToday: boolean) => void;
}

/** What the confirmation dialog shows: the method, the URL and the environment. */
export interface ProtectionPrompt {
  readonly method: string;
  readonly url: string;
  readonly environmentName: string;
}

/** A send that waits for the answer to the protection question. */
interface Waiting extends ProtectionPrompt {
  readonly tabId: string;
  readonly request: HttpRequest;
  readonly download: boolean;
  readonly protectionKey: string;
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
  embedFiles: () => Promise.resolve([]),
  readBody: () => Promise.resolve({ status: 'missing' }),
  onProgress: () => () => undefined,
};

/**
 * The authorization a send carries from the window: "No Auth" when the person switched the generated Authorization
 * header off, the draft of a request that is not saved, and nothing for a saved request, whose stored authorization
 * (and the one of its parents) the main process reads.
 */
function authOf(
  request: HttpRequest,
  elementId: string | undefined,
): { readonly auth?: { readonly type: string; readonly fields: Readonly<Record<string, string>> } } {
  if (request.disabledGenerated.includes('authorization')) return { auth: { type: 'none', fields: {} } };
  return elementId === undefined && request.auth !== undefined ? { auth: request.auth } : {};
}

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
  const [waiting, setWaiting] = useState<Waiting | undefined>(undefined);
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
  const dispatch = (
    tabId: string,
    request: HttpRequest,
    download: boolean,
    confirmation: { readonly confirmed: boolean; readonly protectionKey: string },
  ): void => {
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
        ...authOf(request, elementId),
        protectionKey: confirmation.protectionKey,
        ...(confirmation.confirmed ? { protectionConfirmed: true } : {}),
      })
      .then(async (outcome) => {
        tabOfRequest.current.delete(requestId);
        set(tabId, { status: 'finished', outcome });
        setFinished((count) => count + 1);
        if (download && outcome.outcome === 'completed') await api.saveBody(requestId);
      });
  };
  /** Asks the main process whether the send needs the person's confirmation, then sends or waits for the answer. */
  const send = (tabId: string, request: HttpRequest, download: boolean): void => {
    const protectionKey = elementOf?.(tabId) ?? tabId;
    if (api.checkProtection === undefined) {
      dispatch(tabId, request, download, { confirmed: false, protectionKey });
      return;
    }
    const elementId = elementOf?.(tabId);
    const environmentId = environmentOf?.();
    void api
      .checkProtection({
        method: request.method,
        protectionKey,
        ...(workspaceId === undefined ? {} : { workspaceId }),
        ...(elementId === undefined ? {} : { elementId }),
        ...(environmentId === undefined ? {} : { environmentId }),
      })
      .then((answer) => {
        if (answer.ask) {
          setWaiting({
            tabId,
            request,
            download,
            protectionKey,
            method: request.method,
            url: urlToSend(request),
            environmentName: answer.environmentName ?? '',
          });
          return;
        }
        dispatch(tabId, request, download, { confirmed: false, protectionKey });
      });
  };
  const answerProtection = (confirmed: boolean, skipToday: boolean): void => {
    const pending = waiting;
    setWaiting(undefined);
    if (pending === undefined || !confirmed) return;
    if (skipToday) void api.skipProtectionToday?.(pending.protectionKey);
    dispatch(pending.tabId, pending.request, pending.download, {
      confirmed: true,
      protectionKey: pending.protectionKey,
    });
  };
  return {
    finished,
    restore: (tabId, outcome) => {
      set(tabId, { status: 'finished', outcome });
    },
    runOf: (tabId) => runs[tabId] ?? IDLE,
    send,
    protection:
      waiting === undefined
        ? undefined
        : { method: waiting.method, url: waiting.url, environmentName: waiting.environmentName },
    answerProtection,
    cancel: (tabId) => {
      void api.cancel(String(requestOfTab.current.get(tabId)));
    },
    clear: (tabId) => {
      setRuns((current) => (current[tabId]?.status === 'finished' ? { ...current, [tabId]: IDLE } : current));
    },
    chooseFiles: (multiple) => api.chooseFiles(multiple),
    embedFiles: (multiple) => api.embedFiles(multiple),
  };
}
