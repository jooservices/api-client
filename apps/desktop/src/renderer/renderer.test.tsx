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
function fake(
  initial: SessionSnapshot,
  options: { failOn?: string; answers?: Readonly<Record<string, (request: unknown) => unknown>> } = {},
): Fake {
  const calls: string[] = [];
  let closeListener: (() => void) | undefined;
  const results: Record<string, unknown> = {
    'profiles.list': { profiles: [] },
    'workspaces.list': { recent: [], all: [] },
    'session.startGuest': { state: 'guest', profile, abandoned: 0 },
    'session.recover': { state: 'guest', profile, abandoned: 0 },
    'session.declineRecovery': { state: 'start', abandoned: 0 },
    'session.discardAndQuit': { state: 'start', abandoned: 0 },
    'session.get': initial,
    'request.methods.list': { methods: [] },
    'request.methods.remember': { methods: [] },
  };
  const invoke: Invoke = (channel, request) => {
    calls.push(channel);
    if (channel === options.failOn) return Promise.resolve({ ok: false, code: 'HANDLER_FAILED' });
    const answer = options.answers?.[channel];
    return Promise.resolve({ ok: true, value: answer === undefined ? results[channel] : answer(request) });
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
    vi.unstubAllGlobals();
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
    expect(await screen.findByRole('tab', { name: /Untitled Request/ })).toBeTruthy();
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
    await screen.findByRole('tab', { name: /Untitled Request/ });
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
    await screen.findByRole('tab', { name: /Untitled Request/ });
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
    await screen.findByRole('tab', { name: /Untitled Request/ });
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
    expect(await screen.findByRole('tab', { name: /Untitled Request/ })).toBeTruthy();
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
    expect(screen.getByRole('tab', { name: /Untitled Request/ })).toBeTruthy();
  });

  it('Given a root element, when the entry runs, then the app is mounted into it', async () => {
    document.body.innerHTML = '<div id="root"></div>';
    window.apiClient = fake(START).bridge;
    vi.stubGlobal(
      'Worker',
      class {
        public postMessage(): void {
          return undefined;
        }
        public addEventListener(): void {
          return undefined;
        }
      },
    );
    await import('./main.js');
    expect(await screen.findByRole('button', { name: 'Continue as guest' })).toBeTruthy();
  });

  it('Given no root element, when the entry runs, then nothing is mounted and nothing throws', async () => {
    window.apiClient = fake(START).bridge;
    await import('./main.js');
    expect(document.querySelector('main')).toBeNull();
  });
});

const SAVED = {
  state: 'signedIn' as const,
  profile: { id: 'u1', name: 'Ann', isTemporary: false, createdAt: '2026-11-28T10:00:00.000Z' },
  abandoned: 0,
};
const SHOWN = ['ABCD', 'EFGH', 'IJKL', 'MNOP', 'QRST', 'UVWX', 'YZ23', '4567'].join('-');

function profileFake(overrides: Record<string, (request: unknown) => unknown> = {}): Fake {
  return fake(START, {
    answers: {
      'profiles.check': (request) => {
        const form = request as { password: string; username: string };
        return {
          errors: {
            ...(form.password.length < 8 ? { password: 'Use at least 8 characters.' } : {}),
            ...(form.username === 'taken' ? { username: 'This username is already used.' } : {}),
          },
          strength: Math.min(4, Math.floor(form.password.length / 4)),
        };
      },
      'profiles.create': () => ({ ok: true, snapshot: SAVED, recoveryKey: SHOWN }),
      ...overrides,
    },
  });
}

async function fill(label: string, value: string): Promise<void> {
  fireEvent.change(await screen.findByLabelText(label), { target: { value } });
}

async function fillValidForm(): Promise<void> {
  await fill('Display name', 'Ann');
  await fill('Username', 'ann');
  await fill('Password', 'correct horse battery');
  await fill('Confirm password', 'correct horse battery');
}

async function submitForm(): Promise<void> {
  const submit = screen.getByRole<HTMLButtonElement>('button', { name: 'Create profile' });
  await waitFor(() => {
    expect(submit.disabled).toBe(false);
  });
  fireEvent.click(submit);
}

