import type { Router } from '@api-client/ipc';
import type { ExampleService } from '@api-client/workspaces';
import {
  examplesBlankChannel,
  examplesChangeChannel,
  examplesCreateChannel,
  examplesFromResponseChannel,
  examplesListChannel,
  examplesTryChannel,
  examplesUpdateChannel,
} from '../shared/example-channels.js';
import { guard } from './workspaces-ipc.js';

/** Registers the channels of the examples of saved requests; a refused operation becomes an answer to show. */
export function registerExampleChannels(router: Router, service: ExampleService): void {
  router.register(examplesListChannel, ({ requestId }) =>
    Promise.resolve(guard(() => ({ examples: service.list(requestId) }))),
  );
  router.register(examplesBlankChannel, ({ requestId }) => Promise.resolve(guard(() => service.blank(requestId))));
  router.register(examplesCreateChannel, ({ requestId, draft }) =>
    Promise.resolve(guard(() => service.create(requestId, draft))),
  );
  router.register(examplesFromResponseChannel, ({ requestId, request, response }) =>
    Promise.resolve(guard(() => service.createFromResponse(requestId, request, response))),
  );
  router.register(examplesUpdateChannel, ({ id, draft }) => Promise.resolve(guard(() => service.update(id, draft))));
  router.register(examplesChangeChannel, (change) =>
    Promise.resolve(
      guard(() => {
        switch (change.action) {
          case 'rename':
            return { id: service.rename(change.id, change.name).id };
          case 'duplicate':
            return { id: service.duplicate(change.id).id };
          case 'remove':
            service.remove(change.id);
            return { id: change.id };
        }
      }),
    ),
  );
  router.register(examplesTryChannel, ({ id }) => Promise.resolve(guard(() => service.tryExample(id))));
}
