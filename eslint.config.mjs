import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';
import { noLiteralJsxStringRule } from './tools/eslint-jsx-literals.mjs';

const TS = ['**/*.ts', '**/*.tsx'];
const SUPPRESSION = /eslint-disable|@ts-ignore|@ts-expect-error|@ts-nocheck|NOSONAR/;

const noSuppressionComments = {
  rules: {
    'no-suppression-comments': {
      meta: { type: 'problem', schema: [], messages: { found: 'Suppression comments are not allowed.' } },
      create(context) {
        return {
          Program() {
            for (const comment of context.sourceCode.getAllComments()) {
              if (SUPPRESSION.test(comment.value)) context.report({ loc: comment.loc, messageId: 'found' });
            }
          },
        };
      },
    },
  },
};

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/out/**',
      '**/stage/**',
      '**/release*/**',
      'coverage/**',
      '**/generated/**',
    ],
  },
  ...[...tseslint.configs.strictTypeChecked, ...tseslint.configs.stylisticTypeChecked].map((c) => ({
    ...c,
    files: TS,
  })),
  { ...reactHooks.configs.flat['recommended-latest'], files: ['**/*.tsx'] },
  { ...jsxA11y.flatConfigs.recommended, files: ['**/*.tsx'] },
  {
    files: TS,
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    linterOptions: { reportUnusedDisableDirectives: 'off' },
    plugins: {
      local: { rules: { ...noSuppressionComments.rules, 'no-literal-jsx-string': noLiteralJsxStringRule } },
    },
    rules: {
      complexity: ['error', 10],
      'local/no-suppression-comments': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      'max-depth': ['warn', 4],
      'max-lines': ['warn', 400],
      'max-lines-per-function': ['warn', 80],
      'max-params': ['warn', 4],
    },
  },
  {
    files: ['apps/**/*.tsx', 'ui/**/*.tsx'],
    ignores: ['**/*.test.tsx', '**/test-support/**'],
    rules: {
      'local/no-literal-jsx-string': 'error',
    },
  },
);
