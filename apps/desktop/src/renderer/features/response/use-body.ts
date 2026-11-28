import { useEffect, useState } from 'react';
import type { ReadBodyReply } from '../../../shared/execution-channels.js';

/** The part of the execution API the viewer needs. */
export interface BodyApi {
  readBody(requestId: string, maxBytes: number): Promise<ReadBodyReply>;
  saveBody(requestId: string): Promise<boolean>;
}

/** Bodies larger than this are not opened in the viewer unless the user raises the limit for the request. */
export const DEFAULT_MAX_BODY_BYTES = 50 * 1024 * 1024;

export type BodyState = { readonly status: 'loading' } | ReadBodyReply;

/** Reads the body of a finished request; a newer request or a new limit makes the answer of an older one stale. */
export function useBody(api: BodyApi, requestId: string, maxBytes: number): BodyState {
  const [state, setState] = useState<{ readonly key: string; readonly body: ReadBodyReply } | undefined>();
  const key = `${requestId}:${String(maxBytes)}`;
  useEffect(() => {
    let current = true;
    void api.readBody(requestId, maxBytes).then((body) => {
      if (current) setState({ key, body });
    });
    return () => {
      current = false;
    };
  }, [api, requestId, maxBytes, key]);
  return state?.key === key ? state.body : { status: 'loading' };
}
