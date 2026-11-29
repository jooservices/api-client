import type { Socket } from 'node:net';
import type { TLSSocket } from 'node:tls';
import type { Header, NetworkInfo } from '@api-client/execution';

const names = (value: string | string[] | undefined): string => [value].flat().join(', ');

const isTls = (socket: Socket): socket is TLSSocket => 'getPeerCertificate' in socket;

/** Addresses of the connection and, for HTTPS, the TLS session and the server certificate. */
export function networkOf(socket: Socket): NetworkInfo {
  const addresses = {
    localAddress: `${String(socket.localAddress)}:${String(socket.localPort)}`,
    remoteAddress: `${String(socket.remoteAddress)}:${String(socket.remotePort)}`,
  };
  if (!isTls(socket)) return addresses;
  const certificate = socket.getPeerCertificate();
  const protocol = socket.getProtocol();
  return {
    ...addresses,
    tlsProtocol: String(protocol),
    cipher: socket.getCipher().name,
    certificate: {
      subject: names(certificate.subject.CN),
      issuer: names(certificate.issuer.CN),
      validFrom: certificate.valid_from,
      validTo: certificate.valid_to,
      fingerprint: certificate.fingerprint256,
    },
  };
}

/** The raw header list of an HTTP/1 response: name and value pairs in the order they came. */
export function headersOfRaw(raw: readonly string[]): Header[] {
  const headers: Header[] = [];
  for (let index = 0; index < raw.length; index += 2) {
    headers.push({ name: String(raw[index]), value: String(raw[index + 1]) });
  }
  return headers;
}

/** The headers of an HTTP/2 response: the pseudo-headers are left out and a header with several values is repeated. */
export function headersOfHttp2(headers: Readonly<Record<string, string | string[] | number | undefined>>): Header[] {
  return Object.entries(headers)
    .filter(([name]) => !name.startsWith(':'))
    .flatMap(([name, value]) => [value ?? ''].flat().map((item) => ({ name, value: String(item) })));
}

/** The values of every header with this name, in order. */
export function valuesOf(headers: readonly Header[], name: string): string[] {
  return headers.filter((header) => header.name.toLowerCase() === name).map((header) => header.value);
}
