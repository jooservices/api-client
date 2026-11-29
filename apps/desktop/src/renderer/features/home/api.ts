import { createClient, type Invoke } from '@api-client/ipc';
import type { z } from 'zod';
import { homeGetChannel } from '../../../shared/home-channels.js';

export type HomeView = z.infer<typeof homeGetChannel.response>;
export type RecentElementView = HomeView['elements'][number];

/** The Home page data as a plain function. */
export interface HomeApi {
  readonly get: () => Promise<HomeView>;
}

export function createHomeApi(invoke: Invoke): HomeApi {
  const call = createClient(invoke);
  return { get: () => call(homeGetChannel, {}) };
}
