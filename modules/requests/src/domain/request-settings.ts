export const HTTP_VERSIONS = ['auto', 'http1', 'http2'] as const;
export type HttpVersion = (typeof HTTP_VERSIONS)[number];

export const TLS_PROTOCOLS = ['TLSv1', 'TLSv1.1', 'TLSv1.2', 'TLSv1.3'] as const;
export type TlsProtocol = (typeof TLS_PROTOCOLS)[number];

export const MAX_REDIRECT_LIMIT = 100;

/** The 14 settings of a request (BR FR-REQ-06-1 to FR-REQ-06-14), as they are in effect. */
export interface SettingValues {
  readonly httpVersion: HttpVersion;
  readonly verifyTls: boolean;
  readonly followRedirects: boolean;
  readonly followOriginalMethod: boolean;
  readonly followAuthorization: boolean;
  readonly removeReferer: boolean;
  readonly strictParser: boolean;
  readonly encodeUrl: boolean;
  readonly disableCookieJar: boolean;
  readonly serverCipherOrder: boolean;
  readonly maxRedirects: number;
  readonly disabledTlsProtocols: readonly TlsProtocol[];
  readonly cipherSuites: readonly string[];
  /** Milliseconds; 0 waits for the server without limit. */
  readonly timeoutMs: number;
}

export type SettingName = keyof SettingValues;

/** What a request overrides: a setting that is missing here follows the default. */
export type SettingsOverrides = Partial<SettingValues>;

export const DEFAULT_REQUEST_SETTINGS: SettingValues = {
  httpVersion: 'auto',
  verifyTls: true,
  followRedirects: true,
  followOriginalMethod: false,
  followAuthorization: false,
  removeReferer: false,
  strictParser: false,
  encodeUrl: true,
  disableCookieJar: false,
  serverCipherOrder: false,
  maxRedirects: 10,
  disabledTlsProtocols: [],
  cipherSuites: [],
  timeoutMs: 0,
};

export class InvalidSettingError extends Error {
  public constructor(
    public readonly setting: SettingName,
    reason: string,
  ) {
    super(`The setting "${setting}" ${reason}.`);
    this.name = 'InvalidSettingError';
  }
}

const CIPHER_NAME = /^[A-Za-z0-9_-]+$/;

const isWholeNumber = (value: unknown, min: number, max: number): boolean =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;

function checkList(name: SettingName, value: readonly string[]): readonly string[] {
  if (name === 'disabledTlsProtocols') {
    if (!value.every((item) => (TLS_PROTOCOLS as readonly string[]).includes(item))) {
      throw new InvalidSettingError(name, `must only name ${TLS_PROTOCOLS.join(', ')}`);
    }
    return [...new Set(value)];
  }
  const suites = value.map((suite) => suite.trim());
  if (!suites.every((suite) => CIPHER_NAME.test(suite))) {
    throw new InvalidSettingError(name, 'has a cipher suite with an invalid name');
  }
  return [...new Set(suites)];
}

/** The value as it is stored: checked, and lists without repeats. Anything that is not allowed is refused. */
export function checkSetting<N extends SettingName>(name: N, value: SettingValues[N]): SettingValues[N] {
  const raw: unknown = value;
  if (name === 'httpVersion' && !(HTTP_VERSIONS as readonly unknown[]).includes(raw)) {
    throw new InvalidSettingError(name, 'must be auto, http1 or http2');
  }
  if (name === 'maxRedirects' && !isWholeNumber(raw, 0, MAX_REDIRECT_LIMIT)) {
    throw new InvalidSettingError(name, `must be a whole number from 0 to ${String(MAX_REDIRECT_LIMIT)}`);
  }
  if (name === 'timeoutMs' && !isWholeNumber(raw, 0, Number.MAX_SAFE_INTEGER)) {
    throw new InvalidSettingError(name, 'must be a whole number of milliseconds, 0 or more');
  }
  if (name === 'disabledTlsProtocols' || name === 'cipherSuites') {
    return checkList(name, raw as readonly string[]) as SettingValues[N];
  }
  return value;
}

/** The settings in effect: what the request overrides wins over the defaults (the application settings). */
export function mergeSettings(defaults: SettingValues, overrides: SettingsOverrides): SettingValues {
  return { ...defaults, ...overrides };
}

