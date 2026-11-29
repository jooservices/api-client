// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReadBodyReply } from '../../../shared/execution-channels.js';
import { localEngine } from './engine.js';
import { cookieDefaults } from './headers-tab.js';
import { ResponseActions } from './response-actions.js';
import { ResponseTabs } from './response-tabs.js';
import type { ResponseView } from './response-summary.js';
import type { BodyApi } from './use-body.js';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const response = (headers: ResponseView['headers']): ResponseView => ({
  statusCode: 200,
  statusMessage: 'OK',
  httpVersion: '1.1',
  headers,
  sizeBytes: 5,
  totalMs: 9,
  bodyFile: '/tmp/b',
  timings: {},
});

const HEADERS = [
  { name: 'Content-Type', value: 'text/plain; charset=utf-8' },
  { name: 'X-Custom', value: 'one' },
  { name: 'Set-Cookie', value: 'sid=abc; Path=/; HttpOnly; Secure; SameSite=Strict' },
  { name: 'Set-Cookie', value: 'theme=dark; Domain=.example.com; Max-Age=3600' },
];

function fakeApi(reply: ReadBodyReply = { status: 'ok', bytes: new TextEncoder().encode('hello') }): BodyApi & {
  saved: string[];
} {
  const saved: string[] = [];
  return {
    saved,
    readBody: () => Promise.resolve(reply),
    saveBody: (requestId) => {
      saved.push(requestId);
      return Promise.resolve(true);
    },
  };
}

const tabs = (headers: ResponseView['headers'], api: BodyApi = fakeApi()): void => {
  render(
    <ResponseTabs
      api={api}
      requestId="r1"
      response={response(headers)}
      engine={localEngine}
      onOpenLink={vi.fn()}
      requestUrl="https://api.example.com/v1/list"
    />,
  );
};

function stubClipboard(): string[] {
  const written: string[] = [];
  vi.stubGlobal('navigator', {
    clipboard: {
      writeText: (text: string) => {
        written.push(text);
        return Promise.resolve();
      },
    },
  });
  return written;
}

describe('response tabs', () => {
  it('Given a response with headers and cookies, when shown, then the tab names carry the counts', async () => {
    tabs(HEADERS);
    expect(screen.getByRole('tab', { name: 'Body' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Cookies (2)' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Headers (4)' })).toBeTruthy();
    await waitFor(() => {
      expect(document.querySelector('.cm-content')?.textContent).toContain('hello');
    });
  });

  it('Given the Headers tab, when opened, then a key and value table lists every header with an explanation on hover', () => {
    tabs(HEADERS);
    fireEvent.click(screen.getByRole('tab', { name: 'Headers (4)' }));
    const table = screen.getByRole('table', { name: 'Response headers' });
    expect(within(table).getByText('X-Custom').getAttribute('title')).toBeNull();
    expect(within(table).getByText('Content-Type').getAttribute('title')).toContain('media type');
    expect(within(table).getByText('text/plain; charset=utf-8')).toBeTruthy();
    expect(screen.getByText('4 headers')).toBeTruthy();
  });

  it('Given the Headers tab, when Copy all is clicked, then every header is copied as Name: value lines', () => {
    const written = stubClipboard();
    tabs(HEADERS.slice(0, 2));
    fireEvent.click(screen.getByRole('tab', { name: 'Headers (2)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Copy all' }));
    expect(written).toEqual(['Content-Type: text/plain; charset=utf-8\nX-Custom: one']);
  });

  it('Given a response without headers, when the Headers tab opens, then it says so', () => {
    tabs([]);
    fireEvent.click(screen.getByRole('tab', { name: 'Headers (0)' }));
    expect(screen.getByText('No Headers Available')).toBeTruthy();
  });

  it('Given the Cookies tab, when opened, then each cookie shows name, value, domain, path, expiry and flags', () => {
    tabs(HEADERS);
    fireEvent.click(screen.getByRole('tab', { name: 'Cookies (2)' }));
    const table = screen.getByRole('table', { name: 'Response cookies' });
    const [, first, second] = within(table).getAllByRole('row');
    expect(first?.textContent).toBe('sidabcapi.example.com/Session' + 'YesYesStrict');
    expect(second?.textContent).toContain('themedarkexample.com/v1');
    expect(second?.textContent).toContain('NoNo—');
    expect(screen.getByText('2 cookies')).toBeTruthy();
  });

  it('Given a response that sets no cookie, when the Cookies tab opens, then it says so', () => {
    tabs(HEADERS.slice(0, 2));
    fireEvent.click(screen.getByRole('tab', { name: 'Cookies (0)' }));
    expect(screen.getByText('No Cookies')).toBeTruthy();
  });

  it('Given another tab was opened, when Body is chosen again, then the body shows', async () => {
    tabs(HEADERS);
    fireEvent.click(screen.getByRole('tab', { name: 'Headers (4)' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Body' }));
    await waitFor(() => {
      expect(document.querySelector('.cm-content')?.textContent).toContain('hello');
    });
  });
});

describe('cookie defaults', () => {
  it('Given an address, when read, then the host and the path are used; a bad address falls back', () => {
    expect(cookieDefaults('https://api.example.com/a/b?x=1')).toEqual({ host: 'api.example.com', path: '/a/b' });
    expect(cookieDefaults('not a url')).toEqual({ host: '', path: '/' });
  });
});

describe('response actions', () => {
  const actions = (api: BodyApi, onClear = vi.fn()): void => {
    render(<ResponseActions api={api} requestId="r1" response={response(HEADERS.slice(0, 2))} onClear={onClear} />);
  };

  it('Given Save Response, when Save response to file is chosen, then the body is saved; Save as example is not available yet', () => {
    const api = fakeApi();
    actions(api);
    fireEvent.click(screen.getByRole('button', { name: 'Save response' }));
    expect(screen.getByRole('menuitem', { name: 'Save as example' }).hasAttribute('disabled')).toBe(true);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Save response to file' }));
    expect(api.saved).toEqual(['r1']);
  });

  it('Given Copy, when body, headers and the raw message are chosen, then each is put on the clipboard', async () => {
    const written = stubClipboard();
    actions(fakeApi());
    const choose = (name: string): void => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy response' }));
      fireEvent.click(screen.getByRole('menuitem', { name }));
    };
    choose('Copy body');
    choose('Copy headers');
    choose('Copy raw HTTP message');
    await waitFor(() => {
      expect(written).toHaveLength(3);
    });
    expect(written).toContain('hello');
    expect(written).toContain('Content-Type: text/plain; charset=utf-8\nX-Custom: one');
    expect(written).toContain(
      'HTTP/1.1 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nX-Custom: one\r\n\r\nhello',
    );
  });

  it('Given a body that is gone or too large, when it is copied, then an empty text is copied instead of failing', async () => {
    const written = stubClipboard();
    actions(fakeApi({ status: 'missing' }));
    fireEvent.click(screen.getByRole('button', { name: 'Copy response' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Copy body' }));
    await waitFor(() => {
      expect(written).toEqual(['']);
    });
  });

  it('Given Clear response, when clicked, then the pane is asked to empty', () => {
    const onClear = vi.fn();
    actions(fakeApi(), onClear);
    fireEvent.click(screen.getByRole('button', { name: 'Clear response' }));
    expect(onClear).toHaveBeenCalledOnce();
  });
});
