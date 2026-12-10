import { defineChannel } from '@api-client/ipc';
import { z } from 'zod';

/** Whether the profile has a proxy password; the password itself never leaves the main process. */
export const proxyPasswordStateChannel = defineChannel(
  'proxy.passwordState',
  z.object({}),
  z.object({ hasPassword: z.boolean() }),
);

/** Stores the proxy password, encrypted with the key of the profile; an empty or too long one is refused. */
export const proxySetPasswordChannel = defineChannel(
  'proxy.setPassword',
  z.object({ password: z.string() }),
  z.object({ ok: z.boolean() }),
);

export const proxyClearPasswordChannel = defineChannel(
  'proxy.clearPassword',
  z.object({}),
  z.object({ cleared: z.boolean() }),
);

export const proxyChannels = [proxyPasswordStateChannel, proxySetPasswordChannel, proxyClearPasswordChannel] as const;
