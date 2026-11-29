// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './app.js';
import type { SessionSnapshot } from './features/start/api.js';
import { UNSAVED_REFRESH_MS, useUnsavedItems } from './features/start/use-unsaved-items.js';
import { fake, guestProfile } from './test-support/bridge.js';

const GUEST: SessionSnapshot = { state: 'guest', profile: guestProfile, abandoned: 0 };

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  document.body.innerHTML = '';
});

type Read = () => Promise<number>;
const sessions = new WeakMap<Read, { unsavedItems: Read }>();
/** One session object per function, as the window has: a new object on every render would restart the timer. */
const sessionOf = (unsavedItems: Read): { unsavedItems: Read } => {
  const known = sessions.get(unsavedItems) ?? { unsavedItems };
  sessions.set(unsavedItems, known);
  return known;
};

describe('useUnsavedItems', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it('Given a guest, when the window is open, then the count is read at once and again on every refresh', async () => {
    let count = 2;
    const unsavedItems = vi.fn(() => Promise.resolve(count));
    const { result } = renderHook(() => useUnsavedItems(sessionOf(unsavedItems), true));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(result.current).toBe(2);
    count = 5;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(UNSAVED_REFRESH_MS);
    });
    expect(result.current).toBe(5);
    expect(unsavedItems).toHaveBeenCalledTimes(2);
  });

  it('Given a read that fails, when the count is refreshed, then the last number stays and nothing throws', async () => {
    let fail = false;
    const unsavedItems = vi.fn(() => (fail ? Promise.reject(new Error('no')) : Promise.resolve(3)));
    const { result } = renderHook(() => useUnsavedItems(sessionOf(unsavedItems), true));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    fail = true;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(UNSAVED_REFRESH_MS);
    });
    expect(result.current).toBe(3);
  });

  it('Given it is not enabled, when time passes, then nothing is read', async () => {
    const unsavedItems = vi.fn(() => Promise.resolve(1));
    const { result } = renderHook(() => useUnsavedItems(sessionOf(unsavedItems), false));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(UNSAVED_REFRESH_MS * 2);
    });
    expect(unsavedItems).not.toHaveBeenCalled();
    expect(result.current).toBe(0);
  });

  it('Given the window closes while a read is pending, when the read ends, then the count is not set and the timer stops', async () => {
    let finish: (value: number) => void = () => undefined;
    const unsavedItems = vi.fn(
      () =>
        new Promise<number>((resolve) => {
          finish = resolve;
        }),
    );
    const { result, unmount } = renderHook(() => useUnsavedItems(sessionOf(unsavedItems), true));
    unmount();
    await act(async () => {
      finish(9);
      await vi.advanceTimersByTimeAsync(UNSAVED_REFRESH_MS * 2);
    });
    expect(result.current).toBe(0);
    expect(unsavedItems).toHaveBeenCalledTimes(1);
  });
});

describe('guest chip in the window', () => {
  it('Given a guest session, when the work grows, then the chip shows the count and follows it', async () => {
    let count = 0;
    const f = fake(GUEST, { answers: { 'session.unsavedItems': () => ({ count }) } });
    render(<App bridge={f.bridge} />);
    expect(await screen.findByRole('button', { name: 'Guest · 0 unsaved items' })).toBeTruthy();
    count = 1;
    expect(await screen.findByRole('button', { name: 'Guest · 1 unsaved item' }, { timeout: 5000 })).toBeTruthy();
  });

  it('Given the chip, when its menu is used, then Create profile and Sign in start saving the session', async () => {
    const f = fake(GUEST, {
      answers: {
        'session.unsavedItems': () => ({ count: 4 }),
        'profiles.list': () => ({ profiles: [] }),
        'profiles.check': () => ({ errors: {}, strength: 4 }),
      },
    });
    render(<App bridge={f.bridge} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Guest · 4 unsaved items' }));
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Create profile',
      'Sign in',
      'Export',
    ]);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Create profile' }));
    expect(await screen.findByLabelText('Display name')).toBeTruthy();
  });

  it('Given the chip, when Sign in is chosen, then the session starts being saved into an existing profile', async () => {
    const ann = {
      id: 'u1',
      name: 'Ann',
      username: 'ann',
      isTemporary: false,
      isDefault: true,
      createdAt: '2026-11-29T10:00:00.000Z',
    };
    const f = fake(GUEST, {
      answers: { 'session.unsavedItems': () => ({ count: 2 }), 'profiles.list': () => ({ profiles: [ann] }) },
    });
    render(<App bridge={f.bridge} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Guest · 2 unsaved items' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Sign in' }));
    expect(await screen.findByRole('button', { name: 'Continue' })).toBeTruthy();
  });

  it('Given a signed-in profile, when the window shows, then there is no guest chip', async () => {
    const signedIn: SessionSnapshot = {
      state: 'signedIn',
      profile: { id: 'u1', name: 'Ann', isTemporary: false, createdAt: '2026-11-29T10:00:00.000Z' },
      abandoned: 0,
    };
    const f = fake(signedIn, { answers: { 'session.saveLayout': () => ({}) } });
    render(<App bridge={f.bridge} />);
    await screen.findByRole('button', { name: 'Profile menu' });
    expect(screen.queryByRole('button', { name: /unsaved item/ })).toBeNull();
    expect(f.calls).not.toContain('session.unsavedItems');
  });
});
