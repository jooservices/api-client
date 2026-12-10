import { randomUUID } from 'node:crypto';
import { INHERIT_CONFIG, previewHeaders, AuthError, type AuthConfig } from '@api-client/auth';
import type { Router } from '@api-client/ipc';
import {
  authChooseKeyFileChannel,
  authEffectiveChannel,
  authGetChannel,
  authSetChannel,
  authTypesChannel,
} from '../shared/auth-channels.js';
import type { SendInputMessage } from '../shared/execution-channels.js';
import type { AuthServices } from './composition.js';
import type { ExecutionHost } from './execution-ipc.js';

/** A configuration for the messages of the window: the fields are plain and writable. */
const plain = (config: AuthConfig): { type: string; fields: Record<string, string> } => ({
  type: config.type,
  fields: { ...config.fields },
});

/** The nonce and the time of one send; the preview needs none of them to be real. */
const contextNow = (): { now: Date; nonce: string } => ({ now: new Date(), nonce: randomUUID() });

/**
 * Registers the authorization channels: the dropdown, reading and saving the configuration of an element, and what a
 * request would use (its own configuration or the one of the parent that provides it).
 */
export function registerAuthChannels(router: Router, auth: AuthServices): void {
  router.register(authTypesChannel, () =>
    Promise.resolve({
      types: auth.registry.catalogue().map(({ inheritOnly, ...rest }) => ({
        ...rest,
        ...(inheritOnly === true ? { inheritOnly: true } : {}),
      })),
    }),
  );
  router.register(authGetChannel, ({ ownerId }) => Promise.resolve({ config: plain(auth.service.get(ownerId)) }));
  router.register(authSetChannel, ({ ownerId, workspaceId, config }) => {
    try {
      return Promise.resolve({ ok: true as const, config: plain(auth.service.set(ownerId, workspaceId, config)) });
    } catch (error) {
      if (error instanceof AuthError) return Promise.resolve({ ok: false as const, message: error.message });
      throw error;
    }
  });
  router.register(authEffectiveChannel, ({ own, elementId }) => {
    const effective = auth.service.resolve(own, elementId === undefined ? [] : auth.ancestorsOf(elementId));
    const provider = effective.providerId === undefined ? undefined : auth.describe(effective.providerId);
    return Promise.resolve({
      source: effective.source.kind,
      ...(effective.providerId === undefined || provider === undefined
        ? {}
        : { provider: { id: effective.providerId, ...provider } }),
      headers: previewHeaders(auth.registry, effective.config, contextNow()).map((header) => ({ ...header })),
    });
  });
}

/** Registers the file dialog of a private key: the text of the chosen file, or nothing when the person cancels. */
export function registerKeyFileChannel(router: Router, host: ExecutionHost): void {
  router.register(authChooseKeyFileChannel, async () => {
    const [path] = await host.chooseFiles(false);
    return path === undefined ? {} : { text: Buffer.from(await host.readFile(path)).toString('utf8') };
  });
}

/**
 * The message of a send with the authorization it will use: the one the window sent, or the stored one of the saved
 * request, and when that inherits, the one of the nearest parent that does not. The variables are put in afterwards.
 */
export function createAuthResolver(auth: AuthServices): (message: SendInputMessage) => SendInputMessage {
  return (message) => {
    const { auth: sent, ...rest } = message;
    const { elementId } = message;
    const own = sent ?? (elementId === undefined ? INHERIT_CONFIG : auth.service.get(elementId));
    const { config } = auth.service.resolve(own, elementId === undefined ? [] : auth.ancestorsOf(elementId));
    return config.type === 'none' || config.type === INHERIT_CONFIG.type ? rest : { ...rest, auth: plain(config) };
  };
}
