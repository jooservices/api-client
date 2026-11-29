// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Layout } from './layout.js';
import { SAVE_DELAY_MS, useLayoutSaver } from './use-layout-saver.js';

const tabs = (title: string): Layout => ({
  version: 1,
  activeIndex: 0,
  tabs: [{ title, method: 'GET', dirty: false }],
});

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('layout saver', () => {
  it('Given quick changes, when the interval passes, then only the last layout is saved once', () => {
    const save = vi.fn();
    const { result } = renderHook(() => useLayoutSaver(true, undefined, save));
    act(() => {
      result.current(tabs('a'));
      result.current(tabs('b'));
    });
    expect(save).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(SAVE_DELAY_MS);
    });
    expect(save).toHaveBeenCalledOnce();
    expect(JSON.parse(save.mock.calls[0]?.[0] as string)).toMatchObject({ tabs: [{ title: 'b' }] });
  });

  it('Given the workspace changes after the tabs were reported, when the pause passes, then the layout carries the new workspace', () => {
    const save = vi.fn();
    const { result, rerender } = renderHook(({ workspace }) => useLayoutSaver(true, workspace, save), {
      initialProps: { workspace: undefined as string | undefined },
    });
    act(() => {
      result.current(tabs('a'));
    });
    rerender({ workspace: 'w1' });
    act(() => {
      vi.advanceTimersByTime(SAVE_DELAY_MS);
    });
    expect(JSON.parse(save.mock.calls.at(-1)?.[0] as string)).toMatchObject({ workspaceId: 'w1' });
  });

  it('Given saving is off (a guest or a locked profile), when tabs change, then nothing is saved', () => {
    const save = vi.fn();
    const { result } = renderHook(() => useLayoutSaver(false, undefined, save));
    act(() => {
      result.current(tabs('a'));
      vi.advanceTimersByTime(SAVE_DELAY_MS * 2);
    });
    expect(save).not.toHaveBeenCalled();
  });

  it('Given no tabs reported yet, when saving turns on, then nothing is saved; when the hook unmounts, a pending save is dropped', () => {
    const save = vi.fn();
    const { result, rerender, unmount } = renderHook(({ on }) => useLayoutSaver(on, undefined, save), {
      initialProps: { on: false },
    });
    rerender({ on: true });
    act(() => {
      vi.advanceTimersByTime(SAVE_DELAY_MS * 2);
    });
    expect(save).not.toHaveBeenCalled();
    act(() => {
      result.current(tabs('a'));
    });
    unmount();
    act(() => {
      vi.advanceTimersByTime(SAVE_DELAY_MS * 2);
    });
    expect(save).not.toHaveBeenCalled();
  });

  it('Given unsaved edits, when the window loses the focus, then the layout is written at once, once', () => {
    const save = vi.fn();
    const { result } = renderHook(() => useLayoutSaver(true, undefined, save));
    act(() => {
      result.current(tabs('a'));
      window.dispatchEvent(new Event('blur'));
    });
    expect(save).toHaveBeenCalledOnce();
    act(() => {
      vi.advanceTimersByTime(SAVE_DELAY_MS * 2);
    });
    expect(save).toHaveBeenCalledOnce();
  });

  it('Given the window is hidden or closing, when it happens, then the layout is written; a visible page does nothing', () => {
    const save = vi.fn();
    const { result } = renderHook(() => useLayoutSaver(true, undefined, save));
    act(() => {
      result.current(tabs('a'));
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(save).not.toHaveBeenCalled();
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(save).toHaveBeenCalledOnce();
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    act(() => {
      result.current(tabs('b'));
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(save).toHaveBeenCalledTimes(2);
  });

  it('Given saving is off, when the window loses the focus, then nothing is written', () => {
    const save = vi.fn();
    const { result } = renderHook(() => useLayoutSaver(false, undefined, save));
    act(() => {
      result.current(tabs('a'));
      window.dispatchEvent(new Event('blur'));
    });
    expect(save).not.toHaveBeenCalled();
  });
});
