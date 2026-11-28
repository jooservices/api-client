import react from '@vitejs/plugin-react';
import { defineConfig } from 'electron-vite';

// Workspace packages are TypeScript sources: they are bundled; only native modules stay external.
const bundled = [
  '@api-client/ipc',
  '@api-client/storage',
  '@api-client/crypto',
  '@api-client/profiles',
  '@api-client/requests',
  '@api-client/requests/adapters',
  '@api-client/workspaces',
  '@api-client/ui',
  'zod',
  'kysely',
];

export default defineConfig({
  main: { build: { externalizeDeps: { exclude: bundled } } },
  // A sandboxed preload must be one CommonJS file.
  preload: {
    build: {
      externalizeDeps: { exclude: bundled },
      rolldownOptions: { output: { format: 'cjs', entryFileNames: 'index.cjs' } },
    },
  },
  renderer: { plugins: [react()] },
});
