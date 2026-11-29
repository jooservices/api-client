import runtime, { type Run } from 'postman-runtime';
import collections from 'postman-collection';
import type { CorpusCase } from './corpus.js';

export interface CaseResult {
  readonly id: string;
  readonly assertions: readonly { readonly name: string; readonly passed: boolean }[];
  readonly errors: readonly string[];
  readonly durationMs: number;
}

export interface RunnerLike {
  run(collection: unknown, options: Record<string, unknown>, callback: (error: Error | null, run: Run) => void): void;
}

/**
 * Runs one corpus case through postman-runtime; `abortWhen` aborts the run once it resolves. `runOptions` adds
 * options of the runtime to the run, such as the `environment`, the `globals` and the iteration `data`.
 */
export function runCase(
  entry: CorpusCase,
  abortWhen?: Promise<void>,
  runner: RunnerLike = new runtime.Runner(),
  runOptions: Readonly<Record<string, unknown>> = {},
): Promise<CaseResult> {
  return new Promise((resolve, reject) => {
    const started = performance.now();
    const assertions: { name: string; passed: boolean }[] = [];
    const errors: string[] = [];
    runner.run(
      new collections.Collection(entry.collection),
      { timeout: { request: 10_000, script: 10_000 }, ...runOptions },
      (error, run) => {
        if (error !== null) {
          reject(error);
          return;
        }
        void abortWhen?.then(() => {
          run.abort();
        });
        run.start({
          assertion: (_cursor, list) => {
            for (const a of list) assertions.push({ name: a.name, passed: a.passed });
          },
          request: (requestError) => {
            if (requestError !== null) errors.push(requestError.message);
          },
          script: (scriptError) => {
            if (scriptError !== null) errors.push(scriptError.message);
          },
          done: () => {
            resolve({ id: entry.id, assertions, errors, durationMs: Math.round(performance.now() - started) });
          },
        });
      },
    );
    return undefined;
  });
}
