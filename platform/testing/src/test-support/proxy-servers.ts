import {
  createServer,
  request as httpRequest,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http';
import { connect, createServer as createTcp, type AddressInfo, type Server as TcpServer, type Socket } from 'node:net';

/** A proxy the tests run requests through; it records what it was asked for. */
export interface TestProxy {
  readonly port: number;
  /** One line per request: `GET http://host:port/path` for a plain request, `CONNECT host:port` for a tunnel. */
  readonly seen: string[];
  /** The Proxy-Authorization header of each request, as it was sent. */
  readonly authorizations: (string | undefined)[];
  close(): Promise<void>;
}

/** What a proxy does with a request, apart from forwarding it. */
export interface HttpProxyOptions {
  /** `user:password` that every request must present; without it the proxy answers 407. */
  readonly credentials?: string;
  /** Answers every CONNECT with this status instead of opening a tunnel. */
  readonly refuseConnect?: number;
  /** Closes every CONNECT without an answer. */
  readonly dropConnect?: boolean;
  /** Never answers a CONNECT; the sockets are closed with the proxy. */
  readonly hangConnect?: boolean;
  /** Answers a CONNECT only after this many milliseconds. */
  readonly delayConnectMs?: number;
}

const expected = (credentials: string | undefined): string | undefined =>
  credentials === undefined ? undefined : `Basic ${Buffer.from(credentials).toString('base64')}`;

const portOf = (server: Server | TcpServer): number => (server.address() as AddressInfo).port;

const listen = (server: Server | TcpServer): Promise<void> =>
  new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

function closer(server: Server | TcpServer, sockets: Set<Socket>): () => Promise<void> {
  return () =>
    new Promise((resolve) => {
      for (const socket of sockets) socket.destroy();
      server.close(() => {
        resolve();
      });
    });
}

/** Forwards a plain request given in absolute form to the host it names. */
function forward(request: IncomingMessage, response: ServerResponse): void {
  const target = new URL(String(request.url));
  const upstream = httpRequest(
    {
      host: target.hostname,
      port: target.port,
      method: request.method,
      path: `${target.pathname}${target.search}`,
      headers: request.headers,
    },
    (answer) => {
      response.writeHead(Number(answer.statusCode), answer.headers);
      answer.pipe(response);
    },
  );
  upstream.on('error', () => response.destroy());
  request.pipe(upstream);
}

/** An HTTP proxy: plain requests are forwarded, CONNECT opens a tunnel. */
export async function startHttpProxy(options: HttpProxyOptions = {}): Promise<TestProxy> {
  const seen: string[] = [];
  const authorizations: (string | undefined)[] = [];
  const sockets = new Set<Socket>();
  const required = expected(options.credentials);
  const server = createServer((request, response) => {
    seen.push(`${String(request.method)} ${String(request.url)}`);
    authorizations.push(request.headers['proxy-authorization']);
    if (required !== undefined && request.headers['proxy-authorization'] !== required) {
      response.writeHead(407, { 'proxy-authenticate': 'Basic realm="test"' });
      response.end();
      return;
    }
    forward(request, response);
  });
  server.on('connection', (socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
  });
  server.on('connect', (request, client: Socket, head) => {
    seen.push(`CONNECT ${String(request.url)}`);
    authorizations.push(request.headers['proxy-authorization']);
    const reply = (status: number, text: string): void => {
      client.write(`HTTP/1.1 ${String(status)} ${text}\r\n\r\n`);
    };
    if (options.hangConnect === true) return;
    if (options.dropConnect === true) {
      client.destroy();
      return;
    }
    if (options.refuseConnect !== undefined) {
      reply(options.refuseConnect, 'Refused');
      client.end();
      return;
    }
    if (required !== undefined && request.headers['proxy-authorization'] !== required) {
      reply(407, 'Proxy Authentication Required');
      client.end();
      return;
    }
    const [host = '', port = ''] = String(request.url).split(':');
    const upstream = connect(Number(port), host, () => {
      setTimeout(() => {
        reply(200, 'Connection Established');
        upstream.write(head);
        upstream.pipe(client);
        client.pipe(upstream);
      }, options.delayConnectMs ?? 0);
    });
    upstream.on('error', () => client.destroy());
    client.on('error', () => upstream.destroy());
  });
  await listen(server);
  return { port: portOf(server), seen, authorizations, close: closer(server, sockets) };
}

/** What a SOCKS proxy does with a request, apart from forwarding it. */
export interface SocksProxyOptions {
  readonly version: 4 | 5;
  /** SOCKS5 only: the user name and password that are required. */
  readonly credentials?: { readonly username: string; readonly password: string };
  /** Refuses every connection request. */
  readonly refuse?: boolean;
  /** Never answers; the sockets are closed with the proxy. */
  readonly hang?: boolean;
}

/** What a SOCKS proxy saw: the destinations, and the user ids or credentials the client gave. */
export interface TestSocksProxy extends TestProxy {
  readonly identities: string[];
}

const next = (socket: Socket): Promise<Buffer> =>
  new Promise((resolve) => {
    socket.once('data', (chunk: Buffer) => {
      resolve(chunk);
    });
  });

const tunnel = (client: Socket, host: string, port: number, reply: () => void): void => {
  const upstream = connect(port, host, () => {
    reply();
    upstream.pipe(client);
    client.pipe(upstream);
  });
  upstream.on('error', () => client.destroy());
  client.on('error', () => upstream.destroy());
};

/** The destination of a SOCKS5 request: an address type, the address and the port. */
function socks5Destination(request: Buffer): { host: string; port: number } {
  const type = request.readUInt8(3);
  if (type === 3) {
    const length = request.readUInt8(4);
    return { host: request.toString('utf8', 5, 5 + length), port: request.readUInt16BE(5 + length) };
  }
  const size = type === 1 ? 4 : 16;
  const raw = [...request.subarray(4, 4 + size)];
  const host = type === 1 ? raw.join('.') : raw.map((byte) => byte.toString(16)).join(':');
  return { host, port: request.readUInt16BE(4 + size) };
}

async function socks5(client: Socket, proxy: TestSocksProxy, options: SocksProxyOptions): Promise<void> {
  await next(client);
  const { credentials } = options;
  client.write(Buffer.from([5, credentials === undefined ? 0 : 2]));
  if (credentials !== undefined) {
    const login = await next(client);
    const userLength = login.readUInt8(1);
    const passwordLength = login.readUInt8(2 + userLength);
    const user = login.toString('utf8', 2, 2 + userLength);
    const password = login.toString('utf8', 3 + userLength, 3 + userLength + passwordLength);
    proxy.identities.push(`${user}:${password}`);
    const accepted = user === credentials.username && password === credentials.password;
    client.write(Buffer.from([1, accepted ? 0 : 1]));
    if (!accepted) {
      client.end();
      return;
    }
  }
  const { host, port } = socks5Destination(await next(client));
  proxy.seen.push(`connect ${host}:${String(port)}`);
  if (options.refuse === true) {
    client.write(Buffer.from([5, 2, 0, 1, 0, 0, 0, 0, 0, 0]));
    client.end();
    return;
  }
  tunnel(client, host, port, () => client.write(Buffer.from([5, 0, 0, 1, 0, 0, 0, 0, 0, 0])));
}

async function socks4(client: Socket, proxy: TestSocksProxy, options: SocksProxyOptions): Promise<void> {
  const request = await next(client);
  const port = request.readUInt16BE(2);
  const parts = [...request.subarray(4, 8)];
  const tail = request.subarray(8);
  const userEnd = tail.indexOf(0);
  proxy.identities.push(tail.toString('utf8', 0, userEnd));
  const named = parts[0] === 0 && parts[1] === 0 && parts[2] === 0;
  const host = named ? tail.toString('utf8', userEnd + 1, tail.length - 1) : parts.join('.');
  proxy.seen.push(`connect ${host}:${String(port)}`);
  if (options.refuse === true) {
    client.write(Buffer.from([0, 0x5b, 0, 0, 0, 0, 0, 0]));
    client.end();
    return;
  }
  tunnel(client, host, port, () => client.write(Buffer.from([0, 0x5a, 0, 0, 0, 0, 0, 0])));
}

/** A SOCKS4 (with the 4a extension for host names) or SOCKS5 proxy. */
export async function startSocksProxy(options: SocksProxyOptions): Promise<TestSocksProxy> {
  const seen: string[] = [];
  const sockets = new Set<Socket>();
  const proxy: TestSocksProxy = { port: 0, seen, authorizations: [], identities: [], close: () => Promise.resolve() };
  const server = createTcp((client) => {
    sockets.add(client);
    client.on('close', () => sockets.delete(client));
    client.on('error', () => undefined);
    if (options.hang === true) return;
    void (options.version === 5 ? socks5 : socks4)(client, proxy, options);
  });
  await listen(server);
  return { ...proxy, port: portOf(server), close: closer(server, sockets) };
}

/** A TCP server that writes the given bytes to every client as soon as it connects, then keeps the socket open. */
export async function startRawServer(
  bytes: string | ((socket: Socket) => void),
): Promise<{ readonly port: number; close(): Promise<void> }> {
  const sockets = new Set<Socket>();
  const server = createTcp((socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => undefined);
    if (typeof bytes === 'string') socket.write(bytes);
    else bytes(socket);
  });
  await listen(server);
  return { port: portOf(server), close: closer(server, sockets) };
}
