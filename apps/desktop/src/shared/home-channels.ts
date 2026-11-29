import { defineChannel } from '@api-client/ipc';
import { z } from 'zod';
import { workspaceSchema } from './workspace-channels.js';

const element = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.enum(['collection', 'request']),
  method: z.string().optional(),
  workspaceId: z.string(),
  workspaceName: z.string(),
  modifiedAt: z.string(),
});

const run = z.object({
  id: z.string(),
  name: z.string(),
  at: z.string(),
  passed: z.number(),
  failed: z.number(),
});

const attention = z.object({
  id: z.string(),
  kind: z.enum(['scheduled-run', 'mock', 'folder-sync']),
  text: z.string(),
  link: z.string(),
});

const homeSchema = z.object({
  elements: z.array(element).readonly(),
  workspaces: z.array(workspaceSchema).readonly(),
  runs: z.array(run).readonly(),
  attention: z.array(attention).readonly(),
});

/** What the Home page shows for the open profile. */
export const homeGetChannel = defineChannel('home.get', z.object({}), homeSchema);

export const homeChannels = [homeGetChannel] as const;
