export { CustomMethods, type CustomMethodRepository } from './custom-methods.js';
export {
  NotAvailableError,
  createRequest,
  settingChange,
  switchRequestType,
  updateRequestDraft,
  type DraftChange,
  type SettingChange,
} from './requests.js';
export {
  History,
  HistoryEntryNotFoundError,
  type Comparison,
  type FinishedSend,
  type HistoryDependencies,
  type HistoryRepository,
  type HistoryScope,
  type NoPreviousReason,
  type OpenedEntry,
  type PreviousComparison,
} from './history.js';
export { DraftJournal, JOURNAL_INTERVAL_MS, type JournalTimer } from './draft-journal.js';
export {
  EmbeddedFileNotFoundError,
  EmbeddedFiles,
  InvalidFileNameError,
  type EmbeddedFile,
  type EmbeddedFileRepository,
} from './embedded-files.js';
export {
  EMBEDDED_PREFIX,
  embeddedId,
  embeddedReference,
  guardedIo,
  resolveReference,
  storeReference,
  type EmbeddedFileReader,
  type FileAccess,
  type Resolution,
  type StoredReference,
} from './file-reference.js';
