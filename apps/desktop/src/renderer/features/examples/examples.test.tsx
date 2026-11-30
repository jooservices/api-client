// @vitest-environment jsdom
import type { Invoke } from '@api-client/ipc';
import { newHttpRequest, serializeRequest, withUrl } from '@api-client/requests';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Outcome } from '../collections/api.js';
import { createExamplesApi, type ExampleDraftView, type ExampleView, type ExamplesApi } from './api.js';
import { ExamplesPanel } from './examples-panel.js';

vi.mock('@api-client/ui', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@api-client/ui')>();
  return {
    ...actual,
    CodeEditor: ({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) => (
      <textarea
        aria-label={label}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
    ),
  };
});

afterEach(cleanup);

const REQUEST = serializeRequest(withUrl(newHttpRequest(), 'https://api.test/orders'));

const draft = (overrides: Partial<ExampleDraftView> = {}): ExampleDraftView => ({
  name: 'Created',
  description: 'A new order',
  request: REQUEST,
  response: {
    status: 201,
    statusText: 'Created',
    headers: [{ key: 'Content-Type', value: 'application/json' }],
    body: '{"id":1}',
    format: 'json',
  },
  ...overrides,
});

const example = (id: string, overrides: Partial<ExampleDraftView> = {}): ExampleView => ({
  ...draft(overrides),
  id,
  requestId: 'r1',
  createdAt: '2026-11-29T10:00:00.000Z',
  modifiedAt: '2026-11-29T10:00:00.000Z',
});

interface Memory {
  readonly api: ExamplesApi;
  readonly calls: string[];
  readonly created: ExampleDraftView[];
  readonly updated: ExampleDraftView[];
  refuse: string;
}

/** An examples API that keeps its examples in memory and records what it was asked. */
function memory(initial: readonly ExampleView[] = []): Memory {
  let items = [...initial];
  const calls: string[] = [];
  const created: ExampleDraftView[] = [];
  const updated: ExampleDraftView[] = [];
  const m: Memory = {
    calls,
    created,
    updated,
    refuse: '',
    api: {
      list: () => Promise.resolve({ ok: true, value: items }),
      blank: () =>
        Promise.resolve(
          refused(m) ?? {
            ok: true,
            value: draft({
              name: 'Example',
              response: { ...draft().response, status: 200, statusText: 'OK', headers: [], body: '' },
            }),
          },
        ),
      create: (_requestId, next) => {
        calls.push('create');
        created.push(next);
        const refusal = refused(m);
        if (refusal !== undefined) return Promise.resolve(refusal);
        const made = { ...example(`e${String(items.length + 1)}`), ...next };
        items = [...items, made];
        return Promise.resolve({ ok: true, value: made });
      },
      fromResponse: () => Promise.resolve({ ok: true, value: example('x') }),
      update: (id, next) => {
        calls.push(`update ${id}`);
        updated.push(next);
        const refusal = refused(m);
        if (refusal !== undefined) return Promise.resolve(refusal);
        items = items.map((item) => (item.id === id ? { ...item, ...next } : item));
        return Promise.resolve({ ok: true, value: example(id) });
      },
      rename: (id, name) => {
        calls.push(`rename ${id} ${name}`);
        const refusal = refused(m);
        if (refusal !== undefined) return Promise.resolve(refusal);
        items = items.map((item) => (item.id === id ? { ...item, name } : item));
        return Promise.resolve({ ok: true, value: { id } });
      },
      duplicate: (id) => {
        calls.push(`duplicate ${id}`);
        const found = items.find((item) => item.id === id);
        if (found !== undefined) items = [...items, { ...found, id: `${id}-copy`, name: `${found.name} copy` }];
        return Promise.resolve({ ok: true, value: { id: `${id}-copy` } });
      },
      remove: (id) => {
        calls.push(`remove ${id}`);
        items = items.filter((item) => item.id !== id);
        return Promise.resolve({ ok: true, value: { id } });
      },
      tryExample: (id) => {
        calls.push(`try ${id}`);
        const refusal = refused(m);
        if (refusal !== undefined) return Promise.resolve(refusal);
        const found = items.find((item) => item.id === id);
        return Promise.resolve({ ok: true, value: { title: found?.name ?? '', request: found?.request ?? '' } });
      },
    },
  };
  return m;
}

function refused(m: Memory): Extract<Outcome<never>, { ok: false }> | undefined {
  return m.refuse === '' ? undefined : { ok: false, message: m.refuse };
}

function renderPanel(
  m: Memory,
  onTry: (e: { title: string; request: string }) => void = () => undefined,
  onRememberMethod: (method: string) => void = () => undefined,
): void {
  render(
    <ExamplesPanel
      api={m.api}
      requestId="r1"
      refreshKey={0}
      customMethods={[]}
      onRememberMethod={onRememberMethod}
      onTry={onTry}
    />,
  );
}

