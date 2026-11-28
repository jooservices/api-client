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

/** Runs one corpus case through postman-runtime; `abortAfterMs` aborts the run that long after its first request starts. */
export function runCase(
  entry: CorpusCase,
  abortAfterMs?: number,
  runner: RunnerLike = new runtime.Runner(),
): Promise<CaseResult> {
  return new Promise((resolve, reject) => {
    const started = performance.now();
    const assertions: { name: string; passed: boolean }[] = [];
    const errors: string[] = [];
    runner.run(
      new collections.Collection(entry.collection),
      { timeout: { request: 10_000, script: 10_000 } },
      (error, run) => {
        if (error !== null) {
          reject(error);
          return;
        }
        run.start({
          beforeRequest: () => {
            if (abortAfterMs !== undefined)
              setTimeout(() => {
                run.abort();
              }, abortAfterMs);
          },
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
