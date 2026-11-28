import { start } from './start.js';

// No top-level await: Electron emits `ready` only after the main module has finished evaluating.
void start();
