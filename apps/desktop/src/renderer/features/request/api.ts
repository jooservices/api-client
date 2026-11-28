import { createClient, type Invoke } from '@api-client/ipc';
import { requestMethodsListChannel, requestMethodsRememberChannel } from '../../../shared/request-channels.js';

/** The custom HTTP methods of the profile, as plain functions. */
export interface MethodsApi {
  list(): Promise<string[]>;
  remember(method: string): Promise<string[]>;
}

export function createMethodsApi(invoke: Invoke): MethodsApi {
  const call = createClient(invoke);
  return {
    list: async () => (await call(requestMethodsListChannel, {})).methods,
    remember: async (method) => (await call(requestMethodsRememberChannel, { method })).methods,
  };
}
