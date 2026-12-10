// @vitest-environment jsdom
import { newHttpRequest, withUrl } from '@api-client/requests';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSnippetApi, type SnippetApi, type SnippetSettings } from './api.js';
import { CodePanel } from './code-panel.js';
import { CodeRail } from './code-rail.js';

afterEach(cleanup);

const SETTINGS: SnippetSettings = {
  indentType: 'space',
  indentCount: 2,
  trimBody: true,
  followRedirects: true,
  timeoutMs: 0,
  includeCookies: true,
};

const TARGETS = [
  { id: 'curl:cURL', language: 'curl', variant: 'cURL', label: 'cURL - cURL', syntax: 'powershell' },
  { id: 'python:Requests', language: 'python', variant: 'Requests', label: 'Python - Requests', syntax: 'python' },
];

const request = withUrl(newHttpRequest(), 'https://a.test/x');

function stub(over: Partial<SnippetApi> = {}): SnippetApi {
  return {
    targets: () => Promise.resolve(TARGETS),
    state: () => Promise.resolve({ target: 'curl:cURL', settings: SETTINGS }),
    remember: () => Promise.resolve(),
    generate: ({ target }) => Promise.resolve({ ok: true as const, text: `snippet for ${target}` }),
    ...over,
  };
}

const origin = { workspaceId: 'w1', elementId: 'e1', environmentId: 'env1' };

function panel(api: SnippetApi): ReturnType<typeof render> {
  return render(<CodePanel api={api} request={request} origin={origin} onOpenLink={() => undefined} />);
}

