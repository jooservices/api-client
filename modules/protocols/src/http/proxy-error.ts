/** A failure of the proxy itself (it cannot be reached, it refuses or asks for credentials), not of the host. */
export class ProxyError extends Error {
  public constructor(
    /** `PROXY_UNREACHABLE`, `PROXY_REJECTED`, `PROXY_AUTH_REQUIRED` or `PROXY_SOCKS_FAILED`. */
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ProxyError';
  }
}
