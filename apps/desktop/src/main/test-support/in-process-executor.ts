import { ExecutorClient, type Child } from '../executor/client.js';
import { startWorker } from '../executor/worker.js';

/** The real executor worker, running in this process behind the same message protocol as the utility process. */
export function inProcessExecutor(bodyDirectory: string): ExecutorClient {
  return new ExecutorClient(() => {
    let toWorker: (message: { data: unknown }) => void = () => undefined;
    let fromWorker: (message: unknown) => void = () => undefined;
    startWorker(
      {
        postMessage: (message) => {
          queueMicrotask(() => {
            fromWorker(message);
          });
        },
        on: (_event, listener) => {
          toWorker = listener;
        },
      },
      bodyDirectory,
    );
    const child: Child = {
      postMessage: (message) => {
        toWorker({ data: message });
      },
      on: (event: string, listener: (message?: unknown) => void) => {
        if (event === 'message') fromWorker = listener;
      },
      kill: () => true,
    };
    return child;
  });
}