describe('the Code panel', () => {
  it('Given the remembered language, when the panel opens, then it offers the targets and shows the snippet', async () => {
    panel(stub());
    expect(await screen.findByText(/snippet for curl:cURL/)).toBeTruthy();
    expect(screen.getByLabelText<HTMLSelectElement>('Language').value).toBe('curl:cURL');
    expect(screen.getAllByRole('option', { name: /Python - Requests/ })).toHaveLength(1);
  });

  it('Given the request of the window, when the snippet is asked for, then the main process gets the message of a send', async () => {
    const generate = vi.fn(() => Promise.resolve({ ok: true as const, text: 'x' }));
    panel(stub({ generate }));
    await waitFor(() => {
      expect(generate).toHaveBeenCalled();
    });
    const input = (generate.mock.calls[0] as unknown as [{ request: Record<string, unknown>; reveal: boolean }])[0];
    expect(input.request).toMatchObject({
      method: 'GET',
      url: 'https://a.test/x',
      workspaceId: 'w1',
      elementId: 'e1',
      environmentId: 'env1',
    });
    expect(input.reveal).toBe(false);
  });

  it('Given another language, when it is chosen, then the snippet changes and the language is remembered', async () => {
    const remember = vi.fn(() => Promise.resolve());
    panel(stub({ remember }));
    await screen.findByText(/snippet for curl:cURL/);
    fireEvent.change(screen.getByLabelText('Language'), { target: { value: 'python:Requests' } });
    expect(await screen.findByText(/snippet for python:Requests/)).toBeTruthy();
    expect(remember).toHaveBeenCalledWith({ target: 'python:Requests', settings: SETTINGS });
  });

  it('Given the settings, when each is changed, then they are applied to the snippet and remembered', async () => {
    const generate = vi.fn(() => Promise.resolve({ ok: true as const, text: 'x' }));
    const remember = vi.fn(() => Promise.resolve());
    panel(stub({ generate, remember }));
    await screen.findByText('x');
    fireEvent.change(screen.getByLabelText('Indent with'), { target: { value: 'tab' } });
    fireEvent.change(screen.getByLabelText('Indent size'), { target: { value: '4' } });
    fireEvent.click(screen.getByLabelText('Trim the body'));
    fireEvent.click(screen.getByLabelText('Follow redirects'));
    fireEvent.change(screen.getByLabelText('Timeout (ms)'), { target: { value: '2500' } });
    fireEvent.click(screen.getByLabelText('Include cookies'));
    await waitFor(() => {
      const last = generate.mock.calls.at(-1) as unknown as [{ settings: SnippetSettings }];
      expect(last[0].settings).toEqual({
        indentType: 'tab',
        indentCount: 4,
        trimBody: false,
        followRedirects: false,
        timeoutMs: 2500,
        includeCookies: false,
      });
    });
    expect(remember).toHaveBeenCalledTimes(6);
    fireEvent.change(screen.getByLabelText('Indent with'), { target: { value: 'space' } });
    expect(remember).toHaveBeenCalledTimes(7);
  });

  it('Given a profile that cannot remember, when a language is chosen, then the snippet still changes', async () => {
    panel(stub({ remember: () => Promise.reject(new Error('no session')) }));
    await screen.findByText(/snippet for curl:cURL/);
    fireEvent.change(screen.getByLabelText('Language'), { target: { value: 'python:Requests' } });
    expect(await screen.findByText(/snippet for python:Requests/)).toBeTruthy();
  });

  it('Given a number outside the limits, when it is typed, then it is not taken', async () => {
    const remember = vi.fn(() => Promise.resolve());
    panel(stub({ remember }));
    await screen.findByText(/snippet for/);
    fireEvent.change(screen.getByLabelText('Indent size'), { target: { value: '0' } });
    fireEvent.change(screen.getByLabelText('Indent size'), { target: { value: '2.5' } });
    expect(remember).not.toHaveBeenCalled();
  });

  it('Given secrets, when Show secret values is switched on, then the snippet is asked for with reveal', async () => {
    const generate = vi.fn(() => Promise.resolve({ ok: true as const, text: 'x' }));
    panel(stub({ generate }));
    await screen.findByText('x');
    fireEvent.click(screen.getByLabelText('Show secret values'));
    await waitFor(() => {
      const last = generate.mock.calls.at(-1) as unknown as [{ reveal: boolean }];
      expect(last[0].reveal).toBe(true);
    });
  });

  it('Given no request, when the panel opens, then it asks for a request', async () => {
    const generate = vi.fn(() => Promise.resolve({ ok: true as const, text: 'x' }));
    render(<CodePanel api={stub({ generate })} request={undefined} origin={origin} onOpenLink={() => undefined} />);
    expect(await screen.findByText('Open a request to see its code.')).toBeTruthy();
    expect(generate).not.toHaveBeenCalled();
  });

  it('Given a target that has no snippet, when asked, then the reason is shown', async () => {
    panel(stub({ generate: () => Promise.resolve({ ok: false as const, message: 'no files' }) }));
    expect(await screen.findByText('There is no snippet for this request: no files')).toBeTruthy();
  });

  it('Given a failing main process, when asked, then the error text is shown', async () => {
    panel(stub({ generate: () => Promise.reject(new Error('boom')) }));
    expect(await screen.findByText('There is no snippet for this request: boom')).toBeTruthy();
  });

  it('Given an answer that arrives after the request changed, when it comes, then it is ignored', async () => {
    let release: (value: { ok: true; text: string }) => void = () => undefined;
    const late = new Promise<{ ok: true; text: string }>((resolve) => {
      release = resolve;
    });
    const generate = vi
      .fn()
      .mockReturnValueOnce(late)
      .mockReturnValue(Promise.resolve({ ok: true as const, text: 'fresh' }));
    const api = stub({ generate });
    const { rerender } = panel(api);
    await waitFor(() => {
      expect(generate).toHaveBeenCalledTimes(1);
    });
    rerender(
      <CodePanel api={api} request={withUrl(request, 'https://b.test')} origin={origin} onOpenLink={() => undefined} />,
    );
    expect(await screen.findByText('fresh')).toBeTruthy();
    release({ ok: true, text: 'stale' });
    await waitFor(() => {
      expect(screen.queryByText('stale')).toBeNull();
    });
  });

  it('Given no remembered state or targets, when the panel opens, then it uses the defaults and an empty list', async () => {
    panel(stub({ state: () => Promise.reject(new Error('no')), targets: () => Promise.reject(new Error('no')) }));
    expect(await screen.findByText(/snippet for curl:cURL/)).toBeTruthy();
  });

  it('Given a panel that closes before the answers come, when they come, then nothing is updated', async () => {
    const later = <T,>(): { promise: Promise<T>; resolve: (value: T) => void; reject: (error: Error) => void } => {
      let resolve: (value: T) => void = () => undefined;
      let reject: (error: Error) => void = () => undefined;
      const promise = new Promise<T>((done, fail) => {
        resolve = done;
        reject = fail;
      });
      return { promise, resolve, reject };
    };
    const state = later<{ target: string; settings: SnippetSettings }>();
    const targets = later<typeof TARGETS>();
    const generate = later<{ ok: true; text: string }>();
    const first = panel(
      stub({ state: () => state.promise, targets: () => targets.promise, generate: () => generate.promise }),
    );
    first.unmount();
    state.resolve({ target: 'curl:cURL', settings: SETTINGS });
    targets.resolve(TARGETS);
    const failingState = later<{ target: string; settings: SnippetSettings }>();
    const second = panel(stub({ state: () => failingState.promise }));
    second.unmount();
    failingState.reject(new Error('late'));
    await Promise.resolve();
    expect(screen.queryByText(/snippet for/)).toBeNull();
  });

  it('Given a snippet that is being made when the panel closes, when the answer or the failure comes, then it is ignored', async () => {
    const answers: { resolve: (value: { ok: true; text: string }) => void; reject: (error: Error) => void }[] = [];
    const generate = (): Promise<{ ok: true; text: string }> =>
      new Promise((resolve, reject) => {
        answers.push({ resolve, reject });
      });
    const closing = [panel(stub({ generate })), panel(stub({ generate }))];
    await waitFor(() => {
      expect(answers).toHaveLength(2);
    });
    for (const view of closing) view.unmount();
    answers[0]?.resolve({ ok: true, text: 'late' });
    answers[1]?.reject(new Error('late failure'));
    await Promise.resolve();
    expect(screen.queryByText('late')).toBeNull();
  });
});

