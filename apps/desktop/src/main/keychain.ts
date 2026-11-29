import type { KeychainStore } from '@api-client/profiles';
import { safeStorage } from 'electron';

/** The OS keychain through Electron's safeStorage (Keychain on macOS, DPAPI on Windows, the secret service on Linux). */
export class SafeStorageKeychain implements KeychainStore {
  public isAvailable(): Promise<boolean> {
    return safeStorage.isAsyncEncryptionAvailable();
  }

  public async protect(key: Uint8Array): Promise<string> {
    return (await safeStorage.encryptStringAsync(Buffer.from(key).toString('base64'))).toString('base64');
  }

  /** Nothing is returned when the entry cannot be opened (another user, another machine, a reset keychain). */
  public async unprotect(protectedKey: string): Promise<Buffer | undefined> {
    try {
      const opened = await safeStorage.decryptStringAsync(Buffer.from(protectedKey, 'base64'));
      return Buffer.from(opened.result, 'base64');
    } catch {
      return undefined;
    }
  }
}
