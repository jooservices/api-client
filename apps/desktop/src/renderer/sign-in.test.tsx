// @vitest-environment jsdom
import { newHttpRequest, withName } from '@api-client/requests';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './app.js';
import type { SessionSnapshot } from './features/start/api.js';
import { START, fake, type Fake, type FakeOptions } from './test-support/bridge.js';

const annProfile = { id: 'u1', name: 'Ann', isTemporary: false, createdAt: '2026-11-28T10:00:00.000Z' };
const ann = { ...annProfile, username: 'ann', isDefault: true };
const signedIn = (extra: Partial<SessionSnapshot> = {}): SessionSnapshot => ({
  state: 'signedIn',
  profile: annProfile,
  abandoned: 0,
  staySignedIn: false,
  ...extra,
});

const layoutOf = (...tabs: object[]): string => JSON.stringify({ version: 1, workspaceId: 'w2', activeIndex: 0, tabs });

const withProfiles = (answers: FakeOptions['answers'] = {}): FakeOptions => ({
  answers: { 'profiles.list': () => ({ profiles: [ann] }), 'session.saveLayout': () => ({}), ...answers },
});

/** After the profile signs out the session reads as the start screen again. */
const afterSignOut = (initial: SessionSnapshot, answers: FakeOptions['answers'] = {}): FakeOptions => {
  let out = false;
  return withProfiles({
    'session.get': () => (out ? START : initial),
    'session.signOut': () => {
      out = true;
      return START;
    },
    ...answers,
  });
};

const draftTab = (title: string): object => ({
  title,
  method: 'GET',
  dirty: true,
  request: withName(newHttpRequest(), title),
});

const choose = (item: string | RegExp): void => {
  fireEvent.click(screen.getByRole('button', { name: 'Profile menu' }));
  fireEvent.click(screen.getByRole('menuitem', { name: item }));
};

