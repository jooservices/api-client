# P04 — Authorization and network

| Item | Value |
|---|---|
| Jira type | Epic |
| Goal | Every authentication scheme the BR lists works on requests, folders and collections with inheritance; OAuth 2.0 tokens are obtained and refreshed; certificates, cookies and proxies are managed; requests can be turned into code and cURL in both directions. |
| Visible and usable at the end | Authorization tab with 13 types and inheritance; OAuth 2.0 Get New Access Token with browser login and token manager; Certificates and Proxy settings; Manage Cookies; Code snippet panel with 35 targets; paste cURL into the URL box; working directory settings. |
| Real test that closes the phase | The owner calls a Basic-auth endpoint, a Bearer endpoint, an AWS SigV4 endpoint and a Digest endpoint; gets an OAuth 2.0 token with authorization code + PKCE from a test provider and lets it auto-refresh; adds a client certificate for a mutual-TLS test server; edits a cookie; routes requests through a proxy; pastes a cURL from the browser and copies the request as Python code. |
| Depends on | P03 |
| Stories and tasks | 14 |

Read the plan rules in `README.md` first. The Definition of Done of `README.md` Section 4 applies to every item below in addition to its own criteria.

## Contents

- Story P04-S01 — Authorization framework and inheritance
- Story P04-S02 — Simple schemes: API Key, Basic, Bearer
- Story P04-S03 — JWT Bearer and ASAP
- Story P04-S04 — Challenge-based schemes: Digest and NTLM
- Story P04-S05 — Signature schemes: OAuth 1.0, Hawk, AWS Signature, Akamai EdgeGrid
- Story P04-S06 — OAuth 2.0 with token manager
- Story P04-S07 — Certificates
- Story P04-S08 — Cookie manager
- Story P04-S09 — Proxy for outgoing requests
- Story P04-S10 — Code snippets
- Story P04-S11 — cURL import and export
- Story P04-S12 — Working directory and file references
- Story P04-S13 — Request agent (desktop)
- Story P04-S14 — Effective authorization chip

---

## Story P04-S01 — Authorization framework and inheritance

**Jira type:** Story (parent: Epic P04)

**BR features:** F-AUTH-01 Authorization framework

**Functional requirements covered:**

- FR-AUTH-01-1: Auth type dropdown on requests, folders and collections: Inherit auth from parent (requests and folders), No Auth, API Key, Bearer Token, JWT Bearer, Basic Auth, Digest Auth, OAuth 1.0, OAuth 2.0, Hawk Authentication, AW
- FR-AUTH-01-2: Every field accepts variables and vault secrets.
- FR-AUTH-01-3: Generated headers or parameters appear in the hidden headers view (FR-REQ-04-4) with origin "Authorization".
- FR-AUTH-01-4: A help text and link per auth type.
- FR-AUTH-01-5: Auth helper fields that hold secrets are masked with a reveal toggle.
- FR-AUTH-01-6: Auth is available for every protocol that supports it (HTTP, GraphQL, gRPC, WebSocket, Socket.IO, MQTT, Kafka, SOAP, MCP).

**Global rules applied:** GR-13 Sensitive data of a profile (vault secrets, secure variable values, stored OAuth tokens, client certificate passphrases) is encrypted at res

**User stories (from the BR):**

- US-AUTH-01-1: As a developer, I want to set the auth once on the collection and have every request inherit it.
- US-AUTH-01-2: As a developer, I want one request to override the inherited auth with No Auth to test the 401.
- US-AUTH-01-3: As a developer, I want to see the exact headers or parameters the auth will add.

**Use cases (from the BR):** UC-AUTH-01

**Acceptance criteria:**

1. AC-P04-S01-01: [e2e] Given a request, folder or collection, then the Auth Type dropdown lists Inherit auth from parent (requests and folders), No Auth, API Key, Bearer Token, JWT Bearer, Basic Auth, Digest Auth, OAuth 1.0, OAuth 2.0, Hawk Authentication, AWS Signature, NTLM Authentication, Akamai EdgeGrid, ASAP (Atlassian), each with help text and a link.
2. AC-P04-S01-02: [e2e] Given a collection with Bearer and a request with Inherit, then the request tab names the parent that provides auth, "Edit in parent" opens it, and the request is sent with the parent's auth; choosing another type on the request overrides it.
3. AC-P04-S01-03: [e2e] Given auth fields, then variables and vault references are accepted, secret fields are masked with a reveal toggle, and generated headers/params appear in the hidden headers view with origin "Authorization".
4. AC-P04-S01-04: Given auth configuration stored, then secret fields are encrypted with the profile key.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P04-S01-01 | e2e | Verifies AC-P04-S01-01. [e2e] Given a request, folder or collection, then the Auth Type dropdown lists Inherit auth from parent (requests and folders), No Auth, API Key, Bearer Token, JWT Bearer, Basic Auth, Digest Auth, OAuth 1.0, OAuth 2.0, Hawk Authentication, AWS Signature, NTLM Authentication, Akamai EdgeGrid, ASAP (Atlassian), each with help text and a link. |
| TC-P04-S01-02 | e2e | Verifies AC-P04-S01-02. [e2e] Given a collection with Bearer and a request with Inherit, then the request tab names the parent that provides auth, "Edit in parent" opens it, and the request is sent with the parent's auth; choosing another type on the request overrides it. |
| TC-P04-S01-03 | e2e | Verifies AC-P04-S01-03. [e2e] Given auth fields, then variables and vault references are accepted, secret fields are masked with a reveal toggle, and generated headers/params appear in the hidden headers view with origin "Authorization". |
| TC-P04-S01-04 | integration | Verifies AC-P04-S01-04. Given auth configuration stored, then secret fields are encrypted with the profile key. |
| TC-P04-S01-05 | contract | Every auth strategy passes the auth contract suite: produces deterministic output for fixed nonce/time, masks secrets in events, rejects invalid configuration with a typed error. |
| TC-P04-S01-06 | unit | Inheritance resolution through folder chains. |

**Code structure:**

