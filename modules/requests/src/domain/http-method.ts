export const STANDARD_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'] as const;

export class InvalidMethodError extends Error {
  public constructor(public readonly method: string) {
    super(`"${method}" is not a valid HTTP method.`);
    this.name = 'InvalidMethodError';
  }
}

// RFC 9110 token characters.
const TOKEN = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;

/** A method is any token; custom methods are allowed (FR-REQ-02-1). */
export function isValidMethod(method: string): boolean {
  return TOKEN.test(method);
}

export function assertValidMethod(method: string): string {
  if (!isValidMethod(method)) throw new InvalidMethodError(method);
  return method;
}

export function isStandardMethod(method: string): boolean {
  return (STANDARD_METHODS as readonly string[]).includes(method);
}
