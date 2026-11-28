export interface Profile {
  readonly id: string;
  readonly name: string;
  readonly isTemporary: boolean;
  readonly createdAt: string;
}

/** A guest session is a profile that is marked temporary and is deleted when the session ends. */
export function newGuestProfile(id: string, now: Date): Profile {
  return { id, name: 'Guest', isTemporary: true, createdAt: now.toISOString() };
}
