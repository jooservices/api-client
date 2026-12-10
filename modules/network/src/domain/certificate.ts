/** A client certificate as the list shows it: the passphrase is never part of it, only whether there is one. */
export interface ClientCertificate {
  readonly id: string;
  /** A host name, or `*.` and a domain for every subdomain of it. */
  readonly host: string;
  /** Without a port the certificate is used for every port of the host. */
  readonly port?: number;
  /** The certificate and the private key as PEM files; or the PFX file that holds both. */
  readonly crtPath?: string;
  readonly keyPath?: string;
  readonly pfxPath?: string;
  readonly hasPassphrase: boolean;
}

/** What a person fills in. On an edit, a passphrase that is `undefined` keeps the stored one and `''` removes it. */
export interface ClientCertificateInput {
  readonly host: string;
  readonly port?: number | undefined;
  readonly crtPath?: string | undefined;
  readonly keyPath?: string | undefined;
  readonly pfxPath?: string | undefined;
  readonly passphrase?: string | undefined;
}

/** A certificate with its passphrase in clear: it exists only in memory, to be handed to the TLS handshake. */
export interface ClientCertificateSecret {
  readonly certificate: ClientCertificate;
  readonly passphrase?: string;
}

export type CertificateProblem = 'HOST_INVALID' | 'PORT_INVALID' | 'FILES_REQUIRED' | 'FILES_CONFLICT' | 'DUPLICATE';

export class InvalidCertificateError extends Error {
  public constructor(public readonly problem: CertificateProblem) {
    super(`The certificate is not valid: ${problem}.`);
    this.name = 'InvalidCertificateError';
  }
}

const HOST = /^(\*\.)?[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/;
const MAX_HOST_LENGTH = 253;
const MAX_PORT = 65535;

/** A host as certificates keep it: lower case, a plain name or `*.` and a domain. */
export function normalizeCertificateHost(input: string): string {
  const host = input.trim().toLowerCase();
  if (host.length > MAX_HOST_LENGTH || !HOST.test(host)) throw new InvalidCertificateError('HOST_INVALID');
  return host;
}

const blank = (path: string | undefined): boolean => path === undefined || path.trim() === '';

const checkPort = (port: number | undefined): void => {
  if (port !== undefined && (!Number.isInteger(port) || port < 1 || port > MAX_PORT)) {
    throw new InvalidCertificateError('PORT_INVALID');
  }
};

type CertificateFiles = Pick<ClientCertificate, 'crtPath' | 'keyPath' | 'pfxPath'>;

/** Either a certificate with its key or a PFX file, never both and never half of a pair. */
function checkFiles(input: ClientCertificateInput): CertificateFiles {
  const pem = !blank(input.crtPath) || !blank(input.keyPath);
  if (pem && !blank(input.pfxPath)) throw new InvalidCertificateError('FILES_CONFLICT');
  if (pem) {
    if (blank(input.crtPath) || blank(input.keyPath)) throw new InvalidCertificateError('FILES_REQUIRED');
    return { crtPath: String(input.crtPath).trim(), keyPath: String(input.keyPath).trim() };
  }
  if (blank(input.pfxPath)) throw new InvalidCertificateError('FILES_REQUIRED');
  return { pfxPath: String(input.pfxPath).trim() };
}

/**
 * Checks what a person typed and returns it in the form that is stored: the host normalised, the port a whole number
 * from 1 to 65535, and either a certificate with its key or a PFX file (never both).
 */
export function checkCertificateInput(input: ClientCertificateInput): Omit<ClientCertificate, 'id' | 'hasPassphrase'> {
  const host = normalizeCertificateHost(input.host);
  checkPort(input.port);
  const files = checkFiles(input);
  return { host, ...(input.port === undefined ? {} : { port: input.port }), ...files };
}

/** True when a host pattern covers a host: the same name, or for `*.domain` any name below the domain. */
export function hostMatches(pattern: string, host: string): boolean {
  const name = host.toLowerCase();
  if (!pattern.startsWith('*.')) return pattern === name;
  return name.length > pattern.length - 1 && name.endsWith(pattern.slice(1));
}

/** The port a URL connects to: the one it names, or the one of its scheme. */
export function effectivePort(url: URL): number {
  if (url.port !== '') return Number(url.port);
  return url.protocol === 'http:' ? 80 : 443;
}

/** Higher is more specific: an exact host beats a wildcard, a port beats no port. */
function specificity(certificate: ClientCertificate): number {
  return (certificate.host.startsWith('*.') ? 0 : 2) + (certificate.port === undefined ? 0 : 1);
}

/** The certificate to present to a URL: the most specific one whose host and port fit; none when nothing fits. */
export function certificateFor<T extends ClientCertificate>(certificates: readonly T[], url: URL): T | undefined {
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const port = effectivePort(url);
  return certificates
    .filter((entry) => hostMatches(entry.host, host) && (entry.port === undefined || entry.port === port))
    .sort((a, b) => specificity(b) - specificity(a))[0];
}

/** How a certificate is named where it is shown (the Console, the response): its host and port. */
export function certificateLabel(certificate: ClientCertificate): string {
  return certificate.port === undefined ? certificate.host : `${certificate.host}:${String(certificate.port)}`;
}