- `modules/auth/domain`: AuthConfig discriminated union, InheritanceResolver; `application`: AuthRegistry (strategy per type), pipeline stage "authorize".
- `modules/auth/adapters`: strategies delegating HTTP signing to postman-runtime authorizers (apikey, basic, bearer, digest, ntlm, oauth1, oauth2, hawk, aws4, edgegrid, jwt, asap); other protocols reuse the same strategies where applicable.
- Renderer: Authorization tab with one form component per type registered in a UI registry.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P04-S01-T01 | Auth domain, registry and inheritance. |  |
| P04-S01-T02 | Pipeline stage "authorize". |  |
| P04-S01-T03 | Auth contract suite. |  |
| P04-S01-T04 | Authorization tab and per-type form registry. |  |
| P04-S01-T05 | Encrypted storage of secret auth fields. |  |
| P04-S01-T06 | Tests. |  |

**Dependencies:** P03-S01

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P04-S02 — Simple schemes: API Key, Basic, Bearer

**Jira type:** Story (parent: Epic P04)

**BR features:** F-AUTH-02 API Key, F-AUTH-03 Basic Auth, F-AUTH-04 Bearer Token

**Functional requirements covered:**

- FR-AUTH-02-1: Fields Key, Value, Add to (Header or Query Params).
- FR-AUTH-03-1: Username, Password; header `Authorization: Basic base64(username:password)`.
- FR-AUTH-04-1: Token field; header `Authorization: Bearer <token>`.

**User stories (from the BR):**

- US-AUTH-02-1: As a developer, I want to send my key in a header or the query string by choosing where.
- US-AUTH-03-1: As a developer, I want username and password encoded into the Authorization header automatically.
- US-AUTH-04-1: As a developer, I want to paste a token and have it sent as a Bearer header.

**Use cases (from the BR):** UC-AUTH-02, UC-AUTH-03, UC-AUTH-04

**Acceptance criteria:**

1. AC-P04-S02-01: Given API Key with Key, Value and Add to Header, then the header is sent; with Add to Query Params, the key is appended to the URL.
2. AC-P04-S02-02: Given Basic Auth, then `Authorization: Basic base64(username:password)` is sent.
3. AC-P04-S02-03: Given Bearer Token, then `Authorization: Bearer <token>` is sent.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P04-S02-01 | integration | Verifies AC-P04-S02-01. Given API Key with Key, Value and Add to Header, then the header is sent; with Add to Query Params, the key is appended to the URL. |
| TC-P04-S02-02 | integration | Verifies AC-P04-S02-02. Given Basic Auth, then `Authorization: Basic base64(username:password)` is sent. |
| TC-P04-S02-03 | integration | Verifies AC-P04-S02-03. Given Bearer Token, then `Authorization: Bearer <token>` is sent. |
| TC-P04-S02-04 | compat | Corpus requests for these schemes match Postman output. |

**Code structure:**

- Three registry entries with form components.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P04-S02-T01 | API Key strategy and form. |  |
| P04-S02-T02 | Basic strategy and form. |  |
| P04-S02-T03 | Bearer strategy and form. |  |
| P04-S02-T04 | Tests. |  |

**Dependencies:** P04-S01

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P04-S03 — JWT Bearer and ASAP

**Jira type:** Story (parent: Epic P04)

**BR features:** F-AUTH-05 JWT Bearer, F-AUTH-13 ASAP (Atlassian)

**Functional requirements covered:**

- FR-AUTH-05-1: Add JWT token to: Request Header or Query Param.
- FR-AUTH-05-2: Algorithm: HS256, HS384, HS512, RS256, RS384, RS512, ES256, ES384, ES512, PS256, PS384, PS512.
- FR-AUTH-05-3: Secret (HS) with "Secret Base64 encoded" option; Private key (RS, ES, PS) from file or text in PKCS #8 format.
- FR-AUTH-05-4: Payload editor (JSON) with variables.
- FR-AUTH-05-5: Advanced: request header prefix (default `Bearer`), query parameter name, JWT headers (JSON) merged with algorithm headers.
- FR-AUTH-13-1: Algorithm (RS256/384/512, PS256/384/512, ES256/384/512), Issuer, Audience, Key ID, Private key (file or text); advanced: Subject, Additional claims (JSON), Expiry in seconds (default one hour).

**User stories (from the BR):**

- US-AUTH-05-1: As a developer, I want API Client to sign a JWT from a JSON payload with my secret or private key on every send.
- US-AUTH-13-1: As a developer of a service integrated with ASAP, I want the ASAP token generated from my issuer, key ID and private key.

**Use cases (from the BR):** UC-AUTH-05, UC-AUTH-13

**Acceptance criteria:**

1. AC-P04-S03-01: Given JWT Bearer with HS256 and a secret (and with "Secret Base64 encoded"), then a valid token signed for the payload is added to the header with prefix Bearer; Query Param placement uses the configured name.
2. AC-P04-S03-02: Given RS, ES and PS algorithms with a PKCS #8 private key from file or text, then the token verifies with the matching public key.
3. AC-P04-S03-03: Given custom JWT headers and a custom prefix, then they are applied.
4. AC-P04-S03-04: Given ASAP with algorithm, issuer, audience, key ID, private key, subject, additional claims and expiry, then a valid ASAP token is sent.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P04-S03-01 | integration | Verifies AC-P04-S03-01. Given JWT Bearer with HS256 and a secret (and with "Secret Base64 encoded"), then a valid token signed for the payload is added to the header with prefix Bearer; Query Param placement uses the configured name. |
| TC-P04-S03-02 | integration | Verifies AC-P04-S03-02. Given RS, ES and PS algorithms with a PKCS #8 private key from file or text, then the token verifies with the matching public key. |
| TC-P04-S03-03 | integration | Verifies AC-P04-S03-03. Given custom JWT headers and a custom prefix, then they are applied. |
| TC-P04-S03-04 | integration | Verifies AC-P04-S03-04. Given ASAP with algorithm, issuer, audience, key ID, private key, subject, additional claims and expiry, then a valid ASAP token is sent. |
| TC-P04-S03-05 | unit | Payload variable resolution before signing. |
| TC-P04-S03-06 | compat | Corpus cases. |

