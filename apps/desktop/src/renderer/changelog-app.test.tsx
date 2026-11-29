// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from './app.js';
import { bridge, type Answers } from './test-support/collections-bridge.js';

const change = (
  id: string,
  kind: string,
  name: string,
  fields: { path: string; before: unknown; after: unknown }[],
) => ({
  id,
  kind,
  name,
  fields,
});

const history = [
  {
    id: 'e2',
    at: '2026-11-28T11:00:00.000Z',
    profileName: 'Ann',
    summary: 'Changed request "List orders"',
    changes: [
      change('r1', 'changed', 'List orders', [
        { path: 'node.name', before: 'List', after: 'List orders' },
        { path: 'node.method', before: undefined, after: 'POST' },
      ]),
    ],
  },
  {
    id: 'e1',
    at: '2026-11-28T10:00:00.000Z',
    profileName: 'Bob',
    summary: 'Created request "List"',
    revertedTo: 'e0',
    changes: [change('r1', 'created', 'List', [])],
  },
];

const item = { id: 't1', name: 'Old', deletedAt: '2026-11-20T10:00:00.000Z', deletedBy: 'Ann', requestCount: 2 };

const refusal = (message: string) => () => ({ ok: false, code: 'X', message });
const ok = (value: unknown) => () => ({ ok: true, value });

async function openLog(extra: Answers): Promise<{ log: HTMLElement; calls: string[] }> {
  const { bridge: b, calls } = bridge(extra);
  render(<App bridge={b} />);
  const panel = await screen.findByRole('tabpanel', { name: 'Collections' });
  fireEvent.click(await within(panel).findByText('Orders'));
  return { log: await screen.findByRole('region', { name: 'Changelog' }), calls };
}

