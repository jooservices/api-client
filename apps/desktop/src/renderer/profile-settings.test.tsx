// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from './app.js';
import type { SessionSnapshot } from './features/start/api.js';
import { refusalMessage } from './features/profiles/refusal.js';
import { START, fake, type FakeOptions } from './test-support/bridge.js';

const profile = {
  id: 'u1',
  name: 'Ann',
  isTemporary: false,
  createdAt: '2026-11-28T10:00:00.000Z',
  username: 'ann',
  about: 'Tests APIs.',
  isDefault: true,
};
const signedIn: SessionSnapshot = { state: 'signedIn', profile, abandoned: 0, staySignedIn: false };

const answersOf = (answers: FakeOptions['answers'] = {}): FakeOptions => ({
  answers: {
    'profiles.list': () => ({ profiles: [profile] }),
    'session.saveLayout': () => ({}),
    'profile.sessions': () => ({ sessions: [] }),
    ...answers,
  },
});

const WRONG = { ok: false, reason: 'wrong-password', failures: 1, retryAfterSeconds: 0 };

afterEach(cleanup);

async function openSettings(options: FakeOptions = answersOf(), initial: SessionSnapshot = signedIn) {
  const f = fake(initial, options);
  render(<App bridge={f.bridge} />);
  await screen.findByRole('tab', { name: /Untitled Request/ });
  fireEvent.click(screen.getByRole('button', { name: 'Profile menu' }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Profile settings' }));
  const dialog = await screen.findByRole('dialog', { name: 'Profile settings' });
  return { f, dialog };
}

const type = (label: string | RegExp, value: string): void => {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
};

describe('opening the profile settings', () => {
  it('Given a signed in profile, when the settings open, then the sections are shown with the current values and Close returns to the window', async () => {
    const { dialog } = await openSettings();
    expect(within(dialog).getByLabelText<HTMLInputElement>('Display name').value).toBe('Ann');
    expect(within(dialog).getByLabelText<HTMLInputElement>('Username').value).toBe('ann');
    expect(within(dialog).getByLabelText<HTMLTextAreaElement>('About me').value).toBe('Tests APIs.');
    for (const name of ['Profile details', 'Password and recovery key', 'Profile data', 'Active sessions']) {
      expect(within(dialog).getByRole('region', { name })).toBeTruthy();
    }
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'Profile settings' })).toBeNull();
  });

  it('Given the settings, when Escape is pressed, then they close; a guest has no settings item', async () => {
    const { dialog } = await openSettings();
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Profile settings' })).toBeNull();
    cleanup();
    const guest = fake({ state: 'guest', profile: { ...profile, isTemporary: true }, abandoned: 0 }, answersOf());
    render(<App bridge={guest.bridge} />);
    await screen.findByRole('tab', { name: /Untitled Request/ });
    fireEvent.click(screen.getByRole('button', { name: 'Profile menu' }));
    expect(screen.queryByRole('menuitem', { name: 'Profile settings' })).toBeNull();
  });
});

describe('a profile without username or about text', () => {
  it('Given a profile with only a name, when the settings open, then the fields are empty', async () => {
    const bare: SessionSnapshot = {
      ...signedIn,
      profile: { id: 'u1', name: 'Ann', isTemporary: false, createdAt: 'x' },
    };
    const { dialog } = await openSettings(answersOf(), bare);
    expect(within(dialog).getByLabelText<HTMLInputElement>('Username').value).toBe('');
    expect(within(dialog).getByLabelText<HTMLTextAreaElement>('About me').value).toBe('');
  });
});