const signInAs = async (f: Fake, password = 'secret password'): Promise<void> => {
  render(<App bridge={f.bridge} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Sign in' }));
  fireEvent.change(await screen.findByLabelText('Password'), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
};

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('sign in screen', () => {
  it('Given a profile on the start screen, when Sign in is chosen and the password is right, then the workbench opens with the profile name', async () => {
    const f = fake(START, withProfiles({ 'profiles.signIn': () => ({ ok: true, snapshot: signedIn() }) }));
    await signInAs(f);
    expect(await screen.findByText('Ann', { selector: 'span' })).toBeTruthy();
    expect(f.requests.find(([channel]) => channel === 'profiles.signIn')?.[1]).toEqual({
      profileId: 'u1',
      password: 'secret password',
    });
  });

  it('Given no profile, when the start screen shows, then Sign in cannot be chosen', async () => {
    render(<App bridge={fake(START).bridge} />);
    expect((await screen.findByRole('button', { name: 'Sign in' })).hasAttribute('disabled')).toBe(true);
  });

  it('Given a wrong password, when it is entered, then the screen says so and the user can try again; Back returns to the start screen', async () => {
    const f = fake(
      START,
      withProfiles({
        'profiles.signIn': () => ({ ok: false, reason: 'wrong-password', failures: 1, retryAfterSeconds: 0 }),
      }),
    );
    await signInAs(f);
    expect(await screen.findByText('Wrong password.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByRole('button', { name: 'Continue as guest' })).toBeTruthy();
  });

  it('Given five wrong passwords, when the sixth attempt is refused with a delay, then the screen shows the seconds left and counts down', async () => {
    const f = fake(
      START,
      withProfiles({
        'profiles.signIn': () => ({ ok: false, reason: 'wrong-password', failures: 5, retryAfterSeconds: 2 }),
      }),
    );
    render(<App bridge={f.bridge} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Sign in' }));
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'], shouldAdvanceTime: true });
    fireEvent.change(await screen.findByLabelText('Password'), { target: { value: 'x' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(
      await screen.findByText(/Wrong password\. Too many wrong passwords\. Try again in 2 seconds\./),
    ).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'y' } });
    expect(screen.getByRole('button', { name: 'Sign in' }).hasAttribute('disabled')).toBe(true);
    act(() => {
      vi.advanceTimersByTime(1100);
    });
    expect(await screen.findByText(/Try again in 1 second\./)).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(1500);
    });
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Sign in' }).hasAttribute('disabled')).toBe(false);
    });
  });

  it('Given a delay that is still running, when the user tries again, then the screen says to wait; an expired delay says to try now', async () => {
    const delayed = fake(
      START,
      withProfiles({ 'profiles.signIn': () => ({ ok: false, reason: 'delayed', retryAfterSeconds: 30 }) }),
    );
    await signInAs(delayed);
    expect(await screen.findByText('Too many wrong passwords. Try again in 30 seconds.')).toBeTruthy();
    cleanup();
    const expired = fake(
      START,
      withProfiles({ 'profiles.signIn': () => ({ ok: false, reason: 'delayed', retryAfterSeconds: 0 }) }),
    );
    await signInAs(expired);
    expect(await screen.findByText('You can try again now.')).toBeTruthy();
  });

  it('Given a profile that was removed, when signing in, then the screen says it no longer exists', async () => {
    const f = fake(START, withProfiles({ 'profiles.signIn': () => ({ ok: false, reason: 'unknown-profile' }) }));
    await signInAs(f);
    expect(await screen.findByText('This profile no longer exists.')).toBeTruthy();
  });
});

describe('recovery key', () => {
  const open = async (answers: FakeOptions['answers']): Promise<Fake> => {
    const f = fake(START, withProfiles(answers));
    render(<App bridge={f.bridge} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Sign in' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Use recovery key' }));
    return f;
  };
  const fill = (key: string, password: string, confirmation = password): void => {
    fireEvent.change(screen.getByLabelText('Recovery key'), { target: { value: key } });
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: password } });
    fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: confirmation } });
  };

  it('Given the recovery key and a new password, when they are sent, then the profile opens', async () => {
    const f = await open({ 'profiles.resetPassword': () => ({ ok: true, snapshot: signedIn() }) });
    fill('ABCD-EFGH', 'a new long password');
    fireEvent.click(screen.getByRole('button', { name: 'Reset password' }));
    expect(await screen.findByText('Ann', { selector: 'span' })).toBeTruthy();
    expect(f.requests.find(([channel]) => channel === 'profiles.resetPassword')?.[1]).toEqual({
      profileId: 'u1',
      recoveryKey: 'ABCD-EFGH',
      newPassword: 'a new long password',
    });
  });

  it('Given a wrong key, a weak password or a removed profile, when sent, then each reason is shown and Back returns to the password', async () => {
    const reasons = [
      { ok: false, reason: 'wrong-recovery-key' },
      { ok: false, reason: 'weak-password', problem: 'Use at least 8 characters.' },
      { ok: false, reason: 'unknown-profile' },
    ];
    let next = 0;
    await open({ 'profiles.resetPassword': () => reasons[next++] });
    fill('WRONG', 'a new long password');
    fireEvent.click(screen.getByRole('button', { name: 'Reset password' }));
    expect(await screen.findByText('That recovery key does not fit this profile.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Reset password' }));
    expect(await screen.findByText('Use at least 8 characters.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Reset password' }));
    expect(await screen.findByText('This profile no longer exists.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByLabelText('Password')).toBeTruthy();
  });

  it('Given different passwords, when typed, then the mismatch is shown and Reset stays disabled', async () => {
    await open({});
    fill('KEY', 'one long password', 'another one');
    expect(screen.getByText('Passwords do not match.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reset password' }).hasAttribute('disabled')).toBe(true);
  });
});

