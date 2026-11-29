import { createServer, type RequestListener } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface LocalServer {
  readonly base: string;
  close(): void;
}

/** Starts an HTTP server on a free local port with the given handler. */
export async function listen(handler: RequestListener): Promise<LocalServer> {
  const http = createServer(handler);
  await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve));
  return {
    base: `http://127.0.0.1:${String((http.address() as AddressInfo).port)}`,
    close: () => {
      http.closeAllConnections();
      http.close();
    },
  };
}