describe('editing the profile fields', () => {
  it('Given new values and an avatar, when saved, then the request carries them and the session shows the new name', async () => {
    const renamed: SessionSnapshot = { ...signedIn, profile: { ...profile, name: 'Ann Lee' } };
    const { f } = await openSettings(answersOf({ 'profile.update': () => ({ ok: true, snapshot: renamed }) }));
    type('Display name', 'Ann Lee');
    type('Username', 'ann.lee');
    type('About me', 'New text');
    const png = new File(['x'], 'a.png', { type: 'image/png' });
    fireEvent.change(screen.getByLabelText('Avatar'), { target: { files: [png] } });
    await screen.findByAltText('Avatar preview');
    fireEvent.click(screen.getByRole('button', { name: 'Save profile' }));
    expect(await screen.findByText('Profile saved.')).toBeTruthy();
    const sent = f.requests.find(([channel]) => channel === 'profile.update')?.[1] as Record<string, string>;
    expect(sent).toMatchObject({ displayName: 'Ann Lee', username: 'ann.lee', about: 'New text' });
    expect(sent['avatar']).toMatch(/^data:image\/png/);
    expect(await screen.findByText('Ann Lee')).toBeTruthy();
  });

  it('Given values the main process refuses, when saved, then each field shows its reason', async () => {
    await openSettings(
      answersOf({
        'profile.update': () => ({
          ok: false,
          errors: {
            username: 'This username is already used.',
            about: 'Use at most 500 characters.',
            avatar: 'Use a small image.',
          },
        }),
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save profile' }));
    expect(await screen.findByText('This username is already used.')).toBeTruthy();
    expect(screen.getByText('Use at most 500 characters.')).toBeTruthy();
    expect(screen.getByText('Use a small image.')).toBeTruthy();
    expect(screen.queryByText('Profile saved.')).toBeNull();
  });

  it('Given an avatar that cannot be read or no file chosen, when the input changes, then nothing is sent', async () => {
    const { f } = await openSettings();
    fireEvent.change(screen.getByLabelText('Avatar'), { target: { files: [] } });
    expect(f.calls).not.toContain('profile.update');
  });
});

describe('changing the password and the recovery key', () => {
  it('Given the current password, when the password is changed, then the fields clear and a message says so', async () => {
    const { f } = await openSettings(answersOf({ 'profile.changePassword': () => ({ ok: true }) }));
    type('Current password', 'old password');
    type('New password', 'new long password');
    fireEvent.click(screen.getByRole('button', { name: 'Change password' }));
    expect(await screen.findByText('Password changed.')).toBeTruthy();
    expect(f.requests.find(([channel]) => channel === 'profile.changePassword')?.[1]).toEqual({
      current: 'old password',
      next: 'new long password',
    });
    expect(screen.getByLabelText<HTMLInputElement>('Current password').value).toBe('');
  });

  it('Given a weak new password or a refused current one, when changed, then the reason is shown', async () => {
    const answers = [
      { ok: false, reason: 'weak-password', problem: 'Use at least 8 characters.' },
      WRONG,
      { ok: false, reason: 'delayed', retryAfterSeconds: 30 },
    ];
    let n = 0;
    await openSettings(answersOf({ 'profile.changePassword': () => answers[n++] }));
    const press = (): void => {
      fireEvent.click(screen.getByRole('button', { name: 'Change password' }));
    };
    press();
    expect(await screen.findByText('Use at least 8 characters.')).toBeTruthy();
    press();
    expect(await screen.findByText('Wrong password.')).toBeTruthy();
    press();
    expect(await screen.findByText('Too many wrong passwords. Try again in 30 seconds.')).toBeTruthy();
  });

  it('Given the password, when the recovery key is regenerated, then the new key is shown once and Continue returns to the settings', async () => {
    const copied: string[] = [];
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: (text: string) => {
          copied.push(text);
          return Promise.resolve();
        },
      },
    });
    await openSettings(answersOf({ 'profile.regenerateRecoveryKey': () => ({ ok: true, recoveryKey: 'AAAA-BBBB' }) }));
    type('Password to regenerate', 'secret password');
    fireEvent.click(screen.getByRole('button', { name: 'Regenerate recovery key' }));
    expect((await screen.findByTestId('recovery-key')).textContent).toBe('AAAA-BBBB');
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    await waitFor(() => {
      expect(copied).toEqual(['AAAA-BBBB']);
    });
    fireEvent.click(screen.getByLabelText('I saved my recovery key'));
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByRole('dialog', { name: 'Profile settings' })).toBeTruthy();
    expect(screen.queryByTestId('recovery-key')).toBeNull();
  });

  it('Given a wrong password, when the recovery key is regenerated, then no key is shown', async () => {
    await openSettings(answersOf({ 'profile.regenerateRecoveryKey': () => WRONG }));
    type('Password to regenerate', 'wrong password');
    fireEvent.click(screen.getByRole('button', { name: 'Regenerate recovery key' }));
    expect(await screen.findByText('Wrong password.')).toBeTruthy();
    expect(screen.queryByTestId('recovery-key')).toBeNull();
  });
});

