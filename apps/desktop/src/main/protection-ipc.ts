import { protectionDecision, type Protection, type SkipToday } from '@api-client/execution';
import type { Router } from '@api-client/ipc';
import {
  executionProtectionCheckChannel,
  executionProtectionSkipChannel,
  type SendInputMessage,
} from '../shared/execution-channels.js';
import type { VariableServices } from './variables-ipc.js';

export interface ProtectionServices {
  readonly variables: VariableServices;
  readonly skip: SkipToday;
  readonly now: () => Date;
}

interface Where {
  readonly workspaceId?: string | undefined;
  readonly elementId?: string | undefined;
  readonly environmentId?: string | undefined;
}

/** The name of the protected environment that a request would use (the pinned one wins), if there is one. */
function protectedEnvironment(services: ProtectionServices, where: Where): string | undefined {
  const collectionId = where.elementId === undefined ? undefined : services.variables.collectionOf(where.elementId);
  const environment = services.variables.environments.effective(where.environmentId, collectionId);
  return environment?.protected === true ? environment.name : undefined;
}

function skippedToday(services: ProtectionServices, key: string | undefined): boolean {
  return key !== undefined && services.skip.isSkipped(key, services.now());
}

/**
 * What the pipeline needs to decide about a send: undefined when the environment is not protected. The person's
 * confirmation counts, and so does the "do not ask again today" they gave for this request (a script never has one).
 */
export function createProtectionResolver(
  services: ProtectionServices,
): (message: SendInputMessage) => Protection | undefined {
  return (message) => {
    const environmentName = protectedEnvironment(services, message);
    if (environmentName === undefined) return undefined;
    const origin = message.origin ?? 'user';
    const skipped = origin === 'user' && skippedToday(services, message.protectionKey);
    return {
      environmentName,
      origin,
      confirmed: message.protectionConfirmed === true || skipped,
      ...(message.writesData === undefined ? {} : { writesData: message.writesData }),
    };
  };
}

/** The channels the window uses before it sends: should it ask, and the answer "not again today". */
export function registerProtectionChannels(router: Router, services: ProtectionServices): void {
  router.register(executionProtectionCheckChannel, (request) => {
    const environmentName = protectedEnvironment(services, request);
    const decision = protectionDecision(
      request.method,
      environmentName === undefined
        ? undefined
        : {
            environmentName,
            origin: 'user',
            confirmed: skippedToday(services, request.protectionKey),
            ...(request.writesData === undefined ? {} : { writesData: request.writesData }),
          },
    );
    return Promise.resolve({ ask: decision === 'ask', ...(environmentName === undefined ? {} : { environmentName }) });
  });
  router.register(executionProtectionSkipChannel, ({ protectionKey }) => {
    services.skip.skip(protectionKey, services.now());
    return Promise.resolve({});
  });
}
