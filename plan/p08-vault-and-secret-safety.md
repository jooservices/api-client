# P08 — Vault and secret safety

| Item | Value |
|---|---|
| Jira type | Epic |
| Goal | Secrets are stored encrypted in a vault, sent only to allowed domains, usable from requests and scripts with explicit grants, movable between machines, linkable to external secret managers, and protected against accidental exposure. |
| Visible and usable at the end | Vault table (footer), secret variables with masking, "Set as vault secret", `{{vault:key}}` references, script access grants, encrypted import/export, external vault connectors, secret-detection warnings, `apiclient secret` commands. |
| Real test that closes the phase | The owner stores an API key in the vault limited to one domain, uses it in a header and in a script after granting access, sees it blocked when the request goes to another domain, pastes an AWS key into a plain variable and moves it to the vault from the warning, links a secret to AWS Secrets Manager, and exports the vault to another computer. |
| Depends on | P07 |
| Stories and tasks | 7 |

Read the plan rules in `README.md` first. The Definition of Done of `README.md` Section 4 applies to every item below in addition to its own criteria.

## Contents

- Story P08-S01 — Local vault
- Story P08-S02 — Use vault secrets in requests and scripts
- Story P08-S03 — Secure variables
- Story P08-S04 — Vault import and export
- Story P08-S05 — External vault integrations
- Story P08-S06 — Secret detection
- Story P08-S07 — Secrets in the CLI

---

## Story P08-S01 — Local vault

**Jira type:** Story (parent: Epic P08)

**BR features:** F-VLT-01 Local vault

**Functional requirements covered:**

- FR-VLT-01-1: Vault table: enabled checkbox, Key, Value (masked, reveal), Allowed domains (comma-separated domains and subdomains), actions.
- FR-VLT-01-2: Filter secrets by name; sort by any column; add, edit key/value/domains inline; delete with confirmation listing affected variables and requests.
- FR-VLT-01-3: "Set as vault secret" from selected text in a request (FR-REQ-02-8).
- FR-VLT-01-4: Create, unlock and reset the vault key; lock on sign-out and on inactivity (setting).
- FR-VLT-01-5: Troubleshooting views: empty secrets and unresolved references, with fixes.

**Global rules applied:** GR-13 Sensitive data of a profile (vault secrets, secure variable values, stored OAuth tokens, client certificate passphrases) is encrypted at res; GR-28 Secrets are masked in the UI by default, excluded from exports unless the user explicitly includes them, and masked in the Console and in re

**Non-functional requirements:** NFR-SEC-01 Passwords stored as slow salted hashes; secrets encrypted at rest with keys derived from the profile password (GR-12, GR-13).; NFR-SEC-03 Secrets are masked in UI, Console, logs, reports, code snippets and exports by default (GR-28).

**User stories (from the BR):**

- US-VLT-01-1: As a developer, I want to store API keys in a vault protected by a key, so that they never appear in exported collections.
- US-VLT-01-2: As a developer, I want a secret usable only for `api.example.com`, so that a malicious request cannot send it elsewhere.
- US-VLT-01-3: As a developer, I want to disable a secret temporarily without deleting it.

**Use cases (from the BR):** UC-VLT-01

**Acceptance criteria:**

