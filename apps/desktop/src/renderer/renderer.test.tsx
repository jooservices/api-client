// @vitest-environment jsdom
import type { Invoke } from '@api-client/ipc';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App, type Bridge } from './app.js';
import type { SessionSnapshot } from './features/start/api.js';

const profile = { id: 'p1', name: 'Guest', isTemporary: true, createdAt: '2026-11-28T10:00:00.000Z' };

interface Fake {
  readonly bridge: Bridge;
  readonly calls: string[];
  close(): void;
}

/** A bridge whose session answers come from a script: the first `get` returns `initial`. */
function fake(initial: SessionSnapshot, options: { failOn?: string } = {}): Fake {
  const calls: string[] = [];
  let closeListener: (() => void) | undefined;
  const results: Record<string, SessionSnapshot> = {
    'session.startGuest': { state: 'guest', profile, abandoned: 0 },
    'session.recover': { state: 'guest', profile, abandoned: 0 },
    'session.declineRecovery': { state: 'start', abandoned: 0 },
    'session.discardAndQuit': { state: 'start', abandoned: 0 },
    'session.get': initial,
  };
  const invoke: Invoke = (channel) => {
    calls.push(channel);
    if (channel === options.failOn) return Promise.resolve({ ok: false, code: 'HANDLER_FAILED' });
    return Promise.resolve({ ok: true, value: results[channel] });
  };
  return {
    calls,
    bridge: {
      invoke,
      onCloseRequested: (listener) => {
        closeListener = listener;
        return () => {
          closeListener = undefined;
        };
      },
    },
    close: () => {
      closeListener?.();
    },
  };
}

const START: SessionSnapshot = { state: 'start', abandoned: 0 };

describe('start flow', () => {
  afterEach(() => {
    cleanup();
    document.body.innerHTML = '';
    vi.resetModules();
  });

  it('Given no session, when the app starts, then the start screen offers Continue as guest, Sign in and Create profile and the guest sentence', async () => {
    render(<App bridge={fake(START).bridge} />);
    expect(await screen.findByRole('button', { name: 'Continue as guest' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Create profile' })).toBeTruthy();
    expect(screen.getByText('Guest work is deleted when the session ends.')).toBeTruthy();
  });

  it('Given the start screen, when Continue as guest is chosen, then the workbench opens with one request tab and the guest banner', async () => {
    const f = fake(START);
    render(<App bridge={f.bridge} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Continue as guest' }));
    expect(await screen.findByRole('tab', { name: 'New Request' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Guest session' })).toBeTruthy();
    expect(f.calls).toContain('session.startGuest');
  });

  it('Given the guest banner, when it is collapsed, then it disappears', async () => {
    render(<App bridge={fake({ state: 'guest', profile, abandoned: 0 }).bridge} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Hide the guest banner' }));
    await waitFor(() => {
      expect(screen.queryByRole('region', { name: 'Guest session' })).toBeNull();
    });
  });

  it('Given a guest session, when the window is asked to close, then the dialog offers Sign in, Create profile, Export, Discard and Cancel', async () => {
    const f = fake({ state: 'guest', profile, abandoned: 0 });
    render(<App bridge={f.bridge} />);
    await screen.findByRole('tab', { name: 'New Request' });
    act(() => {
      f.close();
    });
    const dialog = await screen.findByRole('dialog', { name: 'Close the guest session?' });
    for (const name of ['Sign in', 'Create profile', 'Export', 'Discard', 'Cancel']) {
      expect(
        dialog.querySelector(`button`) !== null &&
          [...dialog.querySelectorAll('button')].some((b) => b.textContent === name),
      ).toBe(true);
    }
    expect(document.activeElement?.textContent).toBe('Cancel');
  });

  it('Given the close dialog, when Cancel is chosen or Escape is pressed, then the session stays open', async () => {
    const f = fake({ state: 'guest', profile, abandoned: 0 });
    render(<App bridge={f.bridge} />);
    await screen.findByRole('tab', { name: 'New Request' });
    act(() => {
      f.close();
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    act(() => {
      f.close();
    });
    fireEvent.keyDown(await screen.findByRole('dialog'), { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    fireEvent.keyDown(screen.getByRole('main'), { key: 'Escape' });
    expect(f.calls).not.toContain('session.discardAndQuit');
  });

  it('Given the close dialog, when Discard is chosen, then the session is discarded and the app is asked to quit', async () => {
    const f = fake({ state: 'guest', profile, abandoned: 0 });
    render(<App bridge={f.bridge} />);
    await screen.findByRole('tab', { name: 'New Request' });
    act(() => {
      f.close();
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Discard' }));
    await waitFor(() => {
      expect(f.calls).toContain('session.discardAndQuit');
    });
  });

  it('Given an abandoned guest session, when the app starts, then it offers the recovery once; Recover opens it and Delete returns to the start screen', async () => {
    const recover = fake({ state: 'start', abandoned: 1 });
    render(<App bridge={recover.bridge} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Recover' }));
    expect(await screen.findByRole('tab', { name: 'New Request' })).toBeTruthy();
    cleanup();
    const decline = fake({ state: 'start', abandoned: 2 });
    render(<App bridge={decline.bridge} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    expect(await screen.findByRole('button', { name: 'Continue as guest' })).toBeTruthy();
    expect(decline.calls).toContain('session.declineRecovery');
  });

  it('Given the recovery prompt, when Escape is pressed, then it counts as declining', async () => {
    const f = fake({ state: 'start', abandoned: 1 });
    render(<App bridge={f.bridge} />);
    fireEvent.keyDown(await screen.findByRole('dialog'), { key: 'Escape' });
    expect(await screen.findByRole('button', { name: 'Continue as guest' })).toBeTruthy();
  });

  it('Given a session call that fails, when the app loads, then nothing is shown instead of a broken screen', async () => {
    const f = fake(START, { failOn: 'session.get' });
    const { container } = render(<App bridge={f.bridge} />);
    await waitFor(() => {
      expect(f.calls).toContain('session.get');
    });
    expect(container.textContent).toBe('');
  });

  it('Given the guest banner buttons, when Sign in or Create profile is clicked, then nothing changes yet', async () => {
    render(<App bridge={fake({ state: 'guest', profile, abandoned: 0 }).bridge} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Sign in' }));
    fireEvent.click(screen.getByRole('button', { name: 'Create profile' }));
    expect(screen.getByRole('tab', { name: 'New Request' })).toBeTruthy();
  });

  it('Given a root element, when the entry runs, then the app is mounted into it', async () => {
    document.body.innerHTML = '<div id="root"></div>';
    window.apiClient = fake(START).bridge;
    await import('./main.js');
    expect(await screen.findByRole('button', { name: 'Continue as guest' })).toBeTruthy();
  });

  it('Given no root element, when the entry runs, then nothing is mounted and nothing throws', async () => {
    window.apiClient = fake(START).bridge;
    await import('./main.js');
    expect(document.querySelector('main')).toBeNull();
  });
});
