import { createClient, type Invoke } from '@api-client/ipc';
import {
  proxyClearPasswordChannel,
  proxyPasswordStateChannel,
  proxySetPasswordChannel,
} from '../../../shared/proxy-channels.js';

/** The password of the proxy of the open session, as plain functions; the password is never read back. */
export interface ProxyApi {
  hasPassword(): Promise<boolean>;
  /** Stores the password; false when it is refused (empty or too long). */
  setPassword(password: string): Promise<boolean>;
  clearPassword(): Promise<void>;
}

export function createProxyApi(invoke: Invoke): ProxyApi {
  const call = createClient(invoke);
  return {
    hasPassword: async () => (await call(proxyPasswordStateChannel, {})).hasPassword,
    setPassword: async (password) => (await call(proxySetPasswordChannel, { password })).ok,
    clearPassword: async () => {
      await call(proxyClearPasswordChannel, {});
    },
  };
}
