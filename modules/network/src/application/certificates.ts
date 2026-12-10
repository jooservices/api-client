import {
  InvalidCertificateError,
  checkCertificateInput,
  type ClientCertificate,
  type ClientCertificateInput,
  type ClientCertificateSecret,
} from '../domain/index.js';
import type { IdGenerator } from './header-presets.js';

/** The client certificates of one profile; the repository keeps the passphrases encrypted. */
export interface CertificateRepository {
  list(profileId: string): ClientCertificateSecret[];
  insert(profileId: string, certificate: ClientCertificateSecret): void;
  update(profileId: string, certificate: ClientCertificateSecret): boolean;
  remove(profileId: string, id: string): boolean;
}

export class CertificateNotFoundError extends Error {
  public constructor(public readonly id: string) {
    super(`There is no certificate "${id}".`);
    this.name = 'CertificateNotFoundError';
  }
}

const sameTarget = (
  a: Pick<ClientCertificate, 'host' | 'port'>,
  b: Pick<ClientCertificate, 'host' | 'port'>,
): boolean => a.host === b.host && a.port === b.port;

/** Settings > Certificates: the client certificates of a profile, one per host and port. */
export class Certificates {
  public constructor(
    private readonly repository: CertificateRepository,
    private readonly ids: IdGenerator,
  ) {}

  /** The list the window shows: no passphrase, only whether there is one. */
  public list(profileId: string): ClientCertificate[] {
    return this.repository.list(profileId).map((entry) => entry.certificate);
  }

  /** Every certificate with its passphrase in clear, for the handshake of a send. */
  public secrets(profileId: string): ClientCertificateSecret[] {
    return this.repository.list(profileId);
  }

  public add(profileId: string, input: ClientCertificateInput): ClientCertificate {
    const entry = this.build(profileId, this.ids.next(), input, undefined);
    this.repository.insert(profileId, entry);
    return entry.certificate;
  }

  public update(profileId: string, id: string, input: ClientCertificateInput): ClientCertificate {
    const current = this.repository.list(profileId).find((entry) => entry.certificate.id === id);
    if (current === undefined) throw new CertificateNotFoundError(id);
    const entry = this.build(profileId, id, input, current.passphrase);
    this.repository.update(profileId, entry);
    return entry.certificate;
  }

  public remove(profileId: string, id: string): void {
    if (!this.repository.remove(profileId, id)) throw new CertificateNotFoundError(id);
  }

  /** A valid entry: the checked input, the passphrase it brings (or keeps) and no second one for the same target. */
  private build(
    profileId: string,
    id: string,
    input: ClientCertificateInput,
    kept: string | undefined,
  ): ClientCertificateSecret {
    const checked = checkCertificateInput(input);
    const others = this.repository.list(profileId).filter((entry) => entry.certificate.id !== id);
    if (others.some((entry) => sameTarget(entry.certificate, checked))) throw new InvalidCertificateError('DUPLICATE');
    const passphrase = input.passphrase ?? kept;
    const secret = passphrase === undefined || passphrase === '' ? undefined : passphrase;
    return {
      certificate: { id, ...checked, hasPassphrase: secret !== undefined },
      ...(secret === undefined ? {} : { passphrase: secret }),
    };
  }
}
