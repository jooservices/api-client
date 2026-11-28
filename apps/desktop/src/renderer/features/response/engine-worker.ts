import { handleRequest, type EngineRequest } from './engine.js';

/** The worker entry: it answers every request of the engine client with the same code the in-process engine uses. */
self.addEventListener('message', (event: MessageEvent<EngineRequest>) => {
  self.postMessage(handleRequest(event.data));
});
