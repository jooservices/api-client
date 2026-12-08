export type AuthErrorCode = 'UNKNOWN_TYPE' | 'NOT_AVAILABLE' | 'INVALID_CONFIG';

/** An authorization problem the person can fix: an unknown or unavailable type, or a field that is not valid. */
export class AuthError extends Error {
  public constructor(
    public readonly code: AuthErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'AuthError';
  }
}
