import { connect as http2Connect, type OutgoingHttpHeaders } from 'node:http2';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { isIP, type Socket } from 'node:net';
import type { Readable } from 'node:stream';
import { connect as tlsConnect, type TLSSocket } from 'node:tls';
import type { Header, HttpOptions } from '@api-client/execution';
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

function http1(hop: Hop, settings: TransportSettings, handlers: TransportHandlers, socket?: TLSSocket): Destroy {
  const send = isHttps(hop.url) ? httpsRequest : httpRequest;
  const request = send(hop.url, {
    method: hop.method,
    headers: withHost(hop),
    ...settings.tls,
    ...(settings.http.strictParser ? {} : { insecureHTTPParser: true }),
    ...(socket === undefined ? {} : { createConnection: () => socket }),
  });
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

function http2(hop: Hop, settings: TransportSettings, handlers: TransportHandlers, socket?: TLSSocket): Destroy {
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

/** `auto` over TLS: the server picks HTTP/2 or HTTP/1.1 during the handshake (ALPN). */
function negotiate(hop: Hop, settings: TransportSettings, handlers: TransportHandlers): Destroy {
  const host = hostOf(hop.url);
  const socket = tlsConnect({
    host,
    port: Number(hop.url.port) || 443,
    ...(isIP(host) === 0 ? { servername: host } : {}),
    ALPNProtocols: ['h2', 'http/1.1'],
    ...settings.tls,
  });
  handlers.onSocket(socket);
  let destroy: Destroy = () => {
    socket.destroy();
  };
  socket.once('error', handlers.onError);
  socket.once('secureConnect', () => {
    socket.removeListener('error', handlers.onError);
    destroy =
      socket.alpnProtocol === 'h2' ? http2(hop, settings, handlers, socket) : http1(hop, settings, handlers, socket);
  });
  return () => {
    destroy();
  };
}

/** Starts one request on the transport the HTTP version setting asks for; returns the function that stops it. */
export function openHop(hop: Hop, settings: TransportSettings, handlers: TransportHandlers): Destroy {
  const { httpVersion } = settings.http;
  if (httpVersion === 'http2') return http2(hop, settings, handlers);
  if (httpVersion === 'auto' && isHttps(hop.url)) return negotiate(hop, settings, handlers);
  return http1(hop, settings, handlers);
}
