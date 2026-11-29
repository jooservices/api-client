/** An OS keychain for tests: it "protects" a key by reversing and encoding it, and can be made unavailable. */
export class FakeKeychain {
  public available = true;

  public isAvailable(): Promise<boolean> {
    return Promise.resolve(this.available);
  }

  public protect(key: Uint8Array): Promise<string> {
    return Promise.resolve(`protected:${Buffer.from(key).reverse().toString('base64')}`);
  }

  public unprotect(protectedKey: string): Promise<Buffer | undefined> {
    return Promise.resolve(
      protectedKey.startsWith('protected:')
        ? Buffer.from(protectedKey.slice('protected:'.length), 'base64').reverse()
        : undefined,
    );
  }
}
