const SECRET_KEY = /pass(word)?|secret|token|authorization|api[-_]?key|cookie|credential/i;
/** The mask that replaces a secret. */
export const MASK = '***';

/** True when a field, header or parameter name looks like it carries a secret (the one list of log and console). */
export function isSecretName(name: string): boolean {
  return SECRET_KEY.test(name);
}

/** Replaces registered secret values in text and masks fields whose name looks like a secret. */
export class Redactor {
  private readonly secrets = new Set<string>();

  /** Values shorter than 4 characters are ignored: masking them would corrupt ordinary text. */
  public register(secret: string): void {
    if (secret.length >= 4) this.secrets.add(secret);
  }

  public unregister(secret: string): void {
    this.secrets.delete(secret);
  }

  public text(value: string): string {
    let result = value;
    for (const secret of this.secrets) result = result.split(secret).join(MASK);
    return result;
  }

  public value(value: unknown, key = ''): unknown {
    if (isSecretName(key)) return MASK;
    if (typeof value === 'string') return this.text(value);
    if (Array.isArray(value)) return value.map((item: unknown) => this.value(item));
    if (typeof value === 'object' && value !== null) {
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, this.value(v, k)]));
    }
    return value;
  }
}
