import { passwordProblem } from './password-policy.js';
import { normalizeUsername } from './profile.js';

export type ProfileField = 'displayName' | 'username' | 'password' | 'avatar';
export type ProfileErrors = Partial<Record<ProfileField, string>>;

export interface ProfileForm {
  readonly displayName: string;
  readonly username: string;
  readonly password: string;
  readonly avatar?: string | undefined;
}

const MAX_AVATAR_LENGTH = 70_000;
const USERNAME = /^[a-z0-9._-]{3,32}$/;

/** The reason each field of the form is not acceptable; an empty object means the form is valid. */
export function validateForm(form: ProfileForm, usernameTaken: (normalized: string) => boolean): ProfileErrors {
  const errors: ProfileErrors = {};
  if (form.displayName.trim() === '') errors.displayName = 'Enter a display name.';
  const username = normalizeUsername(form.username);
  if (!USERNAME.test(username)) {
    errors.username = 'Use 3 to 32 letters, digits, dots, dashes or underscores.';
  } else if (usernameTaken(username)) {
    errors.username = 'This username is already used.';
  }
  const password = passwordProblem(form.password);
  if (password !== undefined) errors.password = password;
  if (form.avatar !== undefined && (!form.avatar.startsWith('data:image/') || form.avatar.length > MAX_AVATAR_LENGTH)) {
    errors.avatar = 'Use a small image.';
  }
  return errors;
}
