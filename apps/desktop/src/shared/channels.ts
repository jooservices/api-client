import { defineChannel } from '@api-client/ipc';
import { z } from 'zod';

export const versionsChannel = defineChannel(
  'app.versions',
  z.object({}),
  z.object({ app: z.string(), electron: z.string(), node: z.string(), chromium: z.string(), sqlite: z.string() }),
);

export const channels = [versionsChannel] as const;