describe('exporting and deleting the profile', () => {
  it('Given the password, when the profile is exported, then the path is shown; a cancelled dialog and a refusal say so', async () => {
    const answers = [{ ok: true, path: '/tmp/ann.apiclient-profile' }, { ok: false, reason: 'cancelled' }, WRONG];
    let n = 0;
    await openSettings(answersOf({ 'profile.export': () => answers[n++] }));
    const form = screen.getByRole('form', { name: 'Export profile' });
    type('Password to export', 'secret password');
    const submit = (): void => {
      fireEvent.submit(form);
    };
    submit();
    expect(await screen.findByText('Exported to /tmp/ann.apiclient-profile.')).toBeTruthy();
    submit();
    expect(await screen.findByText('Export cancelled.')).toBeTruthy();
    submit();
    expect(await screen.findByText('Wrong password.')).toBeTruthy();
  });

  it('Given the profile, when the username is typed and the password given, then it is deleted and the window returns to the start screen', async () => {
    let gone = false;
    await openSettings(
      answersOf({
        'profile.delete': () => {
          gone = true;
          return { ok: true, snapshot: START };
        },
        'session.get': () => (gone ? START : signedIn),
      }),
    );
    const button = screen.getByRole<HTMLButtonElement>('button', { name: 'Delete profile' });
    expect(button.disabled).toBe(true);
    type('Type ann to confirm', ' ANN ');
    type('Password to delete', 'secret password');
    expect(button.disabled).toBe(false);
    fireEvent.click(button);
    expect(await screen.findByRole('button', { name: 'Continue as guest' })).toBeTruthy();
  });

  it('Given a mismatch or a wrong password, when the profile is deleted, then the reason is shown and nothing is deleted', async () => {
    const answers = [{ ok: false, reason: 'username-mismatch' }, WRONG];
    let n = 0;
    await openSettings(answersOf({ 'profile.delete': () => answers[n++] }));
    type('Type ann to confirm', 'ann');
    type('Password to delete', 'secret password');
    const press = (): void => {
      fireEvent.click(screen.getByRole('button', { name: 'Delete profile' }));
    };
    press();
    expect(await screen.findByText('The username does not match.')).toBeTruthy();
    press();
    expect(await screen.findByText('Wrong password.')).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Profile settings' })).toBeTruthy();
  });
});

describe('active sessions', () => {
  const sessions = [
    { id: 's1', kind: 'window', label: 'This window', startedAt: '2026-11-29T09:00:00.000Z', current: true },
    { id: 's2', kind: 'cli', label: 'apiclient on build-box', startedAt: '2026-11-29T09:05:00.000Z', current: false },
  ];

  it('Given sessions, when they are listed, then each has its kind, label and an End button; ending another session refreshes the list', async () => {
    let listed = sessions;
    const { f } = await openSettings(
      answersOf({
        'profile.sessions': () => ({ sessions: listed }),
        'profile.endSession': () => {
          listed = sessions.slice(0, 1);
          return { ok: true, snapshot: signedIn };
        },
      }),
    );
    expect(await screen.findByText(/Command line: apiclient on build-box/)).toBeTruthy();
    expect(screen.getByText(/Application window: This window \(this window\)/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'End session apiclient on build-box' }));
    await waitFor(() => {
      expect(screen.queryByText(/apiclient on build-box/)).toBeNull();
    });
    expect(f.calls.filter((call) => call === 'profile.sessions')).toHaveLength(2);
  });

  it("Given this window's session, when it is ended, then the profile is signed out and the start screen shows", async () => {
    let out = false;
    await openSettings(
      answersOf({
        'profile.sessions': () => ({ sessions }),
        'profile.endSession': () => {
          out = true;
          return { ok: true, snapshot: START };
        },
        'session.get': () => (out ? START : signedIn),
      }),
    );
    fireEvent.click(await screen.findByRole('button', { name: 'End session This window' }));
    expect(await screen.findByRole('button', { name: 'Continue as guest' })).toBeTruthy();
  });

  it('Given a session that is already gone, when it is ended, then the list is read again', async () => {
    const { f } = await openSettings(
      answersOf({ 'profile.sessions': () => ({ sessions }), 'profile.endSession': () => ({ ok: false }) }),
    );
    fireEvent.click(await screen.findByRole('button', { name: 'End session apiclient on build-box' }));
    await waitFor(() => {
      expect(f.calls.filter((call) => call === 'profile.sessions')).toHaveLength(2);
    });
  });
});

