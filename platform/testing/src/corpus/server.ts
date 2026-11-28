import { createHash } from 'node:crypto';
import { fixture } from './fixtures.js';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface CorpusServer {
  readonly baseUrl: string;
  /** Resolves when a request for the path next arrives, so a test can act while it is in flight. */
  nextRequest(path: string): Promise<void>;
  close(): Promise<void>;
}

const read = async (request: IncomingMessage): Promise<string> => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk as Uint8Array));
  return Buffer.concat(chunks).toString('utf8');
};

const CHUNK = Buffer.alloc(64 * 1024, 97);

/** Writes the given number of megabytes in 64 KiB chunks, waiting for the socket to drain, without keeping them. */
async function streamMegabytes(response: ServerResponse, megabytes: number): Promise<void> {
  response.setHeader('content-type', 'application/octet-stream');
  response.setHeader('content-length', String(megabytes * 1024 * 1024));
  for (let sent = 0; sent < megabytes * 16; sent++) {
    await new Promise<void>((resolve) =>
      response.write(CHUNK, () => {
        resolve();
      }),
    );
  }
  response.end();
}

const NONCE = createHash('md5').update('api-client-corpus').digest('hex');

const digestChallenge = (response: ServerResponse): void => {
  response.writeHead(401, { 'www-authenticate': `Digest realm="corpus", qop="auth", nonce="${NONCE}", algorithm=MD5` });
  response.end();
};

const redirect = (response: ServerResponse): void => {
  response.writeHead(302, { location: '/echo' });
  response.end();
};

const echo = (request: IncomingMessage, response: ServerResponse, url: URL, body: string): void => {
  response.setHeader('content-type', 'application/json');
  response.end(
    JSON.stringify({ method: request.method, path: url.pathname, query: url.search, headers: request.headers, body }),
  );
};

const sendFixture = (request: IncomingMessage, response: ServerResponse, url: URL): void => {
  const found = fixture(
    url.pathname.slice('/fixture/'.length),
    String(request.headers.host),
    Number(url.searchParams.get('mb') ?? '1'),
  );
  response.writeHead(found === undefined ? 404 : 200, { 'content-type': found?.type ?? 'text/plain' });
  response.end(found?.body ?? 'No such fixture');
};

interface Exchange {
  readonly request: IncomingMessage;
  readonly response: ServerResponse;
  readonly url: URL;
  readonly body: string;
}

const delayed = ({ request, response, url, body }: Exchange): void => {
  setTimeout(
    () => {
      echo(request, response, url, body);
    },
    Number(url.searchParams.get('ms') ?? '100'),
  );
};

const cookie = ({ request, response, url, body }: Exchange): void => {
  response.setHeader('set-cookie', ['session=abc123; Path=/']);
  echo(request, response, url, body);
};

const HANDLERS: Readonly<Record<string, (exchange: Exchange) => void | Promise<void>>> = {
  '/redirect': ({ response }) => {
    redirect(response);
  },
  '/stream': ({ response, url }) => streamMegabytes(response, Number(url.searchParams.get('mb') ?? '1')),
  '/delay': delayed,
  '/cookie': cookie,
};

const isDigestChallenge = ({ request, url }: Exchange): boolean =>
  url.pathname === '/digest' && !(request.headers.authorization ?? '').startsWith('Digest ');

/** One handler per path; anything else is echoed. */
async function route(exchange: Exchange): Promise<void> {
  const { request, response, url, body } = exchange;
  const handler = HANDLERS[url.pathname];
  if (isDigestChallenge(exchange)) digestChallenge(response);
  else if (url.pathname.startsWith('/fixture/')) sendFixture(request, response, url);
  else if (handler === undefined) echo(request, response, url, body);
  else await handler(exchange);
}

/** A local HTTP server with the few behaviours the corpus needs: echo, digest challenge, cookies, delay and redirect. */
export async function startCorpusServer(): Promise<CorpusServer> {
  const waiting = new Map<string, (() => void)[]>();
  const server: Server = createServer((request, response) => {
    void (async () => {
      const url = new URL(String(request.url), 'http://localhost');
      for (const resolve of waiting.get(url.pathname) ?? []) resolve();
      waiting.delete(url.pathname);
      await route({ request, response, url, body: await read(request) });
    })();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    nextRequest: (path) =>
      new Promise<void>((resolve) => {
        waiting.set(path, [...(waiting.get(path) ?? []), resolve]);
      }),
    baseUrl: `http://127.0.0.1:${String(port)}`,
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => {
          resolve();
        });
      }),
  };
}
