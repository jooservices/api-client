import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Linter } from 'eslint';
import tseslint from 'typescript-eslint';
import { noLiteralJsxStringRule } from '../tools/eslint-jsx-literals.mjs';

function lintJsx(code) {
  const linter = new Linter();
  return linter.verify(
    code,
    [
      {
        files: ['**/*.tsx'],
        languageOptions: {
          parser: tseslint.parser,
          parserOptions: { ecmaFeatures: { jsx: true } },
        },
        plugins: { local: { rules: { 'no-literal-jsx-string': noLiteralJsxStringRule } } },
        rules: { 'local/no-literal-jsx-string': 'error' },
      },
    ],
    'sample.tsx',
  );
}

test('Given JSX text and text attributes with hard-coded strings, when linted, then each is reported', () => {
  const messages = lintJsx(`
    export const A = ({ open, name }: { open: boolean; name: string }) => (
      <div aria-label="Dialog" title={'Save'} placeholder={\`Enter \${name}\`} data-testid="x">
        Save changes
        {'Inline'}
        {\`Hello \${name}\`}
        {open ? 'Hide' : 'Show'}
        {open && 'Extra'}
        {<span ns:attr="ignored" />}
      </div>
    );
  `);
  assert.equal(messages.length, 9);
});

test('Given JSX using t(...), non-text attributes, empty alt, symbols and whitespace, when linted, then no violation is reported', () => {
  const messages = lintJsx(`
    export const B = ({ t, n, cond }: { t: (k: string) => string; n: number; cond: boolean }) => (
      <>
        <button type="button" disabled aria-label={t('save')} data-testid="save-btn">
          {t('save')}
          {123}
          <img src="a.png" alt="" />
          <span aria-hidden="true">×</span>
          <span>{\`\${n} / \${n}\`}</span>
          <span aria-label={cond ? t('a') : undefined} />
          <span title={<span>{t('save')}</span>} />
          <span title={undefined} />
          <span label />
        </button>
      </>
    );
  `);
  assert.deepEqual(messages, []);
});
