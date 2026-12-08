// @vitest-environment jsdom
import { newHttpRequest, serializeRequest, withUrl } from '@api-client/requests';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { ExecutionResultMessage, SendInputMessage } from '../../shared/execution-channels.js';
import type { NodeView, Outcome } from '../features/collections/api.js';
import type { ExampleView, ExamplesApi } from '../features/examples/api.js';
import type { ExecutionApi } from '../features/request/execution-api.js';
import type { SavedApi } from '../features/request/saved-api.js';
import { MainWindow } from './main-window.js';
import type { SaveSupport } from './use-saved-requests.js';
import { fieldValue } from '../test-support/fields.js';

afterEach(cleanup);

const CONTENT = serializeRequest(withUrl(newHttpRequest(), 'https://api.test/orders'));

const NODE: NodeView = {
  id: 'r1',
  workspaceId: 'w',
  parentId: 'c1',
  kind: 'request',
  name: 'List orders',
  position: 0,
  description: '',
  tags: [],
  status: 'draft',
  method: 'GET',
  protocol: 'http',
  createdAt: '2026-11-28T10:00:00.000Z',
  modifiedAt: '2026-11-28T10:00:00.000Z',
};

const response: NonNullable<ExecutionResultMessage['response']> = {
  statusCode: 200,
  statusMessage: 'OK',
  httpVersion: '1.1',
  headers: [{ name: 'Content-Type', value: 'application/json' }],
  sizeBytes: 8,
  totalMs: 5,
  bodyFile: '/tmp/x',
  timings: {},
};

interface Execution {
  readonly api: ExecutionApi;
  readonly sent: SendInputMessage[];
}

/** An execution API whose requests are answered at once with a JSON body. */
function execution(): Execution {
  const sent: SendInputMessage[] = [];
  return {
    sent,
    api: {
      send: (input) => {
        sent.push(input);
        return Promise.resolve({ requestId: input.requestId, outcome: 'completed', response });
      },
      cancel: () => Promise.resolve(true),
      saveBody: () => Promise.resolve(true),
      chooseFiles: () => Promise.resolve([]),
      embedFiles: () => Promise.resolve([]),
      readBody: () => Promise.resolve({ status: 'ok', bytes: new TextEncoder().encode('{"id":1}') }),
      onProgress: () => () => undefined,
    },
  };
}

interface Examples {
  readonly api: ExamplesApi;
  readonly saved: { requestId: string; request: string; response: unknown }[];
  refuse: string;
  /** The request text that Try answers with. */
  tryRequest: string;
}

const example = (id: string): ExampleView => ({
  id,
  requestId: 'r1',
  name: 'Created',
  description: '',
  request: CONTENT,
  response: { status: 201, statusText: 'Created', headers: [], body: '{}', format: 'json' },
  createdAt: '2026-11-29T10:00:00.000Z',
  modifiedAt: '2026-11-29T10:00:00.000Z',
});

function examples(): Examples {
  const saved: Examples['saved'] = [];
  const e: Examples = {
    saved,
    refuse: '',
    tryRequest: CONTENT,
    api: {
      list: () => Promise.resolve({ ok: true, value: [example('e1')] }),
      blank: () => Promise.resolve({ ok: false, message: 'unused' }),
      create: () => Promise.resolve({ ok: false, message: 'unused' }),
      fromResponse: (input) => {
        saved.push(input);
        return Promise.resolve(
          e.refuse === ''
            ? { ok: true, value: { ...example('e2'), name: 'Example 200' } }
            : { ok: false, message: e.refuse },
        );
      },
      update: () => Promise.resolve({ ok: false, message: 'unused' }),
      rename: () => Promise.resolve({ ok: false, message: 'unused' }),
      duplicate: () => Promise.resolve({ ok: false, message: 'unused' }),
      remove: () => Promise.resolve({ ok: false, message: 'unused' }),
      tryExample: () => Promise.resolve({ ok: true, value: { title: 'Created', request: e.tryRequest } }),
    },
  };
  return e;
}

/** Saving support whose single saved request has content, so that its tab is bound to the element `r1`. */
function saving(readable: boolean): SaveSupport {
  const api: SavedApi = {
    read: (): Promise<Outcome<{ node: NodeView; content: string }>> =>
      Promise.resolve(
        readable ? { ok: true, value: { node: NODE, content: CONTENT } } : { ok: false, message: 'missing' },
      ),
    save: () => Promise.resolve({ ok: false, message: 'unused' }),
    update: () => Promise.resolve({ ok: false, message: 'unused' }),
  };
  return {
    api,
    nodes: [NODE],
    onSaved: () => Promise.resolve(),
    createContainer: () => Promise.resolve(undefined),
    onDescription: () => Promise.resolve(),
  };
}

