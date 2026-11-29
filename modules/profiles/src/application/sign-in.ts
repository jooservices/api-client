import { backoffSeconds, passwordProblem } from '../domain/index.js';
import type { Clock, KeyWrapper, PasswordHasher, ProfileRepository, StoredProfile } from './ports.js';

export interface SignInDependencies {
  readonly profiles: ProfileRepository;
  readonly wrapper: KeyWrapper;
  readonly hasher: PasswordHasher;
  readonly clock: Clock;
}

export type SignInRefusal =
  | { readonly ok: false; readonly reason: 'unknown-profile' }
  | { readonly ok: false; readonly reason: 'delayed'; readonly retryAfterSeconds: number }
  | {
      readonly ok: false;
      readonly reason: 'wrong-password';
      readonly failures: number;
      readonly retryAfterSeconds: number;
    };

export type SignInResult =
  { readonly ok: true; readonly stored: StoredProfile; readonly dataKey: Buffer } | SignInRefusal;

const secondsUntil = (instant: string, now: Date): number =>
  Math.max(0, Math.ceil((Date.parse(instant) - now.getTime()) / 1000));

/**
 * Proves a password by opening the data key with it. After five wrong passwords in a row every further attempt is
 * refused for a growing time, which survives a restart of the application.
 */
export class SignIn {
  public constructor(private readonly deps: SignInDependencies) {}

  public execute(profileId: string, password: string): SignInResult {
    const { profiles, wrapper, clock } = this.deps;
    const stored = profiles.findPermanent(profileId);
    if (stored === undefined) return { ok: false, reason: 'unknown-profile' };
    const now = clock.now();
    if (stored.lockedUntil !== undefined && Date.parse(stored.lockedUntil) > now.getTime()) {
      return { ok: false, reason: 'delayed', retryAfterSeconds: secondsUntil(stored.lockedUntil, now) };
    }
    const dataKey = wrapper.unwrap('password', password, stored.wraps);
    if (dataKey === undefined) {
      const failures = stored.failedAttempts + 1;
      const delay = backoffSeconds(failures);
      profiles.recordFailure(
        profileId,
        failures,
        delay === 0 ? undefined : new Date(now.getTime() + delay * 1000).toISOString(),
      );
      return { ok: false, reason: 'wrong-password', failures, retryAfterSeconds: delay };
    }
    profiles.recordSignIn(profileId, now);
    return { ok: true, stored, dataKey };
  }
}

export type PasswordResetResult =
  | { readonly ok: true; readonly stored: StoredProfile; readonly dataKey: Buffer }
  | { readonly ok: false; readonly reason: 'unknown-profile' | 'wrong-recovery-key' }
  | { readonly ok: false; readonly reason: 'weak-password'; readonly problem: string };

/**
 * Sets a new password with the recovery key: the data key is opened with the recovery wrap and wrapped again with
 * the new password. Nothing that is encrypted with the data key changes.
 */
export class ResetPasswordWithRecoveryKey {
  public constructor(private readonly deps: SignInDependencies) {}

  public execute(profileId: string, recoveryKey: string, newPassword: string): PasswordResetResult {
    const { profiles, wrapper, hasher, clock } = this.deps;
    const stored = profiles.findPermanent(profileId);
    if (stored === undefined) return { ok: false, reason: 'unknown-profile' };
    const problem = passwordProblem(newPassword);
    if (problem !== undefined) return { ok: false, reason: 'weak-password', problem };
    const dataKey = wrapper.unwrap('recovery', recoveryKey, stored.wraps);
    if (dataKey === undefined) return { ok: false, reason: 'wrong-recovery-key' };
    profiles.replacePassword(profileId, hasher.hash(newPassword), wrapper.wrapPassword(dataKey, newPassword));
    profiles.recordSignIn(profileId, clock.now());
    return { ok: true, stored, dataKey };
  }
}
