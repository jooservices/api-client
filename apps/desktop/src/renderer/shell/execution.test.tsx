// @vitest-environment jsdom
import type { Invoke } from '@api-client/ipc';
import { newHttpRequest } from '@api-client/requests';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ExecutionResultMessage, SendInputMessage } from '../../shared/execution-channels.js';
import { createExecutionApi, type ExecutionApi, type ProgressEvent } from '../features/request/execution-api.js';
import { describeRun } from '../features/request/run-status.js';
import type { ConsoleApi } from '../features/console/api.js';
import { MainWindow } from './main-window.js';
import { unavailableExecution, useExecutions } from './use-executions.js';
import { setField, fieldValue } from '../test-support/fields.js';

afterEach(cleanup);

const response = {
  statusCode: 200,
  statusMessage: 'OK',
  httpVersion: '1.1',
  headers: [],
  sizeBytes: 2048,
  totalMs: 12,
  bodyFile: '/tmp/x',
  timings: {},
};
const done: ExecutionResultMessage = { requestId: 'x', outcome: 'completed', response };

interface Fake {
  readonly api: ExecutionApi;
  readonly sent: SendInputMessage[];
  readonly chosen: boolean[];
  readonly cancelled: string[];
  readonly saved: string[];
  finish(index: number, result: ExecutionResultMessage): void;
  progress(index: number, event: ProgressEvent): void;
}

/** An API whose requests stay in flight until the test finishes them. */
function fake(body?: string): Fake {
  const sent: Fake['sent'] = [];
  const cancelled: string[] = [];
  const chosen: boolean[] = [];
  const saved: string[] = [];
  const resolvers: ((result: ExecutionResultMessage) => void)[] = [];
  let listener: (requestId: string, event: ProgressEvent) => void = () => undefined;
  return {
    sent,
    cancelled,
    chosen,
    saved,
    api: {
      send: (input) => {
        sent.push(input);
        return new Promise((resolve) => resolvers.push(resolve));
      },
      cancel: (requestId) => {
        cancelled.push(requestId);
        return Promise.resolve(true);
      },
      saveBody: (requestId) => {
        saved.push(requestId);
        return Promise.resolve(true);
      },
      chooseFiles: (multiple) => {
        chosen.push(multiple);
        return Promise.resolve(['/files/upload.bin']);
      },
      embedFiles: () => Promise.resolve(['embedded:e1/upload.bin']),
      readBody: () =>
        Promise.resolve(
          body === undefined ? { status: 'missing' } : { status: 'ok', bytes: new TextEncoder().encode(body) },
        ),
      onProgress: (next) => {
        listener = next;
        return () => undefined;
      },
    },
    finish: (index, result) => {
      act(() => {
        resolvers[index]?.({ ...result, requestId: sent[index]?.requestId ?? '' });
      });
    },
    progress: (index, event) => {
      act(() => {
        listener(sent[index]?.requestId ?? '', event);
      });
    },
  };
}

const url = (value: string): void => {
  setField(screen.getByRole('textbox', { name: 'Request URL' }), value);
};

