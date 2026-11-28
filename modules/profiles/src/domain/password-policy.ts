export const MIN_PASSWORD_LENGTH = 8;
/** No maximum below 128 characters is allowed (FR-ACC-02-2); a very large bound only protects the key derivation. */
export const MAX_PASSWORD_LENGTH = 1024;

export function passwordProblem(password: string): string | undefined {
  if (password.length < MIN_PASSWORD_LENGTH) return `Use at least ${String(MIN_PASSWORD_LENGTH)} characters.`;
  if (password.length > MAX_PASSWORD_LENGTH) return `Use at most ${String(MAX_PASSWORD_LENGTH)} characters.`;
  return undefined;
}

export type Strength = 0 | 1 | 2 | 3 | 4;

const CLASSES = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/];

/** A simple strength score from 0 (empty) to 4: length and variety, with repeated characters penalised. */
export function passwordStrength(password: string): Strength {
  if (password.length === 0) return 0;
  const variety = CLASSES.filter((pattern) => pattern.test(password)).length;
  const distinct = new Set(password).size;
  const points = [
    password.length >= MIN_PASSWORD_LENGTH && distinct >= 4,
    password.length >= 12 && distinct >= 6,
    variety >= 3,
    password.length >= 16 && variety >= 2 && distinct >= 8,
  ];
  return points.filter(Boolean).length as Strength;
}
