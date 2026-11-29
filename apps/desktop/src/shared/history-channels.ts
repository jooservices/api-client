import { defineChannel } from '@api-client/ipc';
import { z } from 'zod';
import { bodySchema } from './body-schema.js';
import { resultSchema } from './execution-channels.js';

/** Requests sent without a selected workspace are kept in this one. */
export const DEFAULT_WORKSPACE = 'default';

const header = z.object({ name: z.string(), value: z.string() });

const filter = z.object({
  text: z.string().optional(),
  method: z.string().optional(),
  statusClass: z.enum(['1xx', '2xx', '3xx', '4xx', '5xx', 'error']).optional(),
  protocol: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
});

/** A line of the history list: what the sidebar shows without opening the entry. */
const summary = z.object({
  id: z.string(),
  sentAt: z.string(),
  protocol: z.string(),
  method: z.string(),
  url: z.string(),
  outcome: z.enum(['completed', 'failed', 'cancelled']),
  statusCode: z.number().optional(),
  statusMessage: z.string().optional(),
  totalMs: z.number().optional(),
});

const sentRequest = z.object({
  method: z.string(),
  url: z.string(),
  headers: z.array(header),
  body: bodySchema,
  verifyTls: z.boolean(),
});

const diffRow = z.object({ field: z.string(), left: z.string(), right: z.string(), same: z.boolean() });

const settings = z.object({
  saveResponses: z.boolean(),
  maxEntries: z.number().int(),
  maxAgeDays: z.number().int(),
});

const scope = z.object({ workspaceId: z.string() });

/** The entries of the history of a workspace, newest first, one page of 100 at a time. */
export const historyListChannel = defineChannel(
  'history.list',
  scope.extend({ filter, page: z.number().int().nonnegative() }),
  z.object({ entries: z.array(summary) }),
);

/**
 * Opens an entry: the request as it was sent and its stored response. The body, when it was stored, can be read again
 * with the request id of the result.
 */
export const historyOpenChannel = defineChannel(
  'history.open',
  z.object({ id: z.string() }),
  z.discriminatedUnion('found', [
    z.object({ found: z.literal(true), request: sentRequest, result: resultSchema, bodyStored: z.boolean() }),
    z.object({ found: z.literal(false) }),
  ]),
);

export const historyDeleteChannel = defineChannel(
  'history.delete',
  z.object({ ids: z.array(z.string()) }),
  z.object({ removed: z.number() }),
);

/** Deletes the whole history of a workspace. */
export const historyClearChannel = defineChannel('history.clear', scope, z.object({ removed: z.number() }));

/** Compares two entries: the request, the response and (when both bodies are stored) the body, line by line. */
export const historyCompareChannel = defineChannel(
  'history.compare',
  z.object({ left: z.string(), right: z.string() }),
  z.discriminatedUnion('found', [
    z.object({
      found: z.literal(true),
      left: summary,
      right: summary,
      request: z.array(diffRow),
      response: z.array(diffRow),
      body: z.array(z.object({ kind: z.enum(['same', 'removed', 'added']), text: z.string() })).optional(),
    }),
    z.object({ found: z.literal(false) }),
  ]),
);

/**
 * Compares the latest response of a request (the method and URL as sent) with the one before it. Volatile headers such
 * as Date and ETag are ignored unless `includeVolatile` is set; `reason` says why there is nothing to compare.
 */
export const historyComparePreviousChannel = defineChannel(
  'history.comparePrevious',
  scope.extend({ method: z.string(), url: z.string(), includeVolatile: z.boolean().optional() }),
  z.discriminatedUnion('found', [
    z.object({
      found: z.literal(true),
      left: summary,
      right: summary,
      response: z.array(diffRow),
      body: z.array(z.object({ kind: z.enum(['same', 'removed', 'added']), text: z.string() })).optional(),
      summary: z.object({
        removedLines: z.number().optional(),
        addedLines: z.number().optional(),
        previousStatus: z.string(),
        currentStatus: z.string(),
        statusChanged: z.boolean(),
        previousMs: z.number(),
        currentMs: z.number(),
        deltaMs: z.number(),
      }),
    }),
    z.object({ found: z.literal(false), reason: z.enum(['no-previous', 'body-not-stored']) }),
  ]),
);

export const historySettingsChannel = defineChannel('history.settings', z.object({}), settings);

export const historySaveSettingsChannel = defineChannel(
  'history.saveSettings',
  settings,
  z.discriminatedUnion('ok', [
    z.object({ ok: z.literal(true), settings }),
    z.object({ ok: z.literal(false), message: z.string() }),
  ]),
);

export const historyChannels = [
  historyListChannel,
  historyOpenChannel,
  historyDeleteChannel,
  historyClearChannel,
  historyCompareChannel,
  historyComparePreviousChannel,
  historySettingsChannel,
  historySaveSettingsChannel,
] as const;

export type HistorySummaryMessage = z.infer<typeof summary>;
export type HistoryFilterMessage = z.infer<typeof filter>;
export type HistorySettingsMessage = z.infer<typeof settings>;
export type OpenedHistoryMessage = z.infer<(typeof historyOpenChannel)['response']>;
export type ComparisonMessage = z.infer<(typeof historyCompareChannel)['response']>;
export type PreviousComparisonMessage = z.infer<(typeof historyComparePreviousChannel)['response']>;