describe('Send, Cancel and Send and Download', () => {
  it('Given a request, when Send is clicked, then it is sent, the button becomes Cancel and the result is shown when it arrives', async () => {
    const f = fake();
    render(<MainWindow banner={null} execution={f.api} />);
    url('http://h.test/users/:id');
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    const generated: unknown = expect.arrayContaining([
      { name: 'Host', value: 'h.test' },
      { name: 'User-Agent', value: 'APIClient/1' },
    ]);
    expect(f.sent).toEqual([
      expect.objectContaining({
        method: 'GET',
        url: 'http://h.test/users/:id',
        headers: generated,
      }),
    ]);
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('Sending…');
    f.finish(0, done);
    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe('200 OK · 12 ms · 2.0 KB');
    });
    expect(screen.getByRole('button', { name: 'Send' })).toBeTruthy();
  });

  it('Given a request in flight, when the headers arrive, then the status shows what is being received', () => {
    const f = fake();
    render(<MainWindow banner={null} execution={f.api} />);
    url('http://h.test/');
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    f.progress(0, { type: 'started' });
    f.progress(0, { type: 'headers', statusCode: 200, statusMessage: 'OK' });
    expect(screen.getByRole('status').textContent).toBe('Receiving 200 OK…');
    f.progress(99, { type: 'headers', statusCode: 500, statusMessage: 'No' });
    expect(screen.getByRole('status').textContent).toBe('Receiving 200 OK…');
  });

  it('Given a request in flight, when Cancel is clicked, then the call is cancelled and the result says Request cancelled', async () => {
    const f = fake();
    render(<MainWindow banner={null} execution={f.api} />);
    url('http://h.test/slow');
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(f.cancelled).toEqual([f.sent[0]?.requestId]);
    f.finish(0, { requestId: 'x', outcome: 'cancelled' });
    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe('Request cancelled');
    });
  });

  it('Given Send and Download, when the response arrives, then the body is saved; a failed request is not saved', async () => {
    const f = fake();
    render(<MainWindow banner={null} execution={f.api} />);
    url('http://h.test/file');
    fireEvent.click(screen.getByRole('button', { name: 'Send options' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Send and Download' }));
    f.finish(0, done);
    await waitFor(() => {
      expect(f.saved).toEqual([f.sent[0]?.requestId]);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send options' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Send and Download' }));
    f.finish(1, { requestId: 'x', outcome: 'failed', error: { kind: 'refused', message: 'no' } });
    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe('The connection was refused: no');
    });
    expect(f.saved).toHaveLength(1);
  });

  it('Given Ctrl plus Enter, when pressed, then the active request is sent, unless it is already in flight', () => {
    const f = fake();
    render(<MainWindow banner={null} execution={f.api} />);
    url('http://h.test/');
    fireEvent.keyDown(window, { key: 'Enter', ctrlKey: true });
    fireEvent.keyDown(window, { key: 'Enter', ctrlKey: true });
    expect(f.sent).toHaveLength(1);
  });

  it('Given two tabs, when both are sent, then both are in flight at the same time and finish independently', async () => {
    const f = fake();
    render(<MainWindow banner={null} execution={f.api} />);
    url('http://h.test/one');
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    fireEvent.keyDown(window, { key: 't', ctrlKey: true });
    url('http://h.test/two');
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(f.sent.map((s) => s.url)).toEqual(['http://h.test/one', 'http://h.test/two']);
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy();
    f.finish(1, done);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Send' })).toBeTruthy();
    });
    const tabs = screen.getAllByRole('tab', { name: /Untitled Request/ });
    fireEvent.click(tabs[0] ?? document.body);
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy();
  });

  it('Given no execution api, when Send is clicked, then the window says that sending is not available', async () => {
    render(<MainWindow banner={null} />);
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe(
        'The request is not valid: Sending is not available in this window.',
      );
    });
  });

  it('Given a request without any edit, when Ctrl+Enter is pressed, then the new request is sent as it is', () => {
    const f = fake();
    render(<MainWindow banner={null} execution={f.api} />);
    fireEvent.keyDown(window, { key: 'Enter', ctrlKey: true });
    expect(f.sent).toEqual([expect.objectContaining({ method: 'GET', url: '' })]);
  });

  it('Given the unavailable api, when its other calls are made, then nothing is cancelled or saved and listening is a no-op', async () => {
    expect(await unavailableExecution.cancel('r')).toBe(false);
    expect(await unavailableExecution.saveBody('r')).toBe(false);
    expect(await unavailableExecution.chooseFiles(true)).toEqual([]);
    expect(await unavailableExecution.embedFiles(true)).toEqual([]);
    expect(await unavailableExecution.readBody('r', 1)).toEqual({ status: 'missing' });
    const stop = unavailableExecution.onProgress(() => undefined);
    expect(typeof stop).toBe('function');
    stop();
  });

  it('Given a window without any tab, when Ctrl+Enter is pressed, then nothing is sent', () => {
    const f = fake();
    render(<MainWindow banner={null} execution={f.api} />);
    fireEvent.keyDown(window, { key: 'w', ctrlKey: true, altKey: true });
    fireEvent.keyDown(window, { key: 'Enter', ctrlKey: true });
    expect(f.sent).toEqual([]);
  });
});