describe('the rail', () => {
  it('Given the Code button, when it is pressed, then the panel opens, the rail is widened and a second press closes it', async () => {
    const onOpen = vi.fn();
    render(
      <CodeRail code={{ api: stub() }} request={request} origin={origin} onOpenLink={() => undefined} onOpen={onOpen}>
        <p>the changelog</p>
      </CodeRail>,
    );
    expect(screen.getByText('the changelog')).toBeTruthy();
    expect(screen.queryByLabelText('Language')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Code' }));
    expect(await screen.findByLabelText('Language')).toBeTruthy();
    expect(onOpen).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Code' }));
    expect(screen.queryByLabelText('Language')).toBeNull();
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});

describe('the rail without a Code panel', () => {
  it('Given no source of snippets, when the rail is drawn, then it shows only its content', () => {
    render(
      <CodeRail
        code={undefined}
        request={request}
        origin={origin}
        onOpenLink={() => undefined}
        onOpen={() => undefined}
      >
        <p>the changelog</p>
      </CodeRail>,
    );
    expect(screen.getByText('the changelog')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Code' })).toBeNull();
  });
});

describe('the snippet api', () => {
  it('Given the channels, when each function is called, then it sends its channel and unwraps the reply', async () => {
    const invoke = vi.fn((channel: string) => {
      const replies: Record<string, unknown> = {
        'snippet.targets': { targets: TARGETS },
        'snippet.generate': { ok: true, text: 'x' },
        'snippet.state.get': { target: 'curl:cURL', settings: SETTINGS },
        'snippet.state.set': {},
      };
      return Promise.resolve({ ok: true, value: replies[channel] });
    });
    const api = createSnippetApi(invoke as never);
    expect(await api.targets()).toEqual(TARGETS);
    expect(await api.state()).toEqual({ target: 'curl:cURL', settings: SETTINGS });
    await api.remember({ target: 'curl:cURL', settings: SETTINGS });
    expect(
      await api.generate({
        request: { requestId: 'r', method: 'GET', url: 'u', headers: [] },
        target: 't',
        settings: SETTINGS,
        reveal: false,
      }),
    ).toEqual({ ok: true, text: 'x' });
    expect(invoke).toHaveBeenCalledTimes(4);
  });
});