const open = (): void => {
  fireEvent.click(screen.getByRole('button', { name: 'open r1' }));
};

const saveAsExample = async (): Promise<void> => {
  fireEvent.click(await screen.findByRole('button', { name: 'Save response' }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Save as example' }));
};

function renderWindow(e: Execution, ex: Examples | undefined, withSaving = true, readable = true): void {
  render(
    <MainWindow
      banner={null}
      execution={e.api}
      examples={ex?.api}
      saving={withSaving ? saving(readable) : undefined}
      collections={(openRequest) => (
        <button
          type="button"
          onClick={() => {
            openRequest({ elementId: 'r1', title: 'List orders', method: 'GET' });
          }}
        >
          open r1
        </button>
      )}
    />,
  );
}

describe('examples in the main window', () => {
  it('Given a saved request with a response, when Save as example is chosen, then the request and the response are saved under the request', async () => {
    const e = execution();
    const ex = examples();
    renderWindow(e, ex);
    open();
    await waitFor(() => {
      expect(fieldValue(screen.getByRole('textbox', { name: 'Request URL' }))).toBe('https://api.test/orders');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await saveAsExample();
    await waitFor(() => {
      expect(ex.saved).toHaveLength(1);
    });
    expect(ex.saved[0]).toMatchObject({
      requestId: 'r1',
      response: {
        status: 200,
        statusText: 'OK',
        headers: [{ key: 'Content-Type', value: 'application/json' }],
        body: '{"id":1}',
      },
    });
    expect(JSON.parse(String(ex.saved[0]?.request))).toMatchObject({ request: { url: 'https://api.test/orders' } });
    expect((await screen.findByText('Saved as example "Example 200".')).getAttribute('role')).toBe('status');
  });

  it('Given a response that cannot be saved as an example, when Save as example is chosen, then the refusal is shown', async () => {
    const ex = examples();
    ex.refuse = 'The status code must be a whole number from 100 to 599.';
    renderWindow(execution(), ex);
    open();
    await screen.findByRole('region', { name: 'Examples' });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await saveAsExample();
    expect((await screen.findByText(/whole number from 100 to 599/)).getAttribute('role')).toBe('status');
  });

  it('Given a request that is not saved, when Save as example is chosen, then the user is asked to save the request first', async () => {
    const ex = examples();
    renderWindow(execution(), ex);
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await saveAsExample();
    expect(
      (await screen.findByText('Save the request first, then save the response as an example.')).getAttribute('role'),
    ).toBe('status');
    expect(ex.saved).toEqual([]);
    expect(screen.queryByRole('region', { name: 'Examples' })).toBeNull();
  });

  it('Given a window without examples, when a response is shown, then Save as example is listed as unavailable and there is no panel', async () => {
    renderWindow(execution(), undefined);
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Save response' }));
    expect(screen.getByRole('menuitem', { name: 'Save as example' }).hasAttribute('disabled')).toBe(true);
    expect(screen.queryByRole('region', { name: 'Examples' })).toBeNull();
  });

  it('Given a saved request with an example, when Try is chosen, then its request opens in a new tab named after it and is sent', async () => {
    const e = execution();
    renderWindow(e, examples());
    open();
    const panel = await screen.findByRole('region', { name: 'Examples' });
    fireEvent.click(await within(panel).findByRole('button', { name: 'Try Created' }));
    await waitFor(() => {
      expect(e.sent).toHaveLength(1);
    });
    expect(e.sent[0]).toMatchObject({ url: 'https://api.test/orders' });
    expect(screen.getAllByRole('tab', { name: /Created/ })).not.toHaveLength(0);
    await act(async () => {
      await Promise.resolve();
    });
  });

  it('Given a saved request that could not be read, when Save as example is chosen, then the request of its tab is the one saved', async () => {
    const ex = examples();
    renderWindow(execution(), ex, true, false);
    open();
    await screen.findByRole('region', { name: 'Examples' });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await saveAsExample();
    await waitFor(() => {
      expect(ex.saved).toHaveLength(1);
    });
    expect(JSON.parse(String(ex.saved[0]?.request))).toMatchObject({ request: { method: 'GET', name: 'List orders' } });
  });

  it('Given an example whose request text cannot be read, when Try is chosen, then a new request named after the example is sent', async () => {
    const e = execution();
    const ex = examples();
    ex.tryRequest = 'not a request';
    renderWindow(e, ex);
    open();
    const panel = await screen.findByRole('region', { name: 'Examples' });
    fireEvent.click(await within(panel).findByRole('button', { name: 'Try Created' }));
    await waitFor(() => {
      expect(e.sent).toHaveLength(1);
    });
    expect(e.sent[0]).toMatchObject({ method: 'GET', url: '' });
  });
});
