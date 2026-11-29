// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createChangelogApi, type ChangelogApi, type ChangelogEntryView } from './api.js';
import { ChangelogPanel } from './changelog-panel.js';
import { TrashDrawer } from './trash-drawer.js';

afterEach(cleanup);

const entry = (summary: string): ChangelogEntryView => ({
  id: summary,
  at: '2026-11-28T10:00:00.000Z',
  profileName: 'Ann',
  summary,
  changes: [],
});

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const stub = (overrides: Partial<ChangelogApi>): ChangelogApi => ({
  list: () => Promise.reject(new Error('not used')),
  revert: () => Promise.reject(new Error('not used')),
  trash: () => Promise.reject(new Error('not used')),
  recover: () => Promise.reject(new Error('not used')),
  deleteForever: () => Promise.reject(new Error('not used')),
  ...overrides,
});

describe('changelog panel reads', () => {
  it('Given a collection that changes while the first read is pending, when the first answer arrives late, then it is ignored', async () => {
    const first = deferred<{ ok: true; value: { entries: ChangelogEntryView[] } }>();
    const api = stub({
      list: vi.fn((id: string) =>
        id === 'a' ? first.promise : Promise.resolve({ ok: true as const, value: { entries: [entry('second')] } }),
      ),
    });
    const { rerender } = render(
      <ChangelogPanel api={api} collectionId="a" refreshOn={0} onReverted={() => undefined} />,
    );
    rerender(<ChangelogPanel api={api} collectionId="b" refreshOn={0} onReverted={() => undefined} />);
    await screen.findByText('second');
    first.resolve({ ok: true, value: { entries: [entry('late')] } });
    await waitFor(() => {
      expect(screen.queryByText('late')).toBeNull();
    });
  });

  it('Given a read that fails, when the panel loads, then it says the changelog could not be read', async () => {
    render(<ChangelogPanel api={stub({})} collectionId="a" refreshOn={0} onReverted={() => undefined} />);
    expect(await screen.findByText('The changelog could not be read.')).toBeTruthy();
  });
});

describe('trash drawer reads', () => {
  it('Given a workspace that changes while the first read is pending, when the first answer arrives late, then it is ignored', async () => {
    const first = deferred<{ ok: true; value: { items: never[]; retentionDays: number } }>();
    const second = { ok: true as const, value: { items: [], retentionDays: 7 } };
    const api = stub({ trash: (id: string) => (id === 'a' ? first.promise : Promise.resolve(second)) });
    const { rerender } = render(
      <TrashDrawer api={api} workspaceId="a" refreshOn={0} onRecovered={() => undefined} onClose={() => undefined} />,
    );
    rerender(
      <TrashDrawer api={api} workspaceId="b" refreshOn={0} onRecovered={() => undefined} onClose={() => undefined} />,
    );
    await screen.findByText(/kept for 7 days/);
    first.resolve({ ok: true, value: { items: [], retentionDays: 99 } });
    await waitFor(() => {
      expect(screen.queryByText(/kept for 99 days/)).toBeNull();
    });
  });

  it('Given no workspace, when the drawer opens, then nothing is read and it shows an empty trash', () => {
    const trash = vi.fn();
    render(
      <TrashDrawer
        api={stub({ trash })}
        workspaceId={undefined}
        refreshOn={0}
        onRecovered={() => undefined}
        onClose={() => undefined}
      />,
    );
    expect(trash).not.toHaveBeenCalled();
    expect(screen.getByText('The trash is empty.')).toBeTruthy();
  });

  it('Given a read that fails, when the drawer loads, then it says the trash could not be read', async () => {
    render(
      <TrashDrawer
        api={stub({})}
        workspaceId="a"
        refreshOn={0}
        onRecovered={() => undefined}
        onClose={() => undefined}
      />,
    );
    expect(await screen.findByText('The trash could not be read.')).toBeTruthy();
  });
});

describe('changelog api', () => {
  it('Given a bridge that refuses, when each call is made, then the message of the refusal is returned as an outcome', async () => {
    const api = createChangelogApi(() =>
      Promise.resolve({ ok: true, value: { ok: false, code: 'X', message: 'Refused.' } }),
    );
    const refused = { ok: false, message: 'Refused.' };
    expect(await api.list('c')).toEqual(refused);
    expect(await api.revert('e')).toEqual(refused);
    expect(await api.trash('w')).toEqual(refused);
    expect(await api.recover('t')).toEqual(refused);
    expect(await api.deleteForever('t')).toEqual(refused);
  });
});
