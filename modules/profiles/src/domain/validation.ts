import { passwordProblem } from './password-policy.js';
import { normalizeUsername } from './profile.js';

export type ProfileField = 'displayName' | 'username' | 'password' | 'avatar' | 'about';
export type ProfileErrors = Partial<Record<ProfileField, string>>;

export interface ProfileForm {
  readonly displayName: string;
  readonly username: string;
  readonly password: string;
  readonly avatar?: string | undefined;
}

const MAX_AVATAR_LENGTH = 70_000;
export const MAX_ABOUT_LENGTH = 500;
const USERNAME = /^[a-z0-9._-]{3,32}$/;

/** The fields of a profile that its owner can edit (the password has its own flow). */
export interface ProfileEdit {
  readonly displayName: string;
  readonly username: string;
  readonly avatar?: string | undefined;
  readonly about?: string | undefined;
}

function identityErrors(form: ProfileEdit, usernameTaken: (normalized: string) => boolean): ProfileErrors {
  const errors: ProfileErrors = {};
  if (form.displayName.trim() === '') errors.displayName = 'Enter a display name.';
  const username = normalizeUsername(form.username);
  if (!USERNAME.test(username)) {
    errors.username = 'Use 3 to 32 letters, digits, dots, dashes or underscores.';
  } else if (usernameTaken(username)) {
    errors.username = 'This username is already used.';
  }
  if (form.avatar !== undefined && (!form.avatar.startsWith('data:image/') || form.avatar.length > MAX_AVATAR_LENGTH)) {
    errors.avatar = 'Use a small image.';
  }
  return errors;
}

/** The reason each field of the form is not acceptable; an empty object means the form is valid. */
export function validateForm(form: ProfileForm, usernameTaken: (normalized: string) => boolean): ProfileErrors {
  const errors = identityErrors(form, usernameTaken);
  const password = passwordProblem(form.password);
  if (password !== undefined) errors.password = password;
  return errors;
}

/** The reason each edited field is not acceptable; the username may stay the one the profile already has. */
export function validateEdit(form: ProfileEdit, usernameTaken: (normalized: string) => boolean): ProfileErrors {
  const errors = identityErrors(form, usernameTaken);
  if ((form.about ?? '').length > MAX_ABOUT_LENGTH) {
    errors.about = `Use at most ${String(MAX_ABOUT_LENGTH)} characters.`;
  }
  return errors;
}
