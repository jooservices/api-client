// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from './app.js';
import type { SettingDefinition } from './features/settings/api.js';
import { fake, guestProfile } from './test-support/bridge.js';

const GUEST = { state: 'guest', profile: guestProfile, abandoned: 0 } as const;

const THEME_DEFINITIONS: SettingDefinition[] = [
  { key: 'theme.sync', tab: 'themes', section: 'theme', kind: { kind: 'boolean' }, default: true },
  {
    key: 'theme.fixed',
    tab: 'themes',
    section: 'theme',
    kind: { kind: 'choice', options: ['light', 'dark'] },
    default: 'light',
  },
];

const theme = (): string | undefined => document.documentElement.dataset['theme'];

describe('the theme of the window', () => {
  afterEach(() => {
    cleanup();
    delete document.documentElement.dataset['theme'];
  });

  it('Given a dark system and the sync on, when the window starts and the system changes, then the theme follows the system', async () => {
    const f = fake(GUEST, {
      answers: {
        'app.appearance': () => ({ appearance: 'dark' }),
        'settings.get': () => ({ definitions: THEME_DEFINITIONS, values: {} }),
      },
    });
    render(<App bridge={f.bridge} />);
    await screen.findByRole('tab', { name: /Untitled Request/ });
    await waitFor(() => {
      expect(theme()).toBe('dark');
    });
    act(() => {
      f.appearance('light');
    });
    expect(theme()).toBe('light');
  });

  it('Given the settings window, when the sync is turned off and a theme is fixed, then the window changes at once', async () => {
    let values: Record<string, unknown> = {};
    const f = fake(GUEST, {
      answers: {
        'app.appearance': () => ({ appearance: 'light' }),
        'settings.get': () => ({ definitions: THEME_DEFINITIONS, values }),
        'settings.update': (request) => {
          const { key, value } = request as { key: string; value: unknown };
          values = { ...values, [key]: value };
          return { ok: true, values };
        },
      },
    });
    render(<App bridge={f.bridge} />);
    await screen.findByRole('tab', { name: /Untitled Request/ });
    expect(theme()).toBe('light');
    fireEvent.keyDown(window, { key: ',', ctrlKey: true });
    fireEvent.click(await screen.findByRole('tab', { name: 'Themes' }));
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Sync with system' }));
    fireEvent.change(await screen.findByRole('combobox', { name: 'Theme' }), { target: { value: 'dark' } });
    await waitFor(() => {
      expect(theme()).toBe('dark');
    });
  });

  it('Given the start screen, when the app opens, then the theme is set before a session exists', async () => {
    render(<App bridge={fake({ state: 'start', abandoned: 0 }).bridge} />);
    await screen.findByRole('button', { name: 'Continue as guest' });
    expect(theme()).toBe('light');
  });
});
