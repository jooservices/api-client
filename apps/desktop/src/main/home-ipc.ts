import type { Router } from '@api-client/ipc';
import type { HomeService } from '@api-client/workspaces';
import { homeGetChannel } from '../shared/home-channels.js';

/** Registers the Home channel; the page is always built for the profile of the running session. */
export function registerHomeChannels(router: Router, home: HomeService, profileId: () => string): void {
  router.register(homeGetChannel, () => Promise.resolve(home.view(profileId())));
}
