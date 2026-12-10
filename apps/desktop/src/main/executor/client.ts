import type { ExecutionEvent, ExecutionResult, SendInput } from '@api-client/execution';
import type { CookieChange, ProxyPolicyData, StoredCookie, TlsMaterialData } from '@api-client/network';
import type { FromExecutor, ToExecutor } from './messages.js';

/** The cookie jar of one send: what it starts from, and where the changes the responses made are handed back. */
export interface CookieExchange {
  readonly cookies: readonly StoredCookie[];
  readonly onChanges: (changes: readonly CookieChange[]) => void;
}

/** What the client needs of a child process; Electron's UtilityProcess has this shape. */
export interface Child {
  postMessage(message: unknown): void;
  on(event: 'message', listener: (message: unknown) => void): unknown;
  on(event: 'exit', listener: () => void): unknown;
  kill(): boolean;
}

interface Pending {
  readonly onEvent: (event: ExecutionEvent) => void;
  readonly onChanges: ((changes: readonly CookieChange[]) => void) | undefined;
  readonly resolve: (result: ExecutionResult) => void;
}

/**
 * The main-process side of the executor utility process. The process starts with the first request and starts again
 * after it has died; requests that were in flight when it died fail with a typed error.
 */
export class ExecutorClient {
  private child: Child | undefined;
  private readonly pending = new Map<string, Pending>();

  public constructor(private readonly fork: () => Child) {}

  public send(
    input: SendInput,
    onEvent: (event: ExecutionEvent) => void,
    jar?: CookieExchange,
    tls?: TlsMaterialData,
    proxy?: ProxyPolicyData,
  ): Promise<ExecutionResult> {
    return new Promise((resolve) => {
      this.pending.set(input.requestId, { onEvent, onChanges: jar?.onChanges, resolve });
      this.post({
        type: 'send',
        input,
        ...(jar === undefined ? {} : { cookies: jar.cookies }),
        ...(tls === undefined ? {} : { tls }),
        ...(proxy === undefined ? {} : { proxy }),
      });
    });
  }

  public cancel(requestId: string): boolean {
    if (!this.pending.has(requestId)) return false;
    this.post({ type: 'cancel', requestId });
    return true;
  }

  public stop(): void {
    this.child?.kill();
    this.child = undefined;
  }

  private post(message: ToExecutor): void {
    this.process().postMessage(message);
  }

  private process(): Child {
    if (this.child !== undefined) return this.child;
    const child = this.fork();
    child.on('message', (message) => {
      this.receive(message as FromExecutor);
    });
    child.on('exit', () => {
      if (this.child === child) this.child = undefined;
      this.failAll();
    });
    this.child = child;
    return child;
  }

  private receive(message: FromExecutor): void {
    if (message.type === 'event') {
      this.pending.get(message.requestId)?.onEvent(message.event);
      return;
    }
    if (message.type === 'cookies') {
      this.pending.get(message.requestId)?.onChanges?.(message.changes);
      return;
    }
    const entry = this.pending.get(message.result.requestId);
    this.pending.delete(message.result.requestId);
    entry?.resolve(message.result);
  }

  private failAll(): void {
    for (const [requestId, entry] of this.pending) {
      const error = { kind: 'network' as const, message: 'The request process stopped unexpectedly.' };
      entry.onEvent({ type: 'error', ...error });
      entry.resolve({ requestId, outcome: 'failed', error });
    }
    this.pending.clear();
  }
}
