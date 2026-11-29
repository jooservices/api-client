import { createClient, type Invoke } from '@api-client/ipc';
import {
  historyClearChannel,
  historyCompareChannel,
  historyComparePreviousChannel,
  historyDeleteChannel,
  historyListChannel,
  historyOpenChannel,
  historySaveSettingsChannel,
  historySettingsChannel,
  type ComparisonMessage,
  type HistoryFilterMessage,
  type HistorySettingsMessage,
  type HistorySummaryMessage,
  type OpenedHistoryMessage,
  type PreviousComparisonMessage,
} from '../../../shared/history-channels.js';

export type HistoryEntryView = HistorySummaryMessage;
export type HistoryFilterView = HistoryFilterMessage;
export type HistorySettingsView = HistorySettingsMessage;
export type OpenedHistory = Extract<OpenedHistoryMessage, { found: true }>;
export type Comparison = Extract<ComparisonMessage, { found: true }>;
export type PreviousComparison = PreviousComparisonMessage;
export type FoundPreviousComparison = Extract<PreviousComparisonMessage, { found: true }>;
type SaveOutcome =
  { readonly ok: true; readonly settings: HistorySettingsView } | { readonly ok: false; readonly message: string };

/** The request history as plain functions. */
export interface HistoryApi {
  /** One page (100 entries) of a workspace, newest first. */
  list(workspaceId: string, filter: HistoryFilterView, page: number): Promise<readonly HistoryEntryView[]>;
  /** The entry as it was sent with its stored response; undefined when it no longer exists. */
  open(id: string): Promise<OpenedHistory | undefined>;
  remove(ids: readonly string[]): Promise<number>;
  clear(workspaceId: string): Promise<number>;
  compare(left: string, right: string): Promise<Comparison | undefined>;
  /** The latest response of a request against the one before it; volatile headers are ignored unless asked for. */
  comparePrevious(
    workspaceId: string,
    request: { readonly method: string; readonly url: string },
    includeVolatile: boolean,
  ): Promise<PreviousComparison>;
  settings(): Promise<HistorySettingsView>;
  saveSettings(settings: HistorySettingsView): Promise<SaveOutcome>;
}

export function createHistoryApi(invoke: Invoke): HistoryApi {
  const call = createClient(invoke);
  return {
    list: async (workspaceId, filter, page) => (await call(historyListChannel, { workspaceId, filter, page })).entries,
    open: async (id) => {
      const opened = await call(historyOpenChannel, { id });
      return opened.found ? opened : undefined;
    },
    remove: async (ids) => (await call(historyDeleteChannel, { ids: [...ids] })).removed,
    clear: async (workspaceId) => (await call(historyClearChannel, { workspaceId })).removed,
    compare: async (left, right) => {
      const compared = await call(historyCompareChannel, { left, right });
      return compared.found ? compared : undefined;
    },
    comparePrevious: (workspaceId, request, includeVolatile) =>
      call(historyComparePreviousChannel, { workspaceId, ...request, includeVolatile }),
    settings: () => call(historySettingsChannel, {}),
    saveSettings: (settings) => call(historySaveSettingsChannel, settings),
  };
}