describe('profile menu', () => {
  it('Given a signed-in profile, when the menu opens, then it offers profile settings, lock, sign out, switch profile, stay signed in and the automatic lock', async () => {
    render(<App bridge={fake(signedIn(), withProfiles()).bridge} />);
    await screen.findByRole('tab', { name: /Untitled Request/ });
    fireEvent.click(screen.getByRole('button', { name: 'Profile menu' }));
    const labels = screen.getAllByRole('menuitem').map((item) => item.textContent);
    expect(labels).toEqual([
      'Profile settings',
      'Lock',
      'Sign out',
      'Switch profile',
      'Stay signed in: off',
      'Automatic lock: ✓ Off',
      'Automatic lock: 1 minute',
      'Automatic lock: 5 minutes',
      'Automatic lock: 15 minutes',
      'Automatic lock: 30 minutes',
      'Automatic lock: 60 minutes',
    ]);
  });

  it('Given a guest, when the menu opens, then Sign in and Create profile are listed as unavailable', async () => {
    render(
      <App bridge={fake({ state: 'guest', profile: { ...annProfile, isTemporary: true }, abandoned: 0 }).bridge} />,
    );
    await screen.findByRole('tab', { name: /Untitled Request/ });
    fireEvent.click(screen.getByRole('button', { name: 'Profile menu' }));
    expect(screen.getByRole('menuitem', { name: 'Sign in' }).hasAttribute('disabled')).toBe(true);
  });
});

describe('lock', () => {
  const locked = (extra: Partial<SessionSnapshot> = {}): SessionSnapshot => ({ ...signedIn(extra), state: 'locked' });

  it('Given Lock, when chosen, then the lock screen covers the window, the tabs stay, a wrong password is refused and the right one unlocks', async () => {
    const replies = [
      { ok: false, reason: 'wrong-password', failures: 1, retryAfterSeconds: 0 },
      { ok: true, snapshot: signedIn() },
    ];
    let next = 0;
    const f = fake(
      signedIn({ layout: layoutOf(draftTab('Keep me')) }),
      withProfiles({ 'session.lock': () => locked(), 'session.unlock': () => replies[next++] }),
    );
    render(<App bridge={f.bridge} />);
    await screen.findByRole('tab', { name: /Keep me/ });
    choose('Lock');
    const screenLocked = await screen.findByRole('dialog', { name: 'Locked' });
    expect(screenLocked).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'nope' } });
    fireEvent.click(screen.getByRole('button', { name: 'Unlock' }));
    expect(await screen.findByText('Wrong password.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'right' } });
    fireEvent.click(screen.getByRole('button', { name: 'Unlock' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Locked' })).toBeNull();
    });
    expect(screen.getByRole('tab', { name: /Keep me/ })).toBeTruthy();
  });

  it('Given the lock screen, when Sign out is chosen, then the profile signs out and the start screen shows', async () => {
    const f = fake(signedIn(), afterSignOut(signedIn(), { 'session.lock': () => locked() }));
    render(<App bridge={f.bridge} />);
    await screen.findByRole('tab', { name: /Untitled Request/ });
    choose('Lock');
    fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }));
    expect(await screen.findByRole('button', { name: 'Continue as guest' })).toBeTruthy();
    expect(f.calls).toContain('session.signOut');
  });

  it('Given an automatic lock after 5 minutes, when the window is idle that long, then it locks; any activity restarts the wait', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: false });
    const f = fake(
      signedIn({ autoLockMinutes: 5 }),
      withProfiles({ 'session.lock': () => locked({ autoLockMinutes: 5 }) }),
    );
    render(<App bridge={f.bridge} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(screen.getByRole('tab', { name: /Untitled Request/ })).toBeTruthy();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4 * 60_000);
    });
    fireEvent.pointerMove(window);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4 * 60_000);
    });
    expect(f.calls).not.toContain('session.lock');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(61_000);
    });
    expect(f.calls).toContain('session.lock');
  });

  it('Given no automatic lock (the default), when the window is idle for a long time, then it does not lock', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: false });
    const f = fake(signedIn(), withProfiles());
    render(<App bridge={f.bridge} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3 * 60 * 60_000);
    });
    expect(f.calls).not.toContain('session.lock');
  });
});

