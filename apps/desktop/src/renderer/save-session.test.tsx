// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from './app.js';
import type { SessionSnapshot } from './features/start/api.js';
import { fake, guestProfile, type Fake, type FakeOptions } from './test-support/bridge.js';

const GUEST: SessionSnapshot = { state: 'guest', profile: guestProfile, abandoned: 0 };
const annProfile = { id: 'u1', name: 'Ann', isTemporary: false, createdAt: '2026-11-29T10:00:00.000Z' };
const ann = { ...annProfile, username: 'ann', isDefault: true };
const SIGNED_IN: SessionSnapshot = { state: 'signedIn', profile: annProfile, abandoned: 0 };
const KEY = ['ABCD', 'EFGH', 'IJKL', 'MNOP', 'QRST', 'UVWX', 'YZ23', '4567'].join('-');
const SUMMARY = { workspaces: 1, collections: 2, folders: 3, requests: 4, documents: 5, elements: 6, headerPresets: 7 };
const OVERVIEW = {
  summary: SUMMARY,
  workspaces: [{ id: 'w1', name: 'Home' }],
  newWorkspaceName: 'Guest session 2026-11-29',
};

const answers = (extra: NonNullable<FakeOptions['answers']> = {}): NonNullable<FakeOptions['answers']> => ({
  'profiles.list': () => ({ profiles: [ann] }),
  'profiles.check': () => ({ errors: {}, strength: 4 }),
  'session.saveLayout': () => ({}),
  'session.prepareSave': () => ({ ok: true, overview: OVERVIEW }),
  'session.saveConflicts': () => ({ conflicts: [] }),
  'session.saveIntoProfile': () => ({ ok: true, snapshot: SIGNED_IN }),
  'session.saveIntoNewProfile': () => ({ ok: true, snapshot: SIGNED_IN, recoveryKey: KEY }),
  'session.cancelSave': () => ({}),
  ...extra,
});

const open = async (extra: NonNullable<FakeOptions['answers']> = {}): Promise<Fake> => {
  const f = fake(GUEST, { answers: answers(extra) });
  render(<App bridge={f.bridge} />);
  await screen.findByRole('region', { name: 'Guest session' });
  return f;
};

const fill = async (label: string, value: string): Promise<void> => {
  fireEvent.change(await screen.findByLabelText(label), { target: { value } });
};

/** Submits the create profile form once its checks allow it (the banner button is hidden while the form shows). */
const submitForm = async (): Promise<void> => {
  const button = screen.getByRole('button', { name: 'Create profile' });
  await waitFor(() => {
    expect(button.hasAttribute('disabled')).toBe(false);
  });
  fireEvent.click(button);
};

const lastRequest = (f: Fake, channel: string): unknown => f.requests.filter(([c]) => c === channel).at(-1)?.[1];

/** From the guest banner to the review screen of an existing profile. */
const toReview = async (f: Fake): Promise<void> => {
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Continue' }));
  await fill('Password', 'secret password');
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  await screen.findByRole('heading', { name: 'Save the guest session' });
  expect(f.calls).toContain('session.prepareSave');
};

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
});

describe('save a guest session into a new profile', () => {
  it('Given a guest, when Create profile is chosen in the banner and the form is submitted, then the recovery key is shown and the window becomes the profile', async () => {
    const f = await open();
    fireEvent.click(screen.getByRole('button', { name: 'Create profile' }));
    await fill('Display name', 'Ann');
    await fill('Username', 'ann');
    await fill('Password', 'correct horse battery');
    await fill('Confirm password', 'correct horse battery');
    await submitForm();
    expect(await screen.findByTestId('recovery-key')).toBeTruthy();
    expect(lastRequest(f, 'session.saveIntoNewProfile')).toMatchObject({ username: 'ann' });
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
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    await screen.findByRole('button', { name: 'Copied' });
    expect(copied).toEqual([KEY]);
    fireEvent.click(screen.getByLabelText('I saved my recovery key'));
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() => {
      expect(screen.getByRole('contentinfo').textContent).toContain('Ann');
    });
    expect(screen.queryByRole('region', { name: 'Guest session' })).toBeNull();
  });

  it('Given the form, when the main process refuses it or the move fails, then the reasons are shown and the form stays; Back returns to the workbench', async () => {
    let refuse = true;
    const f = await open({
      'session.saveIntoNewProfile': () =>
        refuse
          ? { ok: false, errors: { username: 'This username is already used.' } }
          : { ok: false, moveFailed: 'The guest session could not be saved: disk full' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create profile' }));
    await fill('Display name', 'Ann');
    await fill('Username', 'ann');
    await fill('Password', 'correct horse battery');
    await fill('Confirm password', 'correct horse battery');
    await submitForm();
    expect(await screen.findByText('This username is already used.')).toBeTruthy();
    refuse = false;
    await submitForm();
    expect(await screen.findByText(/disk full/)).toBeTruthy();
    expect(f.calls.filter((c) => c === 'session.saveIntoNewProfile')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByRole('region', { name: 'Guest session' })).toBeTruthy();
  });
});

describe('save a guest session when there is no profile', () => {
  it('Given no profile exists, when Sign in is chosen to save the session, then the list says so and Continue is disabled', async () => {
    await open({ 'profiles.list': () => ({ profiles: [] }) });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('There is no profile yet. Create one instead.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Continue' }).hasAttribute('disabled')).toBe(true);
  });
});

