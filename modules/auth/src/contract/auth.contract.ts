import { describe, expect, it } from 'vitest';
import { MASK, authorize, type AuthRegistry, type AuthStrategy } from '../application/index.js';
import { AuthError } from '../domain/index.js';

/** A fixed time and nonce: the same configuration must then give the same output every time. */
const CONTEXT = { now: new Date('2026-01-01T00:00:00.000Z'), nonce: 'fixed-nonce' };

/** A configuration the strategy accepts, with a value in every field. */
export interface AuthContractSample {
  readonly valid: Readonly<Record<string, string>>;
}

/**
 * Every authorization strategy passes this suite: deterministic output for a fixed time and nonce, secrets masked
 * for events, and a typed error for a configuration that cannot be sent.
 */
export function describeAuthContract(registry: AuthRegistry, strategy: AuthStrategy, sample: AuthContractSample): void {
  describe(`auth contract: ${strategy.type}`, () => {
    const config = { type: strategy.type, fields: sample.valid };

    it('produces deterministic output for a fixed time and nonce', () => {
      const first = authorize(registry, config, CONTEXT);
      expect(authorize(registry, config, CONTEXT)).toEqual(first);
      expect(first.length).toBeGreaterThan(0);
    });

    it('masks every secret field and keeps the others in what events and the Console show', () => {
      const masked = registry.mask(config);
      for (const spec of strategy.fields) {
        expect(masked.fields[spec.name]).toBe(spec.secret ? MASK : sample.valid[spec.name]);
      }
    });

    it('rejects a field it does not know with a typed error', () => {
      expect(() => {
        strategy.validate({ ...sample.valid, unknownField: 'x' });
      }).toThrow(AuthError);
    });

    it('rejects a value that spans lines with a typed error, except in a field declared multiline', () => {
      for (const spec of strategy.fields.filter((field) => field.multiline !== true)) {
        expect(() => {
          strategy.validate({ ...sample.valid, [spec.name]: 'a\r\nInjected: yes' });
        }).toThrow(expect.objectContaining({ code: 'INVALID_CONFIG' }) as Error);
      }
    });
  });
}