1. AC-P08-S01-01: [e2e] Given the footer Vault, then the table shows enabled, Key, Value (masked with reveal), Allowed domains and actions; filter by name, sort by column, add, inline edit and delete (listing affected variables and requests) work.
2. AC-P08-S01-02: [e2e] Given the vault unlock model chosen in OD-01, then the vault is created, unlocked, locked on sign-out or inactivity, and reset (deleting all secrets after confirmation) as decided.
3. AC-P08-S01-03: Given secrets, then values are encrypted with the profile data key and never sent to the renderer unless revealed.
4. AC-P08-S01-04: [e2e] Given empty or unresolved secret references, then the troubleshooting view lists them with fixes.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P08-S01-01 | e2e | Verifies AC-P08-S01-01. [e2e] Given the footer Vault, then the table shows enabled, Key, Value (masked with reveal), Allowed domains and actions; filter by name, sort by column, add, inline edit and delete (listing affected variables and requests) work. |
| TC-P08-S01-02 | e2e | Verifies AC-P08-S01-02. [e2e] Given the vault unlock model chosen in OD-01, then the vault is created, unlocked, locked on sign-out or inactivity, and reset (deleting all secrets after confirmation) as decided. |
| TC-P08-S01-03 | integration | Verifies AC-P08-S01-03. Given secrets, then values are encrypted with the profile data key and never sent to the renderer unless revealed. |
| TC-P08-S01-04 | e2e | Verifies AC-P08-S01-04. [e2e] Given empty or unresolved secret references, then the troubleshooting view lists them with fixes. |
| TC-P08-S01-05 | unit | Allowed-domain parsing including subdomains. |
| TC-P08-S01-06 | security | Memory: secret values are not kept in renderer state after hiding. |

**Code structure:**

- `modules/vault/domain`: VaultSecret (key, encrypted value, allowed domains, enabled); `application`: CRUD, Lock/Unlock, Reset; repository with encryption.
- Renderer: vault table.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P08-S01-T01 | Vault domain and repository. |  |
| P08-S01-T02 | Lock model per OD-01. |  |
| P08-S01-T03 | Vault table UI. |  |
| P08-S01-T04 | Troubleshooting view. |  |
| P08-S01-T05 | Tests. |  |

**Dependencies:** P02-S02

**Risks and spikes:** OD-01 (separate vault key or profile password).

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P08-S02 — Use vault secrets in requests and scripts

**Jira type:** Story (parent: Epic P08)

**BR features:** F-REQ-02 URL and method, F-VLT-02 Use vault secrets

**Functional requirements covered:**