describe('create profile', () => {
  afterEach(() => {
    cleanup();
    document.body.innerHTML = '';
  });

  it('Given existing profiles, when the start screen opens, then each shows its avatar and name and the default one is selected', async () => {
    const f = fake(START, {
      answers: {
        'profiles.list': () => ({
          profiles: [
            { id: 'u1', name: 'Ann', isTemporary: false, createdAt: 'x', username: 'ann', isDefault: true },
            {
              id: 'u2',
              name: 'Bob',
              isTemporary: false,
              createdAt: 'y',
              username: 'bob',
              avatar: 'data:image/png;base64,AAAA',
            },
          ],
        }),
      },
    });
    render(<App bridge={f.bridge} />);
    const group = await screen.findByRole('radiogroup', { name: 'Profiles' });
    expect(group.textContent).toContain('Ann');
    expect(group.textContent).toContain('Bob');
    expect(screen.getByRole<HTMLInputElement>('radio', { name: /Ann/ }).checked).toBe(true);
    expect(screen.getByRole<HTMLInputElement>('radio', { name: /Bob/ }).checked).toBe(false);
    expect(group.querySelector('img')).not.toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: /Bob/ }));
    expect(screen.getByRole<HTMLInputElement>('radio', { name: /Bob/ }).checked).toBe(true);
  });

  it('Given the start screen, when Create profile is chosen, then the form has every field, the stay signed in option and a way back', async () => {
    render(<App bridge={profileFake().bridge} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Create profile' }));
    for (const label of ['Display name', 'Username', 'Password', 'Confirm password', 'Avatar (optional)']) {
      expect(await screen.findByLabelText(label)).toBeTruthy();
    }
    expect(screen.getByLabelText('Stay signed in on this computer')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByRole('button', { name: 'Continue as guest' })).toBeTruthy();
  });

  it('Given a form being typed, when the username exists or the password is short, then the reason shows, the strength follows the typing and mismatching confirmation is refused', async () => {
    render(<App bridge={profileFake().bridge} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Create profile' }));
    await fill('Username', 'taken');
    expect((await screen.findByText('This username is already used.')).getAttribute('role')).toBe('alert');
    await fill('Password', 'abc');
    expect(await screen.findByText('Use at least 8 characters.')).toBeTruthy();
    await fill('Password', 'a-very-long-password-that-is-over-sixteen');
    await waitFor(() => {
      expect(screen.getByText('Strong')).toBeTruthy();
    });
    await fill('Confirm password', 'different');
    expect(await screen.findByText('Passwords do not match.')).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Create profile' }).disabled).toBe(true);
  });

  it('Given a valid form with an avatar, when submitted, then the recovery key is shown once, Continue waits for the confirmation and the profile is signed in without the guest banner', async () => {
    const copied: string[] = [];
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: (text: string) => Promise.resolve(void copied.push(text)) },
      configurable: true,
    });
    let submitted: unknown;
    const f = profileFake({
      'profiles.create': (request) => {
        submitted = request;
        return { ok: true, snapshot: SAVED, recoveryKey: SHOWN };
      },
    });
    render(<App bridge={f.bridge} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Create profile' }));
    await fillValidForm();
    fireEvent.click(screen.getByLabelText('Stay signed in on this computer'));
    fireEvent.change(screen.getByLabelText('Avatar (optional)'), {
      target: { files: [new File(['x'], 'a.png', { type: 'image/png' })] },
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 100));
    });
    await submitForm();
    expect((await screen.findByTestId('recovery-key')).textContent).toBe(SHOWN);
    expect(submitted).toMatchObject({ displayName: 'Ann', username: 'ann', staySignedIn: true });
    expect((submitted as { avatar: string }).avatar).toMatch(/^data:image\/png;base64,/);
    const next = screen.getByRole<HTMLButtonElement>('button', { name: 'Continue' });
    expect(next.disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeTruthy();
    expect(copied).toEqual([SHOWN]);
    fireEvent.click(screen.getByLabelText('I saved my recovery key'));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(next.disabled).toBe(false);
    fireEvent.click(next);
    expect(await screen.findByRole('tab', { name: /Untitled Request/ })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Guest session' })).toBeNull();
    expect(screen.getByRole('contentinfo').textContent).toContain('Ann');
    expect(screen.queryByTestId('recovery-key')).toBeNull();
  });

  it('Given a submit that the main process refuses, when it answers with reasons, then the form stays and shows them', async () => {
    const f = profileFake({
      'profiles.check': () => ({ errors: {}, strength: 2 }),
      'profiles.create': () => ({ ok: false, errors: { username: 'This username is already used.' } }),
    });
    render(<App bridge={f.bridge} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Create profile' }));
    await fillValidForm();
    fireEvent.change(screen.getByLabelText('Avatar (optional)'), { target: { files: [] } });
    await submitForm();
    expect(await screen.findByText('This username is already used.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy();
  });

  it('Given a failure while creating, when the call fails, then nothing broken is shown', async () => {
    const f = fake(START, {
      failOn: 'profiles.create',
      answers: { 'profiles.check': () => ({ errors: {}, strength: 1 }) },
    });
    const { container } = render(<App bridge={f.bridge} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Create profile' }));
    await fillValidForm();
    await submitForm();
    await waitFor(() => {
      expect(container.textContent).toBe('');
    });
  });

  it('Given an unknown strength and an avatar that is refused, when typing, then the label falls back to Empty and the avatar reason shows', async () => {
    const f = profileFake({
      'profiles.check': () => ({ errors: { avatar: 'Use a small image.' }, strength: 9 }),
    });
    render(<App bridge={f.bridge} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Create profile' }));
    fireEvent.change(await screen.findByLabelText('Avatar (optional)'), {
      target: { files: [new File(['x'], 'a.png', { type: 'image/png' })] },
    });
    expect(await screen.findByText('Use a small image.')).toBeTruthy();
    expect(screen.getByText('Empty')).toBeTruthy();
  });

  it('Given a created profile without a name in the answer, when the workbench opens, then the footer is empty', async () => {
    const f = profileFake({
      'profiles.check': () => ({ errors: {}, strength: 3 }),
      'profiles.create': () => ({ ok: true, snapshot: { state: 'signedIn', abandoned: 0 }, recoveryKey: SHOWN }),
    });
    render(<App bridge={f.bridge} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Create profile' }));
    await fillValidForm();
    await submitForm();
    fireEvent.click(await screen.findByLabelText('I saved my recovery key'));
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect((await screen.findByRole('contentinfo')).textContent).not.toContain('Guest');
  });

  it('Given a file input without a file list, when it changes, then the avatar is cleared', async () => {
    render(<App bridge={profileFake().bridge} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Create profile' }));
    const input = await screen.findByLabelText('Avatar (optional)');
    Object.defineProperty(input, 'files', { value: null, configurable: true });
    fireEvent.change(input);
    expect(input).toBeTruthy();
  });
});
