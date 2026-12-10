import type { Socket } from 'node:net';
import type { ProxyTarget } from '@api-client/execution';
import { startRawServer, startSocksProxy } from '@api-client/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { ProxyError } from './proxy-error.js';
import { isConnectError, openTunnel, proxyAuthorization, proxyUnreachable } from './proxy-tunnel.js';

const proxyAt = (port: number, extra: Partial<ProxyTarget> = {}): ProxyTarget => ({
  type: 'http',
  host: '127.0.0.1',
  port,
  ...extra,
});

const open: { close(): Promise<void> }[] = [];
const track = <T extends { close(): Promise<void> }>(server: T): T => {
  open.push(server);
  return server;
};

afterEach(async () => {
  await Promise.all(open.splice(0).map((server) => server.close()));
});

const failure = async (work: Promise<Socket>): Promise<ProxyError> => {
  try {
    (await work).destroy();
  } catch (error) {
    return error as ProxyError;
  }
  throw new Error('The tunnel was opened.');
};

describe('the tunnel of an HTTP proxy', () => {
  it('Given an answer that arrives in pieces, when the tunnel is opened, then the pieces are put together', async () => {
    const raw = track(
      await startRawServer((socket) => {
        socket.once('data', () => {
          socket.write('HTTP/1.1 200 Conn');
          setTimeout(() => socket.write('ection Established\r\n\r\n'), 20);
        });
      }),
    );
    const tunnel = await openTunnel(proxyAt(raw.port), 'host.test', 443);
    tunnel.destroy();
    expect(tunnel).toBeDefined();
  });

  it('Given the request, when it is sent, then it names the target and an IPv6 address is written in brackets', async () => {
    let received = '';
    const raw = track(
      await startRawServer((socket) => {
        socket.once('data', (chunk: Buffer) => {
          received = chunk.toString();
          socket.write('HTTP/1.1 200 OK\r\n\r\n');
        });
      }),
    );
    (await openTunnel(proxyAt(raw.port, { username: 'ann', password: 'pw' }), '::1', 8443)).destroy();
    expect(received).toContain('CONNECT [::1]:8443 HTTP/1.1\r\nHost: [::1]:8443\r\n');
    expect(received).toContain(`Proxy-Authorization: Basic ${Buffer.from('ann:pw').toString('base64')}\r\n`);
  });

  it('Given an answer that is not HTTP, when the tunnel is opened, then it fails with a rejection that says so', async () => {
    const raw = track(
      await startRawServer((socket) => {
        socket.once('data', () => socket.write('garbage that ends\r\n\r\n'));
      }),
    );
    const error = await failure(openTunnel(proxyAt(raw.port), 'host.test', 443));
    expect(error).toMatchObject({
      code: 'PROXY_REJECTED',
      message: expect.stringContaining('not answer with an HTTP') as string,
    });
  });

  it('Given a proxy that does not answer in time, when the tunnel is opened, then it fails as unreachable', async () => {
    const raw = track(await startRawServer(() => undefined));
    const error = await failure(openTunnel(proxyAt(raw.port), 'host.test', 443, 50));
    expect(error).toMatchObject({
      code: 'PROXY_UNREACHABLE',
      message: expect.stringContaining('did not answer') as string,
    });
  });
});

describe('the tunnel of a SOCKS proxy', () => {
  it('Given a SOCKS proxy that does not answer in time, when the tunnel is opened, then it fails as a SOCKS failure', async () => {
    const proxy = track(await startSocksProxy({ version: 5, hang: true }));
    const error = await failure(openTunnel(proxyAt(proxy.port, { type: 'socks5' }), 'host.test', 443, 50));
    expect(error).toMatchObject({ code: 'PROXY_SOCKS_FAILED' });
  });
});

describe('what a proxy failure says', () => {
  it('Given errors of the connection, when they are classified, then the code is read from the error or from its message', () => {
    expect(isConnectError(Object.assign(new Error('x'), { code: 'ECONNREFUSED' }))).toBe(true);
    expect(isConnectError(new Error('connect ENOTFOUND proxy.test'))).toBe(true);
    expect(isConnectError(Object.assign(new Error('x'), { code: 'ECONNRESET' }))).toBe(false);
    expect(isConnectError('text')).toBe(false);
    expect(isConnectError(null)).toBe(false);
  });

  it('Given an unreachable proxy, when the error is made, then it names the proxy and the code when there is one, and no credentials', () => {
    const proxy = proxyAt(3128, { username: 'ann', password: 'pw' });
    const withCode = proxyUnreachable(proxy, Object.assign(new Error('x'), { code: 'ECONNREFUSED' }));
    expect(withCode.message).toBe('Could not connect to the proxy 127.0.0.1:3128 (ECONNREFUSED).');
    expect(proxyUnreachable(proxy, new Error('x')).message).toBe('Could not connect to the proxy 127.0.0.1:3128.');
    expect(withCode.message).not.toContain('pw');
  });

  it('Given a proxy with and without credentials, when the header is made, then only credentials give one', () => {
    expect(proxyAuthorization(proxyAt(1))).toBeUndefined();
    expect(proxyAuthorization(proxyAt(1, { username: 'ann' }))).toBe(`Basic ${Buffer.from('ann:').toString('base64')}`);
  });
});
