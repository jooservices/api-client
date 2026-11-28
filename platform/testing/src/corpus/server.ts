import { createHash } from 'node:crypto';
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

/** One handler per path; anything else is echoed. */
async function route(request: IncomingMessage, response: ServerResponse, url: URL, body: string): Promise<void> {
  if (url.pathname === '/digest' && !(request.headers.authorization ?? '').startsWith('Digest ')) {
    digestChallenge(response);
  } else if (url.pathname === '/redirect') {
    redirect(response);
  } else if (url.pathname === '/stream') {
    await streamMegabytes(response, Number(url.searchParams.get('mb') ?? '1'));
  } else if (url.pathname === '/delay') {
    setTimeout(
      () => {
        echo(request, response, url, body);
      },
      Number(url.searchParams.get('ms') ?? '100'),
    );
  } else {
    if (url.pathname === '/cookie') response.setHeader('set-cookie', ['session=abc123; Path=/']);
    echo(request, response, url, body);
  }
}

/** A local HTTP server with the few behaviours the corpus needs: echo, digest challenge, cookies, delay and redirect. */
export async function startCorpusServer(): Promise<CorpusServer> {
  const waiting = new Map<string, (() => void)[]>();
  const server: Server = createServer((request, response) => {
    void (async () => {
      const url = new URL(String(request.url), 'http://localhost');
      for (const resolve of waiting.get(url.pathname) ?? []) resolve();
      waiting.delete(url.pathname);
      await route(request, response, url, await read(request));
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
