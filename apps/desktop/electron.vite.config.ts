import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'electron-vite';

// Workspace packages are TypeScript sources: they are bundled; only native modules stay external.
const bundled = [
  '@api-client/auth',
  '@api-client/auth/adapters',
  '@api-client/interop',
  '@api-client/interop/snippet',
  '@api-client/i18n',
  '@api-client/ipc',
  '@api-client/storage',
  '@api-client/crypto',
  '@api-client/profiles',
  '@api-client/search',
  '@api-client/variables',
  '@api-client/variables/adapters',
  '@api-client/requests',
  '@api-client/requests/adapters',
  '@api-client/workspaces',
  '@api-client/execution',
  '@api-client/execution/adapters',
  '@api-client/protocols',
  '@api-client/network',
  '@api-client/network/adapters',
  '@api-client/settings',
  '@api-client/settings/adapters',
  '@api-client/scripting',
  '@api-client/logging',
  '@api-client/ui',
  'zod',
  'kysely',
];

export default defineConfig({
  // The main process and the executor utility process are two entries of one build.
  main: {
    build: {
      externalizeDeps: { exclude: bundled },
      rolldownOptions: {
        input: {
          index: resolve(import.meta.dirname, 'src/main/index.ts'),
          executor: resolve(import.meta.dirname, 'src/main/executor/entry.ts'),
        },
      },
    },
  },
  // A sandboxed preload must be one CommonJS file.
  preload: {
    build: {
      externalizeDeps: { exclude: bundled },
      rolldownOptions: { output: { format: 'cjs', entryFileNames: 'index.cjs' } },
    },
  },
  renderer: { plugins: [react()] },
});
