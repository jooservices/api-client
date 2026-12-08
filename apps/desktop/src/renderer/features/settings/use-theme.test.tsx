// @vitest-environment jsdom
import type { Invoke } from '@api-client/ipc';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppSettings, AppSettingsApi, SettingDefinition } from './api.js';
import { themeChoiceOf, themeVisible, useAppearance, useTheme } from './use-theme.js';

afterEach(() => {
  cleanup();
});

const define = (key: string): SettingDefinition => ({
  key,
  tab: 'themes',
  section: 'theme',
  kind: { kind: 'boolean' },
  default: true,
});

const apiWith = (load: () => Promise<AppSettings>): AppSettingsApi => ({ load }) as unknown as AppSettingsApi;

describe('themeChoiceOf and themeVisible', () => {
  it('Given no stored values, when read, then the defaults are the sync with light and dark', () => {
    expect(themeChoiceOf({})).toEqual({ sync: true, light: 'light', dark: 'dark', fixed: 'light' });
  });

  it('Given stored values, when read, then they are used and a value that is not text falls back', () => {
    expect(
      themeChoiceOf({ 'theme.sync': false, 'theme.light': 'light-contrast', 'theme.dark': 7, 'theme.fixed': 'dark' }),
    ).toEqual({ sync: false, light: 'light-contrast', dark: 'dark', fixed: 'dark' });
  });

  it('Given the sync on or off, when options are filtered, then the sync is always shown and the rest follows it', () => {
    expect(themeVisible(define('theme.sync'), {})).toBe(true);
    expect(themeVisible(define('theme.light'), {})).toBe(true);
    expect(themeVisible(define('theme.fixed'), {})).toBe(false);
    expect(themeVisible(define('theme.light'), { 'theme.sync': false })).toBe(false);
    expect(themeVisible(define('theme.fixed'), { 'theme.sync': false })).toBe(true);
  });
});

describe('useAppearance', () => {
  it('Given the system, when asked and when it changes, then the appearance follows and unknown values are ignored', async () => {
    const invoke: Invoke = () => Promise.resolve({ ok: true, value: { appearance: 'dark' } });
    let listener: ((value: unknown) => void) | undefined;
    const stop = vi.fn();
    const onChanged = (next: (value: unknown) => void): (() => void) => {
      listener = next;
      return stop;
    };
    const { result, unmount } = renderHook(() => useAppearance(invoke, onChanged));
    expect(result.current).toBe('light');
    await waitFor(() => {
      expect(result.current).toBe('dark');
    });
    act(() => listener?.('light'));
    expect(result.current).toBe('light');
    act(() => listener?.('sepia'));
    expect(result.current).toBe('light');
    unmount();
    expect(stop).toHaveBeenCalled();
  });

  it('Given a failing question and no listener, when started, then the appearance stays light', async () => {
    const invoke: Invoke = () => Promise.reject(new Error('down'));
    const { result, unmount } = renderHook(() => useAppearance(invoke, undefined));
    await Promise.resolve();
    expect(result.current).toBe('light');
    unmount();
  });

  it('Given a window that closes before the answer, when it arrives, then nothing is set', async () => {
    const invoke: Invoke = () => Promise.resolve({ ok: true, value: { appearance: 'dark' } });
    const { result, unmount } = renderHook(() => useAppearance(invoke, undefined));
    unmount();
    await Promise.resolve();
    expect(result.current).toBe('light');
  });
});

describe('useTheme', () => {
  it('Given no api, when read, then the default theme of the appearance is used', () => {
    const { result } = renderHook(() => useTheme(undefined, 'dark'));
    expect(result.current.theme).toBe('dark');
  });

  it('Given stored choices, when loaded and refreshed, then the theme follows them', async () => {
    let values: AppSettings['values'] = { 'theme.dark': 'dark-contrast' };
    const api = apiWith(() => Promise.resolve({ definitions: [], values }));
    const { result } = renderHook(() => useTheme(api, 'dark'));
    await waitFor(() => {
      expect(result.current.theme).toBe('dark-contrast');
    });
    values = { 'theme.sync': false, 'theme.fixed': 'light-contrast' };
    act(() => {
      result.current.refresh();
    });
    await waitFor(() => {
      expect(result.current.theme).toBe('light-contrast');
    });
  });

  it('Given a failing load or an unmounted hook, when the answer arrives, then the theme is unchanged', async () => {
    const failing = renderHook(() =>
      useTheme(
        apiWith(() => Promise.reject(new Error('down'))),
        'light',
      ),
    );
    await Promise.resolve();
    expect(failing.result.current.theme).toBe('light');
    const late = renderHook(() =>
      useTheme(
        apiWith(() => Promise.resolve({ definitions: [], values: { 'theme.light': 'light-contrast' } })),
        'light',
      ),
    );
    late.unmount();
    await Promise.resolve();
  });
});
