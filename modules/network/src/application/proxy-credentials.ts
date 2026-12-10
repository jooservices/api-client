/** The password of the proxy of each profile; the repository keeps it encrypted and returns it in clear only on read. */
export interface ProxyCredentialRepository {
  get(profileId: string): string | undefined;
  set(profileId: string, password: string): void;
  clear(profileId: string): boolean;
}

const MAX_PASSWORD_LENGTH = 1024;

/** The password is empty or longer than a proxy can be sent. */
export class InvalidProxyPasswordError extends Error {
  public constructor() {
    super('The proxy password is not valid.');
    this.name = 'InvalidProxyPasswordError';
  }
}

/** Settings > Proxy: the password of the proxy, which is a secret and so is not an option of the settings. */
export class ProxyCredentials {
  public constructor(private readonly repository: ProxyCredentialRepository) {}

  /** Whether a password is stored; the window never receives the password itself. */
  public has(profileId: string): boolean {
    return this.repository.get(profileId) !== undefined;
  }

  /** The password in clear, for the send that goes through the proxy. */
  public password(profileId: string): string | undefined {
    return this.repository.get(profileId);
  }

  public set(profileId: string, password: string): void {
    if (password === '' || password.length > MAX_PASSWORD_LENGTH) throw new InvalidProxyPasswordError();
    this.repository.set(profileId, password);
  }

  public clear(profileId: string): void {
    this.repository.clear(profileId);
  }
}
