import { connect as http2Connect, type OutgoingHttpHeaders } from 'node:http2';
import { request as httpRequest, type ClientRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { isIP, type Socket } from 'node:net';
import type { Readable } from 'node:stream';
import { connect as tlsConnect } from 'node:tls';
import type { Header, HttpOptions, ProxyTarget } from '@api-client/execution';
import { isConnectError, openTunnel, proxyAuthorization, proxyUnreachable } from './proxy-tunnel.js';
import { headersOfHttp2, headersOfRaw } from './response-info.js';
import type { Hop } from './redirect.js';
import type { TlsOptions } from './tls-options.js';

/** A response whose head has arrived: the body is a stream that is read at the pace of the consumer. */
export interface Incoming {
  readonly statusCode: number;
  readonly statusMessage: string;
  readonly httpVersion: string;
  readonly headers: Header[];
  readonly body: Readable;
  readonly socket: Socket;
}

export interface TransportHandlers {
  /** The connection exists (HTTP/1 and the TLS handshake of `auto`): the timings of its phases are read from it. */
  readonly onSocket: (socket: Socket) => void;
  readonly onResponse: (incoming: Incoming) => void;
  /** Any failure, before or after the response head. */
  readonly onError: (error: unknown) => void;
}

export interface TransportSettings {
  readonly http: HttpOptions;
  readonly tls: TlsOptions;
  /** The proxy this hop goes through; absent for a direct connection. */
  readonly proxy?: ProxyTarget;
}

/** Stops the request and drops its connection. */
export type Destroy = () => void;

/** Connection specific headers have no place in HTTP/2. */
const FORBIDDEN_IN_HTTP2: ReadonlySet<string> = new Set([
  'connection',
  'keep-alive',
  'proxy-connection',
  'transfer-encoding',
  'upgrade',
  'host',
]);

const isHttps = (url: URL): boolean => url.protocol === 'https:';

const hostOf = (url: URL): string => url.hostname.replace(/^\[|\]$/g, '');

/** Node adds no default headers when the list is given as an array, so Host is added unless the user set it. */
function withHost(hop: Hop): string[] {
  const hasHost = hop.headers.some((header) => header.name.toLowerCase() === 'host');
  const sent = hasHost ? hop.headers : [{ name: 'Host', value: hop.url.host }, ...hop.headers];
  return sent.flatMap((header) => [header.name, header.value]);
}

/** Wires a request to the handlers: the connection, the response head, a failure; the body is sent and it can be stopped. */
function attach(request: ClientRequest, hop: Hop, handlers: TransportHandlers, socket: Socket | undefined): Destroy {
  if (socket === undefined) request.on('socket', handlers.onSocket);
  request.on('response', (response) => {
    handlers.onResponse({
      statusCode: Number(response.statusCode),
      statusMessage: String(response.statusMessage),
      httpVersion: response.httpVersion,
      headers: headersOfRaw(response.rawHeaders),
      body: response,
      socket: response.socket,
    });
  });
  request.on('error', handlers.onError);
  request.end(hop.body);
  return () => {
    request.destroy();
  };
}

function http1(hop: Hop, settings: TransportSettings, handlers: TransportHandlers, socket?: Socket): Destroy {
  const send = isHttps(hop.url) ? httpsRequest : httpRequest;
  const request = send(hop.url, {
    method: hop.method,
    headers: withHost(hop),
    ...settings.tls,
    ...(settings.http.strictParser ? {} : { insecureHTTPParser: true }),
    ...(socket === undefined ? {} : { createConnection: () => socket }),
  });
  return attach(request, hop, handlers, socket);
}

/** A plain HTTP request through an HTTP proxy: the proxy gets the whole address and makes the request itself. */
function http1ViaProxy(
  hop: Hop,
  settings: TransportSettings,
  proxy: ProxyTarget,
  handlers: TransportHandlers,
): Destroy {
  const credentials = proxyAuthorization(proxy);
  const request = httpRequest({
    host: proxy.host,
    port: proxy.port,
    method: hop.method,
    path: `${hop.url.origin}${hop.url.pathname}${hop.url.search}`,
    headers: [...withHost(hop), ...(credentials === undefined ? [] : ['Proxy-Authorization', credentials])],
    ...(settings.http.strictParser ? {} : { insecureHTTPParser: true }),
  });
  // An error of the connection itself, before any answer, is a failure of the proxy.
  return attach(
    request,
    hop,
    {
      ...handlers,
      onError: (error) => {
        handlers.onError(isConnectError(error) ? proxyUnreachable(proxy, error) : error);
      },
    },
    undefined,
  );
}

/** HTTP/2 headers: lower-case names, a header that is written twice becomes a list, Host becomes :authority. */
function http2Headers(hop: Hop): OutgoingHttpHeaders {
  const headers: OutgoingHttpHeaders = {
    ':method': hop.method,
    ':path': `${hop.url.pathname}${hop.url.search}`,
    ':scheme': hop.url.protocol.replace(':', ''),
    ':authority': hop.headers.find((header) => header.name.toLowerCase() === 'host')?.value ?? hop.url.host,
  };
  for (const header of hop.headers) {
    const name = header.name.toLowerCase();
    if (FORBIDDEN_IN_HTTP2.has(name)) continue;
    const previous = headers[name];
    headers[name] = previous === undefined ? header.value : [...[previous].flat().map(String), header.value];
  }
  return headers;
}

function http2(hop: Hop, settings: TransportSettings, handlers: TransportHandlers, socket?: Socket): Destroy {
  const session = http2Connect(
    hop.url.origin,
    socket === undefined ? settings.tls : { createConnection: () => socket },
  );
  session.on('error', handlers.onError);
  const stream = session.request(http2Headers(hop), { endStream: hop.body === undefined });
  stream.on('response', (headers) => {
    handlers.onResponse({
      statusCode: Number(headers[':status']),
      statusMessage: '',
      httpVersion: '2.0',
      headers: headersOfHttp2(headers),
      body: stream,
      socket: socket ?? session.socket,
    });
  });
  stream.on('error', handlers.onError);
  stream.on('close', () => {
    session.close();
  });
  if (hop.body !== undefined) stream.end(hop.body);
  return () => {
    stream.destroy();
    session.destroy();
  };
}

const portOf = (url: URL): number => Number(url.port) || (isHttps(url) ? 443 : 80);

/** The protocols offered in the handshake: both for `auto`, the one the user chose otherwise. */
const alpnOf = (httpVersion: HttpOptions['httpVersion']): string[] =>
  httpVersion === 'http1' ? ['http/1.1'] : httpVersion === 'http2' ? ['h2'] : ['h2', 'http/1.1'];

/**
 * TLS to an https URL: the server picks HTTP/2 or HTTP/1.1 during the handshake (ALPN). Through a proxy the handshake runs
 * over the tunnel the proxy opened.
 */
function negotiate(hop: Hop, settings: TransportSettings, handlers: TransportHandlers, tunnel?: Socket): Destroy {
  const host = hostOf(hop.url);
  const socket = tlsConnect({
    host,
    port: portOf(hop.url),
    ...(isIP(host) === 0 ? { servername: host } : {}),
    ALPNProtocols: alpnOf(settings.http.httpVersion),
    ...(tunnel === undefined ? {} : { socket: tunnel }),
    ...settings.tls,
  });
  handlers.onSocket(socket);
  let destroy: Destroy = () => {
    socket.destroy();
  };
  socket.once('error', handlers.onError);
  socket.once('secureConnect', () => {
    socket.removeListener('error', handlers.onError);
    const http2Chosen = settings.http.httpVersion === 'http2' || socket.alpnProtocol === 'h2';
    destroy = http2Chosen ? http2(hop, settings, handlers, socket) : http1(hop, settings, handlers, socket);
  });
  return () => {
    destroy();
  };
}

/** A request whose connection is a tunnel the proxy opens first; stopping it before the tunnel exists drops the tunnel. */
function tunnelled(hop: Hop, settings: TransportSettings, proxy: ProxyTarget, handlers: TransportHandlers): Destroy {
  let cancelled = false;
  let destroy: Destroy = () => undefined;
  openTunnel(proxy, hostOf(hop.url), portOf(hop.url)).then(
    (tunnel) => {
      if (cancelled) tunnel.destroy();
      else if (isHttps(hop.url)) destroy = negotiate(hop, settings, handlers, tunnel);
      else if (settings.http.httpVersion === 'http2') destroy = http2(hop, settings, handlers, tunnel);
      else destroy = http1(hop, settings, handlers, tunnel);
    },
    (error: unknown) => {
      if (!cancelled) handlers.onError(error);
    },
  );
  return () => {
    cancelled = true;
    destroy();
  };
}

/** Starts one request through the proxy: asked for the whole address when the URL is plain http, else through a tunnel. */
function throughProxy(hop: Hop, settings: TransportSettings, proxy: ProxyTarget, handlers: TransportHandlers): Destroy {
  const direct = proxy.type === 'http' && !isHttps(hop.url) && settings.http.httpVersion !== 'http2';
  return direct ? http1ViaProxy(hop, settings, proxy, handlers) : tunnelled(hop, settings, proxy, handlers);
}

/** Starts one request on the transport the HTTP version setting asks for; returns the function that stops it. */
export function openHop(hop: Hop, settings: TransportSettings, handlers: TransportHandlers): Destroy {
  const { httpVersion } = settings.http;
  if (settings.proxy !== undefined) return throughProxy(hop, settings, settings.proxy, handlers);
  if (httpVersion === 'http2') return http2(hop, settings, handlers);
  if (httpVersion === 'auto' && isHttps(hop.url)) return negotiate(hop, settings, handlers);
  return http1(hop, settings, handlers);
}