**Code structure:**

- JWT and ASAP strategies (postman-runtime jwt and asap authorizers) and forms.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P04-S03-T01 | JWT Bearer strategy and form. |  |
| P04-S03-T02 | ASAP strategy and form. |  |
| P04-S03-T03 | Key file handling through IPC. |  |
| P04-S03-T04 | Tests. |  |

**Dependencies:** P04-S01

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P04-S04 — Challenge-based schemes: Digest and NTLM

**Jira type:** Story (parent: Epic P04)

**BR features:** F-AUTH-06 Digest Auth, F-AUTH-11 NTLM Authentication

**Functional requirements covered:**

- FR-AUTH-06-1: Username, Password; advanced: Realm, Nonce, Algorithm (MD5 and SHA family, as documented by Postman; the session variants of RFC 7616 are included), qop, Nonce Count, Client Nonce, Opaque.
- FR-AUTH-06-2: Option "Disable retrying the request": by default API Client sends, reads the `WWW-Authenticate` challenge, and retries with the computed digest.
- FR-AUTH-11-1: Username, Password; advanced: Domain, Workstation; option to disable retrying the request; marked Beta in Postman 12.37.3.

**User stories (from the BR):**

- US-AUTH-06-1: As a developer, I want API Client to complete the Digest challenge automatically.
- US-AUTH-11-1: As an enterprise developer, I want to call an NTLM-protected service with my domain credentials.

**Use cases (from the BR):** UC-AUTH-06, UC-AUTH-11

**Acceptance criteria:**

1. AC-P04-S04-01: Given Digest Auth against a local Digest server, then the first 401 challenge is read and the request is retried automatically with the computed digest (MD5 and SHA family, qop, nonce count, client nonce, opaque).
2. AC-P04-S04-02: Given "Yes, disable retrying the request", then no retry happens and the advanced fields are used as entered.
3. AC-P04-S04-03: Given NTLM with username, password, domain and workstation against a test server, then the handshake completes; the type is labelled Beta as in Postman.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P04-S04-01 | integration | Verifies AC-P04-S04-01. Given Digest Auth against a local Digest server, then the first 401 challenge is read and the request is retried automatically with the computed digest (MD5 and SHA family, qop, nonce count, client nonce, opaque). |
| TC-P04-S04-02 | integration | Verifies AC-P04-S04-02. Given "Yes, disable retrying the request", then no retry happens and the advanced fields are used as entered. |
| TC-P04-S04-03 | integration | Verifies AC-P04-S04-03. Given NTLM with username, password, domain and workstation against a test server, then the handshake completes; the type is labelled Beta as in Postman. |
| TC-P04-S04-04 | compat | Corpus cases. |

**Code structure:**

- Digest and NTLM strategies (postman-runtime digest and ntlm authorizers) and forms; local test servers in `platform/testing`.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P04-S04-T01 | Digest strategy and form. |  |
| P04-S04-T02 | NTLM strategy and form. |  |
| P04-S04-T03 | Local challenge test servers. |  |
| P04-S04-T04 | Tests. |  |

**Dependencies:** P04-S01

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P04-S05 — Signature schemes: OAuth 1.0, Hawk, AWS Signature, Akamai EdgeGrid

**Jira type:** Story (parent: Epic P04)

**BR features:** F-AUTH-07 OAuth 1.0, F-AUTH-09 Hawk Authentication, F-AUTH-10 AWS Signature, F-AUTH-12 Akamai EdgeGrid

**Functional requirements covered:**

- FR-AUTH-07-1: Add authorization data to: Request Headers, Request Body / URL.
- FR-AUTH-07-2: Signature method: HMAC-SHA1, HMAC-SHA256, HMAC-SHA512, RSA-SHA1, RSA-SHA256, RSA-SHA512, PLAINTEXT.
- FR-AUTH-07-3: Consumer Key, Consumer Secret, Access Token, Token Secret (HMAC/PLAINTEXT); Private Key (RSA).
- FR-AUTH-07-4: Advanced: Callback URL, Verifier, Timestamp, Nonce, Version (1.0), Realm, Include body hash, Add empty parameters to signature, Encode the parameters in the Authorization header.
- FR-AUTH-09-1: Hawk Auth ID, Hawk Auth Key, Algorithm (the hash used for the MAC, at least sha256 and sha1); advanced: User, Nonce, ext, app, dlg, Timestamp, Include payload hash.
- FR-AUTH-10-1: Add authorization data to: Request Headers or Request URL; AccessKey, SecretKey; advanced: AWS Region (default `us-east-1`), Service Name, Session Token.
- FR-AUTH-12-1: Access Token, Client Token, Client Secret (from the Akamai client registration); the optional fields defined by the EdgeGrid signing specification are available under Advanced and generated automatically when empty.

**User stories (from the BR):**

- US-AUTH-07-1: As a developer integrating an OAuth 1.0 API (e.g. a legacy social API), I want signatures computed for me.
- US-AUTH-09-1: As a developer, I want Hawk headers computed from my ID and key on every request.
- US-AUTH-10-1: As a developer, I want AWS SigV4 signing done for me so that I can call AWS services and IAM-protected gateways.
- US-AUTH-12-1: As a developer, I want EdgeGrid signing from my Akamai client credentials.

**Use cases (from the BR):** UC-AUTH-07, UC-AUTH-09, UC-AUTH-10, UC-AUTH-12

**Acceptance criteria:**