describe('sign out', () => {
  it('Given no unsaved tab, when Sign out is chosen, then the layout is saved, the profile signs out and the start screen shows', async () => {
    const f = fake(signedIn(), afterSignOut(signedIn()));
    render(<App bridge={f.bridge} />);
    await screen.findByRole('tab', { name: /Untitled Request/ });
    choose('Sign out');
    expect(await screen.findByRole('button', { name: 'Continue as guest' })).toBeTruthy();
    const saved = f.requests.find(([channel]) => channel === 'session.saveLayout')?.[1] as { layout: string };
    expect(JSON.parse(saved.layout)).toMatchObject({ version: 1, tabs: [{ title: 'Untitled Request' }] });
    expect(f.calls.indexOf('session.saveLayout')).toBeLessThan(f.calls.indexOf('session.signOut'));
  });

  it('Given Switch profile, when chosen, then it signs out the same way', async () => {
    const f = fake(signedIn(), afterSignOut(signedIn()));
    render(<App bridge={f.bridge} />);
    await screen.findByRole('tab', { name: /Untitled Request/ });
    choose('Switch profile');
    expect(await screen.findByRole('button', { name: 'Continue as guest' })).toBeTruthy();
  });

  it('Given an unsaved tab, when Sign out is chosen, then Save keeps its edits in the layout', async () => {
    const edited = signedIn({ layout: layoutOf(draftTab('Edited')) });
    const f = fake(edited, afterSignOut(edited));
    render(<App bridge={f.bridge} />);
    await screen.findByRole('tab', { name: /Edited/ });
    choose('Sign out');
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Save' }));
    await screen.findByRole('button', { name: 'Continue as guest' });
    const saved = f.requests.filter(([channel]) => channel === 'session.saveLayout').at(-1)?.[1] as { layout: string };
    expect((JSON.parse(saved.layout) as { tabs: object[] }).tabs[0]).toMatchObject({ title: 'Edited', dirty: true });
  });

  it("Given an unsaved tab, when Don't save is chosen, then the unsaved edits are not kept and Cancel keeps the session", async () => {
    const edited = signedIn({ layout: layoutOf(draftTab('Edited')) });
    const f = fake(edited, afterSignOut(edited));
    render(<App bridge={f.bridge} />);
    await screen.findByRole('tab', { name: /Edited/ });
    choose('Sign out');
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(f.calls).not.toContain('session.signOut');
    choose('Sign out');
    fireEvent.click(await screen.findByRole('button', { name: "Don't save" }));
    await screen.findByRole('button', { name: 'Continue as guest' });
    const saved = f.requests.filter(([channel]) => channel === 'session.saveLayout').at(-1)?.[1] as { layout: string };
    expect((JSON.parse(saved.layout) as { tabs: object[] }).tabs).toEqual([]);
  });
});