async function openTrash(extra: Answers): Promise<{ drawer: HTMLElement; calls: string[] }> {
  const { bridge: b, calls } = bridge(extra);
  render(<App bridge={b} />);
  await screen.findByRole('tabpanel', { name: 'Collections' });
  fireEvent.click(screen.getByRole('button', { name: 'Tools' }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Trash' }));
  return { drawer: await screen.findByRole('region', { name: 'Trash' }), calls };
}

const nth = (list: HTMLElement[], index: number): HTMLElement => {
  const found = list[index];
  if (found === undefined) throw new Error(`No element at ${String(index)}.`);
  return found;
};

const treeReads = (calls: string[]): number => calls.filter((c) => c.startsWith('collections.tree')).length;

describe('changelog panel', () => {
  afterEach(cleanup);

  it('Given no selection, when the right sidebar is read, then it asks for a collection', async () => {
    const { bridge: b } = bridge();
    render(<App bridge={b} />);
    expect(await screen.findByText('Select a collection to see its changelog.')).toBeTruthy();
  });

  it('Given a selected collection, when the right sidebar is read, then each change shows its time, profile and a hideable diff', async () => {
    const { log } = await openLog({ 'changelog.list': ok({ entries: history }) });
    await within(log).findByText('Changed request "List orders"');
    expect(within(log).getByText(/Ann/)).toBeTruthy();
    expect(within(log).queryByRole('list', { name: 'Changes' })).toBeNull();
    fireEvent.click(nth(within(log).getAllByRole('button', { name: 'Show changes' }), 0));
    expect(within(log).getByText('node.name')).toBeTruthy();
    expect(within(log).getByText(/\(none\) → "POST"/)).toBeTruthy();
    fireEvent.click(within(log).getByRole('button', { name: 'Hide changes' }));
    expect(within(log).queryByText('node.name')).toBeNull();
    fireEvent.click(nth(within(log).getAllByRole('button', { name: 'Show changes' }), 1));
    expect(within(log).getByText('created List')).toBeTruthy();
  });

  it('Given a collection without changes, when it is selected, then the panel says so', async () => {
    const { log } = await openLog({ 'changelog.list': ok({ entries: [] }) });
    expect(await within(log).findByText('No changes yet.')).toBeTruthy();
  });

  it('Given an older entry, when Revert to here is chosen, then the collection is reverted and the tree is read again; the newest entry cannot be reverted', async () => {
    const { log, calls } = await openLog({
      'changelog.list': ok({ entries: history }),
      'changelog.revert': ok({}),
    });
    await within(log).findByText('Created request "List"');
    const buttons = within(log).getAllByRole('button', { name: 'Revert to here' });
    expect((nth(buttons, 0) as HTMLButtonElement).disabled).toBe(true);
    const before = treeReads(calls);
    fireEvent.click(nth(buttons, 1));
    await waitFor(() => {
      expect(calls.some((c) => c.startsWith('changelog.revert {"entryId":"e1"}'))).toBe(true);
      expect(treeReads(calls)).toBeGreaterThan(before);
    });
  });

  it('Given a revert that is refused, when it is chosen, then the message is shown', async () => {
    const { log } = await openLog({
      'changelog.list': ok({ entries: history }),
      'changelog.revert': refusal('The collection is in the trash.'),
    });
    await within(log).findByText('Created request "List"');
    fireEvent.click(nth(within(log).getAllByRole('button', { name: 'Revert to here' }), 1));
    expect((await within(log).findByRole('alert')).textContent).toBe('The collection is in the trash.');
  });

  it('Given a changelog that cannot be read, when a collection is selected, then the message is shown', async () => {
    const { log } = await openLog({ 'changelog.list': refusal('The changelog is unavailable.') });
    expect(await within(log).findByText('The changelog is unavailable.')).toBeTruthy();
  });
});

describe('trash drawer', () => {
  afterEach(cleanup);

  it('Given deleted collections, when the Trash button is pressed, then they are listed with the deletion date and the retention', async () => {
    const { drawer } = await openTrash({ 'trash.list': ok({ items: [item], retentionDays: 30 }) });
    await within(drawer).findByText('Old');
    expect(within(drawer).getByText(/kept for 30 days/)).toBeTruthy();
    expect(within(drawer).getByText(/by Ann/)).toBeTruthy();
    fireEvent.click(within(drawer).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('region', { name: 'Trash' })).toBeNull();
  });

  it('Given an empty trash, when it is opened, then it says so', async () => {
    const { drawer } = await openTrash({ 'trash.list': ok({ items: [], retentionDays: 30 }) });
    expect(await within(drawer).findByText('The trash is empty.')).toBeTruthy();
  });

  it('Given an item in the trash, when Recover is chosen, then it is recovered and the tree is read again', async () => {
    const { drawer, calls } = await openTrash({
      'trash.list': ok({ items: [item], retentionDays: 30 }),
      'trash.recover': ok({ id: 'old' }),
    });
    const before = treeReads(calls);
    fireEvent.click(await within(drawer).findByRole('button', { name: 'Recover' }));
    await waitFor(() => {
      expect(calls.some((c) => c.startsWith('trash.recover {"id":"t1"}'))).toBe(true);
      expect(treeReads(calls)).toBeGreaterThan(before);
    });
  });

  it('Given an item in the trash, when Permanently delete is chosen, then it asks to confirm before it deletes', async () => {
    const { drawer, calls } = await openTrash({
      'trash.list': ok({ items: [item], retentionDays: 30 }),
      'trash.delete': ok({}),
    });
    fireEvent.click(await within(drawer).findByRole('button', { name: 'Permanently delete' }));
    expect(calls.some((c) => c.startsWith('trash.delete'))).toBe(false);
    fireEvent.click(within(drawer).getByRole('button', { name: 'Confirm permanent delete' }));
    await waitFor(() => {
      expect(calls.some((c) => c.startsWith('trash.delete {"id":"t1"}'))).toBe(true);
    });
  });

  it('Given refused recover and delete calls, when they are used, then the messages are shown', async () => {
    const { drawer } = await openTrash({
      'trash.list': ok({ items: [item], retentionDays: 30 }),
      'trash.recover': refusal('Cannot recover.'),
      'trash.delete': refusal('Cannot delete.'),
    });
    fireEvent.click(await within(drawer).findByRole('button', { name: 'Recover' }));
    expect(await within(drawer).findByText('Cannot recover.')).toBeTruthy();
    fireEvent.click(within(drawer).getByRole('button', { name: 'Permanently delete' }));
    fireEvent.click(within(drawer).getByRole('button', { name: 'Confirm permanent delete' }));
    expect(await within(drawer).findByText('Cannot delete.')).toBeTruthy();
  });

  it('Given a trash that cannot be read, when it is opened, then the message is shown', async () => {
    const { drawer } = await openTrash({ 'trash.list': refusal('The trash is unavailable.') });
    expect(await within(drawer).findByText('The trash is unavailable.')).toBeTruthy();
  });
});
