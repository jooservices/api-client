import type { CustomProxy, EnvironmentProxy, ProxyPolicyData, ProxyType, SystemProxy } from '../domain/index.js';

type Values = Readonly<Record<string, boolean | number | string>>;

/** What the settings, the stored password, the environment and the system say about the proxy of one send. */
export interface ProxyPolicyInput {
  /** The proxy options of the profile (`proxy.*`). */
  readonly values: Values;
  readonly password: string | undefined;
  readonly environment: Readonly<Record<string, string | undefined>>;
  /** The answer of the system for the first URL of the send; absent when it was not asked. */
  readonly system?: SystemProxy | undefined;
}

const text = (values: Values, key: string): string => String(values[key] ?? '').trim();

const first = (environment: ProxyPolicyInput['environment'], ...names: string[]): string | undefined =>
  names.map((name) => environment[name]?.trim()).find((value) => value !== undefined && value !== '');

/** The custom proxy of the settings, when it is on and names a server; the credentials are those of the auth section. */
function customOf(input: ProxyPolicyInput): CustomProxy | undefined {
  const { values, password } = input;
  const host = text(values, 'proxy.host');
  if (values['proxy.customEnabled'] !== true || host === '') return undefined;
  const username = text(values, 'proxy.username');
  const authenticated = values['proxy.authEnabled'] === true && username !== '';
  return {
    forHttp: values['proxy.forHttp'] === true,
    forHttps: values['proxy.forHttps'] === true,
    bypass: text(values, 'proxy.bypass'),
    server: {
      type: text(values, 'proxy.type') as ProxyType,
      host,
      port: Number(values['proxy.port']),
      ...(authenticated ? { username } : {}),
      ...(authenticated && password !== undefined ? { password } : {}),
    },
  };
}

/** The proxy variables when "Respect HTTP_PROXY, HTTPS_PROXY and NO_PROXY" is on and at least one is set. */
function environmentOf(input: ProxyPolicyInput): EnvironmentProxy | undefined {
  if (input.values['proxy.useEnvironment'] !== true) return undefined;
  const httpProxy = first(input.environment, 'HTTP_PROXY', 'http_proxy');
  const httpsProxy = first(input.environment, 'HTTPS_PROXY', 'https_proxy');
  const noProxy = first(input.environment, 'NO_PROXY', 'no_proxy');
  if (httpProxy === undefined && httpsProxy === undefined) return undefined;
  return {
    ...(httpProxy === undefined ? {} : { httpProxy }),
    ...(httpsProxy === undefined ? {} : { httpsProxy }),
    ...(noProxy === undefined ? {} : { noProxy }),
  };
}

/**
 * The proxy policy of a send, or undefined when no proxy applies: nothing is configured, or the options are off. The
 * system answer counts only while "Use system proxy" is on.
 */
export function proxyPolicyData(input: ProxyPolicyInput): ProxyPolicyData | undefined {
  const custom = customOf(input);
  const environment = environmentOf(input);
  const system = input.values['proxy.useSystem'] === true ? input.system : undefined;
  if (custom === undefined && environment === undefined && system === undefined) return undefined;
  return {
    ...(custom === undefined ? {} : { custom }),
    ...(environment === undefined ? {} : { environment }),
    ...(system === undefined ? {} : { system }),
  };
}
