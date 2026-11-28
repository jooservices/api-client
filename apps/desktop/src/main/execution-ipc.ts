import type { ExecutionEvent, ExecutionResult } from '@api-client/execution';
import type { Router } from '@api-client/ipc';
import type { BodyIo } from '@api-client/requests';
import {
  executionCancelChannel,
  executionReadBodyChannel,
  executionSaveBodyChannel,
  executionSendChannel,
  filesChooseChannel,
} from '../shared/execution-channels.js';
import type { ExecutorClient } from './executor/client.js';
import { tryPrepareSend } from './send-body.js';

/** What the executor handlers need from the window system. */
export interface ExecutionHost extends BodyIo {
  /** Tells the renderer about progress of a request. */
  emit(requestId: string, event: ExecutionEvent): void;
  /** Asks where to save a body; undefined when the user cancels. */
  chooseSavePath(): Promise<string | undefined>;
  copyFile(from: string, to: string): Promise<void>;
  /** Asks for files to attach; an empty list when the user cancels. */
  chooseFiles(multiple: boolean): Promise<string[]>;
}

/** Registers send, cancel and save-body behind the router; bodies stay in the temp folder until they are saved. */
export function registerExecution(router: Router, executor: ExecutorClient, host: ExecutionHost): void {
  const bodies = new Map<string, { readonly file: string; readonly sizeBytes: number }>();
  router.register(executionSendChannel, async (message) => {
    const prepared = await tryPrepareSend(message, host);
    if ('failure' in prepared) {
      const failed = { kind: 'invalid' as const, message: prepared.failure };
      host.emit(message.requestId, { type: 'error', ...failed });
      return { requestId: message.requestId, outcome: 'failed' as const, error: failed };
    }
    const { input } = prepared;
    const result = await executor.send(input, (event) => {
      host.emit(input.requestId, event);
    });
    if (result.response === undefined) return result as Omit<ExecutionResult, 'response'>;
    bodies.set(result.requestId, { file: result.response.bodyFile, sizeBytes: result.response.sizeBytes });
    return { ...result, response: { ...result.response, headers: [...result.response.headers] } };
  });
  router.register(filesChooseChannel, async ({ multiple }) => ({ paths: await host.chooseFiles(multiple) }));
  router.register(executionCancelChannel, ({ requestId }) =>
    Promise.resolve({ cancelled: executor.cancel(requestId) }),
  );
  router.register(executionSaveBodyChannel, async ({ requestId }) => {
    const from = bodies.get(requestId)?.file;
    if (from === undefined) return { saved: false };
    const to = await host.chooseSavePath();
    if (to === undefined) return { saved: false };
    await host.copyFile(from, to);
    return { saved: true };
  });
  router.register(executionReadBodyChannel, async ({ requestId, maxBytes }) => {
    const body = bodies.get(requestId);
    if (body === undefined) return { status: 'missing' as const };
    if (body.sizeBytes > maxBytes) return { status: 'tooLarge' as const, sizeBytes: body.sizeBytes };
    return { status: 'ok' as const, bytes: await host.readFile(body.file) };
  });
}
