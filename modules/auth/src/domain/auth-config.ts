import { AuthError } from './errors.js';

/** The authorization of one request, folder or collection: a type and the values of its fields. */
export interface AuthConfig {
  readonly type: string;
  readonly fields: Readonly<Record<string, string>>;
}

/** The type that follows the parent; it is not a strategy, it is the rule of inheritance. */
export const INHERIT = 'inherit';

export const INHERIT_CONFIG: AuthConfig = { type: INHERIT, fields: {} };
export const NO_AUTH_CONFIG: AuthConfig = { type: 'none', fields: {} };

/** One entry of the Auth Type dropdown (F-AUTH-01): its label, help text and link. */
export interface AuthTypeInfo {
  readonly id: string;
  readonly label: string;
  readonly help: string;
  readonly helpUrl: string;
  /** Requests and folders may inherit; a collection is the top of the chain and may not. */
  readonly inheritOnly?: true;
}

const DOCS = 'https://learning.postman.com/docs/sending-requests/authorization/authorization-types/';

const entry = (id: string, label: string, help: string, anchor: string): AuthTypeInfo => ({
  id,
  label,
  help,
  helpUrl: `${DOCS}#${anchor}`,
});

/** Every type of the dropdown, in the order of the business requirements. */
export const AUTH_TYPES: readonly AuthTypeInfo[] = [
  {
    ...entry(
      INHERIT,
      'Inherit auth from parent',
      'The request uses the authorization of the folder or collection that holds it.',
      'inherit-auth-from-parent',
    ),
    inheritOnly: true,
  },
  entry('none', 'No Auth', 'The request is sent without authorization.', 'no-auth'),
  entry('apikey', 'API Key', 'Sends a key and its value in a header or a query parameter.', 'api-key'),
  entry('bearer', 'Bearer Token', 'Sends the token in an Authorization header.', 'bearer-token'),
  entry('jwt', 'JWT Bearer', 'Signs a JSON Web Token and sends it as a bearer token.', 'jwt-bearer'),
  entry('basic', 'Basic Auth', 'Sends the username and password encoded in an Authorization header.', 'basic-auth'),
  entry('digest', 'Digest Auth', 'Answers the digest challenge of the server.', 'digest-auth'),
  entry('oauth1', 'OAuth 1.0', 'Signs the request with OAuth 1.0.', 'oauth-10'),
  entry('oauth2', 'OAuth 2.0', 'Gets an access token from an authorization server.', 'oauth-20'),
  entry('hawk', 'Hawk Authentication', 'Signs the request with Hawk.', 'hawk-authentication'),
  entry('aws', 'AWS Signature', 'Signs the request with AWS Signature Version 4.', 'aws-signature'),
  entry('ntlm', 'NTLM Authentication', 'Completes the NTLM handshake with the server.', 'ntlm-authentication'),
  entry('edgegrid', 'Akamai EdgeGrid', 'Signs the request with Akamai EdgeGrid.', 'akamai-edgegrid'),
  entry('asap', 'ASAP (Atlassian)', 'Signs an ASAP token for Atlassian services.', 'asap-atlassian'),
];

/** The types a collection offers: the same list without "inherit". */
export const COLLECTION_AUTH_TYPES: readonly AuthTypeInfo[] = AUTH_TYPES.filter((type) => type.inheritOnly !== true);

/** True for a config that follows the parent. */
export const inherits = (config: AuthConfig): boolean => config.type === INHERIT;

/** A config of a known type; the fields are copied so that the caller's object is never kept. */
export function parseAuthConfig(value: unknown): AuthConfig {
  if (typeof value !== 'object' || value === null) {
    throw new AuthError('INVALID_CONFIG', 'The authorization is not an object.');
  }
  const { type, fields } = value as { type?: unknown; fields?: unknown };
  if (typeof type !== 'string' || !AUTH_TYPES.some((known) => known.id === type)) {
    throw new AuthError('UNKNOWN_TYPE', 'The authorization type is not known.');
  }
  const copy: Record<string, string> = {};
  if (typeof fields === 'object' && fields !== null) {
    for (const [name, text] of Object.entries(fields)) {
      if (typeof text !== 'string') throw new AuthError('INVALID_CONFIG', `The field "${name}" is not text.`);
      copy[name] = text;
    }
  }
  return { type, fields: copy };
}
