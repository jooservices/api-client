import { connect, type Socket } from 'node:net';
import type { ProxyTarget } from '@api-client/execution';
import { SocksClient } from 'socks';
import { errorMessage } from './error-map.js';
import { ProxyError } from './proxy-error.js';

/** How long the proxy has to answer a request to open a tunnel. */
const TUNNEL_TIMEOUT_MS = 30_000;

const CONNECT_ERRORS = ['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'EHOSTUNREACH', 'ENETUNREACH', 'ETIMEDOUT'];

/** The Node code of a failure to connect: a property of the error, or named in the message (the SOCKS client wraps it). */
function connectCode(error: unknown): string | undefined {
  const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : '';
  const message = error instanceof Error ? error.message : '';
  return CONNECT_ERRORS.find((name) => name === code || message.includes(name));
}

/** True for the errors that mean the connection to the proxy itself could not be made. */
export const isConnectError = (error: unknown): boolean => connectCode(error) !== undefined;

/** The error for a proxy that cannot be reached; the message names the proxy and never its credentials. */
export function proxyUnreachable(proxy: ProxyTarget, error: unknown): ProxyError {
  const code = connectCode(error);
  return new ProxyError(
    'PROXY_UNREACHABLE',
    `Could not connect to the proxy ${proxy.host}:${String(proxy.port)}${code === undefined ? '' : ` (${code})`}.`,
  );
}

/** The Proxy-Authorization header of the proxy, when it has credentials (Basic, as BR FR-NET-02-3 says). */
export function proxyAuthorization(proxy: ProxyTarget): string | undefined {
  if (proxy.username === undefined) return undefined;
  return `Basic ${Buffer.from(`${proxy.username}:${proxy.password ?? ''}`).toString('base64')}`;
}

const authority = (host: string, port: number): string => `${host.includes(':') ? `[${host}]` : host}:${String(port)}`;

function connectRequest(proxy: ProxyTarget, host: string, port: number): string {
  const target = authority(host, port);
  const credentials = proxyAuthorization(proxy);
  return [
    `CONNECT ${target} HTTP/1.1`,
    `Host: ${target}`,
    ...(credentials === undefined ? [] : [`Proxy-Authorization: ${credentials}`]),
    '',
    '',
  ].join('\r\n');
}

/** The error for the answer of a proxy that did not open the tunnel; `undefined` when it was not an HTTP answer. */
function rejection(status: number | undefined): ProxyError {
  if (status === undefined) return new ProxyError('PROXY_REJECTED', 'The proxy did not answer with an HTTP response.');
  return status === 407
    ? new ProxyError('PROXY_AUTH_REQUIRED', 'The proxy asked for a user name and password that were not accepted.')
    : new ProxyError('PROXY_REJECTED', `The proxy refused to open the connection (status ${String(status)}).`);
}

/** Opens a tunnel with the CONNECT method of an HTTP proxy; the socket that comes back is the connection to the host. */
function viaHttp(proxy: ProxyTarget, host: string, port: number, timeoutMs: number): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = connect({ host: proxy.host, port: proxy.port });
    let answer = Buffer.alloc(0);
    const stop = (error: ProxyError): void => {
      socket.destroy();
      reject(error);
    };
    const onData = (chunk: Buffer): void => {
      answer = Buffer.concat([answer, chunk]);
      const end = answer.indexOf('\r\n\r\n');
      if (end === -1) return;
      const code = /^HTTP\/1\.[01] (\d{3})/.exec(answer.toString('latin1', 0, end))?.[1];
      const status = code === undefined ? undefined : Number(code);
      if (status !== 200) {
        stop(rejection(status));
        return;
      }
      socket.off('data', onData);
      socket.off('error', onError);
      socket.off('close', onClose);
      socket.setTimeout(0);
      resolve(socket);
    };
    const onError = (error: unknown): void => {
      stop(proxyUnreachable(proxy, error));
    };
    const onClose = (): void => {
      stop(new ProxyError('PROXY_REJECTED', 'The proxy closed the connection before it opened the tunnel.'));
    };
    socket.setTimeout(timeoutMs, () => {
      stop(new ProxyError('PROXY_UNREACHABLE', `The proxy ${proxy.host}:${String(proxy.port)} did not answer.`));
    });
    socket.on('data', onData);
    socket.once('error', onError);
    socket.once('close', onClose);
    socket.once('connect', () => {
      socket.write(connectRequest(proxy, host, port));
    });
  });
}

/** Opens a tunnel through a SOCKS4 or SOCKS5 proxy (the `socks` package speaks the protocol). */
async function viaSocks(proxy: ProxyTarget, host: string, port: number, timeoutMs: number): Promise<Socket> {
  try {
    const { socket } = await SocksClient.createConnection({
      command: 'connect',
      timeout: timeoutMs,
      destination: { host, port },
      proxy: {
        host: proxy.host,
        port: proxy.port,
        type: proxy.type === 'socks4' ? 4 : 5,
        ...(proxy.username === undefined ? {} : { userId: proxy.username }),
        ...(proxy.password === undefined ? {} : { password: proxy.password }),
      },
    });
    return socket;
  } catch (error) {
    if (isConnectError(error)) throw proxyUnreachable(proxy, error);
    throw new ProxyError(
      'PROXY_SOCKS_FAILED',
      `The SOCKS proxy ${proxy.host}:${String(proxy.port)} refused the connection: ${errorMessage(error)}`,
    );
  }
}

/** A connection to `host` and `port` made through the proxy; a failure is a ProxyError. */
export function openTunnel(
  proxy: ProxyTarget,
  host: string,
  port: number,
  timeoutMs = TUNNEL_TIMEOUT_MS,
): Promise<Socket> {
  return proxy.type === 'http' ? viaHttp(proxy, host, port, timeoutMs) : viaSocks(proxy, host, port, timeoutMs);
}
