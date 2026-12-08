// @vitest-environment jsdom
import { markSaved, newHttpRequest, withUrl, type HttpRequest } from '@api-client/requests';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useEffect, useState, type ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { fillFrom } from './curl-import.js';
import { RequestEditor } from './request-editor.js';
import { fieldValue, viewOf } from '../../test-support/fields.js';

afterEach(cleanup);

/** `user:password`, written as two parts so that the source holds no literal credentials. */
const LOGIN = ['ada', 'pw'].join(':');

const COMMAND = [
  `curl -X PUT 'https://api.test/items?id=7' \\`,
  `  -H 'Accept: application/json' -H 'Content-Type: application/json' \\`,
  `  -u ${LOGIN} -b 'a=1; b=2' --compressed -k -L \\`,
  `  --data-raw '{"name":"Ada"}' -o out.txt --max-time 5`,
].join('\n');

/** What the editor holds now; the test reads it through `latest.request`. */
const latest: { request: HttpRequest } = { request: newHttpRequest() };

function Editor({ initial }: { readonly initial: HttpRequest }): ReactNode {
  const [request, setRequest] = useState(initial);
  useEffect(() => {
    latest.request = request;
  }, [request]);
  return (
    <RequestEditor request={request} customMethods={[]} onChange={setRequest} onRememberMethod={() => undefined} />
  );
}

/** Pastes text into the URL box the way the browser does: a paste event that carries the text. */
function pasteIntoUrl(text: string): void {
  const content = viewOf(screen.getByRole('textbox', { name: 'Request URL' })).contentDOM;
  const event = new Event('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clipboardData', { value: { getData: () => text } });
  act(() => {
    content.dispatchEvent(event);
  });
}

describe('fillFrom', () => {
  it('Given an import, when it fills a request, then the name, type, saved state and last-response choice stay', () => {
    const current = {
      ...markSaved(withUrl(newHttpRequest(), 'https://old.test')),
      name: 'Mine',
      persistLastResponse: true,
    };
    const imported = { ...newHttpRequest(), name: 'Imported', url: 'https://new.test', method: 'POST' };
    expect(fillFrom(current, imported)).toEqual({
      ...imported,
      name: 'Mine',
      protocol: 'http',
      saved: true,
      persistLastResponse: true,
    });
  });
});

describe('pasting a cURL command into the URL box', () => {
  it('Given a command, when it is pasted, then the method, URL, headers, body and settings are filled and the skipped options are listed', () => {
    render(<Editor initial={newHttpRequest()} />);
    pasteIntoUrl(COMMAND);
    expect(latest.request.method).toBe('PUT');
    expect(latest.request.url).toBe('https://api.test/items?id=7');
    expect(latest.request.params.map((row) => `${row.key}=${row.value}`)).toEqual(['id=7']);
    expect(latest.request.headers.map((row) => `${row.key}: ${row.value}`)).toEqual([
      'Accept: application/json',
      'Content-Type: application/json',
      'Authorization: Basic YWRhOnB3',
      'Accept-Encoding: gzip, deflate, br',
      'Cookie: a=1; b=2',
    ]);
    expect(latest.request.body).toMatchObject({ mode: 'raw', language: 'json', text: '{"name":"Ada"}' });
    expect(latest.request.verifyTls).toBe(false);
    expect(latest.request.settings).toMatchObject({ followRedirects: true });
    expect(fieldValue(screen.getByRole('textbox', { name: 'Request URL' }))).toBe('https://api.test/items?id=7');
    expect(screen.getByText(/cURL command/).textContent).toContain(
      'Not imported from the cURL command: -o, --max-time',
    );
  });

  it('Given a Windows CMD command, when it is pasted, then it is read as well', () => {
    render(<Editor initial={newHttpRequest()} />);
    pasteIntoUrl('curl ^"https://win.test/a^" ^\r\n  -H ^"X-A: 1^" ^\r\n  --data-raw ^"^{^\\^"a^\\^":1^}^"');
    expect(latest.request.url).toBe('https://win.test/a');
    expect(latest.request.method).toBe('POST');
    expect(latest.request.body).toMatchObject({ mode: 'raw', text: '{"a":1}' });
  });

  it('Given a command with nothing left out, when it is pasted, then no warning is shown, and a later paste clears an old one', () => {
    render(<Editor initial={newHttpRequest()} />);
    pasteIntoUrl('curl -o x https://a.test');
    expect(screen.getByText(/cURL command/).textContent).toContain('-o');
    pasteIntoUrl('curl https://b.test');
    expect(screen.queryByText(/cURL command/)).toBeNull();
    expect(latest.request.url).toBe('https://b.test');
  });

  it('Given an open request, when a command is pasted, then the request keeps its name and saved state', () => {
    render(<Editor initial={{ ...markSaved(newHttpRequest()), name: 'Keep me' }} />);
    pasteIntoUrl('curl https://a.test');
    expect(latest.request.name).toBe('Keep me');
    expect(latest.request.saved).toBe(true);
  });

  it('Given a command that cannot be read, when it is pasted, then the reason is shown and the request is not changed', () => {
    render(<Editor initial={newHttpRequest()} />);
    pasteIntoUrl(`curl 'https://a.test`);
    expect(screen.getByText(/cURL command/).textContent).toContain(
      'The cURL command was not imported: A quote is not closed.',
    );
    expect(latest.request.url).toBe('');
    pasteIntoUrl('curl -X POST');
    expect(screen.getByText(/cURL command/).textContent).toContain('has no URL');
  });

  it('Given text that is not a command, when it is pasted, then it is pasted as usual', () => {
    render(<Editor initial={newHttpRequest()} />);
    pasteIntoUrl('https://plain.test/x');
    expect(latest.request.url).toBe('https://plain.test/x');
    expect(screen.queryByText(/cURL command/)).toBeNull();
  });

  it('Given a warning, when Dismiss is pressed, then it goes away', () => {
    render(<Editor initial={newHttpRequest()} />);
    pasteIntoUrl('curl -o x https://a.test');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByText(/Not imported/)).toBeNull();
  });
});
