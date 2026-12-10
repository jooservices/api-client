// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ExecutionResultMessage } from '../../../shared/execution-channels.js';
import { ErrorPanel } from './error-panel.js';
import { FilterBar } from './filter-bar.js';
import { FindBar } from './find-bar.js';
import { Preview } from './previews.js';
import { ResponseSummary, type ResponseView } from './response-summary.js';
import { ViewerToolbar, type ViewerToolbarProps } from './viewer-toolbar.js';

afterEach(cleanup);

const response = (extra: Partial<ResponseView> = {}): ResponseView => ({
  statusCode: 200,
  statusMessage: 'OK',
  httpVersion: '1.1',
  headers: [{ name: 'Content-Type', value: 'application/json' }],
  sizeBytes: 2048,
  totalMs: 120,
  bodyFile: '/tmp/b',
  timings: { dnsMs: 5, connectMs: 12, tlsMs: 40, firstByteMs: 90 },
  ...extra,
});

describe('ResponseSummary', () => {
  it('Given a response, when shown, then the status has its class and meaning on hover', () => {
    render(<ResponseSummary response={response({ statusCode: 404, statusMessage: 'Not Found' })} />);
    const status = screen.getByText('404 Not Found');
    expect(status.getAttribute('data-status-class')).toBe('client-error');
    expect(status.getAttribute('title')).toContain('cannot find');
  });

  it('Given the time details, when opened, then the phases and the total are listed with a graph', () => {
    render(<ResponseSummary response={response()} />);
    fireEvent.click(screen.getByLabelText(/^Time:/));
    const details = screen.getByLabelText('Time details');
    expect(details.textContent).toContain('DNS lookup5 ms');
    expect(details.textContent).toContain('TLS handshake28 ms');
    expect(details.textContent).toContain('Total120 ms');
    expect(screen.getByRole('img', { name: 'Time by phase' }).children).toHaveLength(5);
  });

  it('Given the size details, when opened, then headers, body and compression are split', () => {
    render(<ResponseSummary response={response({ headers: [{ name: 'Content-Encoding', value: 'gzip' }] })} />);
    fireEvent.click(screen.getByLabelText(/^Size:/));
    const details = screen.getByLabelText('Size details');
    expect(details.textContent).toContain('Body (as received)2.00 KB');
    expect(details.textContent).toContain('Body (uncompressed)');
    expect(details.textContent).toContain('CompressedYes');
  });

  it('Given an HTTPS response, when the network details are opened, then the addresses, the TLS session and the certificate are listed', () => {
    const network = {
      localAddress: '10.0.0.2:5000',
      remoteAddress: '93.184.216.34:443',
      tlsProtocol: 'TLSv1.3',
      cipher: 'TLS_AES_256_GCM_SHA384',
      clientCertificate: 'api.test:8443',
      certificate: {
        subject: 'example.com',
        issuer: 'CA',
        validFrom: 'Jan 1',
        validTo: 'Dec 31',
        fingerprint: 'AA:BB',
      },
    };
    render(<ResponseSummary response={response({ network })} />);
    fireEvent.click(screen.getByLabelText('Network'));
    const text = screen.getByLabelText('Network details').textContent;
    for (const expected of [
      'HTTP/1.1',
      '10.0.0.2:5000',
      '93.184.216.34:443',
      'TLSv1.3',
      'TLS_AES_256_GCM_SHA384',
      'Client certificateapi.test:8443',
      'example.com',
      'AA:BB',
    ]) {
      expect(text).toContain(expected);
    }
  });

  it('Given a plain http response or one without network data, when the network details are opened, then only what is known is listed', () => {
    const { unmount } = render(<ResponseSummary response={response({ network: { remoteAddress: '1.2.3.4:80' } })} />);
    fireEvent.click(screen.getByLabelText('Network'));
    expect(screen.getByLabelText('Network details').textContent).toContain('1.2.3.4:80');
    expect(screen.getByLabelText('Network details').textContent).not.toContain('TLS protocol');
    unmount();
    render(<ResponseSummary response={response({ network: { tlsProtocol: 'TLSv1.2' } })} />);
    fireEvent.click(screen.getByLabelText('Network'));
    expect(screen.getByLabelText('Network details').textContent).toContain('TLSv1.2');
    expect(screen.getByLabelText('Network details').textContent).not.toContain('Cipher');
    cleanup();
    render(<ResponseSummary response={response()} />);
    fireEvent.click(screen.getByLabelText('Network'));
    expect(screen.getByLabelText('Network details').textContent).not.toContain('Remote address');
  });

  it('Given the other status classes, when shown, then each is marked', () => {
    for (const [code, kind] of [
      [102, 'info'],
      [302, 'redirect'],
      [200, 'success'],
      [503, 'server-error'],
    ] as const) {
      const { unmount } = render(<ResponseSummary response={response({ statusCode: code, statusMessage: 'X' })} />);
      expect(screen.getByText(`${String(code)} X`).getAttribute('data-status-class')).toBe(kind);
      unmount();
    }
  });
});

