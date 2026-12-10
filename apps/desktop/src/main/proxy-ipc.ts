import type { Router } from '@api-client/ipc';
import {
  InvalidProxyPasswordError,
  proxyPolicyData,
  type ProxyCredentials,
  type ProxyPolicyData,
} from '@api-client/network';
import type { SettingsService } from '@api-client/settings';
import {
  proxyClearPasswordChannel,
  proxyPasswordStateChannel,
  proxySetPasswordChannel,
} from '../shared/proxy-channels.js';

/** The proxy policy of a send to a URL; none when no proxy applies to it. */
export type ProxyResolver = (url: string) => Promise<ProxyPolicyData | undefined>;

/** What the operating system says about the proxy of a URL, as a proxy auto-config answer (`DIRECT`, `PROXY h:p`, ...). */
export type SystemProxyLookup = (url: string) => Promise<string>;

type Environment = Readonly<Record<string, string | undefined>>;

/**
 * The proxy policy of a send: the options of the profile, its stored password, the proxy variables of the application
 * and, when "Use system proxy" is on and no custom proxy decides, the answer of the system for the URL. A window without
 * an open session sends without a proxy.
 */
export function createProxyResolver(
  settings: SettingsService,
  credentials: ProxyCredentials,
  profileId: () => string | undefined,
  environment: Environment,
  systemProxy: SystemProxyLookup,
): ProxyResolver {
  return async (url) => {
    const profile = profileId();
    if (profile === undefined) return undefined;
    const values = settings.get(profile);
    const askSystem = values['proxy.useSystem'] === true && values['proxy.customEnabled'] !== true;
    return proxyPolicyData({
      values,
      password: credentials.password(profile),
      environment,
      system: askSystem ? { origin: new URL(url).origin, result: await systemProxy(url) } : undefined,
    });
  };
}

/** Registers the password of the proxy: whether there is one, set it, remove it. The window never reads it. */
export function registerProxyChannels(router: Router, credentials: ProxyCredentials, profileId: () => string): void {
  router.register(proxyPasswordStateChannel, () => Promise.resolve({ hasPassword: credentials.has(profileId()) }));
  router.register(proxySetPasswordChannel, ({ password }) => {
    try {
      credentials.set(profileId(), password);
      return Promise.resolve({ ok: true });
    } catch (error) {
      if (error instanceof InvalidProxyPasswordError) return Promise.resolve({ ok: false });
      throw error;
    }
  });
  router.register(proxyClearPasswordChannel, () => {
    credentials.clear(profileId());
    return Promise.resolve({ cleared: true });
  });
}
