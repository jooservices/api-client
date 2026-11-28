import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['{apps,modules,platform,ui}/**/*.test.{ts,tsx}'],
    passWithNoTests: true,
    testTimeout: 30_000,
    setupFiles: ['./tests/vitest.setup.ts'],
    coverage: {
      provider: 'v8',
      include: ['{apps,modules,platform,ui}/**/src/**/*.{ts,tsx}'],
      exclude: ['**/*.test.{ts,tsx}', '**/*.contract.ts', '**/test-support/**', '**/generated/**', '**/*.d.ts'],
      thresholds: { lines: 100, branches: 100, functions: 100, statements: 100, perFile: true },
    },
  },
});
