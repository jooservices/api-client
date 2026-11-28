import { defineChannel } from '@api-client/ipc';
import { z } from 'zod';

const methods = z.object({ methods: z.array(z.string()) });

/** The custom HTTP methods of the current profile. */
export const requestMethodsListChannel = defineChannel('request.methods.list', z.object({}), methods);

/** Remembers a custom method (any HTTP token) and returns the updated list. */
export const requestMethodsRememberChannel = defineChannel(
  'request.methods.remember',
  z.object({ method: z.string() }),
  methods,
);

export const requestChannels = [requestMethodsListChannel, requestMethodsRememberChannel] as const;
