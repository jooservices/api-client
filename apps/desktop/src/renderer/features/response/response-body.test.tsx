// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReadBodyReply } from '../../../shared/execution-channels.js';
import type { RunState } from '../request/run-status.js';
import { BodyPanel } from './body-panel.js';
import { createBrowserEngine } from './browser-engine.js';
import {
  createWorkerEngine,
  type Engine,
  handleRequest,
  localEngine,
  type EngineReply,
  type EngineRequest,
  type WorkerLike,
} from './engine.js';
import { ResponseLayout } from './response-pane.js';
import type { ResponseView } from './response-summary.js';
import type { BodyApi } from './use-body.js';
import { filterXml } from './xpath.js';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const must = <T,>(value: T | null | undefined): T => {
  if (value === null || value === undefined) throw new Error('Expected a value.');
  return value;
};

const first = (selector: string): Element => {
  const found = document.querySelector(selector);
  if (found === null) throw new Error(`Nothing matches ${selector}`);
  return found;
};

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);

const response = (contentType: string | undefined, extra: Partial<ResponseView> = {}): ResponseView => ({
  statusCode: 200,
  statusMessage: 'OK',
  httpVersion: '1.1',
  headers: contentType === undefined ? [] : [{ name: 'Content-Type', value: contentType }],
  sizeBytes: 10,
  totalMs: 20,
  bodyFile: '/tmp/b',
  timings: {},
  ...extra,
});

interface FakeApi extends BodyApi {
  readonly reads: [string, number][];
  readonly saved: string[];
}

function api(reply: (maxBytes: number) => ReadBodyReply): FakeApi {
  const reads: [string, number][] = [];
  const saved: string[] = [];
  return {
    reads,
    saved,
    readBody: (requestId, maxBytes) => {
      reads.push([requestId, maxBytes]);
      return Promise.resolve(reply(maxBytes));
    },
    saveBody: (requestId) => {
      saved.push(requestId);
      return Promise.resolve(true);
    },
  };
}

const panel = (fake: BodyApi, contentType: string | undefined, onOpenLink = vi.fn()): void => {
  render(
    <BodyPanel
      api={fake}
      requestId="r1"
      response={response(contentType)}
      engine={localEngine}
      onOpenLink={onOpenLink}
    />,
  );
};

const JSON_BODY = '{"args":{"foo":"bar"},"link":"https://example.com/x"}';

