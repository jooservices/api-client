import { defineChannel } from '@api-client/ipc';
import { z } from 'zod';

const cookie = z.object({
  name: z.string(),
  value: z.string(),
  domain: z.string(),
  path: z.string(),
  expires: z.string(),
  httpOnly: z.boolean(),
  secure: z.boolean(),
  sameSite: z.string(),
  /** The cookie as a person edits it: `name=value; Path=/; Expires=...; HttpOnly; Secure`. */
  raw: z.string(),
});

const problem = z.enum(['DOMAIN_INVALID', 'NO_NAME', 'DOMAIN_MISMATCH', 'ALREADY_EXPIRED']);

/** Which jar the manager works on: the workspace's own when the profile keeps one jar per workspace. */
const scope = z.object({ workspaceId: z.string().optional() });

/** The domains of the jar with their cookies, and the domains scripts may reach. */
export const cookiesListChannel = defineChannel(
  'cookies.list',
  scope,
  z.object({
    domains: z.array(z.object({ domain: z.string(), cookies: z.array(cookie) })),
    allowed: z.array(z.string()),
  }),
);

/** Adds a cookie to a domain from its raw form, or replaces the cookie `previous` names. */
export const cookiesSaveChannel = defineChannel(
  'cookies.save',
  scope.extend({
    domain: z.string(),
    raw: z.string(),
    previous: z.object({ name: z.string(), path: z.string() }).optional(),
  }),
  z.discriminatedUnion('ok', [z.object({ ok: z.literal(true), cookie }), z.object({ ok: z.literal(false), problem })]),
);

export const cookiesDeleteChannel = defineChannel(
  'cookies.delete',
  scope.extend({ domain: z.string(), name: z.string(), path: z.string() }),
  z.object({ removed: z.boolean() }),
);

/** "Delete all" for a domain. */
export const cookiesDeleteDomainChannel = defineChannel(
  'cookies.deleteDomain',
  scope.extend({ domain: z.string() }),
  z.object({ removed: z.number() }),
);

/** Allows scripts to reach the cookies of a domain, or stops allowing it; replies with the whole allowlist. */
export const cookiesAllowChannel = defineChannel(
  'cookies.allow',
  z.object({ domain: z.string(), allowed: z.boolean() }),
  z.discriminatedUnion('ok', [
    z.object({ ok: z.literal(true), allowed: z.array(z.string()) }),
    z.object({ ok: z.literal(false), problem }),
  ]),
);

export const cookieChannels = [
  cookiesListChannel,
  cookiesSaveChannel,
  cookiesDeleteChannel,
  cookiesDeleteDomainChannel,
  cookiesAllowChannel,
] as const;

export type CookieEntry = z.infer<typeof cookie>;