1. AC-P04-S05-01: Given OAuth 1.0 with each signature method (HMAC-SHA1/256/512, RSA-SHA1/256/512, PLAINTEXT), header or body/URL placement and advanced options (callback, verifier, timestamp, nonce, version, realm, body hash, empty parameters, encoding), then a provider test server accepts the signature.
2. AC-P04-S05-02: Given Hawk with ID, key, algorithm and optional fields, then a Hawk server accepts the request, including payload hash when enabled.
3. AC-P04-S05-03: Given AWS Signature with access key, secret key, region, service and session token, header or URL placement, then a SigV4 verifier accepts the request.
4. AC-P04-S05-04: Given Akamai EdgeGrid with access token, client token and client secret, then the EdgeGrid signature verifies.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P04-S05-01 | integration | Verifies AC-P04-S05-01. Given OAuth 1.0 with each signature method (HMAC-SHA1/256/512, RSA-SHA1/256/512, PLAINTEXT), header or body/URL placement and advanced options (callback, verifier, timestamp, nonce, version, realm, body hash, empty parameters, encoding), then a provider test server accepts the signature. |
| TC-P04-S05-02 | integration | Verifies AC-P04-S05-02. Given Hawk with ID, key, algorithm and optional fields, then a Hawk server accepts the request, including payload hash when enabled. |
| TC-P04-S05-03 | integration | Verifies AC-P04-S05-03. Given AWS Signature with access key, secret key, region, service and session token, header or URL placement, then a SigV4 verifier accepts the request. |
| TC-P04-S05-04 | integration | Verifies AC-P04-S05-04. Given Akamai EdgeGrid with access token, client token and client secret, then the EdgeGrid signature verifies. |
| TC-P04-S05-05 | compat | Corpus cases for each scheme. |
| TC-P04-S05-06 | unit | Deterministic signatures with fixed time and nonce. |

**Code structure:**

- Four strategies (postman-runtime oauth1, hawk, aws4, edgegrid authorizers) and forms.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P04-S05-T01 | OAuth 1.0 strategy and form. |  |
| P04-S05-T02 | Hawk strategy and form. |  |
| P04-S05-T03 | AWS Signature strategy and form. |  |
| P04-S05-T04 | Akamai EdgeGrid strategy and form. |  |
| P04-S05-T05 | Verifier test servers. |  |
| P04-S05-T06 | Tests. |  |

**Dependencies:** P04-S01

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P04-S06 — OAuth 2.0 with token manager

**Jira type:** Story (parent: Epic P04)

**BR features:** F-AUTH-08 OAuth 2.0

**Functional requirements covered:**

- FR-AUTH-08-1: Add auth data to: Request Headers or Request URL; Header prefix (default `Bearer`).
- FR-AUTH-08-2: Current token selector, token value field, token type (Access token, ID token).
- FR-AUTH-08-3: Configure New Token: Token Name; Grant type: Authorization Code, Authorization Code (With PKCE), Implicit, Password Credentials, Client Credentials; Callback URL with "Authorize using browser"; Auth URL; Access Token URL
- FR-AUTH-08-4: Advanced: Refresh Token URL; custom parameters for Auth Request, Token Request and Refresh Request (key, value, send in URL / body / header); audience and resource.
- FR-AUTH-08-5: Get New Access Token; token manager (list, details, expiry countdown, use, delete, delete expired).
- FR-AUTH-08-7: Tokens are stored as secrets (GR-13) and excluded from exports by default.
- FR-AUTH-08-6: Auto-refresh token toggle; Share token (Deferred (cloud)).

**Global rules applied:** GR-13 Sensitive data of a profile (vault secrets, secure variable values, stored OAuth tokens, client certificate passphrases) is encrypted at res; GR-28 Secrets are masked in the UI by default, excluded from exports unless the user explicitly includes them, and masked in the Console and in re

**User stories (from the BR):**

- US-AUTH-08-1: As a developer, I want to get a token with the authorization code flow and PKCE by logging in through my browser.
- US-AUTH-08-2: As a developer, I want the token refreshed automatically when it expires.
- US-AUTH-08-3: As a developer, I want to manage the tokens I obtained (use, delete, see expiry).

**Use cases (from the BR):** UC-AUTH-08

**Acceptance criteria:**

1. AC-P04-S06-01: [e2e] Given OAuth 2.0 with grant Authorization Code (With PKCE) against a local test identity provider, when Get New Access Token is clicked, then the system browser opens the authorization page, the localhost callback receives the code, tokens are exchanged, and the token manager shows the new token; Use Token applies it.
2. AC-P04-S06-02: Given grants Authorization Code, Implicit, Password Credentials and Client Credentials, then each obtains a token from the test provider with client authentication as Basic header or in body.
3. AC-P04-S06-03: Given advanced settings (refresh token URL, custom parameters for auth, token and refresh requests in URL, body or header, audience, resource), then they are sent as configured.
4. AC-P04-S06-04: [e2e] Given a token, then the manager shows details and an expiry countdown, deletes one or all expired tokens; Auto-refresh uses the refresh token before the next send after expiry.
5. AC-P04-S06-05: Given tokens stored, then they are encrypted and excluded from exports by default; Share token is not shown (deferred).
6. AC-P04-S06-06: [e2e] Given a provider error, then its error description is shown.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P04-S06-01 | e2e | Verifies AC-P04-S06-01. [e2e] Given OAuth 2.0 with grant Authorization Code (With PKCE) against a local test identity provider, when Get New Access Token is clicked, then the system browser opens the authorization page, the localhost callback receives the code, tokens are exchanged, and the token manager shows the new token; Use Token applies it. |
| TC-P04-S06-02 | integration | Verifies AC-P04-S06-02. Given grants Authorization Code, Implicit, Password Credentials and Client Credentials, then each obtains a token from the test provider with client authentication as Basic header or in body. |
| TC-P04-S06-03 | integration | Verifies AC-P04-S06-03. Given advanced settings (refresh token URL, custom parameters for auth, token and refresh requests in URL, body or header, audience, resource), then they are sent as configured. |
| TC-P04-S06-04 | e2e | Verifies AC-P04-S06-04. [e2e] Given a token, then the manager shows details and an expiry countdown, deletes one or all expired tokens; Auto-refresh uses the refresh token before the next send after expiry. |
| TC-P04-S06-05 | integration | Verifies AC-P04-S06-05. Given tokens stored, then they are encrypted and excluded from exports by default; Share token is not shown (deferred). |
| TC-P04-S06-06 | e2e | Verifies AC-P04-S06-06. [e2e] Given a provider error, then its error description is shown. |
| TC-P04-S06-07 | unit | OAuth flow state machine: configure -> authorize (browser) -> callback -> exchange -> stored; the browser return is its own step (engineering principles Section 10). |
| TC-P04-S06-08 | security | Callback listener binds to 127.0.0.1 only and closes after the flow. |

