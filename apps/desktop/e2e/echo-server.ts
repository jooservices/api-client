import { createServer, type IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';

interface Received {
  readonly headers: IncomingHttpHeaders;
  readonly bytes: Buffer;
}

export interface EchoServer {
  readonly base: string;
  /** The headers and the exact bytes of the last request. */
  readonly last: () => Received;
  readonly close: () => void;
}

/** A local server that keeps what it received and answers `ok`. */
export async function echoServer(): Promise<EchoServer> {
  let received: Received = { headers: {}, bytes: Buffer.alloc(0) };
  const http = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => {
      received = { headers: request.headers, bytes: Buffer.concat(chunks) };
      response.end('ok');
    });
  });
  await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve));
  return {
    base: `http://127.0.0.1:${String((http.address() as AddressInfo).port)}`,
    last: () => received,
    close: () => {
      http.closeAllConnections();
      http.close();
    },
  };
}