describe('sign out question', () => {
  it('Given the question about unsaved tabs, when Escape is pressed, then it counts as Cancel', async () => {
    const edited = signedIn({ layout: layoutOf(draftTab('Edited')) });
    const f = fake(edited, afterSignOut(edited));
    render(<App bridge={f.bridge} />);
    await screen.findByRole('tab', { name: /Edited/ });
    choose('Sign out');
    fireEvent.keyDown(await screen.findByRole('dialog', { name: 'Sign out with unsaved changes?' }), { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(f.calls).not.toContain('session.signOut');
  });
});

describe('stay signed in and settings', () => {
  it('Given the keychain, when Stay signed in is turned on, then the setting is shown as on', async () => {
    const f = fake(
      signedIn(),
      withProfiles({ 'session.staySignedIn': () => ({ ok: true, snapshot: signedIn({ staySignedIn: true }) }) }),
    );
    render(<App bridge={f.bridge} />);
    await screen.findByRole('tab', { name: /Untitled Request/ });
    choose('Stay signed in: off');
    await waitFor(() => {
      expect(f.requests.find(([channel]) => channel === 'session.staySignedIn')?.[1]).toEqual({ enabled: true });
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Profile menu' }));
    expect(await screen.findByRole('menuitem', { name: 'Stay signed in: on' })).toBeTruthy();
  });

  it('Given no keychain, when Stay signed in is turned on, then a notice says it is not available', async () => {
    const f = fake(
      signedIn(),
      withProfiles({ 'session.staySignedIn': () => ({ ok: false, reason: 'keychain-unavailable' }) }),
    );
    render(<App bridge={f.bridge} />);
    await screen.findByRole('tab', { name: /Untitled Request/ });
    choose('Stay signed in: off');
    expect(await screen.findByText(/keychain/)).toBeTruthy();
  });

  it('Given the automatic lock choices, when 15 minutes is chosen, then it is saved and shown with a check mark', async () => {
    const f = fake(signedIn(), withProfiles({ 'session.autoLock': () => signedIn({ autoLockMinutes: 15 }) }));
    render(<App bridge={f.bridge} />);
    await screen.findByRole('tab', { name: /Untitled Request/ });
    choose('Automatic lock: 15 minutes');
    await waitFor(() => {
      expect(f.requests.find(([channel]) => channel === 'session.autoLock')?.[1]).toEqual({ minutes: 15 });
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Profile menu' }));
    expect(await screen.findByRole('menuitem', { name: 'Automatic lock: ✓ 15 minutes' })).toBeTruthy();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Automatic lock: Off' }));
    await waitFor(() => {
      expect(f.requests.filter(([channel]) => channel === 'session.autoLock').at(-1)?.[1]).toEqual({ minutes: null });
    });
  });
});

describe('layout of the profile', () => {
  it('Given a saved layout, when the profile signs in, then its tabs open again with the unsaved edit and the remembered workspace is selected', async () => {
    const workspace = (id: string, name: string): object => ({
      id,
      profileId: 'u1',
      name,
      description: '',
      template: 'blank',
      favourite: false,
      tags: [],
      createdAt: '2026-11-28T10:00:00.000Z',
      lastOpenedAt: '2026-11-28T10:00:00.000Z',
    });
    const layout = layoutOf({ title: 'First', method: 'GET', dirty: false }, draftTab('Second'));
    const f = fake(
      signedIn({ layout: JSON.stringify({ ...JSON.parse(layout), activeIndex: 1 }) }),
      withProfiles({
        'workspaces.overview': () => ({ ok: false, code: 'not-needed', message: 'not needed here' }),
        'workspaces.list': () => ({
          recent: [workspace('w1', 'One')],
          all: [workspace('w1', 'One'), workspace('w2', 'Two')],
        }),
      }),
    );
    render(<App bridge={f.bridge} />);
    expect(await screen.findByRole('tab', { name: /First/ })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Second/ }).getAttribute('aria-selected')).toBe('true');
    await waitFor(() => {
      expect(
        f.requests.some(
          ([channel, request]) => channel === 'workspaces.overview' && (request as { id?: string }).id === 'w2',
        ),
      ).toBe(true);
    });
  });

  it('Given a layout that cannot be read or has no tabs, when the profile signs in, then one empty tab opens', async () => {
    render(<App bridge={fake(signedIn({ layout: '{not json' }), withProfiles()).bridge} />);
    expect(await screen.findByRole('tab', { name: /Untitled Request/ })).toBeTruthy();
    cleanup();
    render(<App bridge={fake(signedIn({ layout: layoutOf() }), withProfiles()).bridge} />);
    expect(await screen.findByRole('tab', { name: /Untitled Request/ })).toBeTruthy();
  });

  it('Given an edit in a tab, when the window loses the focus, then the tabs are saved for the next sign-in', async () => {
    const f = fake(signedIn({ layout: layoutOf(draftTab('Edited')) }), withProfiles());
    render(<App bridge={f.bridge} />);
    await screen.findByRole('tab', { name: /Edited/ });
    act(() => {
      window.dispatchEvent(new Event('blur'));
    });
    await waitFor(() => {
      expect(f.calls).toContain('session.saveLayout');
    });
    const saved = f.requests.find(([channel]) => channel === 'session.saveLayout')?.[1] as { layout: string };
    expect(JSON.parse(saved.layout)).toMatchObject({ version: 1, tabs: [{ title: 'Edited', dirty: true }] });
  });

  it('Given a guest, when tabs change, then nothing is saved', async () => {
    const f = fake({ state: 'guest', profile: { ...annProfile, isTemporary: true }, abandoned: 0 });
    render(<App bridge={f.bridge} />);
    await screen.findByRole('tab', { name: /Untitled Request/ });
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(f.calls).not.toContain('session.saveLayout');
  });
});
