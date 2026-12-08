import type { CookieJar } from '@api-client/execution';
import { MemoryCookieJar, type CookieChange, type StoredCookie } from '@api-client/network';

/** The cookies of one send: it starts from what the main process passed and remembers what the responses changed. */
export class RecordingJar implements CookieJar {
  public readonly changes: CookieChange[] = [];
  private readonly jar: MemoryCookieJar;

  public constructor(cookies: readonly StoredCookie[]) {
    this.jar = new MemoryCookieJar(undefined, cookies);
  }

  public cookieHeader(url: URL): string | undefined {
    return this.jar.cookieHeader(url);
  }

  public store(url: URL, setCookies: readonly string[]): void {
    this.changes.push(...this.jar.store(url, setCookies));
  }
}
