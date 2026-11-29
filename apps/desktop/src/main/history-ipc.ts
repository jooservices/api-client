import type { ExecutionResult } from '@api-client/execution';
import type { Router } from '@api-client/ipc';
import {
  HISTORY_BODY_LIMIT,
  HistoryEntryNotFoundError,
  InvalidHistorySettingsError,
  NO_BODY,
  type History,
  type HistoryEntry,
  type HistoryScope,
  type SentRequest,
} from '@api-client/requests';
import { randomUUID } from 'node:crypto';
import type { SendInputMessage } from '../shared/execution-channels.js';
import {
  DEFAULT_WORKSPACE,
  historyClearChannel,
  historyCompareChannel,
  historyComparePreviousChannel,
  historyDeleteChannel,
  historyListChannel,
  historyOpenChannel,
  historySaveSettingsChannel,
  historySettingsChannel,
  type HistorySummaryMessage,
} from '../shared/history-channels.js';
import type { ExecutionHost, SendObserver } from './execution-ipc.js';
import type { ResponseBodies } from './response-bodies.js';

const sentOf = (message: SendInputMessage): SentRequest => ({
  method: message.method,
  url: message.url,
  headers: message.headers,
  body: message.body ?? NO_BODY,
  verifyTls: message.verifyTls ?? true,
});

function summaryOf(entry: HistoryEntry): HistorySummaryMessage {
  return {
    id: entry.id,
    sentAt: entry.sentAt,
    protocol: entry.protocol,
    method: entry.request.method,
    url: entry.request.url,
    outcome: entry.outcome,
    ...(entry.response === undefined
      ? {}
      : {
          statusCode: entry.response.statusCode,
          statusMessage: entry.response.statusMessage,
          totalMs: entry.response.totalMs,
        }),
  };
}

/**
 * Records every finished send in the history of the open session. A session that is locked or ended has no profile to
 * record for, and recording must never fail a send: both leave the send untouched.
 */
export function createSendObserver(
  history: History,
  profileId: () => string,
  host: Pick<ExecutionHost, 'readFile'>,
): SendObserver {
  return async (message, result: ExecutionResult) => {
    try {
      const scope: HistoryScope = { profileId: profileId(), workspaceId: message.workspaceId ?? DEFAULT_WORKSPACE };
      const response = result.response;
      const body =
        response !== undefined && response.sizeBytes <= HISTORY_BODY_LIMIT
          ? await host.readFile(response.bodyFile)
          : undefined;
      history.record(
        scope,
        sentOf(message),
        {
          outcome: result.outcome,
          response:
            response === undefined
              ? undefined
              : {
                  statusCode: response.statusCode,
                  statusMessage: response.statusMessage,
                  httpVersion: response.httpVersion,
                  headers: response.headers.map(({ name, value }) => ({ name, value })),
                  sizeBytes: response.sizeBytes,
                  totalMs: response.totalMs,
                },
          errorMessage: result.error?.message,
        },
        body,
      );
    } catch {
      // History is a convenience: a failure to record (no open session, a body that vanished) is not the user's problem.
    }
  };
}

/** Registers the history channels; every call works on the history of the profile of the running session. */
export function registerHistoryChannels(
  router: Router,
  history: History,
  profileId: () => string,
  bodies: ResponseBodies,
  host: Pick<ExecutionHost, 'writeBodyFile'>,
): void {
  router.register(historyListChannel, ({ workspaceId, filter, page }) => {
    const entries = history.list({ profileId: profileId(), workspaceId }, filter, page);
    return Promise.resolve({ entries: entries.map(summaryOf) });
  });
  router.register(historyOpenChannel, async ({ id }) => {
    try {
      const { entry, body } = history.open(profileId(), id);
      const requestId = `history-${randomUUID()}`;
      const stored = body === undefined ? undefined : { file: await host.writeBodyFile(body), sizeBytes: body.length };
      if (stored !== undefined) bodies.set(requestId, { ...stored, suggestedName: 'response' });
      const { response } = entry;
      return {
        found: true as const,
        request: { ...entry.request, headers: [...entry.request.headers] },
        bodyStored: entry.bodyStored,
        result:
          response === undefined
            ? {
                requestId,
                outcome: entry.outcome,
                error: { kind: 'network' as const, message: entry.errorMessage ?? 'The request did not complete.' },
              }
            : {
                requestId,
                outcome: entry.outcome,
                response: {
                  ...response,
                  headers: [...response.headers],
                  bodyFile: stored?.file ?? '',
                  timings: {},
                },
              },
      };
    } catch (error) {
      if (error instanceof HistoryEntryNotFoundError) return { found: false as const };
      throw error;
    }
  });
  router.register(historyDeleteChannel, ({ ids }) => Promise.resolve({ removed: history.remove(profileId(), ids) }));
  router.register(historyClearChannel, ({ workspaceId }) =>
    Promise.resolve({ removed: history.clear({ profileId: profileId(), workspaceId }) }),
  );
  router.register(historyCompareChannel, ({ left, right }) => {
    try {
      const comparison = history.compare(profileId(), left, right);
      return Promise.resolve({
        found: true as const,
        left: summaryOf(comparison.left),
        right: summaryOf(comparison.right),
        request: comparison.request,
        response: comparison.response,
        ...(comparison.body === undefined ? {} : { body: comparison.body }),
      });
    } catch (error) {
      if (error instanceof HistoryEntryNotFoundError) return Promise.resolve({ found: false as const });
      throw error;
    }
  });
  router.register(historyComparePreviousChannel, ({ workspaceId, method, url, includeVolatile }) => {
    const compared = history.comparePrevious(
      { profileId: profileId(), workspaceId },
      { method, url },
      { includeVolatile: includeVolatile === true },
    );
    if (!compared.found) return Promise.resolve({ found: false as const, reason: compared.reason });
    return Promise.resolve({
      found: true as const,
      left: summaryOf(compared.left),
      right: summaryOf(compared.right),
      response: compared.response,
      ...(compared.body === undefined ? {} : { body: compared.body }),
      summary: compared.summary,
    });
  });
  router.register(historySettingsChannel, () => Promise.resolve(history.settings(profileId())));
  router.register(historySaveSettingsChannel, (settings) => {
    try {
      return Promise.resolve({ ok: true as const, settings: history.saveSettings(profileId(), settings) });
    } catch (error) {
      if (error instanceof InvalidHistorySettingsError) {
        return Promise.resolve({ ok: false as const, message: error.message });
      }
      throw error;
    }
  });
}
