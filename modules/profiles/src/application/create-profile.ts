import {
  newPermanentProfile,
  normalizeUsername,
  passwordStrength,
  validateForm,
  type Profile,
  type ProfileErrors,
  type ProfileForm,
  type Strength,
} from '../domain/index.js';
import type { Clock, IdGenerator, KeyWrapper, PasswordHasher, ProfileRepository } from './ports.js';

export interface CreateProfileInput extends ProfileForm {
  readonly staySignedIn: boolean;
}

export interface CreateProfileDependencies {
  readonly profiles: ProfileRepository;
  readonly hasher: PasswordHasher;
  readonly wrapper: KeyWrapper;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

export type CreateProfileResult =
  | { readonly ok: true; readonly profile: Profile; readonly recoveryKey: string; readonly dataKey: Buffer }
  | { readonly ok: false; readonly errors: ProfileErrors };

export interface FormCheck {
  readonly errors: ProfileErrors;
  readonly strength: Strength;
}

/** Checks the form as the user types: the reason for each field and the password strength. */
export function checkProfileForm(profiles: Pick<ProfileRepository, 'usernameExists'>, form: ProfileForm): FormCheck {
  return {
    errors: validateForm(form, (username) => profiles.usernameExists(username)),
    strength: passwordStrength(form.password),
  };
}

/**
 * Creates a permanent profile: a slow salted password hash, a random data key wrapped by the password and by a
 * recovery key, and the first profile becomes the default one. The recovery key is returned once and never stored.
 */
export class CreateProfile {
  public constructor(private readonly deps: CreateProfileDependencies) {}

  public execute(input: CreateProfileInput): CreateProfileResult {
    const { profiles, hasher, wrapper, clock, ids } = this.deps;
    const errors = validateForm(input, (username) => profiles.usernameExists(username));
    if (Object.keys(errors).length > 0) return { ok: false, errors };
    const profile = newPermanentProfile({
      id: ids.next(),
      displayName: input.displayName,
      username: normalizeUsername(input.username),
      avatar: input.avatar,
      isDefault: profiles.listPermanent().length === 0,
      now: clock.now(),
    });
    const keys = wrapper.createKeys(input.password);
    profiles.createPermanent(profile, {
      passwordHash: hasher.hash(input.password),
      wraps: keys.wraps,
      staySignedIn: input.staySignedIn,
    });
    return { ok: true, profile, recoveryKey: keys.recoveryKey, dataKey: keys.dataKey };
  }
}