describe('BodyPanel', () => {
  it('Given a JSON body, when it loads, then Pretty shows it indented with its format in the toolbar', async () => {
    panel(
      api(() => ({ status: 'ok', bytes: bytes(JSON_BODY) })),
      'application/json',
    );
    expect(screen.getByText('Loading the body…')).toBeTruthy();
    await waitFor(() => {
      expect(document.querySelector('.cm-content')?.textContent).toContain('"foo": "bar"');
    });
  });

  it('Given the views, when Raw is chosen, then the text is as received; Pretty brings the indentation back', async () => {
    panel(
      api(() => ({ status: 'ok', bytes: bytes(JSON_BODY) })),
      'application/json',
    );
    await waitFor(() => {
      expect(document.querySelector('.cm-content')?.textContent).toContain('"foo": "bar"');
    });
    fireEvent.click(screen.getByRole('tab', { name: 'Raw' }));
    expect(document.querySelector('.cm-content')?.textContent).toContain('{"args":{"foo":"bar"}');
    fireEvent.click(screen.getByRole('tab', { name: 'Pretty' }));
    await waitFor(() => {
      expect(document.querySelector('.cm-content')?.textContent).toContain('"foo": "bar"');
    });
  });

  it('Given a JSON body, when the Tree view is chosen, then the nodes show with types and counts; changing the format to Text goes back to Pretty', async () => {
    panel(
      api(() => ({ status: 'ok', bytes: bytes(JSON_BODY) })),
      'application/json',
    );
    await waitFor(() => {
      expect(document.querySelector('.cm-content')).not.toBeNull();
    });
    fireEvent.click(screen.getByRole('tab', { name: 'Tree' }));
    expect(screen.getByRole('tree', { name: 'Response tree' })).toBeTruthy();
    expect(screen.getByText('{2}')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Format'), { target: { value: 'text' } });
    expect(screen.queryByRole('tree')).toBeNull();
    expect(screen.getByRole('tab', { name: 'Pretty' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tab', { name: 'Tree' }).hasAttribute('disabled')).toBe(true);
  });

  it('Given a JSONPath filter, when it is applied, then only the result shows until it is cleared', async () => {
    panel(
      api(() => ({ status: 'ok', bytes: bytes(JSON_BODY) })),
      'application/json',
    );
    await waitFor(() => {
      expect(document.querySelector('.cm-content')).not.toBeNull();
    });
    fireEvent.change(screen.getByLabelText('Filter expression'), { target: { value: '$.args.foo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply filter' }));
    await waitFor(() => {
      expect(document.querySelector('.cm-content')?.textContent).not.toContain('example.com');
    });
    expect(document.querySelector('.cm-content')?.textContent).toContain('"bar"');
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    await waitFor(() => {
      expect(document.querySelector('.cm-content')?.textContent).toContain('example.com');
    });
  });

  it('Given an empty expression or a bad one, when applied, then nothing is filtered or the error is shown', async () => {
    panel(
      api(() => ({ status: 'ok', bytes: bytes('plain') })),
      'application/json',
    );
    await waitFor(() => {
      expect(document.querySelector('.cm-content')).not.toBeNull();
    });
    fireEvent.change(screen.getByLabelText('Filter expression'), { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply filter' }));
    fireEvent.change(screen.getByLabelText('Filter expression'), { target: { value: '$.a' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply filter' }));
    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('not valid JSON');
    });
  });

  it('Given an XML body, when an XPath is applied, then the matching nodes show', async () => {
    panel(
      api(() => ({ status: 'ok', bytes: bytes('<r><a>1</a><a>2</a></r>') })),
      'application/xml',
    );
    await waitFor(() => {
      expect(document.querySelector('.cm-content')).not.toBeNull();
    });
    fireEvent.change(screen.getByLabelText('Filter expression'), { target: { value: '//a' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply filter' }));
    await waitFor(() => {
      expect(document.querySelector('.cm-content')?.textContent).toContain('<a>1</a>');
    });
  });

  it('Given an HTML body, when an XPath is applied, then it runs on the page', async () => {
    panel(
      api(() => ({ status: 'ok', bytes: bytes('<html><body><p>hi</p></body></html>') })),
      'text/html',
    );
    await waitFor(() => {
      expect(document.querySelector('.cm-content')).not.toBeNull();
    });
    fireEvent.change(screen.getByLabelText('Filter expression'), { target: { value: 'string(//p)' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply filter' }));
    await waitFor(() => {
      expect(document.querySelector('.cm-content')?.textContent).toBe('hi');
    });
  });

  it('Given the format selector, when Text or Base64 is chosen, then the body shows as text or as Base64', async () => {
    panel(
      api(() => ({ status: 'ok', bytes: bytes('hi') })),
      'application/json',
    );
    await waitFor(() => {
      expect(document.querySelector('.cm-content')).not.toBeNull();
    });
    fireEvent.change(screen.getByLabelText('Format'), { target: { value: 'base64' } });
    await waitFor(() => {
      expect(document.querySelector('.cm-content')?.textContent).toBe('aGk=');
    });
    fireEvent.change(screen.getByLabelText('Format'), { target: { value: 'text' } });
    await waitFor(() => {
      expect(document.querySelector('.cm-content')?.textContent).toBe('hi');
    });
  });

  it('Given a body in another encoding, when the encoding is chosen by hand, then the text is decoded with it', async () => {
    panel(
      api(() => ({ status: 'ok', bytes: new Uint8Array([0x63, 0x61, 0x66, 0xe9]) })),
      'text/plain',
    );
    await waitFor(() => {
      expect(document.querySelector('.cm-content')?.textContent).toContain('caf');
    });
    fireEvent.change(screen.getByLabelText('Encoding'), { target: { value: 'iso-8859-1' } });
    await waitFor(() => {
      expect(document.querySelector('.cm-content')?.textContent).toBe('café');
    });
  });

  it('Given the toolbar, when Copy and wrap are used, then the shown text is copied and the lines wrap', async () => {
    const write = vi.fn(() => Promise.resolve());
    vi.stubGlobal('navigator', { clipboard: { writeText: write } });
    panel(
      api(() => ({ status: 'ok', bytes: bytes('abc') })),
      'text/plain',
    );
    await waitFor(() => {
      expect(document.querySelector('.cm-content')).not.toBeNull();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    expect(write).toHaveBeenCalledWith('abc');
    fireEvent.click(screen.getByLabelText('Wrap lines'));
    expect(document.querySelector('.cm-lineWrapping')).not.toBeNull();
  });

  it('Given a search, when a match is found, then it is revealed in the viewer', async () => {
    panel(
      api(() => ({ status: 'ok', bytes: bytes('alpha beta alpha') })),
      'text/plain',
    );
    await waitFor(() => {
      expect(document.querySelector('.cm-content')).not.toBeNull();
    });
    fireEvent.change(screen.getByLabelText('Find'), { target: { value: 'alpha' } });
    fireEvent.keyDown(screen.getByLabelText('Find'), { key: 'Enter' });
    expect(screen.getByLabelText('Search in the body').querySelector('[aria-live]')?.textContent).toBe('2 of 2');
  });

  it('Given a link in the body, when it is clicked, then it is passed on to open a new request', async () => {
    const open = vi.fn();
    panel(
      api(() => ({ status: 'ok', bytes: bytes(JSON_BODY) })),
      'application/json',
      open,
    );
    await waitFor(() => {
      expect(document.querySelector('.cm-link')).not.toBeNull();
    });
    // The link handler is attached a moment after the link is drawn, so the click is repeated until it is taken.
    await waitFor(() => {
      fireEvent.click(first('.cm-link'));
      expect(open).toHaveBeenCalledWith('https://example.com/x');
    });
  });

  it('Given the Preview view, when chosen, then the preview replaces the viewer', async () => {
    panel(
      api(() => ({ status: 'ok', bytes: bytes('<p>x</p>') })),
      'text/html',
    );
    await waitFor(() => {
      expect(document.querySelector('.cm-content')).not.toBeNull();
    });
    fireEvent.click(screen.getByRole('tab', { name: 'Preview' }));
    expect(document.querySelector('iframe')?.getAttribute('sandbox')).toBe('');
    expect(document.querySelector('.cm-content')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Save to file' }));
  });

  it('Given a body over the maximum size, when it is reported, then the user can raise the limit, save it or cancel', async () => {
    const big = api((maxBytes) =>
      maxBytes < 100 * 1024 * 1024
        ? { status: 'tooLarge', sizeBytes: 100 * 1024 * 1024 }
        : { status: 'ok', bytes: bytes('now open') },
    );
    panel(big, 'text/plain');
    expect(await screen.findByText(/100.00 MB, more than the maximum response size/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save to file' }));
    expect(big.saved).toEqual(['r1']);
    fireEvent.click(screen.getByRole('button', { name: 'Raise the limit for this request' }));
    await waitFor(() => {
      expect(document.querySelector('.cm-content')?.textContent).toBe('now open');
    });
    expect(big.reads.at(-1)).toEqual(['r1', 100 * 1024 * 1024]);
  });

  it('Given a body over the maximum size, when Cancel is chosen, then the body is not opened', async () => {
    panel(
      api(() => ({ status: 'tooLarge', sizeBytes: 60 * 1024 * 1024 })),
      'text/plain',
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('The body was not opened.')).toBeTruthy();
  });

  it('Given a body that is gone, when read, then the panel says so', async () => {
    panel(
      api(() => ({ status: 'missing' })),
      'text/plain',
    );
    expect(await screen.findByText('The body is no longer available.')).toBeTruthy();
  });

  it('Given a new request, when the old answer arrives late, then it is ignored', async () => {
    const slow = api(() => ({ status: 'ok', bytes: bytes('old') }));
    let release: (reply: ReadBodyReply) => void = () => undefined;
    const delayed: BodyApi = {
      saveBody: (requestId) => slow.saveBody(requestId),
      readBody: (requestId) =>
        requestId === 'old'
          ? new Promise((resolve) => {
              release = resolve;
            })
          : Promise.resolve({ status: 'ok', bytes: bytes('new') }),
    };
    const { rerender } = render(
      <BodyPanel
        api={delayed}
        requestId="old"
        response={response('text/plain')}
        engine={localEngine}
        onOpenLink={vi.fn()}
      />,
    );
    rerender(
      <BodyPanel
        api={delayed}
        requestId="new"
        response={response('text/plain')}
        engine={localEngine}
        onOpenLink={vi.fn()}
      />,
    );
    await waitFor(() => {
      expect(document.querySelector('.cm-content')?.textContent).toBe('new');
    });
    await act(async () => {
      release({ status: 'ok', bytes: bytes('old') });
      await Promise.resolve();
    });
    expect(document.querySelector('.cm-content')?.textContent).toBe('new');
  });
});

describe('pretty text that arrives late', () => {
  it('Given a format change before the first pretty text is ready, when the old one arrives, then it is ignored', async () => {
    const pending: ((text: string) => void)[] = [];
    const slowEngine: Engine = {
      pretty: () =>
        new Promise((resolve) => {
          pending.push(resolve);
        }),
      jsonPath: (text, expression) => localEngine.jsonPath(text, expression),
    };
    render(
      <BodyPanel
        api={api(() => ({ status: 'ok', bytes: bytes('{"a":1}') }))}
        requestId="r1"
        response={response('application/json')}
        engine={slowEngine}
        onOpenLink={vi.fn()}
      />,
    );
    await waitFor(() => {
      expect(pending).toHaveLength(1);
    });
    fireEvent.change(screen.getByLabelText('Format'), { target: { value: 'text' } });
    await waitFor(() => {
      expect(pending).toHaveLength(2);
    });
    await act(async () => {
      pending[0]?.('OLD');
      pending[1]?.('NEW');
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(document.querySelector('.cm-content')?.textContent).toBe('NEW');
    });
  });
});

describe('ResponseLayout', () => {
  const finished = (extra: Partial<ResponseView> = {}): RunState => ({
    status: 'finished',
    outcome: { requestId: 'r1', outcome: 'completed', response: response('text/plain', extra) },
  });
  const layout = (run: RunState, extra: { verifyTls?: boolean; onDisable?: () => void } = {}): void => {
    render(
      <ResponseLayout
        run={run}
        api={api(() => ({ status: 'ok', bytes: bytes('body') }))}
        engine={localEngine}
        verifyTls={extra.verifyTls ?? true}
        onDisableVerification={extra.onDisable ?? vi.fn()}
        onOpenLink={vi.fn()}
        requestUrl="https://example.com/a/b"
        onClear={vi.fn()}
      >
        <p>request builder</p>
      </ResponseLayout>,
    );
  };

  it('Given no response yet, when shown, then the empty state tells what to do', () => {
    layout({ status: 'idle' });
    expect(screen.getByText('Enter the URL and click Send to get a response')).toBeTruthy();
    expect(screen.getByText('request builder')).toBeTruthy();
  });

  it('Given a request in flight, when shown, then it says sending or receiving', () => {
    layout({ status: 'sending', requestId: 'r' });
    expect(screen.getByText('Sending…')).toBeTruthy();
    cleanup();
    layout({ status: 'sending', requestId: 'r', receiving: '200 OK' });
    expect(screen.getByText('Receiving 200 OK…')).toBeTruthy();
  });

  it('Given a cancelled request, when shown, then it says so', () => {
    layout({ status: 'finished', outcome: { requestId: 'r', outcome: 'cancelled' } });
    expect(screen.getByText('Request cancelled')).toBeTruthy();
  });

  it('Given a response, when shown, then the summary and the body show', async () => {
    layout(finished());
    expect(screen.getByText('200 OK')).toBeTruthy();
    await waitFor(() => {
      expect(document.querySelector('.cm-content')?.textContent).toBe('body');
    });
  });

  it('Given a certificate error, when Disable SSL verification is chosen, then the callback runs', () => {
    const disable = vi.fn();
    layout(
      {
        status: 'finished',
        outcome: { requestId: 'r', outcome: 'failed', error: { kind: 'tls', message: 'x', code: 'CERT_HAS_EXPIRED' } },
      },
      { onDisable: disable },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Disable SSL verification for this request' }));
    expect(disable).toHaveBeenCalledOnce();
  });

  it('Given a failure without details, when shown, then it is a network error', () => {
    layout({ status: 'finished', outcome: { requestId: 'r', outcome: 'failed' } });
    expect(screen.getByText('The network request failed')).toBeTruthy();
  });

  it('Given the response, when collapsed and expanded and placed beside the request, then the layout follows', () => {
    layout({ status: 'idle' });
    const collapse = screen.getByRole('button', { name: 'Collapse response' });
    fireEvent.click(collapse);
    expect(screen.queryByText('Enter the URL and click Send to get a response')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Expand response' }));
    expect(screen.getByText('Enter the URL and click Send to get a response')).toBeTruthy();
    const grid = must(first('section[aria-label="Response"]').parentElement);
    expect(grid.style.gridTemplateColumns).toBe('1fr');
    fireEvent.click(screen.getByRole('button', { name: 'Show response beside the request' }));
    expect(grid.style.gridTemplateColumns).toBe('1fr 1fr');
    fireEvent.click(screen.getByRole('button', { name: 'Show response below' }));
    expect(grid.style.gridTemplateColumns).toBe('1fr');
  });
});

describe('engine', () => {
  it('Given requests, when handled, then pretty and JSONPath answer with the request identifier', () => {
    expect(handleRequest({ id: 1, op: 'pretty', format: 'json', text: '[1]' })).toEqual({ id: 1, value: '[\n  1\n]' });
    expect(handleRequest({ id: 2, op: 'jsonPath', text: '{"a":1}', expression: '$.a' })).toEqual({
      id: 2,
      value: { ok: true, text: '[\n  1\n]' },
    });
  });

  it('Given the local engine, when asked, then it answers in process', async () => {
    expect(await localEngine.pretty('json', '[1]')).toBe('[\n  1\n]');
    expect(await localEngine.jsonPath('{"a":1}', '$.a')).toEqual({ ok: true, text: '[\n  1\n]' });
  });

  it('Given a worker, when the client asks, then replies are matched by identifier and unknown ones are dropped', async () => {
    let listener: (event: { data: EngineReply }) => void = () => undefined;
    const sent: EngineRequest[] = [];
    const worker: WorkerLike = {
      postMessage: (request) => {
        sent.push(request);
        listener({ data: handleRequest(request) });
      },
      addEventListener: (_type, next) => {
        listener = next;
      },
    };
    const engine = createWorkerEngine(worker);
    expect(await engine.pretty('json', '[1]')).toBe('[\n  1\n]');
    expect(await engine.jsonPath('{"a":1}', '$.a')).toEqual({ ok: true, text: '[\n  1\n]' });
    listener({ data: { id: 99, value: 'stray' } });
    expect(sent.map((request) => request.id)).toEqual([1, 2]);
  });

  it('Given the browser, when the engine is created, then a module worker is started with the worker script', () => {
    const created: { url: string; options: unknown }[] = [];
    vi.stubGlobal(
      'Worker',
      class {
        public constructor(url: URL, options: unknown) {
          created.push({ url: String(url), options });
        }
        public postMessage(): void {
          return undefined;
        }
        public addEventListener(): void {
          return undefined;
        }
      },
    );
    createBrowserEngine();
    expect(created[0]?.url).toContain('engine-worker');
    expect(created[0]?.options).toEqual({ type: 'module' });
  });

  it('Given the worker entry, when a message arrives, then the answer is posted back', async () => {
    const listeners: ((event: { data: EngineRequest }) => void)[] = [];
    const posted: unknown[] = [];
    vi.stubGlobal('self', {
      addEventListener: (_type: string, listener: (event: { data: EngineRequest }) => void) => listeners.push(listener),
      postMessage: (message: unknown) => posted.push(message),
    });
    await import('./engine-worker.js');
    listeners[0]?.({ data: { id: 5, op: 'pretty', format: 'json', text: '[1]' } });
    expect(posted).toEqual([{ id: 5, value: '[\n  1\n]' }]);
  });
});

describe('XPath filter', () => {
  it('Given XML, when numbers, strings, booleans and nodes are selected, then each shows as text', () => {
    const xml = '<r><a>1</a><b x="2">t</b></r>';
    expect(filterXml(xml, 'count(//a)', 'xml')).toEqual({ ok: true, text: '1' });
    expect(filterXml(xml, 'string(//b)', 'xml')).toEqual({ ok: true, text: 't' });
    expect(filterXml(xml, 'boolean(//a)', 'xml')).toEqual({ ok: true, text: 'true' });
    expect(filterXml(xml, '//b/@x', 'xml')).toEqual({ ok: true, text: '2' });
    expect(filterXml(xml, '//a', 'xml')).toMatchObject({ ok: true, text: expect.stringContaining('<a') as string });
  });

  it('Given a body that is not XML or an expression that is not valid, when applied, then the error says which', () => {
    expect(filterXml('<a>', '//a', 'xml')).toMatchObject({
      ok: false,
      error: expect.stringContaining('not valid XML') as string,
    });
    expect(filterXml('<a/>', '//[', 'xml')).toMatchObject({
      ok: false,
      error: expect.stringContaining('XPath expression is not valid') as string,
    });
  });
});
