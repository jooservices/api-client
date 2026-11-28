export interface Port {
  postMessage(message: unknown): void;
  onMessage(listener: (message: unknown) => void): void;
}

type Message =
  | { kind: 'request'; id: number; payload: unknown }
  | { kind: 'response'; id: number; ok: true; value: unknown }
  | { kind: 'response'; id: number; ok: false; error: string }
  | { kind: 'cancel'; id: number };

interface Pending {
  resolve(value: unknown): void;
  reject(reason: Error): void;
}

export class CancelledError extends Error {
  public constructor() {
    super('The request was cancelled.');
    this.name = 'CancelledError';
  }
}

/** Caller side: requests carry an identifier, so a late or duplicate response is matched or dropped, never shown. */
export class RequestChannel {
  private nextId = 1;
  private readonly pending = new Map<number, Pending>();

  public constructor(private readonly port: Port) {
    port.onMessage((message) => {
      this.receive(message as Message);
    });
  }

  public request<T>(payload: unknown, signal?: AbortSignal): Promise<T> {
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      if (signal?.aborted === true) {
        reject(new CancelledError());
        return;
      }
      this.pending.set(id, { resolve: resolve, reject });
      signal?.addEventListener('abort', () => {
        if (this.pending.delete(id)) {
          this.port.postMessage({ kind: 'cancel', id } satisfies Message);
          reject(new CancelledError());
        }
      });
      this.port.postMessage({ kind: 'request', id, payload } satisfies Message);
    });
  }

  private receive(message: Message): void {
    if (message.kind !== 'response') return;
    const waiting = this.pending.get(message.id);
    if (waiting === undefined) return;
    this.pending.delete(message.id);
    if (message.ok) waiting.resolve(message.value);
    else waiting.reject(new Error(message.error));
  }
}

export type Handler = (payload: unknown, signal: AbortSignal) => Promise<unknown>;

/** Worker side: runs the handler for each request and aborts its signal when the caller cancels. */
export function serve(port: Port, handler: Handler): void {
  const running = new Map<number, AbortController>();
  port.onMessage((raw) => {
    const message = raw as Message;
    if (message.kind === 'cancel') {
      running.get(message.id)?.abort();
      return;
    }
    if (message.kind !== 'request') return;
    const controller = new AbortController();
    running.set(message.id, controller);
    handler(message.payload, controller.signal)
      .then(
        (value) => {
          port.postMessage({ kind: 'response', id: message.id, ok: true, value } satisfies Message);
        },
        (error: unknown) => {
          port.postMessage({ kind: 'response', id: message.id, ok: false, error: String(error) } satisfies Message);
        },
      )
      .finally(() => running.delete(message.id));
  });
}
