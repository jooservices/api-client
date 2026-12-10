/** How the proxy is spoken to: HTTP (CONNECT for secure sites) or SOCKS version 4 or 5. */
export type ProxyType = 'http' | 'socks4' | 'socks5';

/** A proxy server; the credentials are held only for a send and never shown, logged or written in clear. */
export interface ProxyServer {
  readonly type: ProxyType;
  readonly host: string;
  readonly port: number;
  readonly username?: string;
  readonly password?: string;
}

/** The custom proxy of the settings (BR FR-NET-02-3): which schemes use it and which hosts bypass it. */
export interface CustomProxy {
  readonly forHttp: boolean;
  readonly forHttps: boolean;
  readonly server: ProxyServer;
  /** Comma-separated hosts; `*` stands for any text, `host:port` limits an entry to one port. */
  readonly bypass: string;
}

/** The proxy variables of the environment of the application (FR-NET-02-2), as they are written. */
export interface EnvironmentProxy {
  readonly httpProxy?: string;
  readonly httpsProxy?: string;
  readonly noProxy?: string;
}

/** The answer of the operating system for the first URL of a send, in the format of a proxy auto-config script. */
export interface SystemProxy {
  readonly origin: string;
  readonly result: string;
}

/** Everything a send needs to decide, for each URL it goes to, whether a proxy is used. It crosses to the executor. */
export interface ProxyPolicyData {
  readonly custom?: CustomProxy;
  readonly environment?: EnvironmentProxy;
  readonly system?: SystemProxy;
}

const HTTP_PORT = 80;
const HTTPS_PORT = 443;
const SOCKS_PORT = 1080;
const DEFAULT_PORT: Readonly<Record<ProxyType, number>> = { http: HTTP_PORT, socks4: SOCKS_PORT, socks5: SOCKS_PORT };
const URL_SCHEMES: Readonly<Record<string, ProxyType>> = {
  'http:': 'http',
  'socks:': 'socks5',
  'socks4:': 'socks4',
  'socks5:': 'socks5',
  'socks5h:': 'socks5',
};
const PAC_TYPES: Readonly<Record<string, ProxyType>> = {
  PROXY: 'http',
  HTTP: 'http',
  SOCKS: 'socks4',
  SOCKS4: 'socks4',
  SOCKS5: 'socks5',
};

const escapeRegExp = (text: string): string => text.replace(/[.+?^${}()|[\]\\]/g, '\\$&');

/** An entry of a bypass list as a pattern for a whole host name: `*` stands for any text. */
const hostPattern = (entry: string): RegExp => new RegExp(`^${entry.split('*').map(escapeRegExp).join('.*')}$`);

const hostOf = (url: URL): string => url.hostname.toLowerCase().replace(/^\[|\]$/g, '');

const portOf = (url: URL): number => Number(url.port) || (url.protocol === 'https:' ? HTTPS_PORT : HTTP_PORT);

const entriesOf = (list: string): string[] =>
  list
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => entry !== '');

function entryMatches(entry: string, host: string, port: number): boolean {
  const limited = /^([^:]+):(\d+)$/.exec(entry);
  if (limited === null) return hostPattern(entry).test(host);
  return Number(limited[2]) === port && hostPattern(String(limited[1])).test(host);
}

/** True when the host (and port) of the URL is in the bypass list: the request then goes direct (FR-NET-02-3). */
export function bypassMatches(list: string, url: URL): boolean {
  const host = hostOf(url);
  const port = portOf(url);
  return entriesOf(list).some((entry) => entryMatches(entry, host, port));
}

/** The entries of NO_PROXY as the tools of the command line read them: `.example.com` and `example.com` cover subdomains. */
function environmentEntries(noProxy: string): string {
  return entriesOf(noProxy)
    .flatMap((entry) => {
      if (entry.startsWith('.')) return [`*${entry}`];
      return entry.includes('*') || entry.includes(':') ? [entry] : [entry, `*.${entry}`];
    })
    .join(',');
}

/** A proxy from an address as the environment writes it: `host:port` or a URL, with `user:password@` when it has one. */
export function parseProxyAddress(text: string): ProxyServer | undefined {
  let url: URL;
  try {
    url = new URL(text.includes('://') ? text : `http://${text}`);
  } catch {
    return undefined;
  }
  const type = URL_SCHEMES[url.protocol];
  if (type === undefined || url.hostname === '') return undefined;
  return {
    type,
    host: hostOf(url),
    port: Number(url.port) || DEFAULT_PORT[type],
    ...(url.username === '' ? {} : { username: decodeURIComponent(url.username) }),
    ...(url.password === '' ? {} : { password: decodeURIComponent(url.password) }),
  };
}

/** The proxy the first entry of a proxy auto-config answer names; `DIRECT` and the kinds that are not spoken give none. */
export function parseSystemResult(result: string): ProxyServer | undefined {
  const entry = /^\s*(\S+)\s+([^;\s]+)/.exec(result);
  const type = PAC_TYPES[String(entry?.[1]).toUpperCase()];
  return type === undefined ? undefined : parseProxyAddress(`${type}://${String(entry?.[2])}`);
}

/** What a policy decided for a URL: a proxy, or none when the URL is bypassed; undefined when it has no opinion. */
type Decision = { readonly proxy: ProxyServer | undefined } | undefined;

/**
 * The proxy of each URL a send goes to. A custom proxy decides alone; otherwise the proxy variables decide, and the
 * system proxy answers for the first URL of the send when they have no opinion.
 */
export class ProxyPolicy {
  public constructor(private readonly data: ProxyPolicyData) {}

  public forUrl(url: URL): ProxyServer | undefined {
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined;
    const { custom } = this.data;
    if (custom !== undefined) return this.custom(custom, url);
    return (this.environment(url) ?? this.system(url))?.proxy;
  }

  private custom(custom: CustomProxy, url: URL): ProxyServer | undefined {
    const selected = url.protocol === 'https:' ? custom.forHttps : custom.forHttp;
    return selected && !bypassMatches(custom.bypass, url) ? custom.server : undefined;
  }

  private environment(url: URL): Decision {
    const { environment } = this.data;
    const address = url.protocol === 'https:' ? environment?.httpsProxy : environment?.httpProxy;
    const server = address === undefined ? undefined : parseProxyAddress(address);
    if (server === undefined) return undefined;
    const bypassed = bypassMatches(environmentEntries(environment?.noProxy ?? ''), url);
    return { proxy: bypassed ? undefined : server };
  }

  private system(url: URL): Decision {
    const { system } = this.data;
    if (system?.origin !== url.origin) return undefined;
    return { proxy: parseSystemResult(system.result) };
  }
}
