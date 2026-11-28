import { createServer as createHttps, type Server } from 'node:https';
import type { AddressInfo } from 'node:net';
import type { ExecutionContext, ExecutionEvent } from '@api-client/execution';
import { startCorpusServer } from '@api-client/testing';
import { generate } from 'selfsigned';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { errorCode } from './error-map.js';
import { HttpAdapter } from '../index.js';

const context = (url: string, extra: Partial<ExecutionContext> = {}): ExecutionContext => ({
  requestId: 'r',
  protocol: 'http',
  method: 'GET',
  url,
  headers: [],
  timeoutMs: 5000,
  ...extra,
});

async function drain(adapter: HttpAdapter, ctx: ExecutionContext): Promise<ExecutionEvent[]> {
  const events: ExecutionEvent[] = [];
  for await (const event of adapter.execute(ctx, new AbortController().signal)) events.push(event);
  return events;
}

describe('network information and TLS', () => {
  let secure: Server;
  let url: string;
  beforeAll(async () => {
    const pems = await generate([{ name: 'commonName', value: 'localhost' }], { keySize: 2048 });
    secure = createHttps({ key: pems.private, cert: pems.cert }, (_request, response) => {
      response.end('ok');
    });
    await new Promise<void>((resolve) => secure.listen(0, '127.0.0.1', resolve));
    url = `https://127.0.0.1:${String((secure.address() as AddressInfo).port)}/`;
  });
  afterAll(() => {
    secure.closeAllConnections();
    secure.close();
  });

  it('Given a certificate that is not trusted, when it runs, then the error is typed tls and carries the Node code', async () => {
    const events = await drain(new HttpAdapter(), context(url));
    expect(events.at(-1)).toMatchObject({ type: 'error', kind: 'tls', code: 'DEPTH_ZERO_SELF_SIGNED_CERT' });
  });

  it('Given verification turned off for the request, when it runs, then it completes and reports the TLS session and the certificate', async () => {
    const events = await drain(new HttpAdapter(), context(url, { verifyTls: false }));
    expect(events.at(-1)).toMatchObject({ type: 'completed' });
    const phases = events.flatMap((event) => (event.type === 'timing' ? [event.phase] : []));
    expect(phases).toEqual(expect.arrayContaining(['connect', 'tls']));
    const head = events.find((event) => event.type === 'headers');
    expect(head).toMatchObject({
      network: {
        tlsProtocol: expect.stringMatching(/^TLSv1\.[23]$/) as string,
        cipher: expect.any(String) as string,
        certificate: { subject: 'localhost', issuer: 'localhost' },
      },
      firstByteMs: expect.any(Number) as number,
    });
  });

  it('Given a plain http request, when it runs, then the addresses are reported and there is no TLS information', async () => {
    const server = await startCorpusServer();
    const events = await drain(new HttpAdapter(), context(`${server.baseUrl}/echo`));
    await server.close();
    const head = events.find((event) => event.type === 'headers');
    expect(head).toMatchObject({ network: { remoteAddress: expect.stringContaining('127.0.0.1:') as string } });
    expect(JSON.stringify(head)).not.toContain('tlsProtocol');
  });

  it('Given an error with and without a code, when the code is read, then it is the code or undefined', () => {
    expect(errorCode(Object.assign(new Error('x'), { code: 'EPROTO' }))).toBe('EPROTO');
    expect(errorCode(new Error('x'))).toBeUndefined();
    expect(errorCode('text')).toBeUndefined();
  });
});
