import type { ClientCertificateSecret, LoadedClientCertificate, TlsMaterialData } from '../domain/index.js';

/** A file of a certificate could not be used: it is missing, unreadable or holds no certificate. */
export class CertificateFileError extends Error {
  public constructor(
    public readonly path: string,
    public readonly reason: 'unreadable' | 'no-certificate',
  ) {
    super(
      reason === 'unreadable'
        ? `The certificate file "${path}" could not be read.`
        : `The file "${path}" holds no certificate.`,
    );
    this.name = 'CertificateFileError';
  }
}

/** Reads a file of the machine. */
export type ReadFile = (path: string) => Promise<Uint8Array>;

const text = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);

async function read(readFile: ReadFile, path: string): Promise<Uint8Array> {
  try {
    return await readFile(path);
  } catch {
    throw new CertificateFileError(path, 'unreadable');
  }
}

async function loadClient(readFile: ReadFile, secret: ClientCertificateSecret): Promise<LoadedClientCertificate> {
  const { certificate, passphrase } = secret;
  const secretPart = passphrase === undefined ? {} : { passphrase };
  if (certificate.pfxPath !== undefined) {
    return { certificate, pfx: await read(readFile, certificate.pfxPath), ...secretPart };
  }
  const [cert, key] = await Promise.all([
    read(readFile, String(certificate.crtPath)),
    read(readFile, String(certificate.keyPath)),
  ]);
  return { certificate, cert: text(cert), key: text(key), ...secretPart };
}

/** The extra authorities of the CA file: the whole file, which may hold several certificates. */
async function loadCa(readFile: ReadFile, path: string): Promise<string[]> {
  const pem = text(await read(readFile, path));
  if (!pem.includes('-----BEGIN CERTIFICATE-----')) throw new CertificateFileError(path, 'no-certificate');
  return [pem];
}

/**
 * Reads the files of the CA file (when the option is on) and of the client certificates. A file that cannot be used
 * fails the whole send with a message that names it, so a request never goes out without the certificate it needs.
 */
export async function loadTlsMaterial(
  readFile: ReadFile,
  options: { readonly caPath: string | undefined; readonly clients: readonly ClientCertificateSecret[] },
): Promise<TlsMaterialData> {
  const [ca, clients] = await Promise.all([
    options.caPath === undefined ? [] : loadCa(readFile, options.caPath),
    Promise.all(options.clients.map((client) => loadClient(readFile, client))),
  ]);
  return { ca, clients };
}