describe('run status text', () => {
  it('Given each kind of result, when described, then the line is the status, "Request cancelled" or the typed error', () => {
    expect(describeRun({ status: 'idle' })).toBe('');
    expect(describeRun({ status: 'sending', requestId: 'r' })).toBe('Sending…');
    expect(describeRun({ status: 'finished', outcome: { requestId: 'r', outcome: 'cancelled' } })).toBe(
      'Request cancelled',
    );
    expect(
      describeRun({
        status: 'finished',
        outcome: { requestId: 'r', outcome: 'completed', response: { ...response, sizeBytes: 11 } },
      }),
    ).toContain('11 B');
    for (const [kind, text] of [
      ['dns', 'The host name could not be found'],
      ['timeout', 'The request timed out'],
      ['tls', 'The secure connection failed'],
      ['proxy', 'The proxy could not be used'],
      ['network', 'The network request failed'],
      ['invalid', 'The request is not valid'],
    ] as const) {
      const outcome: ExecutionResultMessage = { requestId: 'r', outcome: 'failed', error: { kind, message: 'm' } };
      expect(describeRun({ status: 'finished', outcome })).toBe(`${text}: m`);
    }
    expect(describeRun({ status: 'finished', outcome: { requestId: 'r', outcome: 'failed' } })).toBe(
      'The network request failed: ',
    );
  });
});

