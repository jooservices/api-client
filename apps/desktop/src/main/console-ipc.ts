import { randomUUID } from 'node:crypto';
import type { Router } from '@api-client/ipc';
import { ConsoleService, entryOf, PREVIEW_LIMIT_BYTES } from '@api-client/scripting';
import { consoleClearChannel, consoleListChannel, consoleRawChannel } from '../shared/console-channels.js';
import type { InputSendObserver, ExecutionHost } from './execution-ipc.js';

/**
 * Records every finished send in the console. The body of a response is read when it is small enough to be shown.
 * Recording must never fail a send, so a response that cannot be read is recorded without its body.
 */
export function createConsoleObserver(
  console_: ConsoleService,
  host: Pick<ExecutionHost, 'readFile'>,
  now: () => Date = () => new Date(),
): InputSendObserver {
  return async (message, result, input) => {
    const response = result.response;
    const body =
      response !== undefined && response.sizeBytes <= PREVIEW_LIMIT_BYTES
        ? await host.readFile(response.bodyFile).catch(() => undefined)
        : undefined;
    console_.record(
      entryOf(
        randomUUID(),
        now(),
        { method: input.method, url: message.url, headers: input.headers ?? [], body: input.body },
        { outcome: result.outcome, errorMessage: result.error?.message, response },
        body,
      ),
    );
  };
}

/** Registers the console channels. */
export function registerConsoleChannels(router: Router, console_: ConsoleService): void {
  router.register(consoleListChannel, () => Promise.resolve(console_.list()));
  router.register(consoleRawChannel, ({ id }) => Promise.resolve({ view: console_.raw(id) }));
  router.register(consoleClearChannel, () => {
    console_.clear();
    return Promise.resolve({});
  });
}