/** What the HTTP adapter is told; the names are the ones of the adapter, not of the screen. */
export interface HttpSendOptions {
  readonly httpVersion: HttpVersion;
  readonly followRedirects: boolean;
  readonly followOriginalMethod: boolean;
  readonly followAuthorization: boolean;
  readonly removeReferer: boolean;
  readonly strictParser: boolean;
  readonly useCookieJar: boolean;
  readonly serverCipherOrder: boolean;
  readonly maxRedirects: number;
  readonly disabledTlsProtocols: readonly TlsProtocol[];
  readonly cipherSuites: readonly string[];
}

export function httpSendOptions(settings: SettingValues): HttpSendOptions {
  return {
    httpVersion: settings.httpVersion,
    followRedirects: settings.followRedirects,
    followOriginalMethod: settings.followOriginalMethod,
    followAuthorization: settings.followAuthorization,
    removeReferer: settings.removeReferer,
    strictParser: settings.strictParser,
    useCookieJar: !settings.disableCookieJar,
    serverCipherOrder: settings.serverCipherOrder,
    maxRedirects: settings.maxRedirects,
    disabledTlsProtocols: settings.disabledTlsProtocols,
    cipherSuites: settings.cipherSuites,
  };
}

export interface SettingDefinition {
  readonly name: SettingName;
  readonly reference: string;
  readonly label: string;
  readonly description: string;
  /** True when the application settings (P03-S06) hold a default that the request can follow. */
  readonly hasGlobalDefault: boolean;
}

type Row = readonly [SettingName, string, string, string, boolean];

const ROWS: readonly Row[] = [
  [
    'httpVersion',
    'FR-REQ-06-1',
    'HTTP version',
    'Auto negotiates with the server; HTTP/1.x or HTTP/2 forces one.',
    true,
  ],
  [
    'verifyTls',
    'FR-REQ-06-2',
    'Verify the SSL certificate',
    'Turn off to accept certificates that cannot be verified, for this request only.',
    true,
  ],
  [
    'followRedirects',
    'FR-REQ-06-3',
    'Automatically follow redirects',
    'Follow 3xx responses with a Location header.',
    true,
  ],
  [
    'followOriginalMethod',
    'FR-REQ-06-4',
    'Follow original HTTP method',
    'Redirect with the original method instead of GET.',
    false,
  ],
  [
    'followAuthorization',
    'FR-REQ-06-5',
    'Follow Authorization header',
    'Keep the Authorization header when a redirect goes to another host.',
    false,
  ],
  [
    'removeReferer',
    'FR-REQ-06-6',
    'Remove referer header on redirect',
    'Do not send a Referer header when following a redirect.',
    false,
  ],
  ['strictParser', 'FR-REQ-06-7', 'Enable strict HTTP parser', 'Reject responses with invalid headers.', false],
  [
    'encodeUrl',
    'FR-REQ-06-8',
    'Encode URL automatically',
    'Encode the path, the query and the fragment before sending.',
    false,
  ],
  [
    'disableCookieJar',
    'FR-REQ-06-9',
    'Disable cookie jar',
    'Do not store cookies from this request and do not send stored cookies.',
    true,
  ],
  [
    'serverCipherOrder',
    'FR-REQ-06-10',
    'Use server cipher suite order',
    'Prefer the order of the server during the TLS handshake.',
    false,
  ],
  ['maxRedirects', 'FR-REQ-06-11', 'Maximum number of redirects', 'Stop after this many redirects (0 to 100).', false],
  [
    'disabledTlsProtocols',
    'FR-REQ-06-12',
    'TLS/SSL protocols disabled during handshake',
    'Protocol versions that must not be used.',
    false,
  ],
  [
    'cipherSuites',
    'FR-REQ-06-13',
    'Cipher suites',
    'An ordered list of cipher suite names; empty uses the defaults.',
    false,
  ],
  [
    'timeoutMs',
    'FR-REQ-06-14',
    'Request timeout in ms',
    'Overrides the application timeout; 0 waits without limit.',
    true,
  ],
];

/** The settings in the order of the BR; the Settings tab is drawn from this list. */
export const SETTING_DEFINITIONS: readonly SettingDefinition[] = ROWS.map(
  ([name, reference, label, description, hasGlobalDefault]) => ({
    name,
    reference,
    label,
    description,
    hasGlobalDefault,
  }),
);
