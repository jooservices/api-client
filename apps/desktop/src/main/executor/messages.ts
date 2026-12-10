import type { ExecutionEvent, ExecutionResult, SendInput } from '@api-client/execution';
import type { CookieChange, ProxyPolicyData, StoredCookie, TlsMaterialData } from '@api-client/network';

/**
 * From the main process to the executor. A send carries the cookies the request starts from; without them the cookie jar
 * is off for this request (the executor has no database, so the main process owns the stored cookies). It also carries
 * the CA and client certificates the request uses, already read from their files, and the proxy policy it follows.
 */
export type ToExecutor =
  | {
      readonly type: 'send';
      readonly input: SendInput;
      readonly cookies?: readonly StoredCookie[];
      readonly tls?: TlsMaterialData;
      readonly proxy?: ProxyPolicyData;
    }
  | { readonly type: 'cancel'; readonly requestId: string };

/** From the executor to the main process. The cookie changes of a send come before its result. */
export type FromExecutor =
  | { readonly type: 'event'; readonly requestId: string; readonly event: ExecutionEvent }
  | { readonly type: 'cookies'; readonly requestId: string; readonly changes: readonly CookieChange[] }
  | { readonly type: 'result'; readonly result: ExecutionResult };

/** The part of a utility process (or its parent port) that the executor code uses. */
export interface MessagePort {
  postMessage(message: unknown): void;
  on(event: 'message', listener: (message: { readonly data: unknown }) => void): void;
}