describe('sending a body', () => {
  const openBody = (): void => {
    fireEvent.click(screen.getByRole('tab', { name: /^Body/ }));
  };

  it('Given a raw JSON body, when Send is clicked, then the body travels with the flags for the headers the main process makes and without the generated body headers', () => {
    const f = fake();
    render(<MainWindow banner={null} execution={f.api} />);
    url('http://h.test/items');
    openBody();
    fireEvent.click(screen.getByRole('radio', { name: 'raw' }));
    fireEvent.change(screen.getByLabelText('Raw language'), { target: { value: 'json' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    const message = f.sent[0];
    expect(message?.body).toMatchObject({ mode: 'raw', language: 'json' });
    expect(message?.generated).toEqual({ contentType: true, contentLength: true });
    expect(message?.headers.map((header) => header.name)).not.toContain('Content-Type');
    expect(message?.headers.map((header) => header.name)).not.toContain('Content-Length');
  });

  it('Given a Content-Type written by the user, when Send is clicked, then the body does not add its own and the user header is sent', () => {
    const f = fake();
    render(<MainWindow banner={null} execution={f.api} />);
    url('http://h.test/items');
    fireEvent.click(screen.getByRole('tab', { name: /^Headers/ }));
    setField(screen.getByLabelText('Key 1'), 'Content-Type');
    setField(screen.getByLabelText('Value 1'), 'application/vnd.api+json');
    openBody();
    fireEvent.click(screen.getByRole('radio', { name: 'raw' }));
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(f.sent[0]?.generated).toEqual({ contentType: false, contentLength: true });
    expect(f.sent[0]?.headers).toContainEqual({ name: 'Content-Type', value: 'application/vnd.api+json' });
  });

  it('Given settings changed in the Settings tab, when Send is clicked, then the redirect, cookie and TLS options and the timeout travel with the request', () => {
    const f = fake();
    render(<MainWindow banner={null} execution={f.api} />);
    url('http://h.test/items');
    fireEvent.click(screen.getByRole('tab', { name: 'Settings' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Maximum number of redirects' }), { target: { value: '3' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Request timeout in ms' }), { target: { value: '2500' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Disable cookie jar' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'TLSv1.3' }));
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(f.sent[0]).toMatchObject({
      timeoutMs: 2500,
      http: { maxRedirects: 3, useCookieJar: false, followRedirects: true, disabledTlsProtocols: ['TLSv1.3'] },
    });
  });

  it('Given no timeout in the settings, when Send is clicked, then the message has no timeout and the default options', () => {
    const f = fake();
    render(<MainWindow banner={null} execution={f.api} />);
    url('http://h.test/items');
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(f.sent[0]).not.toHaveProperty('timeoutMs');
    expect(f.sent[0]?.http).toMatchObject({
      httpVersion: 'auto',
      maxRedirects: 10,
      useCookieJar: true,
      strictParser: true,
    });
  });

  it('Given a request without a body, when Send is clicked, then no header comes from a body', () => {
    const f = fake();
    render(<MainWindow banner={null} execution={f.api} />);
    url('http://h.test/items');
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(f.sent[0]?.body).toMatchObject({ mode: 'none' });
    expect(f.sent[0]?.generated).toEqual({ contentType: false, contentLength: false });
  });

  it('Given a binary body, when the file is chosen in the Body tab, then the dialog is asked for one file', async () => {
    const f = fake();
    render(<MainWindow banner={null} execution={f.api} />);
    openBody();
    fireEvent.click(screen.getByRole('radio', { name: 'binary' }));
    fireEvent.click(screen.getByRole('button', { name: 'Select file' }));
    await screen.findByText('upload.bin');
    expect(f.chosen).toEqual([false]);
  });

  it('Given a binary body, when Embed file is chosen in the Body tab, then the embedded copy becomes the body file', async () => {
    const f = fake();
    render(<MainWindow banner={null} execution={f.api} />);
    openBody();
    fireEvent.click(screen.getByRole('radio', { name: 'binary' }));
    fireEvent.click(screen.getByRole('button', { name: 'Embed file' }));
    expect(await screen.findByTitle('embedded:e1/upload.bin')).toBeTruthy();
  });
});

describe('response in the window', () => {
  it('Given a certificate error, when Disable SSL verification is chosen, then the request is changed, shows it and is sent again without verification', async () => {
    const f = fake();
    render(<MainWindow banner={null} execution={f.api} />);
    url('https://self-signed.test/');
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(f.sent[0]).toMatchObject({ verifyTls: true });
    f.finish(0, {
      requestId: 'x',
      outcome: 'failed',
      error: { kind: 'tls', message: 'x', code: 'DEPTH_ZERO_SELF_SIGNED_CERT' },
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Disable SSL verification for this request' }));
    expect(f.sent).toHaveLength(2);
    expect(f.sent[1]).toMatchObject({ verifyTls: false });
    expect(screen.getByText('SSL certificate verification is off for this request.')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Settings' }));
    expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'Verify the SSL certificate' }).checked).toBe(false);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Verify the SSL certificate' }));
    expect(screen.queryByText('SSL certificate verification is off for this request.')).toBeNull();
  });

  it('Given a certificate error and a console, when the Console button of the error is chosen, then the console opens', async () => {
    const f = fake();
    const requestConsole: ConsoleApi = {
      list: () => Promise.resolve({ views: [], dropped: 0 }),
      raw: () => Promise.resolve(undefined),
      clear: () => Promise.resolve(),
    };
    render(<MainWindow banner={null} execution={f.api} requestConsole={requestConsole} />);
    url('https://self-signed.test/');
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    f.finish(0, {
      requestId: 'x',
      outcome: 'failed',
      error: { kind: 'tls', message: 'x', code: 'DEPTH_ZERO_SELF_SIGNED_CERT' },
    });
    expect(screen.queryByRole('region', { name: 'Console' })).toBeNull();
    fireEvent.click(within(await screen.findByRole('alert')).getByRole('button', { name: 'Console' }));
    expect(await screen.findByRole('region', { name: 'Console' })).toBeTruthy();
  });

  it('Given a link in a response body, when it is clicked, then it opens as a new GET request in a new tab', async () => {
    const f = fake('see https://example.com/next now');
    render(<MainWindow banner={null} execution={f.api} />);
    url('http://h.test/');
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    f.finish(0, done);
    await waitFor(
      () => {
        expect(document.querySelector('.cm-link')).not.toBeNull();
      },
      { timeout: 5000 },
    );
    // The editor attaches its click handler a moment after the link shows, so the click is repeated until it works.
    await waitFor(
      () => {
        const link = document.querySelector('.cm-link');
        if (link !== null) fireEvent.click(link);
        expect(fieldValue(screen.getByRole('textbox', { name: 'Request URL' }))).toBe('https://example.com/next');
      },
      { timeout: 5000 },
    );
    expect(screen.getAllByRole('tab').length).toBeGreaterThan(1);
  });
});

describe('execution api', () => {
  it('Given the bridge, when calling send, cancel and saveBody, then they go over the channels and answers are unwrapped', async () => {
    const calls: string[] = [];
    const invoke: Invoke = (channel) => {
      calls.push(channel);
      if (channel === 'execution.send') {
        return Promise.resolve({ ok: true, value: { requestId: 'r', outcome: 'cancelled' } });
      }
      if (channel === 'files.choose') return Promise.resolve({ ok: true, value: { paths: ['/a.txt'] } });
      return Promise.resolve({
        ok: true,
        value: channel === 'execution.cancel' ? { cancelled: true } : { saved: false },
      });
    };
    const api = createExecutionApi({ invoke });
    expect(await api.send({ requestId: 'r', method: 'GET', url: 'http://x', headers: [] })).toEqual({
      requestId: 'r',
      outcome: 'cancelled',
    });
    expect(await api.cancel('r')).toBe(true);
    expect(await api.saveBody('r')).toBe(false);
    expect(await api.chooseFiles(true)).toEqual(['/a.txt']);
    expect(await api.embedFiles(false)).toEqual(['/a.txt']);
    expect(calls).toEqual(['execution.send', 'execution.cancel', 'execution.saveBody', 'files.choose', 'files.choose']);
  });

  it('Given the bridge, when the protection is asked and a skip is remembered, then both channels are called with the question', async () => {
    const calls: [string, unknown][] = [];
    const invoke: Invoke = (channel, request) => {
      calls.push([channel, request]);
      return Promise.resolve({
        ok: true,
        value: channel === 'execution.protectionCheck' ? { ask: true, environmentName: 'Production' } : {},
      });
    };
    const api = createExecutionApi({ invoke });
    expect(await api.checkProtection?.({ method: 'POST', protectionKey: 'k' })).toEqual({
      ask: true,
      environmentName: 'Production',
    });
    await api.skipProtectionToday?.('k');
    expect(calls).toEqual([
      ['execution.protectionCheck', { method: 'POST', protectionKey: 'k' }],
      ['execution.protectionSkip', { protectionKey: 'k' }],
    ]);
  });

  it('Given the bridge, when a body is read, then the bytes or the size come back as the channel says', async () => {
    const replies = [
      { status: 'ok', bytes: new Uint8Array([104, 105]) },
      { status: 'tooLarge', sizeBytes: 9 },
    ];
    const invoke: Invoke = () => Promise.resolve({ ok: true, value: replies.shift() });
    const api = createExecutionApi({ invoke });
    expect(await api.readBody('r', 100)).toEqual({ status: 'ok', bytes: new Uint8Array([104, 105]) });
    expect(await api.readBody('r', 1)).toEqual({ status: 'tooLarge', sizeBytes: 9 });
  });

  it('Given a bridge with and without events, when listening, then messages are unpacked and without events nothing is listened to', () => {
    const invoke: Invoke = () => Promise.resolve({ ok: false, code: 'FORBIDDEN' });
    let push: (message: unknown) => void = () => undefined;
    const stop = vi.fn();
    const withEvents = createExecutionApi({
      invoke,
      onExecutionEvent: (next) => {
        push = next;
        return stop;
      },
    });
    const seen: [string, string][] = [];
    const off = withEvents.onProgress((requestId, event) => seen.push([requestId, event.type]));
    push({ requestId: 'r', event: { type: 'started' } });
    off();
    expect(seen).toEqual([['r', 'started']]);
    expect(stop).toHaveBeenCalled();
    const silent = createExecutionApi({ invoke }).onProgress(() => undefined);
    expect(typeof silent).toBe('function');
    silent();
  });
});

describe('Clear response and the last response of a tab', () => {
  it('Given a finished response, when Clear response is clicked, then the pane is empty again and the request stays', async () => {
    const f = fake();
    render(<MainWindow banner={null} execution={f.api} />);
    url('http://h.test/x');
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    f.finish(0, done);
    await screen.findByRole('button', { name: 'Clear response' });
    fireEvent.click(screen.getByRole('button', { name: 'Clear response' }));
    expect(screen.getByText('Enter the URL and click Send to get a response')).toBeTruthy();
    expect(fieldValue(screen.getByRole('textbox', { name: 'Request URL' }))).toBe('http://h.test/x');
  });

  it('Given the request settings, when "Save the last response with the request" is ticked, then the option is on', () => {
    render(<MainWindow banner={null} execution={fake().api} />);
    const option = screen.getByRole('checkbox', { name: 'Save the last response with the request' });
    expect((option as HTMLInputElement).checked).toBe(false);
    fireEvent.click(option);
    expect((option as HTMLInputElement).checked).toBe(true);
  });

  it('Given clear is called for a tab that is idle, finished or in flight, then only a finished tab is emptied', async () => {
    const f = fake();
    const { result } = renderHook(() => useExecutions(f.api));
    act(() => {
      result.current.clear('none');
    });
    expect(result.current.runOf('none').status).toBe('idle');
    act(() => {
      result.current.send('t', newHttpRequest(), false);
    });
    act(() => {
      result.current.clear('t');
    });
    expect(result.current.runOf('t').status).toBe('sending');
    f.finish(0, done);
    await waitFor(() => {
      expect(result.current.runOf('t').status).toBe('finished');
    });
    act(() => {
      result.current.clear('t');
    });
    expect(result.current.runOf('t').status).toBe('idle');
  });
});

describe('writes in a protected environment', () => {
  interface Questions {
    readonly asked: { method: string; protectionKey: string }[];
    readonly skipped: string[];
    readonly api: ExecutionApi;
    readonly f: Fake;
  }

  /** An api that answers the protection question with `ask`; `withSkip` false leaves out the skip function. */
  function guarded(ask: boolean, withSkip = true): Questions {
    const f = fake();
    const asked: Questions['asked'] = [];
    const skipped: string[] = [];
    const api: ExecutionApi = {
      ...f.api,
      checkProtection: (question) => {
        asked.push({ method: question.method, protectionKey: question.protectionKey });
        return Promise.resolve({ ask, environmentName: 'Production' });
      },
      ...(withSkip
        ? {
            skipProtectionToday: (key: string) => {
              skipped.push(key);
              return Promise.resolve();
            },
          }
        : {}),
    };
    return { asked, skipped, api, f };
  }

  const post = (): ReturnType<typeof newHttpRequest> => ({
    ...newHttpRequest(),
    method: 'POST',
    url: 'http://h.test/o',
  });

  it('Given a write that needs a confirmation, when Send is pressed, then the dialog names method, URL and environment and nothing is sent', async () => {
    const { api, f, asked } = guarded(true);
    const { result } = renderHook(() => useExecutions(api));
    act(() => {
      result.current.send('t1', post(), false);
    });
    await waitFor(() => {
      expect(result.current.protection).toEqual({
        method: 'POST',
        url: 'http://h.test/o',
        environmentName: 'Production',
      });
    });
    expect(asked).toEqual([{ method: 'POST', protectionKey: 't1' }]);
    expect(f.sent).toEqual([]);
  });

  it('Given the dialog, when the person cancels, then nothing is sent, the question goes away and the run stays idle', async () => {
    const { api, f } = guarded(true);
    const { result } = renderHook(() => useExecutions(api));
    act(() => {
      result.current.send('t1', post(), false);
    });
    await waitFor(() => {
      expect(result.current.protection).toBeDefined();
    });
    act(() => {
      result.current.answerProtection(false, true);
    });
    expect(result.current.protection).toBeUndefined();
    expect(f.sent).toEqual([]);
    expect(result.current.runOf('t1').status).toBe('idle');
  });

  it('Given the dialog, when the person confirms, then the request is sent as confirmed and the skip is not remembered', async () => {
    const { api, f, skipped } = guarded(true);
    const { result } = renderHook(() => useExecutions(api));
    act(() => {
      result.current.send('t1', post(), false);
    });
    await waitFor(() => {
      expect(result.current.protection).toBeDefined();
    });
    act(() => {
      result.current.answerProtection(true, false);
    });
    expect(f.sent).toEqual([
      expect.objectContaining({ method: 'POST', protectionConfirmed: true, protectionKey: 't1' }),
    ]);
    expect(skipped).toEqual([]);
  });

  it('Given "do not ask again today", when the person confirms, then it is remembered for the saved request and the request is sent', async () => {
    const { api, f, skipped } = guarded(true);
    const { result } = renderHook(() =>
      useExecutions(
        api,
        'w1',
        () => 'saved-1',
        () => 'env-1',
      ),
    );
    act(() => {
      result.current.send('t1', post(), false);
    });
    await waitFor(() => {
      expect(result.current.protection).toBeDefined();
    });
    act(() => {
      result.current.answerProtection(true, true);
    });
    expect(skipped).toEqual(['saved-1']);
    expect(f.sent).toEqual([expect.objectContaining({ protectionKey: 'saved-1', protectionConfirmed: true })]);
  });

  it('Given an api without the skip function, when the person confirms with "not again today", then the request is still sent', async () => {
    const { api, f } = guarded(true, false);
    const { result } = renderHook(() => useExecutions(api));
    act(() => {
      result.current.send('t1', post(), false);
    });
    await waitFor(() => {
      expect(result.current.protection).toBeDefined();
    });
    act(() => {
      result.current.answerProtection(true, true);
    });
    expect(f.sent).toHaveLength(1);
  });

  it('Given an answer that names no environment, when the dialog is prepared, then the name is empty', async () => {
    const f = fake();
    const api: ExecutionApi = { ...f.api, checkProtection: () => Promise.resolve({ ask: true }) };
    const { result } = renderHook(() => useExecutions(api));
    act(() => {
      result.current.send('t1', post(), false);
    });
    await waitFor(() => {
      expect(result.current.protection).toEqual({ method: 'POST', url: 'http://h.test/o', environmentName: '' });
    });
  });

  it('Given the dialog in the window, when Cancel is clicked, then it closes without sending', async () => {
    const { api, f } = guarded(true);
    render(<MainWindow banner={null} execution={api} />);
    url('http://h.test/o');
    fireEvent.click(screen.getByRole('button', { name: /^HTTP method/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'DELETE' }));
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    const dialog = await screen.findByRole('dialog', { name: 'Send a request that writes data?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog', { name: 'Send a request that writes data?' })).toBeNull();
    expect(f.sent).toEqual([]);
  });

  it('Given an answer with no dialog open, when it comes, then nothing happens', () => {
    const { api, f } = guarded(true);
    const { result } = renderHook(() => useExecutions(api));
    act(() => {
      result.current.answerProtection(true, true);
    });
    expect(f.sent).toEqual([]);
  });

  it('Given a request that needs no question, when it is sent, then it is sent at once without a confirmation flag', async () => {
    const { api, f } = guarded(false);
    const { result } = renderHook(() => useExecutions(api));
    act(() => {
      result.current.send('t1', post(), false);
    });
    await waitFor(() => {
      expect(f.sent).toHaveLength(1);
    });
    expect(f.sent[0]).not.toHaveProperty('protectionConfirmed');
    expect(result.current.protection).toBeUndefined();
  });

  it('Given the window, when a POST is sent in a protected environment, then the dialog shows and Send in it sends; Escape cancels', async () => {
    const { api, f } = guarded(true);
    render(<MainWindow banner={null} execution={api} />);
    fireEvent.click(screen.getByRole('button', { name: /^HTTP method/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'POST' }));
    url('http://h.test/o');
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    const dialog = await screen.findByRole('dialog', { name: 'Send a request that writes data?' });
    expect(dialog.textContent).toContain('Production');
    expect(document.activeElement?.textContent).toBe('Cancel');
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Send a request that writes data?' })).toBeNull();
    expect(f.sent).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    const again = await screen.findByRole('dialog', { name: 'Send a request that writes data?' });
    fireEvent.click(within(again).getByRole('checkbox', { name: 'Do not ask again for this request today' }));
    fireEvent.click(within(again).getByRole('button', { name: 'Send' }));
    expect(f.sent).toHaveLength(1);
  });
});