describe('the examples panel', () => {
  it('Given a request without examples, when the panel opens, then it says so and offers Add example', async () => {
    renderPanel(memory());
    expect(await screen.findByText('No examples yet.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add example' })).toBeTruthy();
  });

  it('Given examples, when the panel opens, then each is listed with its status and description', async () => {
    renderPanel(
      memory([
        example('e1'),
        example('e2', {
          name: 'Missing',
          description: '',
          response: { ...draft().response, status: 404, statusText: 'Not Found' },
        }),
      ]),
    );
    expect(await screen.findByText('Created')).toBeTruthy();
    expect(screen.getByText('A new order')).toBeTruthy();
    expect(screen.getByText('Missing')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Edit Missing' })).toBeTruthy();
  });

  it('Given Add example, when it is chosen, then the editor opens with the request data and the example is created when saved', async () => {
    const m = memory();
    renderPanel(m);
    fireEvent.click(await screen.findByRole('button', { name: 'Add example' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add example' });
    expect(within(dialog).getByRole<HTMLInputElement>('textbox', { name: 'Example name' }).value).toBe('Example');
    expect(within(dialog).getByRole<HTMLInputElement>('textbox', { name: 'Request URL' }).value).toBe(
      'https://api.test/orders',
    );
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Example name' }), {
      target: { value: 'Created order' },
    });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Example description' }), {
      target: { value: 'About it' },
    });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Status code' }), { target: { value: '201' } });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Status text' }), { target: { value: 'Created' } });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Request URL' }), {
      target: { value: 'https://api.test/new' },
    });
    fireEvent.change(within(dialog).getByRole('combobox', { name: 'Body format' }), { target: { value: 'xml' } });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Response body' }), { target: { value: '<a/>' } });
    const headers = within(screen.getByRole('region', { name: 'Response headers' }));
    fireEvent.change(headers.getByRole('textbox', { name: 'Key 1' }), { target: { value: 'X-Id' } });
    fireEvent.change(headers.getByRole('textbox', { name: 'Value 1' }), { target: { value: '7' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save example' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(m.created).toHaveLength(1);
    expect(m.created[0]).toMatchObject({
      name: 'Created order',
      description: 'About it',
      response: {
        status: 201,
        statusText: 'Created',
        headers: [{ key: 'X-Id', value: '7' }],
        body: '<a/>',
        format: 'xml',
      },
    });
    expect(JSON.parse(String(m.created[0]?.request))).toMatchObject({ request: { url: 'https://api.test/new' } });
    expect(await screen.findByText('Created order')).toBeTruthy();
  });

  it('Given the editor of an example, when a header row is disabled or left empty, then it is not saved; the method can be changed', async () => {
    const m = memory([example('e1')]);
    renderPanel(m);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Created' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit example' });
    const headers = within(screen.getByRole('region', { name: 'Response headers' }));
    fireEvent.click(headers.getByRole('checkbox', { name: 'Enable row 1' }));
    fireEvent.click(within(dialog).getByRole('button', { name: /HTTP method/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'POST' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save example' }));
    await waitFor(() => {
      expect(m.updated).toHaveLength(1);
    });
    expect(m.updated[0]?.response.headers).toEqual([]);
    expect(JSON.parse(String(m.updated[0]?.request))).toMatchObject({ request: { method: 'POST' } });
  });

  it('Given the method menu of the example request, when a new method is typed, then the profile is asked to remember it', async () => {
    const remembered: string[] = [];
    renderPanel(memory([example('e1')]), undefined, (method) => remembered.push(method));
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Created' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit example' });
    fireEvent.click(within(dialog).getByRole('button', { name: /HTTP method/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Type a new method' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'New method' }), { target: { value: 'PURGE' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(remembered).toEqual(['PURGE']);
  });

  it('Given a draft the service refuses, when it is saved, then the message is shown in the editor and the editor stays open', async () => {
    const m = memory([example('e1')]);
    renderPanel(m);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Created' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit example' });
    m.refuse = 'The status code must be a whole number from 100 to 599.';
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Status code' }), { target: { value: '99' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save example' }));
    expect((await within(dialog).findByRole('alert')).textContent).toContain('whole number from 100 to 599');
    expect(screen.getByRole('dialog', { name: 'Edit example' })).toBeTruthy();
    m.refuse = '';
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save example' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  it('Given an editor that was cancelled or closed with Escape, when it closes, then nothing is saved', async () => {
    const m = memory([example('e1')]);
    renderPanel(m);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Created' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Edit Created' }));
    fireEvent.keyDown(await screen.findByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(m.calls).toEqual([]);
  });

  it('Given an example whose request text is not a saved request, when the editor opens, then it starts from a new request', async () => {
    renderPanel(memory([example('e1', { request: 'not a request' })]));
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Created' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit example' });
    expect(within(dialog).getByRole<HTMLInputElement>('textbox', { name: 'Request URL' }).value).toBe('');
  });

  it('Given an example, when it is renamed, then the new name is saved; Cancel rename and a refusal are handled', async () => {
    const m = memory([example('e1')]);
    renderPanel(m);
    fireEvent.click(await screen.findByRole('button', { name: 'Rename Created' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel rename' }));
    expect(screen.getByRole('button', { name: 'Rename Created' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Rename Created' }));
    m.refuse = 'A name is required.';
    fireEvent.change(screen.getByRole('textbox', { name: 'New example name' }), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save name' }));
    expect((await screen.findByRole('alert')).textContent).toBe('A name is required.');
    m.refuse = '';
    fireEvent.change(screen.getByRole('textbox', { name: 'New example name' }), { target: { value: 'Renamed' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save name' }));
    expect(await screen.findByText('Renamed')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('Given an example, when it is duplicated and then deleted, then the list follows', async () => {
    const m = memory([example('e1')]);
    renderPanel(m);
    fireEvent.click(await screen.findByRole('button', { name: 'Duplicate Created' }));
    expect(await screen.findByText('Created copy')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Created copy' }));
    await waitFor(() => {
      expect(screen.queryByText('Created copy')).toBeNull();
    });
    expect(m.calls).toEqual(['duplicate e1', 'remove e1-copy']);
  });

  it('Given an example, when Try is chosen, then its request is handed over to be opened and sent; a refusal is shown', async () => {
    const tried: { title: string; request: string }[] = [];
    const m = memory([example('e1')]);
    renderPanel(m, (e) => tried.push(e));
    fireEvent.click(await screen.findByRole('button', { name: 'Try Created' }));
    await waitFor(() => {
      expect(tried).toEqual([{ title: 'Created', request: REQUEST }]);
    });
    m.refuse = 'The example does not exist.';
    fireEvent.click(screen.getByRole('button', { name: 'Try Created' }));
    expect((await screen.findByRole('alert')).textContent).toBe('The example does not exist.');
  });

  it('Given Add example that the service refuses, when it is chosen, then the message is shown instead of an editor', async () => {
    const m = memory();
    renderPanel(m);
    m.refuse = 'The request does not exist.';
    fireEvent.click(await screen.findByRole('button', { name: 'Add example' }));
    expect((await screen.findByRole('alert')).textContent).toBe('The request does not exist.');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('the examples API', () => {
  const answer =
    (value: unknown): Invoke =>
    () =>
      Promise.resolve({ ok: true, value: { ok: true, value } });
  const refusal: Invoke = () =>
    Promise.resolve({ ok: true, value: { ok: false, code: 'NOT_FOUND', message: 'Gone.' } });

  it('Given the channels, when the functions are called, then each sends its channel and unwraps the answer', async () => {
    const sent: { channel: string; request: unknown }[] = [];
    const invoke: Invoke = (channel, request) => {
      sent.push({ channel, request });
      const value: Record<string, unknown> = {
        'examples.list': { examples: [example('e1')] },
        'examples.blank': draft(),
        'examples.create': example('e1'),
        'examples.fromResponse': example('e1'),
        'examples.update': example('e1'),
        'examples.change': { id: 'e1' },
        'examples.try': { title: 'T', request: 'R' },
      };
      return Promise.resolve({ ok: true, value: { ok: true, value: value[channel] } });
    };
    const api = createExamplesApi(invoke);
    expect(await api.list('r1')).toEqual({ ok: true, value: [example('e1')] });
    await api.blank('r1');
    await api.create('r1', draft());
    await api.fromResponse({
      requestId: 'r1',
      request: REQUEST,
      response: { status: 200, statusText: 'OK', headers: [], body: '' },
    });
    await api.update('e1', draft());
    await api.rename('e1', 'N');
    await api.duplicate('e1');
    await api.remove('e1');
    expect(await api.tryExample('e1')).toEqual({ ok: true, value: { title: 'T', request: 'R' } });
    expect(sent.map((call) => call.channel)).toEqual([
      'examples.list',
      'examples.blank',
      'examples.create',
      'examples.fromResponse',
      'examples.update',
      'examples.change',
      'examples.change',
      'examples.change',
      'examples.try',
    ]);
    expect(sent.filter((call) => call.channel === 'examples.change').map((call) => call.request)).toEqual([
      { action: 'rename', id: 'e1', name: 'N' },
      { action: 'duplicate', id: 'e1' },
      { action: 'remove', id: 'e1' },
    ]);
  });

  it('Given an application that does not answer or answers something unexpected, when a function is called, then it does not reject', async () => {
    const silent: Invoke = () => Promise.reject(new Error('gone'));
    const odd: Invoke = () => Promise.resolve({ ok: true, value: undefined });
    for (const invoke of [silent, odd]) {
      expect(await createExamplesApi(invoke).list('r1')).toEqual({
        ok: false,
        message: 'The application did not answer. Try again.',
      });
      expect(await createExamplesApi(invoke).tryExample('e1')).toMatchObject({ ok: false });
    }
  });

  it('Given a refusal, when a function is called, then the message comes back as a failed outcome', async () => {
    expect(await createExamplesApi(refusal).list('r1')).toEqual({ ok: false, message: 'Gone.' });
    expect(await createExamplesApi(answer(draft())).blank('r1')).toMatchObject({ ok: true });
  });
});