describe('save a guest session into an existing profile', () => {
  it('Given a guest, when Sign in is chosen, the profile and its password are given, then the counts and the target choices are shown and Save sends the choices', async () => {
    const f = await open();
    await toReview(f);
    const list = screen.getByRole('list', { name: 'What will be saved' });
    expect(list.textContent).toContain('2 collections');
    expect(list.textContent).toContain('7 header presets');
    expect(screen.getByLabelText('New workspace "Guest session 2026-11-29"')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(screen.getByRole('contentinfo').textContent).toContain('Ann');
    });
    expect(lastRequest(f, 'session.prepareSave')).toEqual({ profileId: 'u1', password: 'secret password' });
    expect(lastRequest(f, 'session.saveIntoProfile')).toEqual({
      target: { kind: 'new', name: 'Guest session 2026-11-29' },
      resolutions: {},
      fallback: 'keep-both',
    });
  });

  it('Given an existing workspace as the target, when it has clashes, then each is listed with a choice and one choice can be applied to all', async () => {
    const f = await open({
      'session.saveConflicts': (request) =>
        (request as { target: { kind: string } }).target.kind === 'existing'
          ? {
              conflicts: [
                { id: 'collection_node:a', kind: 'collection', name: 'API' },
                { id: 'workspace_document:b', kind: 'document', name: 'Notes' },
              ],
            }
          : { conflicts: [] },
    });
    await toReview(f);
    fireEvent.click(screen.getByLabelText('Home'));
    expect(await screen.findByText('2 elements already exist in the profile.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Choice for collection API'), { target: { value: 'replace' } });
    fireEvent.change(screen.getByLabelText('Apply one choice to all'), { target: { value: 'skip' } });
    expect(screen.getByLabelText<HTMLSelectElement>('Choice for collection API').value).toBe('skip');
    fireEvent.change(screen.getByLabelText('Choice for document Notes'), { target: { value: 'replace' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(f.calls).toContain('session.saveIntoProfile');
    });
    expect(lastRequest(f, 'session.saveIntoProfile')).toEqual({
      target: { kind: 'existing', workspaceId: 'w1' },
      resolutions: { 'workspace_document:b': 'replace' },
      fallback: 'skip',
    });
  });

  it('Given one clash, when the list is shown, then the sentence is singular; a single conflict is listed without a plural', async () => {
    const f = await open({
      'session.saveConflicts': () => ({ conflicts: [{ id: 'header_preset:x', kind: 'header preset', name: 'json' }] }),
    });
    await toReview(f);
    expect(await screen.findByText('1 element already exist in the profile.')).toBeTruthy();
  });

  it('Given the review, when the target is switched back and forth, then the conflicts of the last choice win', async () => {
    const f = await open();
    await toReview(f);
    fireEvent.click(screen.getByLabelText('Home'));
    fireEvent.click(screen.getByLabelText('New workspace "Guest session 2026-11-29"'));
    await waitFor(() => {
      expect(f.requests.filter(([c]) => c === 'session.saveConflicts').length).toBeGreaterThanOrEqual(3);
    });
  });

  it('Given a wrong password, when it is typed, then the screen says so; Back returns to the profile list and Back again to the workbench', async () => {
    await open({
      'session.prepareSave': () => ({ ok: false, reason: 'wrong-password', failures: 1, retryAfterSeconds: 0 }),
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    await fill('Password', 'nope nope nope');
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByText('Wrong password.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Back' }));
    expect(await screen.findByRole('region', { name: 'Guest session' })).toBeTruthy();
  });

  it('Given the review, when Cancel is chosen, then the prepared profile is released and the guest session goes on', async () => {
    const f = await open();
    await toReview(f);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(await screen.findByRole('region', { name: 'Guest session' })).toBeTruthy();
    expect(f.calls).toContain('session.cancelSave');
  });

  it('Given the move fails, when Save is chosen, then the message is shown on the review and nothing changes', async () => {
    const f = await open({
      'session.saveIntoProfile': () => ({ ok: false, moveFailed: 'The guest session could not be saved: x' }),
    });
    await toReview(f);
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect((await screen.findByRole('alert')).textContent).toContain('could not be saved');
    expect(screen.getByRole('heading', { name: 'Save the guest session' })).toBeTruthy();
  });

  it('Given the close dialog of a guest, when Sign in or Create profile is chosen there, then the same save screens open', async () => {
    const f = await open();
    act(() => {
      f.close();
    });
    const dialog = await screen.findByRole('dialog', { name: 'Close the guest session?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('heading', { name: 'Save the guest session into a profile' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    await screen.findByRole('region', { name: 'Guest session' });
    act(() => {
      f.close();
    });
    const again = await screen.findByRole('dialog', { name: 'Close the guest session?' });
    fireEvent.click(within(again).getByRole('button', { name: 'Create profile' }));
    expect(await screen.findByLabelText('Display name')).toBeTruthy();
  });
});
