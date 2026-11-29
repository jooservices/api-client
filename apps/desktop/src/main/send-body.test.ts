import { describe, expect, it } from 'vitest';
import { prepareSend, tryPrepareSend } from './send-body.js';

const io = {
  readFile: (path: string): Promise<Uint8Array> => Promise.resolve(new TextEncoder().encode(`<${path}>`)),
  boundary: (): string => 'B',
};
const message = { requestId: 'r', method: 'POST', url: 'http://x/', headers: [{ name: 'A', value: '1' }] };
const raw = { schemaVersion: 1, mode: 'raw', language: 'text', text: 'abc', allowComments: false } as const;

describe('prepareSend', () => {
  it('Given a message without a body, when prepared, then it is passed on as it is, with no body and no timeout keys', async () => {
    const input = await prepareSend(message, io);
    expect(input).toEqual(message);
    expect('body' in input).toBe(false);
    expect('timeoutMs' in input).toBe(false);
  });

  it('Given adapter options, when prepared, then they are passed on to the executor', async () => {
    const http = {
      httpVersion: 'http2',
      followRedirects: false,
      followOriginalMethod: true,
      followAuthorization: true,
      removeReferer: true,
      strictParser: false,
      useCookieJar: false,
      serverCipherOrder: true,
      maxRedirects: 2,
      disabledTlsProtocols: ['TLSv1'],
      cipherSuites: ['A'],
    } as const;
    expect((await prepareSend({ ...message, http }, io)).http).toEqual(http);
  });

  it('Given a timeout, when prepared, then it is kept', async () => {
    expect((await prepareSend({ ...message, timeoutMs: 5 }, io)).timeoutMs).toBe(5);
  });

  it('Given a body and both generated headers, when prepared, then the bytes and both headers are added after the others', async () => {
    const input = await prepareSend(
      { ...message, body: raw, generated: { contentType: true, contentLength: true } },
      io,
    );
    expect(input.headers).toEqual([
      { name: 'A', value: '1' },
      { name: 'Content-Type', value: 'text/plain' },
      { name: 'Content-Length', value: '3' },
    ]);
    expect(new TextDecoder().decode(input.body)).toBe('abc');
  });

  it('Given generated headers that the user switched off or wrote themselves, when prepared, then they are not added', async () => {
    const input = await prepareSend(
      { ...message, body: raw, generated: { contentType: false, contentLength: false } },
      io,
    );
    expect(input.headers).toEqual(message.headers);
    expect(input.body).toBeDefined();
  });

  it('Given a body without generated flags, when prepared, then the bytes are sent and no header is added', async () => {
    const input = await prepareSend({ ...message, body: raw }, io);
    expect(input.headers).toEqual(message.headers);
    expect(new TextDecoder().decode(input.body)).toBe('abc');
  });

  it('Given a binary body, when prepared, then it has no content type but gets a length; an empty selection sends no body', async () => {
    const generated = { contentType: true, contentLength: true };
    const binary = await prepareSend(
      { ...message, body: { schemaVersion: 1, mode: 'binary', path: '/f.bin' }, generated },
      io,
    );
    expect(binary.headers).toEqual([...message.headers, { name: 'Content-Length', value: '8' }]);
    const empty = await prepareSend(
      { ...message, body: { schemaVersion: 1, mode: 'binary', path: '' }, generated },
      io,
    );
    expect(empty.headers).toEqual(message.headers);
    expect('body' in empty).toBe(false);
  });
});

describe('tryPrepareSend', () => {
  it('Given a message that can be prepared, when tried, then the input is returned', async () => {
    expect(await tryPrepareSend(message, io)).toEqual({ input: message });
  });

  it('Given a file that cannot be read, when tried, then the reason is returned: the message of an error or the text of anything else', async () => {
    const body = { schemaVersion: 1, mode: 'binary', path: '/f' } as const;
    const failing = (reason: unknown): typeof io => ({
      ...io,
      readFile: () => {
        throw reason;
      },
    });
    expect(await tryPrepareSend({ ...message, body }, failing(new Error('No such file')))).toEqual({
      failure: 'No such file',
    });
    expect(await tryPrepareSend({ ...message, body }, failing('plain text'))).toEqual({ failure: 'plain text' });
  });
});
