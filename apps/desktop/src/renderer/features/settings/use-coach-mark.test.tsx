// @vitest-environment jsdom
import { SETTING_DEFINITIONS } from '@api-client/settings';
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { AppSettingsApi, SettingValues } from './api.js';
import { COACH_SEARCH_KEY, useCoachMark } from './use-coach-mark.js';

function api(
  values: SettingValues,
  update = vi.fn(() => Promise.resolve({ ok: true as const, values })),
): AppSettingsApi {
  return {
    load: () => Promise.resolve({ definitions: SETTING_DEFINITIONS, values }),
    update,
    reset: () => Promise.resolve(values),
    about: () => Promise.resolve({ version: '1', build: 'b', databasePath: '/db', logsFolder: '/l', notices: [] }),
    openLogs: () => Promise.resolve(true),
    defaultWorkingDirectory: () => Promise.resolve('/docs'),
    chooseWorkingDirectory: () => Promise.resolve(undefined),
    embeddedFiles: () => Promise.resolve([]),
    renameEmbedded: () => Promise.resolve({ ok: true, files: [] }),
    removeEmbedded: () => Promise.resolve([]),
  };
}

const settingsOnce = api({});

describe('the first-start coach mark state', () => {
  it('Given a profile that never dismissed it, when loaded, then it shows; dismissing hides it and remembers it in the profile', async () => {
    const update = vi.fn(() => Promise.resolve({ ok: true as const, values: { [COACH_SEARCH_KEY]: true } }));
    const settings = api({}, update);
    const { result } = renderHook(() => useCoachMark(settings));
    expect(result.current.visible).toBe(false);
    await waitFor(() => {
      expect(result.current.visible).toBe(true);
    });
    act(() => {
      result.current.dismiss();
    });
    expect(result.current.visible).toBe(false);
    expect(update).toHaveBeenCalledWith(COACH_SEARCH_KEY, true);
  });

  it('Given a profile that dismissed it, when loaded, then it does not return', async () => {
    const settings = api({ [COACH_SEARCH_KEY]: true });
    const load = vi.spyOn(settings, 'load');
    const { result } = renderHook(() => useCoachMark(settings));
    await waitFor(() => {
      expect(load).toHaveBeenCalled();
    });
    await act(() => Promise.resolve());
    expect(result.current.visible).toBe(false);
  });

  it('Given settings that cannot be loaded, when the window starts, then no mark shows', async () => {
    const broken: AppSettingsApi = { ...api({}), load: () => Promise.reject(new Error('no')) };
    const { result } = renderHook(() => useCoachMark(broken));
    await act(() => Promise.resolve());
    expect(result.current.visible).toBe(false);
  });

  it('Given a window with no settings, when it starts, then no mark shows and dismissing does nothing', () => {
    const { result } = renderHook(() => useCoachMark(undefined));
    act(() => {
      result.current.dismiss();
    });
    expect(result.current.visible).toBe(false);
  });

  it('Given a window that closes before the settings arrive, when they arrive, then nothing is shown', async () => {
    const { result, unmount } = renderHook(() => useCoachMark(settingsOnce));
    unmount();
    await act(() => Promise.resolve());
    expect(result.current.visible).toBe(false);
  });

  it('Given a profile that cannot save the choice, when dismissed, then the mark still goes away', async () => {
    const update = vi.fn(() => Promise.reject(new Error('disk')));
    const settings = api({}, update);
    const { result } = renderHook(() => useCoachMark(settings));
    await waitFor(() => {
      expect(result.current.visible).toBe(true);
    });
    act(() => {
      result.current.dismiss();
    });
    await act(() => Promise.resolve());
    expect(result.current.visible).toBe(false);
  });
});
