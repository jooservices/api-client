import {
  DEFAULT_HISTORY_SETTINGS,
  HISTORY_BODY_LIMIT,
  assertValidSettings,
  diffLines,
  diffPrevious,
  diffRequests,
  diffResponses,
  expiredIds,
  type DiffRow,
  type ResponseDiff,
  type ResponseDiffOptions,
  type HistoryEntry,
  type HistoryFilter,
  type HistoryOutcome,
  type HistorySettings,
  type LineDiff,
  type SentRequest,
  type HistoryResponse,
} from '../domain/index.js';

/** Where history lives: the profile and the workspace whose entries a call is about. */
export interface HistoryScope {
  readonly profileId: string;
  readonly workspaceId: string;
}

export interface HistoryRepository {
  add(profileId: string, entry: HistoryEntry, body: Uint8Array | undefined): void;
  /** Newest first. */
  list(scope: HistoryScope, filter: HistoryFilter, limit: number, offset: number): HistoryEntry[];
  get(profileId: string, id: string): HistoryEntry | undefined;
  body(profileId: string, id: string): Uint8Array | undefined;
  remove(profileId: string, ids: readonly string[]): number;
  clear(scope: HistoryScope): number;
  /** Id and time of every entry of the profile, for the retention rules. */
  ages(profileId: string): { id: string; sentAt: string }[];
  settings(profileId: string): HistorySettings | undefined;
  saveSettings(profileId: string, settings: HistorySettings): void;
}

export interface HistoryDependencies {
  readonly repository: HistoryRepository;
  readonly clock: { now(): Date };
  readonly ids: { next(): string };
}

/** What the executor reports about a finished send; it is what a history entry is made of. */
export interface FinishedSend {
  readonly outcome: HistoryOutcome;
  readonly response: HistoryResponse | undefined;
  readonly errorMessage: string | undefined;
}

export interface OpenedEntry {
  readonly entry: HistoryEntry;
  readonly body: Uint8Array | undefined;
}

export interface Comparison {
  readonly left: HistoryEntry;
  readonly right: HistoryEntry;
  readonly request: DiffRow[];
  readonly response: DiffRow[];
  /** The line diff of the bodies; undefined when a body is not stored or is too long to compare line by line. */
  readonly body: LineDiff[] | undefined;
}

/** Why there is nothing to compare: no earlier response of the request, or its body was not kept. */
export type NoPreviousReason = 'no-previous' | 'body-not-stored';

export type PreviousComparison =
  | ({ readonly found: true; readonly left: HistoryEntry; readonly right: HistoryEntry } & ResponseDiff)
  | { readonly found: false; readonly reason: NoPreviousReason };

export class HistoryEntryNotFoundError extends Error {
  public constructor() {
    super('The history entry does not exist.');
    this.name = 'HistoryEntryNotFoundError';
  }
}

const PAGE = 100;
const text = (bytes: Uint8Array | undefined): string | undefined =>
  bytes === undefined ? undefined : new TextDecoder().decode(bytes);

/** The request history (F-HIS-01): recorded from finished sends, listed, opened, compared and pruned. */
export class History {
  public constructor(private readonly deps: HistoryDependencies) {}

  public settings(profileId: string): HistorySettings {
    return this.deps.repository.settings(profileId) ?? DEFAULT_HISTORY_SETTINGS;
  }

  public saveSettings(profileId: string, settings: HistorySettings): HistorySettings {
    assertValidSettings(settings);
    this.deps.repository.saveSettings(profileId, settings);
    this.prune(profileId, settings);
    return settings;
  }

  /**
   * Records a finished send. With "save responses in history" off only the request and the status are kept; a body
   * larger than the storage limit is left out. Old entries are pruned after each record.
   */
  public record(
    scope: HistoryScope,
    sent: SentRequest,
    finished: FinishedSend,
    body: Uint8Array | undefined,
  ): HistoryEntry {
    const settings = this.settings(scope.profileId);
    const keepBody = settings.saveResponses && body !== undefined && body.length <= HISTORY_BODY_LIMIT;
    const entry: HistoryEntry = {
      id: this.deps.ids.next(),
      workspaceId: scope.workspaceId,
      sentAt: this.deps.clock.now().toISOString(),
      protocol: 'http',
      request: sent,
      outcome: finished.outcome,
      response: settings.saveResponses ? finished.response : undefined,
      errorMessage: finished.errorMessage,
      bodyStored: keepBody,
    };
    this.deps.repository.add(scope.profileId, entry, keepBody ? body : undefined);
    this.prune(scope.profileId, settings);
    return entry;
  }

  public list(scope: HistoryScope, filter: HistoryFilter, page = 0): HistoryEntry[] {
    return this.deps.repository.list(scope, filter, PAGE, page * PAGE);
  }

  public open(profileId: string, id: string): OpenedEntry {
    const entry = this.deps.repository.get(profileId, id);
    if (entry === undefined) throw new HistoryEntryNotFoundError();
    return { entry, body: this.deps.repository.body(profileId, id) };
  }

  public remove(profileId: string, ids: readonly string[]): number {
    return this.deps.repository.remove(profileId, ids);
  }

  public clear(scope: HistoryScope): number {
    return this.deps.repository.clear(scope);
  }

  /** The request, response and body differences of two entries. */
  public compare(profileId: string, leftId: string, rightId: string): Comparison {
    const left = this.open(profileId, leftId);
    const right = this.open(profileId, rightId);
    const leftText = text(left.body);
    const rightText = text(right.body);
    return {
      left: left.entry,
      right: right.entry,
      request: diffRequests(left.entry.request, right.entry.request),
      response: diffResponses(left.entry.response, right.entry.response),
      body: leftText === undefined || rightText === undefined ? undefined : diffLines(leftText, rightText),
    };
  }

  /**
   * Compares the latest response of a request (the same method and URL as sent) with the one before it (F-RES-07).
   * Only entries that kept a response count; when the earlier one has no stored body the reason says so.
   */
  public comparePrevious(
    scope: HistoryScope,
    request: { readonly method: string; readonly url: string },
    options: ResponseDiffOptions = {},
  ): PreviousComparison {
    const responded = this.deps.repository
      .list(scope, { method: request.method, text: request.url }, PAGE, 0)
      .flatMap((entry) =>
        entry.request.url === request.url && entry.response !== undefined ? [{ entry, response: entry.response }] : [],
      );
    const [current, previous] = responded;
    if (current === undefined || previous === undefined) return { found: false, reason: 'no-previous' };
    const currentBody = text(this.deps.repository.body(scope.profileId, current.entry.id));
    const previousBody = text(this.deps.repository.body(scope.profileId, previous.entry.id));
    if (currentBody === undefined || previousBody === undefined) return { found: false, reason: 'body-not-stored' };
    return {
      found: true,
      left: previous.entry,
      right: current.entry,
      ...diffPrevious(
        { response: previous.response, body: previousBody },
        { response: current.response, body: currentBody },
        options,
      ),
    };
  }

  /** The retention limits count the entries of the whole profile. */
  private prune(profileId: string, settings: HistorySettings): void {
    const doomed = expiredIds(this.deps.repository.ages(profileId), settings, this.deps.clock.now());
    if (doomed.length > 0) this.deps.repository.remove(profileId, doomed);
  }
}
