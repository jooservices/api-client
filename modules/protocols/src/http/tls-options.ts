import { constants } from 'node:crypto';
import { rootCertificates } from 'node:tls';
import type { HttpOptions, TlsMaterialForUrl, TlsProtocolName } from '@api-client/execution';

export interface TlsOptions {
  readonly rejectUnauthorized?: boolean;
  readonly secureOptions?: number;
  readonly ciphers?: string;
  /** The authorities that are trusted: the ones of Node and the ones the user added. */
  readonly ca?: string[];
  readonly cert?: string;
  readonly key?: string;
  readonly pfx?: Buffer;
  readonly passphrase?: string;
}

const PROTOCOL_FLAGS: Readonly<Record<TlsProtocolName, number>> = {
  TLSv1: constants.SSL_OP_NO_TLSv1,
  'TLSv1.1': constants.SSL_OP_NO_TLSv1_1,
  'TLSv1.2': constants.SSL_OP_NO_TLSv1_2,
  'TLSv1.3': constants.SSL_OP_NO_TLSv1_3,
};

/** The authorities and the client certificate of a URL; Node's own authorities stay trusted next to the added ones. */
function materialOptions(material: TlsMaterialForUrl): TlsOptions {
  return {
    ...(material.ca === undefined ? {} : { ca: [...rootCertificates, ...material.ca] }),
    ...(material.cert === undefined ? {} : { cert: material.cert }),
    ...(material.key === undefined ? {} : { key: material.key }),
    ...(material.pfx === undefined ? {} : { pfx: Buffer.from(material.pfx) }),
    ...(material.passphrase === undefined ? {} : { passphrase: material.passphrase }),
  };
}

/**
 * The options of the TLS handshake: verification, the protocols that are switched off, the cipher suites in the order
 * the user gave and the preference for the order of the server. Only what is set is returned.
 */
export function tlsOptions(
  verifyTls: boolean | undefined,
  options: HttpOptions,
  material: TlsMaterialForUrl = {},
): TlsOptions {
  const disabled = options.disabledTlsProtocols.reduce((flags, protocol) => flags | PROTOCOL_FLAGS[protocol], 0);
  const secureOptions = disabled | (options.serverCipherOrder ? constants.SSL_OP_CIPHER_SERVER_PREFERENCE : 0);
  return {
    ...(verifyTls === false ? { rejectUnauthorized: false } : {}),
    ...(secureOptions === 0 ? {} : { secureOptions }),
    ...(options.cipherSuites.length === 0 ? {} : { ciphers: options.cipherSuites.join(':') }),
    ...materialOptions(material),
  };
}
