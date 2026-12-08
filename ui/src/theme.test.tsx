// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { THEMES, ThemeProvider, isThemeId, resolveTheme, type ThemeChoice } from './index.js';

const CHOICE: ThemeChoice = { sync: true, light: 'light-contrast', dark: 'dark-contrast', fixed: 'dark' };

describe('theme resolution', () => {
  it('Given the sync on, when the system is light or dark, then the light or the dark choice is used', () => {
    expect(resolveTheme(CHOICE, 'light')).toBe('light-contrast');
    expect(resolveTheme(CHOICE, 'dark')).toBe('dark-contrast');
  });

  it('Given the sync off, when the system changes, then the fixed theme stays', () => {
    expect(resolveTheme({ ...CHOICE, sync: false }, 'light')).toBe('dark');
    expect(resolveTheme({ ...CHOICE, sync: false }, 'dark')).toBe('dark');
  });

  it('Given a name that is not a theme, when resolved, then the plain theme of the appearance is used', () => {
    expect(resolveTheme({ ...CHOICE, light: 'neon' }, 'light')).toBe('light');
    expect(resolveTheme({ sync: false, light: 'light', dark: 'dark', fixed: 'neon' }, 'dark')).toBe('dark');
  });

  it('Given a name, when asked, then only the known theme ids are themes', () => {
    expect(THEMES.map((theme) => isThemeId(theme.id))).toEqual([true, true, true, true]);
    expect(isThemeId('sepia')).toBe(false);
  });
});

describe('theme tokens', () => {
  it('Given every theme, when tokens.css is read, then each one has its own block', () => {
    const tokens = readFileSync(join(process.cwd(), 'ui', 'src', 'tokens.css'), 'utf8');
    for (const theme of THEMES) expect(tokens).toContain(`data-theme='${theme.id}'`);
  });
});

describe('ThemeProvider', () => {
  it('Given a theme, when rendered and changed, then the root element carries the current theme and the children show', () => {
    const { rerender, getByText } = render(
      <ThemeProvider theme="dark">
        <p>content</p>
      </ThemeProvider>,
    );
    expect(document.documentElement.dataset['theme']).toBe('dark');
    rerender(
      <ThemeProvider theme="light-contrast">
        <p>content</p>
      </ThemeProvider>,
    );
    expect(document.documentElement.dataset['theme']).toBe('light-contrast');
    expect(getByText('content')).toBeTruthy();
  });
});