describe('importing a profile on the start screen', () => {
  const startOptions = (answers: FakeOptions['answers'] = {}): FakeOptions => answersOf(answers);

  async function openImport(options: FakeOptions): Promise<ReturnType<typeof fake>> {
    const f = fake(START, options);
    render(<App bridge={f.bridge} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Import profile' }));
    await screen.findByRole('dialog', { name: 'Import a profile' });
    return f;
  }

  const chooseFile = async (text: string): Promise<void> => {
    const file = new File([text], 'ann.apiclient-profile');
    fireEvent.change(screen.getByLabelText('Archive file'), { target: { files: [file] } });
    await waitFor(() => {
      expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Import' }).disabled).toBe(false);
    });
  };

  it('Given an archive file and its password, when imported, then the profiles are read again', async () => {
    let imported = false;
    const f = await openImport(
      startOptions({
        'profiles.import': () => {
          imported = true;
          return { ok: true, profile };
        },
        'profiles.list': () => ({ profiles: imported ? [profile] : [] }),
      }),
    );
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Import' }).disabled).toBe(true);
    await chooseFile('{"archive":true}');
    type('Password of the profile', 'secret password');
    fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    expect(await screen.findByRole('radio')).toBeTruthy();
    expect(f.requests.find(([channel]) => channel === 'profiles.import')?.[1]).toEqual({
      archive: '{"archive":true}',
      password: 'secret password',
    });
  });

  it('Given an archive that is refused, when imported, then the reason is shown for each failure', async () => {
    const reasons = ['invalid-archive', 'wrong-password', 'username-taken', 'already-exists'];
    let n = 0;
    await openImport(startOptions({ 'profiles.import': () => ({ ok: false, reason: reasons[n++] }) }));
    await chooseFile('x');
    const expected = [
      'This file is not a profile archive of this version, or it was changed.',
      'Wrong password for this archive.',
      'A profile with this username already exists here.',
      'This profile already exists here.',
    ];
    for (const message of expected) {
      fireEvent.click(screen.getByRole('button', { name: 'Import' }));
      expect(await screen.findByText(message)).toBeTruthy();
    }
  });

  it('Given the dialog, when no file is chosen or it is cancelled, then nothing is imported and the dialog closes', async () => {
    const f = await openImport(startOptions());
    fireEvent.change(screen.getByLabelText('Archive file'), { target: { files: [] } });
    fireEvent.submit(screen.getByLabelText('Archive file'));
    expect(f.calls).not.toContain('profiles.import');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog', { name: 'Import a profile' })).toBeNull();
  });
});

describe('the words of a refused password', () => {
  it('Given each refusal, when worded, then the unknown profile, the wrong password and the delays read clearly', () => {
    expect(refusalMessage({ ok: false, reason: 'unknown-profile' })).toBe('This profile no longer exists.');
    expect(refusalMessage({ ok: false, reason: 'wrong-password', failures: 1, retryAfterSeconds: 0 })).toBe(
      'Wrong password.',
    );
    expect(refusalMessage({ ok: false, reason: 'wrong-password', failures: 5, retryAfterSeconds: 1 })).toBe(
      'Wrong password. Too many wrong passwords. Try again in 1 second.',
    );
    expect(refusalMessage({ ok: false, reason: 'delayed', retryAfterSeconds: 30 })).toBe(
      'Too many wrong passwords. Try again in 30 seconds.',
    );
    expect(refusalMessage({ ok: false, reason: 'delayed', retryAfterSeconds: 0 })).toBe('');
  });
});