**Code structure:**

- `modules/auth/application`: OAuth2TokenService (flows, refresh), TokenRepository (encrypted); state machine for the browser flow; callback listener in the executor process.
- Renderer: OAuth 2.0 form, token manager.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P04-S06-T01 | Token storage and manager. |  |
| P04-S06-T02 | Authorization code and PKCE browser flow with localhost callback. |  |
| P04-S06-T03 | Other grants. |  |
| P04-S06-T04 | Auto-refresh. |  |
| P04-S06-T05 | Advanced parameters. |  |
| P04-S06-T06 | Local test identity provider. |  |
| P04-S06-T07 | Tests. |  |

**Dependencies:** P04-S01

**Out of scope:** Sharing tokens with a team (P99).

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P04-S07 — Certificates

**Jira type:** Story (parent: Epic P04)

**BR features:** F-APP-07 Application settings, F-NET-03 Certificates (CA and client)

**Functional requirements covered:**

- FR-NET-03-1: CA certificates toggle and a PEM file (may contain several certificates).
- FR-NET-03-2: Client certificates list: host, port, CRT, KEY or PFX, passphrase (secret); edit, remove.
- FR-NET-03-3: Certificate details viewable from the response network information.
- FR-NET-03-4: Troubleshooting messages for common certificate errors (unknown CA, hostname mismatch, expired).
- FR-APP-07-8: Certificates: CA certificates toggle and PEM file; client certificates list (F-NET-03).

**User stories (from the BR):**

- US-APP-07-1: As a developer calling slow APIs, I want to change the request timeout.
- US-APP-07-2: As a developer on a corporate network, I want to configure proxies and certificates once.
- US-APP-07-3: As a user, I want my editor font and indentation in scripts and bodies.
- US-NET-03-1: As a developer, I want to add my company CA so that HTTPS to internal hosts verifies.
- US-NET-03-2: As a developer, I want a client certificate used automatically for one host and port.

**Use cases (from the BR):** UC-APP-07, UC-NET-03

**Acceptance criteria:**

1. AC-P04-S07-01: Given CA certificates on and a PEM with several certificates, then HTTPS to a server signed by that CA verifies.
2. AC-P04-S07-02: Given a client certificate for host and port (wildcard subdomains allowed) with CRT+KEY or PFX and passphrase, then a mutual-TLS test server accepts the request and the Console shows the certificate used.
3. AC-P04-S07-03: [e2e] Given a certificate, then edit and remove work; details are viewable from the response network information; common errors (unknown CA, hostname mismatch, expired) are explained.
4. AC-P04-S07-04: Given passphrases, then they are encrypted.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P04-S07-01 | integration | Verifies AC-P04-S07-01. Given CA certificates on and a PEM with several certificates, then HTTPS to a server signed by that CA verifies. |
| TC-P04-S07-02 | integration | Verifies AC-P04-S07-02. Given a client certificate for host and port (wildcard subdomains allowed) with CRT+KEY or PFX and passphrase, then a mutual-TLS test server accepts the request and the Console shows the certificate used. |
| TC-P04-S07-03 | e2e | Verifies AC-P04-S07-03. [e2e] Given a certificate, then edit and remove work; details are viewable from the response network information; common errors (unknown CA, hostname mismatch, expired) are explained. |
| TC-P04-S07-04 | integration | Verifies AC-P04-S07-04. Given passphrases, then they are encrypted. |
| TC-P04-S07-05 | unit | Host and port matching including wildcards. |

**Code structure:**

- `modules/network/domain`: Certificate, CertificateMatcher; `application`: CRUD; network policy stage supplies certificates to every protocol adapter.
- Renderer: Settings > Certificates.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P04-S07-T01 | Certificate model and matcher. |  |
| P04-S07-T02 | Storage with encrypted passphrases. |  |
| P04-S07-T03 | Network policy stage integration. |  |
| P04-S07-T04 | Settings UI and response details. |  |
| P04-S07-T05 | Tests with local TLS servers. |  |

**Dependencies:** P03-S06

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P04-S08 — Cookie manager

**Jira type:** Story (parent: Epic P04)

**BR features:** F-NET-01 Cookie manager

**Functional requirements covered:**

- FR-NET-01-1: Add a domain; per domain: cookie list, + Add Cookie, delete cookie, delete all for domain.
- FR-NET-01-2: Cookie attributes: name, value, Domain, Path, Expires/Max-Age, HttpOnly, Secure, SameSite.
- FR-NET-01-3: Domain allowlist ("Whitelist Domains" in Postman) for programmatic access by scripts (`pm.cookies.jar()`).
- FR-NET-01-4: Cookie jar on/off globally (FR-APP-07-1) and per request (FR-REQ-06-9).
- FR-NET-01-5: Cookie sync from a browser via the capture extension (F-CAP-02).
- FR-NET-01-6: The jar is per profile (or guest session) and per workspace (setting).

**User stories (from the BR):**

- US-NET-01-1: As a developer, I want cookies set by the server stored and sent back automatically.
- US-NET-01-2: As a developer, I want to add, edit and delete cookies per domain.
- US-NET-01-3: As a developer, I want to allow scripts to access cookies only for domains I approve.

**Use cases (from the BR):** UC-NET-01

**Acceptance criteria:**

