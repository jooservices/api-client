import { describe, expect, it, vi } from 'vitest';

const storage = vi.hoisted(() => ({ available: true }));

vi.mock('electron', () => ({
  safeStorage: {
    isAsyncEncryptionAvailable: () => Promise.resolve(storage.available),
    encryptStringAsync: (text: string) => Promise.resolve(Buffer.from(`sealed:${text}`)),
    decryptStringAsync: (data: Buffer) => {
      const text = data.toString();
      if (!text.startsWith('sealed:')) return Promise.reject(new Error('This entry was not sealed here.'));
      return Promise.resolve({ shouldReEncrypt: false, result: text.slice('sealed:'.length) });
    },
  },
}));

const { SafeStorageKeychain } = await import('./keychain.js');

describe('safeStorage keychain', () => {
  it('Given the OS keychain, when asked, then availability follows safeStorage', async () => {
    const keychain = new SafeStorageKeychain();
    expect(await keychain.isAvailable()).toBe(true);
    storage.available = false;
    expect(await keychain.isAvailable()).toBe(false);
    storage.available = true;
  });

  it('Given a key, when protected and opened again, then the same bytes return and the stored text is not the key', async () => {
    const keychain = new SafeStorageKeychain();
    const key = Buffer.from('0123456789abcdef0123456789abcdef');
    const protectedKey = await keychain.protect(key);
    expect(protectedKey).not.toContain(key.toString('base64'));
    expect((await keychain.unprotect(protectedKey))?.equals(key)).toBe(true);
  });

  it('Given an entry that this keychain cannot open, when opened, then nothing is returned instead of an error', async () => {
    expect(await new SafeStorageKeychain().unprotect(Buffer.from('foreign').toString('base64'))).toBeUndefined();
  });
});