type ErrorView = NonNullable<ExecutionResultMessage['error']>;

describe('ErrorPanel', () => {
  it('Given a certificate error with verification on, when shown, then it explains the problem and offers the actions', () => {
    const disable = vi.fn();
    const error: ErrorView = { kind: 'tls', message: 'self signed', code: 'DEPTH_ZERO_SELF_SIGNED_CERT' };
    render(<ErrorPanel error={error} verifyTls={true} onDisableVerification={disable} />);
    expect(screen.getByText('The secure connection failed')).toBeTruthy();
    expect(screen.getByText(/self-signed certificate that is not trusted/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Disable SSL verification for this request' }));
    expect(disable).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Settings' }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('button', { name: 'Console' }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByText('Troubleshooting help')).toBeTruthy();
  });

  it('Given a way to open the console, when a certificate error is shown, then its Console button works', () => {
    const open = vi.fn();
    const error: ErrorView = { kind: 'tls', message: 'x', code: 'CERT_HAS_EXPIRED' };
    render(<ErrorPanel error={error} verifyTls={true} onDisableVerification={vi.fn()} onOpenConsole={open} />);
    fireEvent.click(screen.getByRole('button', { name: 'Console' }));
    expect(open).toHaveBeenCalledOnce();
  });

  it('Given verification already off, when a certificate error is shown, then the disable action is not offered again', () => {
    render(
      <ErrorPanel error={{ kind: 'tls', message: 'x' }} verifyTls={false} onDisableVerification={() => undefined} />,
    );
    expect(
      screen.getByRole('button', { name: 'Disable SSL verification for this request' }).hasAttribute('disabled'),
    ).toBe(true);
  });

  it('Given a proxy error, when shown, then it says what failed and lists how to fix the proxy settings and how to start without proxy variables', () => {
    const error: ErrorView = {
      kind: 'proxy',
      message: 'Could not connect to the proxy 127.0.0.1:3128.',
      code: 'PROXY_UNREACHABLE',
    };
    render(<ErrorPanel error={error} verifyTls={true} onDisableVerification={vi.fn()} />);
    expect(screen.getByText('The proxy could not be used')).toBeTruthy();
    expect(screen.getByText('Could not connect to the proxy 127.0.0.1:3128.')).toBeTruthy();
    expect(screen.getByText('Troubleshooting help')).toBeTruthy();
    expect(screen.getByText(/Check Settings > Proxy/)).toBeTruthy();
    expect(screen.getByText(/turn on authentication in Settings > Proxy/)).toBeTruthy();
    expect(screen.getByText(/Respect HTTP_PROXY, HTTPS_PROXY and NO_PROXY/)).toBeTruthy();
    expect(screen.getByText(/env -u HTTP_PROXY/)).toBeTruthy();
    expect(screen.getByText(/set HTTP_PROXY=/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Disable SSL verification for this request' })).toBeNull();
  });

  it('Given any other error, when shown, then it has its title and message and no TLS actions', () => {
    render(
      <ErrorPanel
        error={{ kind: 'dns', message: 'no such host' }}
        verifyTls={true}
        onDisableVerification={() => undefined}
      />,
    );
    expect(screen.getByText('The host name could not be found')).toBeTruthy();
    expect(screen.getByText('no such host')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /SSL/ })).toBeNull();
  });
});

describe('FilterBar', () => {
  it('Given JSON, when an expression is applied by Enter or the button, then it is passed on; Clear resets it', () => {
    const apply = vi.fn();
    const clear = vi.fn();
    render(<FilterBar kind="json" error={undefined} active={true} onApply={apply} onClear={clear} />);
    const input = screen.getByLabelText('Filter expression');
    expect(input.getAttribute('placeholder')).toContain('JSONPath');
    fireEvent.change(input, { target: { value: '$.args.foo' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.keyDown(input, { key: 'a' });
    fireEvent.click(screen.getByRole('button', { name: 'Apply filter' }));
    expect(apply).toHaveBeenCalledTimes(2);
    expect(apply).toHaveBeenCalledWith('$.args.foo');
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(clear).toHaveBeenCalledOnce();
    expect((input as HTMLInputElement).value).toBe('');
  });

  it('Given XML, when shown, then it asks for XPath; a format that cannot be filtered disables it; an error is shown', () => {
    const { rerender } = render(
      <FilterBar kind="xml" error="bad xpath" active={false} onApply={() => undefined} onClear={() => undefined} />,
    );
    expect(screen.getByLabelText('Filter expression').getAttribute('placeholder')).toContain('XPath');
    expect(screen.getByRole('alert').textContent).toBe('bad xpath');
    expect(screen.getByRole('button', { name: 'Clear' }).hasAttribute('disabled')).toBe(true);
    rerender(
      <FilterBar
        kind={undefined}
        error={undefined}
        active={false}
        onApply={() => undefined}
        onClear={() => undefined}
      />,
    );
    expect(screen.getByLabelText('Filter expression').hasAttribute('disabled')).toBe(true);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('FindBar', () => {
  it('Given matches, when stepping with Enter, Shift+Enter and the buttons, then they wrap around and are revealed', () => {
    const reveal = vi.fn();
    render(<FindBar text="one two one two one" onReveal={reveal} />);
    fireEvent.change(screen.getByLabelText('Find'), { target: { value: 'one' } });
    expect(reveal).toHaveBeenLastCalledWith(undefined);
    const status = (): string | null =>
      screen.getByLabelText('Search in the body').querySelector('[aria-live]')?.textContent ?? null;
    expect(status()).toBe('1 of 3');
    fireEvent.keyDown(screen.getByLabelText('Find'), { key: 'Enter' });
    expect(reveal).toHaveBeenLastCalledWith({ from: 8, to: 11 });
    expect(status()).toBe('2 of 3');
    fireEvent.keyDown(screen.getByLabelText('Find'), { key: 'Enter', shiftKey: true });
    expect(reveal).toHaveBeenLastCalledWith({ from: 0, to: 3 });
    fireEvent.click(screen.getByRole('button', { name: 'Previous match' }));
    expect(reveal).toHaveBeenLastCalledWith({ from: 16, to: 19 });
    fireEvent.click(screen.getByRole('button', { name: 'Next match' }));
    expect(reveal).toHaveBeenLastCalledWith({ from: 0, to: 3 });
    fireEvent.keyDown(screen.getByLabelText('Find'), { key: 'a' });
  });

  it('Given the case and regular expression options, when they change, then the search follows', () => {
    render(<FindBar text="Foo foo f1 f22" onReveal={() => undefined} />);
    const find = screen.getByLabelText('Find');
    const status = (): string =>
      screen.getByLabelText('Search in the body').querySelector('[aria-live]')?.textContent ?? '';
    fireEvent.change(find, { target: { value: 'foo' } });
    expect(status()).toBe('1 of 2');
    fireEvent.click(screen.getByLabelText('Match case'));
    expect(status()).toBe('1 of 1');
    fireEvent.click(screen.getByLabelText('Regular expression'));
    fireEvent.change(find, { target: { value: 'f\\d+' } });
    expect(status()).toBe('1 of 2');
    fireEvent.change(find, { target: { value: '(' } });
    expect(status()).toContain('Invalid');
    fireEvent.click(screen.getByRole('button', { name: 'Next match' }));
  });

  it('Given no match or an empty pattern, when stepping, then nothing is revealed and the count is empty or zero', () => {
    const reveal = vi.fn();
    render(<FindBar text="abc" onReveal={reveal} />);
    const status = (): string =>
      screen.getByLabelText('Search in the body').querySelector('[aria-live]')?.textContent ?? '';
    expect(status()).toBe('');
    fireEvent.change(screen.getByLabelText('Find'), { target: { value: 'zzz' } });
    expect(status()).toBe('0 of 0');
    fireEvent.click(screen.getByRole('button', { name: 'Next match' }));
    expect(reveal).not.toHaveBeenCalledWith(expect.objectContaining({ from: expect.any(Number) as number }));
  });

  it('Given more matches than the list holds, when counted, then the count shows a plus', () => {
    render(<FindBar text={'a'.repeat(10_050)} onReveal={() => undefined} />);
    fireEvent.change(screen.getByLabelText('Find'), { target: { value: 'a' } });
    expect(screen.getByLabelText('Search in the body').querySelector('[aria-live]')?.textContent).toBe('1 of 10,000+');
  });
});

const toolbar = (extra: Partial<ViewerToolbarProps> = {}): ViewerToolbarProps => ({
  view: 'pretty',
  treeAvailable: true,
  format: 'auto',
  encoding: 'utf-8',
  wrap: false,
  onView: vi.fn(),
  onFormat: vi.fn(),
  onEncoding: vi.fn(),
  onWrap: vi.fn(),
  onCopy: vi.fn(),
  onSave: vi.fn(),
  ...extra,
});

describe('ViewerToolbar', () => {
  it('Given the toolbar, when its controls are used, then each callback runs; Visualize is not available yet', () => {
    const props = toolbar();
    render(<ViewerToolbar {...props} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Raw' }));
    expect(props.onView).toHaveBeenCalledWith('raw');
    expect(screen.getByRole('tab', { name: 'Visualize' }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('tab', { name: 'Pretty' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.change(screen.getByLabelText('Format'), { target: { value: 'xml' } });
    expect(props.onFormat).toHaveBeenCalledWith('xml');
    fireEvent.change(screen.getByLabelText('Encoding'), { target: { value: 'iso-8859-1' } });
    expect(props.onEncoding).toHaveBeenCalledWith('iso-8859-1');
    fireEvent.click(screen.getByLabelText('Wrap lines'));
    expect(props.onWrap).toHaveBeenCalledWith(true);
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save to file' }));
    expect(props.onCopy).toHaveBeenCalledOnce();
    expect(props.onSave).toHaveBeenCalledOnce();
  });

  it('Given a body that is not JSON, when the toolbar shows, then the Tree view is disabled with a reason', () => {
    render(<ViewerToolbar {...toolbar({ treeAvailable: false })} />);
    const tree = screen.getByRole('tab', { name: 'Tree' });
    expect(tree.hasAttribute('disabled')).toBe(true);
    expect(tree.getAttribute('title')).toBe('Available for JSON bodies');
  });

  it('Given a JSON body, when the toolbar shows, then the Tree view can be chosen', () => {
    const props = toolbar();
    render(<ViewerToolbar {...props} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Tree' }));
    expect(props.onView).toHaveBeenCalledWith('tree');
  });

  it('Given the format list, when read, then it offers Auto, JSON, XML, HTML, JavaScript, Text and Base64', () => {
    render(<ViewerToolbar {...toolbar()} />);
    const options = [...screen.getByLabelText('Format').querySelectorAll('option')].map((option) => option.textContent);
    expect(options).toEqual(['Auto', 'JSON', 'XML', 'HTML', 'JavaScript', 'Text', 'Base64']);
  });

  it('Given an encoding that is not in the list, when shown, then it is added so it stays selected', () => {
    render(<ViewerToolbar {...toolbar({ encoding: 'koi8-r' })} />);
    expect(screen.getByLabelText<HTMLSelectElement>('Encoding').value).toBe('koi8-r');
  });
});

describe('Preview', () => {
  const frame = (): HTMLIFrameElement => {
    const found = document.querySelector('iframe');
    if (found === null) throw new Error('No frame');
    return found;
  };

  it('Given an HTML body, when previewed, then it is in a sandboxed frame with no scripts allowed', () => {
    render(
      <Preview
        bytes={new Uint8Array()}
        text="<script>1</script><p>x</p>"
        contentType="text/html"
        onSave={() => undefined}
      />,
    );
    expect(frame().getAttribute('sandbox')).toBe('');
    expect(frame().getAttribute('srcdoc')).toContain('<p>x</p>');
  });

  it('Given an image, when previewed, then it is an image element with a data URL in the sandboxed frame', () => {
    render(<Preview bytes={new Uint8Array([1, 2, 3])} text="" contentType={'image/png'} onSave={() => undefined} />);
    expect(frame().getAttribute('srcdoc')).toContain(
      '<img alt="" style="max-width:100%" src="data:image/png;base64,AQID">',
    );
  });

  it('Given audio or video, when previewed, then the matching element is in the frame', () => {
    const { unmount } = render(
      <Preview bytes={new Uint8Array([1])} text="" contentType="audio/mpeg" onSave={() => undefined} />,
    );
    expect(frame().getAttribute('srcdoc')).toContain('<audio controls');
    unmount();
    render(<Preview bytes={new Uint8Array([1])} text="" contentType="video/mp4" onSave={() => undefined} />);
    expect(frame().getAttribute('srcdoc')).toContain('<video controls');
  });

  it('Given a media type with markup characters, when previewed, then they are escaped', () => {
    render(<Preview bytes={new Uint8Array([1])} text="" contentType={'image/"><script>'} onSave={() => undefined} />);
    expect(frame().getAttribute('srcdoc')).not.toContain('"><script>');
  });

  it('Given a PDF, when previewed, then it is an object on a blob URL that is revoked on unmount', () => {
    const create = vi.fn(() => 'blob:pdf');
    const revoke = vi.fn();
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke }));
    const { unmount } = render(
      <Preview bytes={new Uint8Array([1])} text="" contentType="application/pdf" onSave={() => undefined} />,
    );
    expect(screen.getByLabelText('PDF preview').getAttribute('data')).toBe('blob:pdf');
    unmount();
    expect(revoke).toHaveBeenCalledWith('blob:pdf');
    vi.unstubAllGlobals();
  });

  it('Given binary or text content, when previewed, then it says so and offers Save to file', () => {
    const save = vi.fn();
    render(<Preview bytes={new Uint8Array()} text="" contentType="application/octet-stream" onSave={save} />);
    fireEvent.click(screen.getByRole('button', { name: 'Save to file' }));
    expect(save).toHaveBeenCalledOnce();
    expect(screen.getByText('This content cannot be previewed.')).toBeTruthy();
  });
});