1. AC-P04-S08-01: Given a server that sets cookies, then they are stored per domain and sent back on matching requests, respecting Domain, Path, Expires/Max-Age, HttpOnly, Secure and SameSite.
2. AC-P04-S08-02: [e2e] Given Manage Cookies, then add a domain, list cookies as chips, add, edit (raw cookie string) and delete cookies, and delete all for a domain.
3. AC-P04-S08-03: [e2e] Given the domain allowlist, then only allowlisted domains are accessible to scripts through `pm.cookies.jar()` (scripts in P05).
4. AC-P04-S08-04: Given the cookie jar disabled globally or per request, then cookies are neither stored nor sent.
5. AC-P04-S08-05: Given two workspaces with the per-workspace jar setting on, then their cookies are separate.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P04-S08-01 | integration | Verifies AC-P04-S08-01. Given a server that sets cookies, then they are stored per domain and sent back on matching requests, respecting Domain, Path, Expires/Max-Age, HttpOnly, Secure and SameSite. |
| TC-P04-S08-02 | e2e | Verifies AC-P04-S08-02. [e2e] Given Manage Cookies, then add a domain, list cookies as chips, add, edit (raw cookie string) and delete cookies, and delete all for a domain. |
| TC-P04-S08-03 | e2e | Verifies AC-P04-S08-03. [e2e] Given the domain allowlist, then only allowlisted domains are accessible to scripts through `pm.cookies.jar()` (scripts in P05). |
| TC-P04-S08-04 | integration | Verifies AC-P04-S08-04. Given the cookie jar disabled globally or per request, then cookies are neither stored nor sent. |
| TC-P04-S08-05 | integration | Verifies AC-P04-S08-05. Given two workspaces with the per-workspace jar setting on, then their cookies are separate. |
| TC-P04-S08-06 | unit | Cookie matching rules (RFC 6265 behaviour as implemented by the runtime cookie jar). |

**Code structure:**

- `modules/network/application`: CookieJarService over the postman-runtime cookie jar with a SQLite-backed store; AllowlistPolicy.
- Renderer: Manage Cookies modal.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P04-S08-T01 | SQLite-backed cookie store for the runtime jar. |  |
| P04-S08-T02 | Manage Cookies UI. |  |
| P04-S08-T03 | Allowlist. |  |
| P04-S08-T04 | Jar on/off and per-workspace setting. |  |
| P04-S08-T05 | Tests. |  |

**Dependencies:** P01-S08

**Out of scope:** Browser cookie sync (P16-S02).

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P04-S09 — Proxy for outgoing requests

**Jira type:** Story (parent: Epic P04)

**BR features:** F-APP-07 Application settings, F-NET-02 Proxy for outgoing requests

**Functional requirements covered:**

- FR-NET-02-1: Use system proxy (default on).
- FR-NET-02-2: Respect HTTP_PROXY, HTTPS_PROXY, NO_PROXY environment variables (default on).
- FR-NET-02-3: Custom proxy: Use proxy for HTTP and/or HTTPS; proxy type HTTP or SOCKS (SOCKS4, SOCKS5); server and port; Proxy auth (Basic: username, password); Proxy bypass list (comma-separated hosts, wildcards).
- FR-NET-02-4: Troubleshooting guidance when requests fail because of proxy settings, including how to start the app without proxy variables.
- FR-APP-07-9: Proxy: use system proxy; respect HTTP_PROXY, HTTPS_PROXY and NO_PROXY environment variables (both on by default); custom proxy (F-NET-02).

**User stories (from the BR):**

- US-APP-07-1: As a developer calling slow APIs, I want to change the request timeout.
- US-APP-07-2: As a developer on a corporate network, I want to configure proxies and certificates once.
- US-APP-07-3: As a user, I want my editor font and indentation in scripts and bodies.
- US-NET-02-1: As a developer behind a corporate proxy, I want the system proxy used automatically.
- US-NET-02-2: As a security tester, I want to route requests through my local intercepting proxy, except for some hosts.

**Use cases (from the BR):** UC-APP-07, UC-NET-02

**Acceptance criteria:**

1. AC-P04-S09-01: Given "Use system proxy" and "Respect HTTP_PROXY, HTTPS_PROXY, NO_PROXY" (both on by default), then requests use them.
2. AC-P04-S09-02: Given a custom proxy for HTTP and/or HTTPS, type HTTP, SOCKS4 or SOCKS5, with basic auth and a bypass list with wildcards, then requests go through the test proxy except bypassed hosts.
3. AC-P04-S09-03: [e2e] Given a request failing because of proxy settings, then troubleshooting guidance is shown, including how to start without proxy variables.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P04-S09-01 | integration | Verifies AC-P04-S09-01. Given "Use system proxy" and "Respect HTTP_PROXY, HTTPS_PROXY, NO_PROXY" (both on by default), then requests use them. |
| TC-P04-S09-02 | integration | Verifies AC-P04-S09-02. Given a custom proxy for HTTP and/or HTTPS, type HTTP, SOCKS4 or SOCKS5, with basic auth and a bypass list with wildcards, then requests go through the test proxy except bypassed hosts. |
| TC-P04-S09-03 | e2e | Verifies AC-P04-S09-03. [e2e] Given a request failing because of proxy settings, then troubleshooting guidance is shown, including how to start without proxy variables. |
| TC-P04-S09-04 | unit | Bypass list matching. |
| TC-P04-S09-05 | integration | Every protocol adapter honours the proxy policy where its protocol supports proxies. |

**Code structure:**

- `modules/network/application`: ProxyPolicy resolved per request in the network policy stage; adapters receive an agent or proxy configuration.
- Renderer: Settings > Proxy.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P04-S09-T01 | Proxy policy model and resolution. |  |
| P04-S09-T02 | Adapter integration (HTTP first; other protocols as they arrive). |  |
| P04-S09-T03 | Settings UI and troubleshooting. |  |
| P04-S09-T04 | Tests with local HTTP and SOCKS proxies. |  |

**Dependencies:** P03-S06

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P04-S10 — Code snippets

**Jira type:** Story (parent: Epic P04)

**BR features:** F-REQ-10 Code snippets

**Functional requirements covered:**

- FR-REQ-10-1: Targets (language — library): C — libcurl; C# — HttpClient, RestSharp; cURL; Dart — dio, http; Go — net/http; HTTP raw; Java — OkHttp, Unirest; JavaScript — Fetch, jQuery, XHR; Kotlin — OkHttp; Node.js — Axios, Native, R
- FR-REQ-10-2: Variables resolved with current values; secrets masked unless the user reveals them.
- FR-REQ-10-3: Stored cookies for the domain included (observed behaviour).
- FR-REQ-10-4: Per-language settings; last language remembered.
- FR-REQ-10-5: gRPC requests generate a grpcurl command; other protocols show the closest equivalent or "not available".

