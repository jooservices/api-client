export interface Profile {
  readonly id: string;
  readonly name: string;
  readonly isTemporary: boolean;
  readonly createdAt: string;
  readonly username?: string | undefined;
  readonly avatar?: string | undefined;
  readonly isDefault?: boolean | undefined;
  /** A few lines about the profile owner ("about me"); empty when not set. */
  readonly about?: string | undefined;
}

/** A guest session is a profile that is marked temporary and is deleted when the session ends. */
export function newGuestProfile(id: string, now: Date): Profile {
  return { id, name: 'Guest', isTemporary: true, createdAt: now.toISOString() };
}

export interface NewProfile {
  readonly id: string;
  readonly displayName: string;
  readonly username: string;
  readonly avatar: string | undefined;
  readonly isDefault: boolean;
  readonly now: Date;
}

/** Usernames are compared case-insensitively and without surrounding spaces. */
export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

/** A permanent profile; the username is stored in its normalized form. */
export function newPermanentProfile(input: NewProfile): Profile {
  return {
    id: input.id,
    name: input.displayName.trim(),
    isTemporary: false,
    createdAt: input.now.toISOString(),
    username: normalizeUsername(input.username),
    avatar: input.avatar,
    isDefault: input.isDefault,
  };
}
