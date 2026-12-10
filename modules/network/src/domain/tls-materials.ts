import { certificateFor, certificateLabel, type ClientCertificate } from './certificate.js';

/** A client certificate with the content of its files read, ready for a handshake. */
export interface LoadedClientCertificate {
  readonly certificate: ClientCertificate;
  readonly cert?: string;
  readonly key?: string;
  readonly pfx?: Uint8Array;
  readonly passphrase?: string;
}

/** Everything a send needs for TLS: the extra authorities and the client certificates. It crosses to the executor. */
export interface TlsMaterialData {
  readonly ca: readonly string[];
  readonly clients: readonly LoadedClientCertificate[];
}

/** What the handshake to one URL uses (the shape the HTTP adapter asks for); fields that are not set are absent. */
export interface TlsForUrl {
  readonly ca?: readonly string[];
  readonly cert?: string;
  readonly key?: string;
  readonly pfx?: Uint8Array;
  readonly passphrase?: string;
  readonly certificateLabel?: string;
}

/** The CA and client certificates of a send; the client certificate is chosen per URL, so a redirect gets its own. */
export class TlsMaterials {
  public constructor(private readonly data: TlsMaterialData) {}

  public forUrl(url: URL): TlsForUrl {
    const ca = this.data.ca.length === 0 ? {} : { ca: this.data.ca };
    const chosen = certificateFor(
      this.data.clients.map((client) => client.certificate),
      url,
    );
    const client = this.data.clients.find((entry) => entry.certificate.id === chosen?.id);
    if (client === undefined) return ca;
    return {
      ...ca,
      ...(client.cert === undefined ? {} : { cert: client.cert }),
      ...(client.key === undefined ? {} : { key: client.key }),
      ...(client.pfx === undefined ? {} : { pfx: client.pfx }),
      ...(client.passphrase === undefined ? {} : { passphrase: client.passphrase }),
      certificateLabel: certificateLabel(client.certificate),
    };
  }
}