**Global rules applied:** GR-28 Secrets are masked in the UI by default, excluded from exports unless the user explicitly includes them, and masked in the Console and in re

**User stories (from the BR):**

- US-REQ-10-1: As a developer, I want the current request as Python Requests code, with variables resolved, so that I can paste it into my program.

**Use cases (from the BR):** UC-REQ-10

**Acceptance criteria:**

1. AC-P04-S10-01: [e2e] Given the right sidebar Code panel, then a language dropdown offers the 35 targets of BR FR-REQ-10-1 and the snippet updates live as the request changes.
2. AC-P04-S10-02: [e2e] Given variables, then the snippet uses current values and masks secrets unless revealed; cookies stored for the domain are included.
3. AC-P04-S10-03: [e2e] Given snippet settings (indentation, trim body, follow redirects, timeout, include cookies), then they apply to the selected language; the last language is remembered.
4. AC-P04-S10-04: [e2e] Given a gRPC request (P10), then a grpcurl command is shown; for other protocols the closest equivalent or "not available".

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P04-S10-01 | e2e | Verifies AC-P04-S10-01. [e2e] Given the right sidebar Code panel, then a language dropdown offers the 35 targets of BR FR-REQ-10-1 and the snippet updates live as the request changes. |
| TC-P04-S10-02 | e2e | Verifies AC-P04-S10-02. [e2e] Given variables, then the snippet uses current values and masks secrets unless revealed; cookies stored for the domain are included. |
| TC-P04-S10-03 | e2e | Verifies AC-P04-S10-03. [e2e] Given snippet settings (indentation, trim body, follow redirects, timeout, include cookies), then they apply to the selected language; the last language is remembered. |
| TC-P04-S10-04 | e2e | Verifies AC-P04-S10-04. [e2e] Given a gRPC request (P10), then a grpcurl command is shown; for other protocols the closest equivalent or "not available". |
| TC-P04-S10-05 | unit | Snapshot tests per target for a reference request set. |

**Code structure:**

- `modules/interop`: SnippetGenerator port, registry with postman-code-generators targets plus project targets (API Client CLI, grpcurl).
- Renderer: Code panel.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P04-S10-T01 | Generator port and registry. |  |
| P04-S10-T02 | postman-code-generators adapter. |  |
| P04-S10-T03 | API Client CLI target. |  |
| P04-S10-T04 | Code panel UI and settings. |  |
| P04-S10-T05 | Tests. |  |

**Dependencies:** P03-S01

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P04-S11 — cURL import and export

**Jira type:** Story (parent: Epic P04)

**BR features:** F-REQ-11 cURL import and export

**Functional requirements covered:**

- FR-REQ-11-1: Import cURL from the Import dialog (raw text), from paste into the URL box, and from the CLI.
- FR-REQ-11-2: Supported cURL options include method, headers, data variants (`-d`, `--data-raw`, `--data-binary`, `--data-urlencode`), form (`-F`), user (`-u`), cookies (`-b`), compressed, insecure (`-k`), location (`-L`), and both Ba
- FR-REQ-11-3: Unsupported options are listed in a warning after import.
- FR-REQ-11-4: Export to cURL through Code snippets and a "Copy as cURL" context-menu action.

**User stories (from the BR):**

- US-REQ-11-1: As a developer, I want to paste "Copy as cURL" from my browser and get the request.
- US-REQ-11-2: As a developer, I want to copy any request as a cURL command.

**Use cases (from the BR):** UC-REQ-11

**Acceptance criteria:**

1. AC-P04-S11-01: [e2e] Given a cURL command pasted into the URL box, then method, URL, headers, body, form data, user, cookies, compressed, insecure and location options become request fields; Bash and Windows CMD quoting both work.
2. AC-P04-S11-02: [e2e] Given unsupported cURL options, then a warning lists them after import.
3. AC-P04-S11-03: [e2e] Given a request, then "Copy as cURL" in the context menu copies an equivalent command.
4. AC-P04-S11-04: Given the Import dialog raw text and the CLI (P06), then the same converter is used.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P04-S11-01 | e2e | Verifies AC-P04-S11-01. [e2e] Given a cURL command pasted into the URL box, then method, URL, headers, body, form data, user, cookies, compressed, insecure and location options become request fields; Bash and Windows CMD quoting both work. |
| TC-P04-S11-02 | e2e | Verifies AC-P04-S11-02. [e2e] Given unsupported cURL options, then a warning lists them after import. |
| TC-P04-S11-03 | e2e | Verifies AC-P04-S11-03. [e2e] Given a request, then "Copy as cURL" in the context menu copies an equivalent command. |
| TC-P04-S11-04 | integration | Verifies AC-P04-S11-04. Given the Import dialog raw text and the CLI (P06), then the same converter is used. |
| TC-P04-S11-05 | unit | Converter cases for every listed option and quoting style. |
| TC-P04-S11-06 | unit | Round trip: request -> cURL -> request is equivalent. |

**Code structure:**

- `modules/interop`: CurlImporter and CurlExporter in the importer/exporter registries.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P04-S11-T01 | cURL parser and mapper. |  |
| P04-S11-T02 | Paste detection in the URL box. |  |
| P04-S11-T03 | Copy as cURL. |  |
| P04-S11-T04 | Tests. |  |

**Dependencies:** P01-S03

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P04-S12 — Working directory and file references

**Jira type:** Story (parent: Epic P04)

**BR features:** F-REQ-09 Working directory and file references

**Functional requirements covered:**

- FR-REQ-09-1: Default working directory per OS (for example `~/ApiClient/files`), changeable in Settings.
- FR-REQ-09-2: Selecting a file inside the working directory stores a relative path; outside it stores an absolute path and shows a warning.
- FR-REQ-09-3: "Read files outside working directory" toggle, off by default; when off, requests referencing outside files fail with a clear message.
- FR-REQ-09-4: Option to embed a file in the database (GR-19) so the request carries its file; embedded files are listed and manageable in Settings > Data ("test data files"), replacing Postman's "upload test data to your team".
- FR-REQ-09-5: The CLI accepts `--working-dir` and `--no-insecure-file-read` (F-CLI-03).

