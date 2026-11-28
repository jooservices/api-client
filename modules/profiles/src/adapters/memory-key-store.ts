import { generateDataKey, zero } from '@api-client/crypto';
import type { KeyStore } from '../application/index.js';

/** Data keys in memory only; clearing a key overwrites it. */
export class MemoryKeyStore implements KeyStore {
  private readonly keys = new Map<string, Buffer>();

  public generate(profileId: string): void {
    this.keys.set(profileId, generateDataKey());
  }

  public set(profileId: string, key: Uint8Array): void {
    this.keys.set(profileId, Buffer.from(key));
  }

  public get(profileId: string): Buffer | undefined {
    return this.keys.get(profileId);
  }

  public has(profileId: string): boolean {
    return this.keys.has(profileId);
  }

  public clear(profileId: string): void {
    const key = this.keys.get(profileId);
    if (key !== undefined) zero(key);
    this.keys.delete(profileId);
  }
}
