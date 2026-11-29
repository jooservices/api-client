import { createClient, type Invoke } from '@api-client/ipc';
import {
  consoleClearChannel,
  consoleListChannel,
  consoleRawChannel,
  type ConsoleViewMessage,
} from '../../../shared/console-channels.js';

export type ConsoleView = ConsoleViewMessage;

export interface ConsoleListing {
  readonly views: readonly ConsoleView[];
  readonly dropped: number;
}

/** The console of the main process as plain functions. */
export interface ConsoleApi {
  /** The requests of this run, oldest first, with secrets masked. */
  list(): Promise<ConsoleListing>;
  /** One entry with the real values; undefined when it was dropped or cleared. */
  raw(id: string): Promise<ConsoleView | undefined>;
  clear(): Promise<void>;
}

export function createConsoleApi(invoke: Invoke): ConsoleApi {
  const call = createClient(invoke);
  return {
    list: () => call(consoleListChannel, {}),
    raw: async (id) => (await call(consoleRawChannel, { id })).view,
    clear: async () => {
      await call(consoleClearChannel, {});
    },
  };
}