**Global rules applied:** GR-19 Files that requests attach (form-data files, binary bodies) are referenced by path relative to a working directory (F-REQ-09); optionally th; GR-29 Scripts run in a sandbox with no access to the file system, processes or the API Client database, except through the documented `pm` API and

**Non-functional requirements:** NFR-SEC-08 Third-party collections cannot read files outside the working directory unless the user allows it (FR-REQ-09-3).

**User stories (from the BR):**

- US-REQ-09-1: As a user sharing a collection through Git, I want file paths stored relative to a working directory, so that the request works on my colleague's machine.
- US-REQ-09-2: As a security-conscious user, I want imported collections to be unable to read files outside my working directory unless I allow it.

**Use cases (from the BR):** UC-REQ-09

**Acceptance criteria:**

1. AC-P04-S12-01: [e2e] Given Settings > General > Working directory, then the OS default is shown and can be changed.
2. AC-P04-S12-02: Given a file inside the working directory selected in form-data or binary, then the request stores a relative path; outside, an absolute path and a warning.
3. AC-P04-S12-03: Given "Read files outside working directory" off (default), when a request references an outside file, then sending fails with a clear message.
4. AC-P04-S12-04: [e2e] Given "Embed file", then the file is stored in the database and listed in Settings > Data as a test data file, manageable (rename, delete).

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P04-S12-01 | e2e | Verifies AC-P04-S12-01. [e2e] Given Settings > General > Working directory, then the OS default is shown and can be changed. |
| TC-P04-S12-02 | integration | Verifies AC-P04-S12-02. Given a file inside the working directory selected in form-data or binary, then the request stores a relative path; outside, an absolute path and a warning. |
| TC-P04-S12-03 | integration | Verifies AC-P04-S12-03. Given "Read files outside working directory" off (default), when a request references an outside file, then sending fails with a clear message. |
| TC-P04-S12-04 | e2e | Verifies AC-P04-S12-04. [e2e] Given "Embed file", then the file is stored in the database and listed in Settings > Data as a test data file, manageable (rename, delete). |
| TC-P04-S12-05 | security | An imported collection pointing to a path outside the working directory cannot read it. |
| TC-P04-S12-06 | unit | Path normalisation across Windows and POSIX. |

**Code structure:**

- `modules/requests/application`: FileReferencePolicy; `platform/storage` embedded_file table; request building resolves file references through the policy.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P04-S12-T01 | File reference model and policy. |  |
| P04-S12-T02 | Embedded files storage and management UI. |  |
| P04-S12-T03 | Settings integration. |  |
| P04-S12-T04 | Tests. |  |

**Dependencies:** P01-S05

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P04-S13 — Request agent (desktop)

**Jira type:** Story (parent: Epic P04)

**BR features:** F-CAP-04 Request agents (where requests are sent from)

**Functional requirements covered:**

- FR-CAP-04-1: API Client desktop sends requests natively (no CORS restriction).
- FR-CAP-04-2: Sending through the browser extension (to use the browser's network identity) is available as an option.

**User stories (from the BR):**

- US-CAP-04-1: As a user, I want requests sent directly from the desktop app with no browser CORS limit.

**Use cases (from the BR):** UC-CAP-04

**Acceptance criteria:**

1. AC-P04-S13-01: Given an API without CORS headers, when sent from the desktop app, then it succeeds (native sending, no browser CORS).
2. AC-P04-S13-02: [e2e] Given the browser extension is connected (P16), then "send through the browser" is available as an option per request.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P04-S13-01 | integration | Verifies AC-P04-S13-01. Given an API without CORS headers, when sent from the desktop app, then it succeeds (native sending, no browser CORS). |
| TC-P04-S13-02 | e2e | Verifies AC-P04-S13-02. [e2e] Given the browser extension is connected (P16), then "send through the browser" is available as an option per request. |
| TC-P04-S13-03 | unit | Agent selection defaults to desktop. |

**Code structure:**

- `modules/execution/domain`: RequestAgent option (desktop default; browser extension when available).

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P04-S13-T01 | Agent option in the request model. |  |
| P04-S13-T02 | Desktop default documented and tested. |  |
| P04-S13-T03 | Extension option wired when P16 delivers the bridge. |  |

**Dependencies:** P01-S06

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P04-S14 — Effective authorization chip

**Jira type:** Story (parent: Epic P04)

**BR features:** F-UX-01 End-user refinements

**Functional requirements covered:**

- FR-UX-01-3: The request header line shows the effective authorization type and the element it comes from (for example "Bearer Token from Payments API").

**User stories (from the BR):**

- US-UX-01-1: As a new user, I want a ready first collection, so that I know what to do on the first minute.
- US-UX-01-2: As a developer, I want undefined variables flagged under the URL, so that I do not send a broken request.
- US-UX-01-3: As a user, I want to see which authorization a request really uses, so that I do not guess.
- US-UX-01-4: As a user, I want to undo a delete at once, so that a slip costs nothing.
- US-UX-01-5: As a tester, I want to see how far a run has gone and how long it will take.

**Use cases (from the BR):** UC-UX-01

**Acceptance criteria:**

1. AC-P04-S14-01: [e2e] Given a request that inherits authorization, then its header line shows "Auth: Bearer Token · from Payments API" with a link to the parent.
2. AC-P04-S14-02: [e2e] Given an override on the request, then the chip names the request; given No Auth, then it says so.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P04-S14-01 | e2e | Verifies AC-P04-S14-01. [e2e] Given a request that inherits authorization, then its header line shows "Auth: Bearer Token · from Payments API" with a link to the parent. |
| TC-P04-S14-02 | e2e | Verifies AC-P04-S14-02. [e2e] Given an override on the request, then the chip names the request; given No Auth, then it says so. |
| TC-P04-S14-03 | unit | Effective auth resolution reuses the inheritance resolver. |

**Code structure:**

- `modules/auth/application`: EffectiveAuthQuery; chip component.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P04-S14-T01 | Effective auth query. |  |
| P04-S14-T02 | Chip component. |  |
| P04-S14-T03 | Tests. |  |

**Dependencies:** P04-S01

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.