- FR-VLT-02-1: Direct reference syntax `{{vault:key}}` in requests and auth fields; references through secure variables.
- FR-VLT-02-2: A secret is sent only to its allowed domains; otherwise the reference resolves to empty and a warning is shown.
- FR-VLT-02-3: Scripts: `await pm.vault.get(key)`, `await pm.vault.set(key, value)`, `await pm.vault.unset(key)`; script access is off until the user enables it and grants access for "Only this collection" or "Entire workspace"; Reset 
- FR-VLT-02-4: Feature availability: local vault works for manual runs, performance tests, flows, and CLI runs on the same machine (in API Client the CLI shares the database, so local vault secrets are available to the CLI after unlock
- FR-REQ-02-8: Right-click on selected text: "Set as variable" (choose scope, name) and "Set as vault secret".

**Non-functional requirements:** NFR-SEC-04 Vault secrets are only sent to allowed domains (FR-VLT-02-2).

**User stories (from the BR):**

- US-REQ-02-1: As a developer, I want to type a URL with variables like `{{baseUrl}}/users/:id` and see variables highlighted.
- US-REQ-02-2: As a developer, I want to paste a cURL command into the URL box and get a complete request.
- US-REQ-02-3: As a developer of a non-standard API, I want to type a custom HTTP method.
- US-VLT-02-1: As a developer, I want to reference a secret as `{{vault:stripe-key}}` in a header.
- US-VLT-02-2: As a developer, I want to grant scripts of one collection access to my vault, and no others.

**Use cases (from the BR):** UC-REQ-02, UC-VLT-02

**Acceptance criteria:**

1. AC-P08-S02-01: Given `{{vault:key}}` in a header, auth field or body, when the request goes to an allowed domain, then the value is used; to another domain, the reference resolves empty and a warning is shown.
2. AC-P08-S02-02: [e2e] Given selected text in a request, then "Set as vault secret" stores it and replaces it with a reference.
3. AC-P08-S02-03: Given `await pm.vault.get/set/unset` in scripts, then they fail until script access is enabled and granted for "Only this collection" or "Entire workspace"; Reset Access and Grant Access controls work; grants are checked in the main process.
4. AC-P08-S02-04: Given manual runs, performance tests, flows and CLI runs on the same machine (after unlock), then local vault secrets are available.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P08-S02-01 | integration | Verifies AC-P08-S02-01. Given `{{vault:key}}` in a header, auth field or body, when the request goes to an allowed domain, then the value is used; to another domain, the reference resolves empty and a warning is shown. |
| TC-P08-S02-02 | e2e | Verifies AC-P08-S02-02. [e2e] Given selected text in a request, then "Set as vault secret" stores it and replaces it with a reference. |
| TC-P08-S02-03 | integration | Verifies AC-P08-S02-03. Given `await pm.vault.get/set/unset` in scripts, then they fail until script access is enabled and granted for "Only this collection" or "Entire workspace"; Reset Access and Grant Access controls work; grants are checked in the main process. |
| TC-P08-S02-04 | integration | Verifies AC-P08-S02-04. Given manual runs, performance tests, flows and CLI runs on the same machine (after unlock), then local vault secrets are available. |
| TC-P08-S02-05 | security | A crafted request to an attacker host never receives a secret limited to another domain. |

**Code structure:**

- Variable resolver extension for `vault:` references with domain check; `modules/vault/application`: ScriptVaultAccess with grants.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P08-S02-T01 | Reference resolution with domain policy. |  |
| P08-S02-T02 | Set as vault secret action. |  |
| P08-S02-T03 | Script access grants and pm.vault bridge. |  |
| P08-S02-T04 | Availability across runs and CLI. |  |
| P08-S02-T05 | Tests. |  |

**Dependencies:** P08-S01, P05-S03

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P08-S03 — Secure variables

**Jira type:** Story (parent: Epic P08)

**BR features:** F-VAR-07 Secure variables

**Functional requirements covered:**

- FR-VAR-07-1: A secret variable's value is masked with a reveal toggle and stored encrypted (GR-13).
- FR-VAR-07-2: Secret initial values are not exported unless the user opts in per export.
- FR-VAR-07-3: "Move to Local Vault": replaces the value with a vault reference (F-VLT-02).
- FR-VAR-07-4: Policy options (move to local vault, prompt, no policy) per workspace.

**Global rules applied:** GR-28 Secrets are masked in the UI by default, excluded from exports unless the user explicitly includes them, and masked in the Console and in re

**User stories (from the BR):**

- US-VAR-07-1: As a user, I want to mark a variable as secret so that its value is masked and stored encrypted.
- US-VAR-07-2: As a user, I want to move a secret variable's value into my vault.

**Use cases (from the BR):** UC-VAR-07

**Acceptance criteria:**

1. AC-P08-S03-01: [e2e] Given a variable marked secret, then its value is masked with reveal and stored encrypted.
2. AC-P08-S03-02: [e2e] Given export, then secret initial values are excluded unless the user opts in per export.
3. AC-P08-S03-03: [e2e] Given "Move to Local Vault", then the value moves to the vault and the variable becomes a reference.
4. AC-P08-S03-04: [e2e] Given workspace policy (move to local vault, prompt, no policy), then new secret variables follow it.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P08-S03-01 | e2e | Verifies AC-P08-S03-01. [e2e] Given a variable marked secret, then its value is masked with reveal and stored encrypted. |
| TC-P08-S03-02 | e2e | Verifies AC-P08-S03-02. [e2e] Given export, then secret initial values are excluded unless the user opts in per export. |
| TC-P08-S03-03 | e2e | Verifies AC-P08-S03-03. [e2e] Given "Move to Local Vault", then the value moves to the vault and the variable becomes a reference. |
| TC-P08-S03-04 | e2e | Verifies AC-P08-S03-04. [e2e] Given workspace policy (move to local vault, prompt, no policy), then new secret variables follow it. |
| TC-P08-S03-05 | unit | Policy decisions. |
| TC-P08-S03-06 | integration | Encryption of secret variable values. |

**Code structure:**

- `modules/variables/domain`: VariableType secret; encryption in the repository; MoveToVault through the vault public interface.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P08-S03-T01 | Secret type with encryption and masking. |  |
| P08-S03-T02 | Export exclusion. |  |
| P08-S03-T03 | Move to vault. |  |
| P08-S03-T04 | Workspace policy. |  |
| P08-S03-T05 | Tests. |  |

**Dependencies:** P08-S01, P03-S02

**Out of scope:** Shared vault moves and team policies (P99).

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P08-S04 — Vault import and export

**Jira type:** Story (parent: Epic P08)

**BR features:** F-VLT-03 Import and export vault secrets

**Functional requirements covered:**

- FR-VLT-03-1: Export selected secrets to an encrypted file protected by a passphrase.
- FR-VLT-03-2: Import from such a file, with conflict handling (keep both, replace, skip).

**User stories (from the BR):**

- US-VLT-03-1: As a developer, I want to export my vault secrets to an encrypted file and import them on my new laptop.

**Use cases (from the BR):** UC-VLT-03

**Acceptance criteria:**

1. AC-P08-S04-01: [e2e] Given selected secrets and a passphrase, then an encrypted file is exported.
2. AC-P08-S04-02: [e2e] Given that file and the passphrase on another installation, then secrets import with keep both, replace or skip.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P08-S04-01 | e2e | Verifies AC-P08-S04-01. [e2e] Given selected secrets and a passphrase, then an encrypted file is exported. |
| TC-P08-S04-02 | e2e | Verifies AC-P08-S04-02. [e2e] Given that file and the passphrase on another installation, then secrets import with keep both, replace or skip. |
| TC-P08-S04-03 | unit | File format versioned; wrong passphrase fails without partial import. |

**Code structure:**

- `modules/vault/application`: ExportSecrets, ImportSecrets with passphrase-derived key.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P08-S04-T01 | Encrypted file format. |  |
| P08-S04-T02 | Export and import flows. |  |
| P08-S04-T03 | Tests. |  |

**Dependencies:** P08-S01

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P08-S05 — External vault integrations

**Jira type:** Story (parent: Epic P08)

**BR features:** F-VLT-04 External vault integrations (local vault)

**Functional requirements covered:**

- FR-VLT-04-1: Integrations: 1Password, AWS Secrets Manager, Azure Key Vault, HashiCorp Vault (including OIDC authentication setup).
- FR-VLT-04-2: Link a vault secret to an external secret; set cache expiration for fetched values; link a different secret; reauthenticate; disconnect.
- FR-VLT-04-3: Postman restricts these integrations to an Enterprise plan; API Client offers them to everyone (PR-02).

**User stories (from the BR):**

- US-VLT-04-1: As a developer, I want a vault secret linked to a secret in AWS Secrets Manager, fetched when needed.

**Use cases (from the BR):** UC-VLT-04

**Acceptance criteria:**

1. AC-P08-S05-01: Given 1Password, AWS Secrets Manager, Azure Key Vault and HashiCorp Vault (including OIDC authentication), then a vault secret can be linked to an external secret and resolves from it.
2. AC-P08-S05-02: [e2e] Given a link, then cache expiration, link a different secret, reauthenticate and disconnect work.
3. AC-P08-S05-03: [e2e] Given any user, then the integrations are available without any plan restriction.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P08-S05-01 | integration | Verifies AC-P08-S05-01. Given 1Password, AWS Secrets Manager, Azure Key Vault and HashiCorp Vault (including OIDC authentication), then a vault secret can be linked to an external secret and resolves from it. |
| TC-P08-S05-02 | e2e | Verifies AC-P08-S05-02. [e2e] Given a link, then cache expiration, link a different secret, reauthenticate and disconnect work. |
| TC-P08-S05-03 | e2e | Verifies AC-P08-S05-03. [e2e] Given any user, then the integrations are available without any plan restriction. |
| TC-P08-S05-04 | contract | Each connector passes the vault connector contract against a local emulator or recorded responses. |
| TC-P08-S05-05 | integration | HashiCorp Vault dev server end to end. |

**Code structure:**

- `modules/vault/application`: VaultConnector port and registry; adapters with @1password/sdk 0.5.0, @aws-sdk/client-secrets-manager 3.1179.0, @azure/keyvault-secrets 4.12.0, node-vault 0.13.0.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P08-S05-T01 | Connector port, registry and contract. |  |
| P08-S05-T02 | Four connectors. |  |
| P08-S05-T03 | Link management UI. |  |
| P08-S05-T04 | Tests. |  |

**Dependencies:** P08-S01

**Risks and spikes:** S-13 (1Password SDK is 0.x).

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P08-S06 — Secret detection

**Jira type:** Story (parent: Epic P08)

**BR features:** F-SEC-01 Secret scanning

**Functional requirements covered:**

- FR-SEC-01-1: Local detection of known secret patterns (cloud provider keys, tokens, private keys) in requests, variables, scripts and exports.
- FR-SEC-01-2: Warning with actions: mark the variable as secret, move to vault, ignore once, ignore always for this value.
- FR-SEC-01-3: Export check: exporting an element with detected secrets asks for confirmation.

**User stories (from the BR):**

- US-SEC-01-1: As a developer, I want a warning when I paste something that looks like a secret into a non-secret field, with a one-click move to the vault.

**Use cases (from the BR):** UC-SEC-01

**Acceptance criteria:**

1. AC-P08-S06-01: [e2e] Given a value matching a known secret pattern (cloud keys, tokens, private keys) typed into a request, variable or script, then a warning offers mark as secret, move to vault, ignore once, ignore always for this value.
2. AC-P08-S06-02: [e2e] Given an export containing detected secrets, then confirmation is required.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P08-S06-01 | e2e | Verifies AC-P08-S06-01. [e2e] Given a value matching a known secret pattern (cloud keys, tokens, private keys) typed into a request, variable or script, then a warning offers mark as secret, move to vault, ignore once, ignore always for this value. |
| TC-P08-S06-02 | e2e | Verifies AC-P08-S06-02. [e2e] Given an export containing detected secrets, then confirmation is required. |
| TC-P08-S06-03 | unit | Pattern catalogue with true and false positive fixtures. |

**Code structure:**

- `modules/security/domain`: SecretPatterns registry; `application`: DetectSecrets used by editors (debounced) and by export.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P08-S06-T01 | Pattern catalogue. |  |
| P08-S06-T02 | Editor warnings with actions. |  |
| P08-S06-T03 | Export check. |  |
| P08-S06-T04 | Tests. |  |

**Dependencies:** P08-S01

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P08-S07 — Secrets in the CLI

**Jira type:** Story (parent: Epic P08)

**BR features:** F-CLI-12 Secrets in the CLI

**Functional requirements covered:**

- FR-CLI-12-1: `vault unlock`, `vault lock`, `secret list|get|set|unset` for the local vault, masked output unless `--reveal`.

**User stories (from the BR):**

- US-CLI-12-1: As a DevOps engineer, I want to set a secret from a pipeline variable without printing it.

**Use cases (from the BR):** UC-CLI-12

**Acceptance criteria:**

1. AC-P08-S07-01: Given `apiclient vault unlock` (key from an environment variable in non-interactive mode) and `vault lock`, then they work.
2. AC-P08-S07-02: Given `secret list|get|set|unset`, then they work with masked output unless `--reveal`; `secret set --from-env NAME` never prints the value.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P08-S07-01 | integration | Verifies AC-P08-S07-01. Given `apiclient vault unlock` (key from an environment variable in non-interactive mode) and `vault lock`, then they work. |
| TC-P08-S07-02 | integration | Verifies AC-P08-S07-02. Given `secret list\|get\|set\|unset`, then they work with masked output unless `--reveal`; `secret set --from-env NAME` never prints the value. |
| TC-P08-S07-03 | security | CLI logs never contain secret values. |

**Code structure:**

- `apps/cli` vault and secret commands over `modules/vault`.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P08-S07-T01 | vault and secret commands. |  |
| P08-S07-T02 | Tests. |  |

**Dependencies:** P08-S02, P06-S05

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.

