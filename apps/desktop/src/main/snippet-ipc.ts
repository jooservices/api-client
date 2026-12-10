import { previewHeaders, type AuthRegistry } from '@api-client/auth';
import type { Router } from '@api-client/ipc';
import {
  snippetRequestOf,
  type SnippetRegistry,
  type SnippetResult,
  type SnippetSettings,
} from '@api-client/interop/snippet';
import { MemoryCookieJar } from '@api-client/network';
import { NO_BODY } from '@api-client/requests';
import type { SettingsService } from '@api-client/settings';
import type { Resolved } from '@api-client/variables';
import type { SendInputMessage } from '../shared/execution-channels.js';
import {
  snippetGenerateChannel,
  snippetStateGetChannel,
  snippetStateSetChannel,
  snippetTargetsChannel,
  type SnippetStateMessage,
} from '../shared/snippet-channels.js';
import type { CookieExchange } from './executor/client.js';

/** What a secret variable shows as in a snippet that does not reveal it. */
export const SECRET_MASK = '********';

/** What the Code panel needs of the rest of the main process. */
export interface SnippetServices {
  readonly registry: SnippetRegistry;
  readonly authRegistry: AuthRegistry;
  /** The message with the authorization it will use (its own or the one inherited from a parent). */
  readonly authorize: (message: SendInputMessage) => SendInputMessage;
  /** Puts the variables in; a secret gives the mask unless the person reveals it. */
  readonly resolve: (message: SendInputMessage, mask: string | undefined) => Resolved<SendInputMessage>;
  /** The cookie jar of a send, or none when cookies are off for it. */
  readonly cookies: (message: SendInputMessage) => CookieExchange | undefined;
  readonly settings: SettingsService;
  readonly profileId: () => string;
}

/** The headers of the authorization, except those the person wrote themselves (the written header wins, as in a send). */
function authHeaders(services: SnippetServices, message: SendInputMessage): readonly { name: string; value: string }[] {
  if (message.auth === undefined) return [];
  const written = new Set(message.headers.map((header) => header.name.toLowerCase()));
  return previewHeaders(services.authRegistry, message.auth, { now: new Date(), nonce: 'snippet' })
    .filter((header) => !written.has(header.name.toLowerCase()))
    .map(({ name, value }) => ({ name, value }));
}

/** The Cookie header the stored cookies of the domain would make for the URL; none for a URL that is not valid. */
function cookieHeader(services: SnippetServices, message: SendInputMessage, resolvedUrl: string): string | undefined {
  const exchange = services.cookies(message);
  if (exchange === undefined || !URL.canParse(resolvedUrl)) return undefined;
  return new MemoryCookieJar(undefined, exchange.cookies).cookieHeader(new URL(resolvedUrl));
}

async function generate(
  services: SnippetServices,
  message: SendInputMessage,
  target: string,
  settings: SnippetSettings,
  reveal: boolean,
): Promise<SnippetResult> {
  const { value: resolved } = services.resolve(services.authorize(message), reveal ? undefined : SECRET_MASK);
  const request = snippetRequestOf({
    method: resolved.method,
    url: resolved.url,
    headers: [...resolved.headers, ...authHeaders(services, resolved)],
    body: resolved.body ?? NO_BODY,
    generatedContentType: resolved.generated?.contentType === true,
    cookie: settings.includeCookies ? cookieHeader(services, message, resolved.url) : undefined,
  });
  return services.registry.generate(target, request, settings);
}

/** The settings keys the Code panel is remembered in, and the value of each in the message. */
function stateOf(snapshot: Readonly<Record<string, boolean | number | string>>): SnippetStateMessage {
  return {
    target: snapshot['snippet.target'] as string,
    settings: {
      indentType: snapshot['snippet.indentType'] as 'space' | 'tab',
      indentCount: snapshot['snippet.indentCount'] as number,
      trimBody: snapshot['snippet.trimBody'] as boolean,
      followRedirects: snapshot['snippet.followRedirects'] as boolean,
      timeoutMs: snapshot['snippet.timeoutMs'] as number,
      includeCookies: snapshot['snippet.includeCookies'] as boolean,
    },
  };
}

/** Registers the Code panel: the targets, the snippet of a request, and the remembered language and settings. */
export function registerSnippetChannels(router: Router, services: SnippetServices): void {
  router.register(snippetTargetsChannel, () =>
    Promise.resolve({ targets: services.registry.targets().map((target) => ({ ...target })) }),
  );
  router.register(snippetGenerateChannel, ({ request, target, settings, reveal }) =>
    generate(services, request, target, settings, reveal),
  );
  router.register(snippetStateGetChannel, () => Promise.resolve(stateOf(services.settings.get(services.profileId()))));
  router.register(snippetStateSetChannel, (state) => {
    const profile = services.profileId();
    services.settings.update(profile, 'snippet.target', state.target);
    for (const [key, value] of Object.entries(state.settings)) {
      services.settings.update(profile, `snippet.${key}`, value);
    }
    return Promise.resolve({});
  });
}
