import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkThemeContrast, contrastRatio, parseHex, parseTokenThemes, run } from '../tools/check-contrast.mjs';
import { ROOT, project, tool } from './helpers.mjs';

test('Given hex colors, when contrast is computed, then short and full hex work and invalid values return undefined', () => {
  assert.deepEqual(parseHex('#fff'), [255, 255, 255]);
  assert.deepEqual(parseHex('#000000'), [0, 0, 0]);
  assert.equal(parseHex('rgb(0,0,0)'), undefined);
  assert.equal(contrastRatio('#fff', '#000')?.toFixed(2), '21.00');
  assert.equal(contrastRatio('#000', '#fff')?.toFixed(2), '21.00');
  assert.equal(contrastRatio('red', '#fff'), undefined);
});

test('Given CSS with light and dark blocks, when parsed, then dark overrides inherit missing light tokens', () => {
  const themes = parseTokenThemes(':root { --color-bg: #fff; --color-text: #000; }');
  assert.equal(themes.light['--color-bg'], '#fff');
  assert.equal(themes.dark['--color-text'], '#000');
  const both = parseTokenThemes(
    ':root { --color-bg: #fff; } @media (prefers-color-scheme: dark) { :root { --color-bg: #000; } }',
  );
  assert.equal(both.light['--color-bg'], '#fff');
  assert.equal(both.dark['--color-bg'], '#000');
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

test('Given the real repository tokens, when checked, then light and dark themes pass WCAG 2.2 AA', () => {
  assert.deepEqual(run(ROOT), []);
  assert.equal(tool('check-contrast.mjs', [ROOT]).status, 0);
  assert.equal(tool('check-contrast.mjs', [], ROOT).status, 0);
});

test('Given the command line with missing or failing tokens, then it exits 2 or 1', () => {
  assert.equal(tool('check-contrast.mjs', [project({})]).status, 2);
  const bad = project({
    'ui/src/tokens.css': ':root { --color-bg: #ffffff; --color-surface: #ffffff; --color-text: #eeeeee; }',
  });
  assert.equal(tool('check-contrast.mjs', [bad]).status, 1);
});
