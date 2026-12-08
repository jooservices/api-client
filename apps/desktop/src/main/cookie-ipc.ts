import type { Router } from '@api-client/ipc';
import {
  CookieNotFoundError,
  InvalidCookieError,
  formatCookie,
  type CookieJarService,
  type StoredCookie,
} from '@api-client/network';
import type { SettingsService } from '@api-client/settings';
import {
  cookiesAllowChannel,
  cookiesDeleteChannel,
  cookiesDeleteDomainChannel,
  cookiesListChannel,
  cookiesSaveChannel,
  type CookieEntry,
} from '../shared/cookie-channels.js';
import type { SendInputMessage } from '../shared/execution-channels.js';
import type { CookieExchange } from './executor/client.js';

/** The jar a workspace uses: its own when the profile keeps one jar per workspace, else the one of the profile. */
function jarScope(settings: SettingsService, profileId: string, workspaceId: string | undefined): string {
  return settings.get(profileId)['request.cookiesPerWorkspace'] === true ? (workspaceId ?? '') : '';
}

/**
 * The cookie jar of a send, or none: "Use cookies" in the settings, "Disable cookie jar" of the request and a window
 * without an open session each turn it off, and then no stored cookie is sent and none is saved.
 */
export function cookieExchange(
  cookies: CookieJarService,
  settings: SettingsService,
  profileId: () => string | undefined,
): (message: SendInputMessage) => CookieExchange | undefined {
  return (message) => {
    const profile = profileId();
    if (profile === undefined) return undefined;
    if (settings.get(profile)['request.useCookies'] !== true || message.http?.useCookieJar === false) return undefined;
    const scope = jarScope(settings, profile, message.workspaceId);
    return {
      cookies: cookies.forSend(profile, scope),
      onChanges: (changes) => {
        try {
          cookies.record(profile, scope, changes);
        } catch (error) {
          // The send has its answer; a cookie that cannot be saved (the session ended) must not break it.
          console.error('cookies not saved', error);
        }
      },
    };
  };
}

const entry = (cookie: StoredCookie): CookieEntry => ({
  name: cookie.name,
  value: cookie.value,
  domain: cookie.domain,
  path: cookie.path,
  expires: cookie.expires,
  httpOnly: cookie.httpOnly,
  secure: cookie.secure,
  sameSite: cookie.sameSite,
  raw: formatCookie(cookie),
});

/** Runs a change that a person typed; a cookie or domain that is not valid answers with its problem. */
function attempt<T>(work: () => T): { ok: true; value: T } | { ok: false; problem: InvalidCookieError['problem'] } {
  try {
    return { ok: true, value: work() };
  } catch (error) {
    if (error instanceof InvalidCookieError) return { ok: false, problem: error.problem };
    throw error;
  }
}

/** Registers Manage Cookies: every call works on the jar of the running session and the workspace it names. */
export function registerCookieChannels(
  router: Router,
  cookies: CookieJarService,
  settings: SettingsService,
  profileId: () => string,
): void {
  const scopeOf = (workspaceId: string | undefined): string => jarScope(settings, profileId(), workspaceId);
  router.register(cookiesListChannel, ({ workspaceId }) =>
    Promise.resolve({
      domains: cookies.domains(profileId(), scopeOf(workspaceId)).map(({ domain, cookies: inDomain }) => ({
        domain,
        cookies: inDomain.map(entry),
      })),
      allowed: cookies.allowlist(profileId()),
    }),
  );
  router.register(cookiesSaveChannel, ({ workspaceId, domain, raw, previous }) => {
    const saved = attempt(() => cookies.save(profileId(), scopeOf(workspaceId), domain, raw, previous));
    return Promise.resolve(
      saved.ok ? { ok: true as const, cookie: entry(saved.value) } : { ok: false as const, problem: saved.problem },
    );
  });
  router.register(cookiesDeleteChannel, ({ workspaceId, domain, name, path }) => {
    try {
      cookies.remove(profileId(), scopeOf(workspaceId), domain, { name, path });
      return Promise.resolve({ removed: true });
    } catch (error) {
      if (error instanceof CookieNotFoundError) return Promise.resolve({ removed: false });
      throw error;
    }
  });
  router.register(cookiesDeleteDomainChannel, ({ workspaceId, domain }) =>
    Promise.resolve({ removed: cookies.removeDomain(profileId(), scopeOf(workspaceId), domain) }),
  );
  router.register(cookiesAllowChannel, ({ domain, allowed }) => {
    const changed = attempt(() =>
      allowed ? cookies.allow(profileId(), domain) : cookies.disallow(profileId(), domain),
    );
    return Promise.resolve(
      changed.ok ? { ok: true as const, allowed: changed.value } : { ok: false as const, problem: changed.problem },
    );
  });
}
