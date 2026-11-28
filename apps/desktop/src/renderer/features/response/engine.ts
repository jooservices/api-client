import { filterJson, prettyText, type FilterOutcome } from './filters.js';
import type { DetectedFormat } from './format.js';

/** The heavy text work of the viewer: it runs in a worker so a large body never blocks the window. */
export interface Engine {
  pretty(format: DetectedFormat, text: string): Promise<string>;
  jsonPath(text: string, expression: string): Promise<FilterOutcome>;
}

export type EngineRequest =
  | { readonly id: number; readonly op: 'pretty'; readonly format: DetectedFormat; readonly text: string }
  | { readonly id: number; readonly op: 'jsonPath'; readonly text: string; readonly expression: string };

export interface EngineReply {
  readonly id: number;
  readonly value: string | FilterOutcome;
}

/** Runs one request; the worker and the in-process engine share it. */
export function handleRequest(request: EngineRequest): EngineReply {
  return request.op === 'pretty'
    ? { id: request.id, value: prettyText(request.format, request.text) }
    : { id: request.id, value: filterJson(request.text, request.expression) };
}

/** The engine in the calling thread: used where there is no worker (tests, and a fallback). */
export const localEngine: Engine = {
  pretty: (format, text) => Promise.resolve(prettyText(format, text)),
  jsonPath: (text, expression) => Promise.resolve(filterJson(text, expression)),
};

/** The part of a Worker the client uses. */
export interface WorkerLike {
  postMessage(message: EngineRequest): void;
  addEventListener(type: 'message', listener: (event: { readonly data: EngineReply }) => void): void;
}

/** An engine that sends its requests to a worker and matches the replies by identifier. */
export function createWorkerEngine(worker: WorkerLike): Engine {
  let counter = 0;
  const waiting = new Map<number, (value: string | FilterOutcome) => void>();
  worker.addEventListener('message', ({ data }) => {
    waiting.get(data.id)?.(data.value);
    waiting.delete(data.id);
  });
  const ask = (build: (id: number) => EngineRequest): Promise<string | FilterOutcome> =>
    new Promise((resolve) => {
      counter += 1;
      waiting.set(counter, resolve);
      worker.postMessage(build(counter));
    });
  return {
    pretty: async (format, text) => (await ask((id) => ({ id, op: 'pretty', format, text }))) as string,
    jsonPath: async (text, expression) =>
      (await ask((id) => ({ id, op: 'jsonPath', text, expression }))) as FilterOutcome,
  };
}
