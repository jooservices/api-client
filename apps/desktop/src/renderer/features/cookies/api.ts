import { createClient, type Invoke } from '@api-client/ipc';
import {
  cookiesAllowChannel,
  cookiesDeleteChannel,
  cookiesDeleteDomainChannel,
  cookiesListChannel,
  cookiesSaveChannel,
  type CookieEntry,
} from '../../../shared/cookie-channels.js';

export type { CookieEntry };

interface CookieDomainView {
  readonly domain: string;
  readonly cookies: readonly CookieEntry[];
}

export interface CookieJarView {
  readonly domains: readonly CookieDomainView[];
  /** The domains whose cookies scripts may reach. */
  readonly allowed: readonly string[];
}

type CookieOutcome<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly problem: string };

/** The cookie jar of the open workspace, as plain functions. */
export interface CookiesApi {
  list(workspaceId: string | undefined): Promise<CookieJarView>;
  /** Adds a cookie to a domain from its raw form, or replaces the cookie `previous` names. */
  save(input: {
    readonly workspaceId: string | undefined;
    readonly domain: string;
    readonly raw: string;
    readonly previous?: { readonly name: string; readonly path: string };
  }): Promise<CookieOutcome<CookieEntry>>;
  remove(workspaceId: string | undefined, domain: string, cookie: { name: string; path: string }): Promise<boolean>;
  removeDomain(workspaceId: string | undefined, domain: string): Promise<number>;
  /** Allows or stops allowing scripts to reach a domain; answers with the whole allowlist. */
  allow(domain: string, allowed: boolean): Promise<CookieOutcome<readonly string[]>>;
}

const scope = (workspaceId: string | undefined): { workspaceId?: string } =>
  workspaceId === undefined ? {} : { workspaceId };

export function createCookiesApi(invoke: Invoke): CookiesApi {
  const call = createClient(invoke);
  return {
    list: (workspaceId) => call(cookiesListChannel, scope(workspaceId)),
    save: async ({ workspaceId, domain, raw, previous }) => {
      const answer = await call(cookiesSaveChannel, {
        ...scope(workspaceId),
        domain,
        raw,
        ...(previous === undefined ? {} : { previous }),
      });
      return answer.ok ? { ok: true, value: answer.cookie } : answer;
    },
    remove: async (workspaceId, domain, { name, path }) =>
      (await call(cookiesDeleteChannel, { ...scope(workspaceId), domain, name, path })).removed,
    removeDomain: async (workspaceId, domain) =>
      (await call(cookiesDeleteDomainChannel, { ...scope(workspaceId), domain })).removed,
    allow: async (domain, allowed) => {
      const answer = await call(cookiesAllowChannel, { domain, allowed });
      return answer.ok ? { ok: true, value: answer.allowed } : answer;
    },
  };
}
