import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkThemeContrast,
  checkTokenSets,
  contrastRatio,
  parseHex,
  parseThemes,
  run,
} from '../tools/check-contrast.mjs';
import { ROOT, project, tool } from './helpers.mjs';

test('Given hex colors, when contrast is computed, then short and full hex work and invalid values return undefined', () => {
  assert.deepEqual(parseHex('#fff'), [255, 255, 255]);
  assert.deepEqual(parseHex('#000000'), [0, 0, 0]);
  assert.equal(parseHex('rgb(0,0,0)'), undefined);
  assert.equal(contrastRatio('#fff', '#000')?.toFixed(2), '21.00');
  assert.equal(contrastRatio('#000', '#fff')?.toFixed(2), '21.00');
  assert.equal(contrastRatio('red', '#fff'), undefined);
});

test('Given CSS with theme blocks, when parsed, then each data-theme name gets its own tokens', () => {
  const themes = parseThemes(
    ':root, :root[data-theme=\'light\'] { --color-bg: #fff; } :root[data-theme="dark"] { --color-bg: #000; } .x { --color-bg: red; }',
  );
  assert.deepEqual(Object.keys(themes), ['light', 'dark']);
  assert.equal(themes.light['--color-bg'], '#fff');
  assert.equal(themes.dark['--color-bg'], '#000');
});

test('Given themes that do not define the same tokens, when checked, then every missing token is reported', () => {
  const unequal = { light: { '--color-a': '#fff', '--color-b': '#000' }, dark: { '--color-a': '#000' } };
  assert.deepEqual(checkTokenSets(unequal), ['dark: missing token --color-b']);
  assert.deepEqual(checkTokenSets({ light: { '--color-a': '#fff' }, dark: { '--color-a': '#000' } }), []);
});

test('Given missing, invalid or low-contrast tokens, when checked, then each problem is reported', () => {
  const problems = checkThemeContrast('light', {
    '--color-bg': '#ffffff',
    '--color-surface': '#ffffff',
    '--color-text': '#cccccc',
    '--color-muted': 'red',
  });
  assert.ok(problems.some((p) => p.includes('light: --color-text')));
  assert.ok(problems.some((p) => p.includes('non-hex color')));
  assert.ok(problems.some((p) => p.includes('missing token --color-accent')));
});

test('Given the real repository tokens, when checked, then every theme defines every token and passes WCAG 2.2 AA', () => {
  assert.deepEqual(run(ROOT), []);
  assert.equal(tool('check-contrast.mjs', [ROOT]).status, 0);
  assert.equal(tool('check-contrast.mjs', [], ROOT).status, 0);
});

test('Given the command line with missing or failing tokens, then it exits 2 or 1', () => {
  assert.equal(tool('check-contrast.mjs', [project({})]).status, 2);
  const bad = project({
    'ui/src/tokens.css':
      ":root[data-theme='light'] { --color-bg: #ffffff; --color-surface: #ffffff; --color-text: #eeeeee; }",
  });
  assert.equal(tool('check-contrast.mjs', [bad]).status, 1);
});
