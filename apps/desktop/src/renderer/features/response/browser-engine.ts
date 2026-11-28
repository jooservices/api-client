import { createWorkerEngine, type Engine } from './engine.js';

/** The engine of the window: the heavy text work runs in a worker so a large body never blocks the interface. */
export function createBrowserEngine(): Engine {
  return createWorkerEngine(new Worker(new URL('./engine-worker.ts', import.meta.url), { type: 'module' }));
}
