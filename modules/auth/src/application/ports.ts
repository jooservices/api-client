import type { AuthConfig } from '../domain/index.js';

/** A header an authorization type adds to the request; it shows in the hidden headers with origin "Authorization". */
export interface AuthHeader {
  readonly name: string;
  readonly value: string;
}

/** A query parameter an authorization type appends to the URL (an API key sent in the query). */
export interface AuthQuery {
  readonly name: string;
  readonly value: string;
}

/** What a strategy may need besides the fields, passed in so that a fixed time and nonce give a fixed output. */
export interface AuthContext {
  readonly now: Date;
  readonly nonce: string;
}

/** One input of the form of an authorization type. */
export interface FieldSpec {
  readonly name: string;
  readonly label: string;
  /** A secret is masked in the form and in the Console, and stored encrypted. */
  readonly secret: boolean;
  /** A key or a JSON text: it may span lines because it is signed or parsed, never sent as a header value. */
  readonly multiline?: boolean;
}

/** How one authorization type turns its fields into what is sent. */
export interface AuthStrategy {
  readonly type: string;
  readonly fields: readonly FieldSpec[];
  /** Throws `AuthError('INVALID_CONFIG')` for fields the type does not know or values that cannot be sent. */
  validate(fields: Readonly<Record<string, string>>): void;
  headers(fields: Readonly<Record<string, string>>, context: AuthContext): readonly AuthHeader[];
  /** The query parameters the type appends to the URL; a type that only sends headers leaves it out. */
  query?(fields: Readonly<Record<string, string>>, context: AuthContext): readonly AuthQuery[];
}

/** The stored authorization of requests, folders and collections, by the id of the element that owns it. */
export interface AuthStore {
  find(ownerId: string): AuthConfig | undefined;
  save(ownerId: string, workspaceId: string, config: AuthConfig): void;
  remove(ownerId: string): void;
}
