// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { FoundPreviousComparison, HistoryApi, PreviousComparison } from './api.js';
import { ComparePrevious } from './compare-previous.js';

afterEach(cleanup);

const entry = (id: string, sentAt: string): FoundPreviousComparison['left'] => ({
  id,
  sentAt,
  protocol: 'http',
  method: 'GET',
  url: 'https://api.test/items',
  outcome: 'completed',
});

const found = (overrides: Partial<FoundPreviousComparison> = {}): FoundPreviousComparison => ({
  found: true,
  left: entry('a', '2026-11-29T10:00:00.000Z'),
  right: entry('b', '2026-11-29T10:05:00.000Z'),
  response: [
    { field: 'Status', left: '200 OK', right: '201 Created', same: false },
    { field: 'Time', left: '10 ms', right: '25 ms', same: false },
  ],
  body: [
    { kind: 'same', text: '{' },
    { kind: 'removed', text: '"b": 2' },
    { kind: 'added', text: '"b": 3' },
    { kind: 'same', text: '}' },
  ],
  summary: {
    removedLines: 1,
    addedLines: 1,
    previousStatus: '200 OK',
    currentStatus: '201 Created',
    statusChanged: true,
    previousMs: 10,
    currentMs: 25,
    deltaMs: 15,
  },
  ...overrides,
});

function setup(answer: PreviousComparison | ((include: boolean) => PreviousComparison)): {
  calls: { workspaceId: string; method: string; url: string; include: boolean }[];
} {
  const calls: { workspaceId: string; method: string; url: string; include: boolean }[] = [];
  const api = {
    comparePrevious: (workspaceId: string, request: { method: string; url: string }, include: boolean) => {
      calls.push({ workspaceId, ...request, include });
      return Promise.resolve(typeof answer === 'function' ? answer(include) : answer);
    },
  } as unknown as HistoryApi;
  render(<ComparePrevious api={api} workspaceId="w1" method="GET" url="https://api.test/items" />);
  return { calls };
}

const open = async (): Promise<void> => {
  fireEvent.click(screen.getByRole('button', { name: 'Compare with previous' }));
  await screen.findByRole('dialog');
};

describe('Compare with previous', () => {
  it('Given a previous response, when compared, then the previous and the current body are side by side with removed and added lines marked', async () => {
    const { calls } = setup(found());
    await open();
    expect(calls).toEqual([{ workspaceId: 'w1', method: 'GET', url: 'https://api.test/items', include: false }]);
    const rows = within(screen.getByRole('table', { name: 'Body differences' })).getAllByRole('row');
    expect(
      rows.map((row) => [row.getAttribute('data-kind'), row.children[0]?.textContent, row.children[1]?.textContent]),
    ).toEqual([
      ['same', '  {', '  {'],
      ['removed', '- "b": 2', ''],
      ['added', '', '+ "b": 3'],
      ['same', '  }', '  }'],
    ]);
  });

  it('Given the comparison, when read, then the summary shows removed and added lines and the change of status and time', async () => {
    setup(found());
    await open();
    const summary = screen.getByRole('region', { name: 'Summary' });
    expect(summary.textContent).toContain('1 removed, 1 added');
    expect(summary.textContent).toContain('200 OK → 201 Created (changed)');
    expect(summary.textContent).toContain('10 ms → 25 ms (+15 ms)');
  });

  it('Given an unchanged status and a faster response, when read, then it says unchanged and shows the negative change', async () => {
    const base = found();
    setup({ ...base, summary: { ...base.summary, statusChanged: false, deltaMs: -5, currentMs: 5 } });
    await open();
    const text = screen.getByRole('region', { name: 'Summary' }).textContent;
    expect(text).toContain('(unchanged)');
    expect(text).toContain('(-5 ms)');
  });

  it('Given bodies too long to compare, when read, then the summary and the body say so', async () => {
    const base = found();
    setup({
      ...base,
      body: undefined,
      summary: { ...base.summary, removedLines: undefined, addedLines: undefined },
    });
    await open();
    expect(screen.getAllByText('The bodies are too long to compare line by line.', { exact: false })).toHaveLength(2);
  });

  it('Given volatile headers, when the option is switched, then they are ignored by default and the comparison is asked again with them', async () => {
    const { calls } = setup((include) =>
      found({ response: [{ field: include ? 'Response header date' : 'Status', left: 'a', right: 'b', same: false }] }),
    );
    await open();
    const box = screen.getByRole('checkbox', { name: 'Ignore volatile headers' });
    expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'Ignore volatile headers' }).checked).toBe(true);
    fireEvent.click(box);
    await screen.findByText('Response header date');
    expect(calls.map((call) => call.include)).toEqual([false, true]);
    expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'Ignore volatile headers' }).checked).toBe(false);
  });

  it('Given no previous response, when compared, then a message names the setting "Save responses in history"', async () => {
    setup({ found: false, reason: 'no-previous' });
    await open();
    expect(screen.getByRole('dialog', { name: 'Nothing to compare' }).textContent).toContain(
      '"Save responses in history"',
    );
  });

  it('Given a previous response without its body, when compared, then the message names the setting and the size limit', async () => {
    setup({ found: false, reason: 'body-not-stored' });
    await open();
    const text = screen.getByRole('dialog', { name: 'Nothing to compare' }).textContent;
    expect(text).toContain('"Save responses in history"');
    expect(text).toContain('1 MB');
  });

  it('Given a dialog, when Close is clicked or Escape is pressed, then it closes', async () => {
    setup({ found: false, reason: 'no-previous' });
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    cleanup();
    setup(found());
    await open();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  it('Given the comparison dialog, when its Close button is used, then it closes', async () => {
    setup(found());
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });
});
