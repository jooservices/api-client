# P20 — Ready-made collections of real APIs

| Item | Value |
|---|---|
| Jira type | Epic |
| Goal | A new user opens the app and finds ready-to-use collections for APIs they really use (OpenAI and Codex, Anthropic Claude, xAI Grok, OpenCode, Google Drive, Microsoft OneDrive, Slack) and for the owner's own platform XCrawler/JavMeta. Each one is proven against the vendor's published specification and can be checked live with the user's own credentials. |
| Visible and usable at the end | A Library (Home, New dialog and Import) that installs collections into any workspace, guest or profile, offline; each with an environment template, vault references, per-request documentation linking to the vendor docs, tests and a setup guide; a "Check my credentials" action and `apiclient library verify`. |
| Real test that closes the phase | The owner installs each collection, adds his own key or signs in through OAuth (OpenAI, Anthropic, xAI, Slack bot token, Google, Microsoft; OpenCode started locally), runs the read-only requests, sees the tests pass, runs `apiclient library verify openai`, and confirms the requests that write data or cost money are labelled and skipped in runs by default. |
| Depends on | P18 |
| Stories and tasks | 15 |

Read the plan rules in `README.md` first. The Definition of Done of `README.md` Section 4 applies to every item below in addition to its own criteria.

## Contents

- Story P20-S01 — Library framework and collection contract
- Task P20-S02 — Contract validation against vendor specifications and drift watch
- Story P20-S03 — Check my credentials and live verification
- Story P20-S04 — OpenAI collection (API, Codex models and Agents API)
- Story P20-S05 — Anthropic Claude collection
- Story P20-S06 — xAI Grok collection
- Story P20-S07 — OpenCode local server collection
- Story P20-S08 — Google Drive collection
- Story P20-S09 — Microsoft OneDrive collection (Microsoft Graph)
- Story P20-S10 — Slack collection
- Story P20-S11 — XCrawler (JavMeta) collection: API v1 and MCP over HTTP
- Story P20-S12 — XCrawler (JavMeta) collection: API v2 of the web application
- Task P20-S13 — End-to-end tests against a real XCrawler and OpenCode instance in CI
- Task P20-S14 — Live end-to-end verification workflow with the owner's credentials
- Story P20-S15 — Getting started collection

---

## Story P20-S01 — Library framework and collection contract

**Jira type:** Story (parent: Epic P20)

**BR features:** F-DEMO-01 Library of ready-made collections

**Functional requirements covered:**

- FR-DEMO-01-1: A Library, reachable from Home, the New dialog and the Import dialog, lists the shipped collections with provider, description, last verified date and the vendor specification revision; it works offline and in a guest se
- FR-DEMO-01-2: Every shipped collection has one folder per resource, an environment template (base URL and credential variable names only), request documentation with a link to the vendor's page, at least one example per request, tests
- FR-DEMO-01-4: Credentials are always the user's own: stored in the vault or typed, never bundled; for OAuth providers the user registers their own application and no client secret is shipped; default scopes are the least privileged th
- FR-DEMO-01-7: Requests that write data or may incur cost are labelled in the UI and excluded by default from collection runs and from the CLI run command.
- FR-DEMO-01-8: Each Library entry shows the date and specification revision it was last verified against.
- FR-DEMO-01-10: Apart from sending a request, the Library needs no network.

**Global rules applied:** GR-02 In a guest session the user can use every in-scope feature: create workspaces, collections, folders, requests, environments, globals, vault ; GR-13 Sensitive data of a profile (vault secrets, secure variable values, stored OAuth tokens, client certificate passphrases) is encrypted at res; GR-26 API Client sends no data anywhere except where the user's action requires it (sending a request, importing from a URL, checking for updates ; GR-28 Secrets are masked in the UI by default, excluded from exports unless the user explicitly includes them, and masked in the Console and in re

**Non-functional requirements:** NFR-SEC-03 Secrets are masked in UI, Console, logs, reports, code snippets and exports by default (GR-28).; NFR-SEC-08 Third-party collections cannot read files outside the working directory unless the user allows it (FR-REQ-09-3).

**User stories (from the BR):**

- US-DEMO-01-1: As a new user, I want ready collections for the APIs I use (AI providers, Google Drive, OneDrive, Slack), so that I can send a real request within minutes.
- US-DEMO-01-2: As a developer, I want to check that my key or sign-in works with one action, so that I know the setup is right before I build anything.
- US-DEMO-01-3: As a cautious user, I want requests that change data or cost money to be labelled and skipped in runs by default, so that a run never surprises me.
- US-DEMO-01-4: As a team lead, I want the collections to follow the vendors' published specifications, so that I can trust them.

**Use cases (from the BR):** UC-DEMO-01

**Acceptance criteria:**

1. AC-P20-S01-01: [e2e] Given Home, New > Library and Import > Library, then the Library lists the shipped collections with provider, description, last verified date and vendor specification revision; opening one shows its requests and setup guide before installing.
2. AC-P20-S01-02: [e2e] Given Install in a guest session or a profile, then the collection, its folders, examples, tests, documentation and an environment template are created as ordinary editable elements; installing a collection that already exists offers keep both, replace or skip.
3. AC-P20-S01-03: Given the collection contract, then every shipped collection has: one folder per resource, one environment template with base URL and credential variable names, every credential value empty or a vault reference, a documentation link to the vendor page for every request, at least one example per request, and tests for status and response shape on every request that can be run read-only.
4. AC-P20-S01-04: Given any shipped collection, then no credential, token, client secret or personal data is present (Gitleaks and a collection-specific scan in CI).
5. AC-P20-S01-05: Given requests labelled "writes data" or "may incur cost", then they are marked in the UI, excluded by default from collection runs and from `apiclient collection run`, and included only when the user turns the exclusion off for that run.
6. AC-P20-S01-06: Given the network is disabled, then the Library opens, installs and shows documentation offline; only sending a request needs the network (GR-26).
7. AC-P20-S01-07: [e2e] Given an app update that ships a newer version of an installed collection, then the user is offered Update with a diff and keeps their own changes unless they choose to replace.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P20-S01-01 | e2e | Verifies AC-P20-S01-01. [e2e] Given Home, New > Library and Import > Library, then the Library lists the shipped collections with provider, description, last verified date and vendor specification revision; opening one shows its requests and setup guide before installing. |
| TC-P20-S01-02 | e2e | Verifies AC-P20-S01-02. [e2e] Given Install in a guest session or a profile, then the collection, its folders, examples, tests, documentation and an environment template are created as ordinary editable elements; installing a collection that already exists offers keep both, replace or skip. |
| TC-P20-S01-03 | unit | Verifies AC-P20-S01-03. Given the collection contract, then every shipped collection has: one folder per resource, one environment template with base URL and credential variable names, every credential value empty or a vault reference, a documentation link to the vendor page for every request, at least one example per request, and tests for status and response shape on every request that can be run read-only. |
| TC-P20-S01-04 | security | Verifies AC-P20-S01-04. Given any shipped collection, then no credential, token, client secret or personal data is present (Gitleaks and a collection-specific scan in CI). |
| TC-P20-S01-05 | integration | Verifies AC-P20-S01-05. Given requests labelled "writes data" or "may incur cost", then they are marked in the UI, excluded by default from collection runs and from `apiclient collection run`, and included only when the user turns the exclusion off for that run. |
| TC-P20-S01-06 | integration | Verifies AC-P20-S01-06. Given the network is disabled, then the Library opens, installs and shows documentation offline; only sending a request needs the network (GR-26). |
| TC-P20-S01-07 | e2e | Verifies AC-P20-S01-07. [e2e] Given an app update that ships a newer version of an installed collection, then the user is offered Update with a diff and keeps their own changes unless they choose to replace. |
| TC-P20-S01-08 | unit | Contract validator is run over every shipped collection in `make precheck`. |
| TC-P20-S01-09 | unit | Update merge: user edits survive an update of the same collection. |
| TC-P20-S01-10 | unit | [a11y] Library list and install flow keyboard accessible. |

**Code structure:**

- `modules/library/domain`: LibraryEntry (provider, version, vendor spec revision, last verified), CollectionContract validator, RiskLabel (reads, writes data, may incur cost).
- `modules/library/application`: ListLibrary, InstallEntry (through `modules/interop` importers and `modules/workspaces` for conflicts), UpdateEntry with three-way merge, SetupGuide provider.
- `modules/library/adapters`: shipped catalogue read from the app bundle (collections stored as v3 folder files and verified at build time).
- Renderer: Library views reachable from Home, New and Import.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P20-S01-T01 | Library domain | entries, contract validator, risk labels. |
| P20-S01-T02 | Catalogue format and build-time packaging into the app bundle. |  |
| P20-S01-T03 | Install and conflict handling through the interop importers. |  |
| P20-S01-T04 | Update with three-way merge. |  |
| P20-S01-T05 | Runner and CLI exclusion of labelled requests. |  |
| P20-S01-T06 | Library UI (Home, New, Import) and setup guide view. |  |
| P20-S01-T07 | Secret and personal-data scan of the catalogue in precheck. |  |
| P20-S01-T08 | Tests. |  |

**Dependencies:** P07-S01, P08-S02, P05-S04

**Out of scope:** The provider collections themselves (P20-S04 to P20-S10); the contract validation against vendor specifications (P20-S02).

**Demo (what the owner does to see it):** Open the Library offline, install a collection, see the risk labels, run it and watch labelled requests be skipped.

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Task P20-S02 — Contract validation against vendor specifications and drift watch

**Jira type:** Task (parent: Epic P20)

**BR features:** F-DEMO-01 Library of ready-made collections

**Functional requirements covered:**

- FR-DEMO-01-5: Every request is validated automatically against the vendor's machine-readable specification when one is published (pinned snapshot in the repository), otherwise against a recorded snapshot of the vendor's official docum
- FR-DEMO-01-6: "Check my credentials" (app) and `apiclient library verify <provider>` (CLI) run the collection's read-only requests with the user's credentials, show a pass/fail table with the vendor's errors explained, and never run l

**User stories (from the BR):**

- US-DEMO-01-1: As a new user, I want ready collections for the APIs I use (AI providers, Google Drive, OneDrive, Slack), so that I can send a real request within minutes.
- US-DEMO-01-2: As a developer, I want to check that my key or sign-in works with one action, so that I know the setup is right before I build anything.
- US-DEMO-01-3: As a cautious user, I want requests that change data or cost money to be labelled and skipped in runs by default, so that a run never surprises me.
- US-DEMO-01-4: As a team lead, I want the collections to follow the vendors' published specifications, so that I can trust them.

**Use cases (from the BR):** UC-DEMO-01

**Acceptance criteria:**

1. AC-P20-S02-01: Given each shipped request, then its method, path, required parameters, request body shape and authentication scheme are validated automatically against the vendor's machine-readable specification kept in the repository as a pinned snapshot: OpenAI (`openai/openai-openapi` `openapi.yaml`), xAI (`https://api.x.ai/api-docs/openapi.json`), Slack (`slackapi/slack-api-specs` Web API), Google Drive (Google Discovery document `drive/v3`), Microsoft Graph (`microsoftgraph/msgraph-metadata` v1.0).
2. AC-P20-S02-02: Given a vendor with no usable specification for a surface (Anthropic, OpenCode, the OpenAI Agents API beta, the Slack external file upload methods, the OneDrive paths missing from the Graph file), then the request is validated against a recorded snapshot of the vendor's official documentation page, stored with its URL and retrieval date, and the validator states which source it used.
3. AC-P20-S02-03: Given a request whose path, method or required parameter does not exist in the specification, then `make verify` fails and names the request and the specification line.
4. AC-P20-S02-04: Given the scheduled monthly job, when it fetches the latest vendor specifications and documentation, then drift (removed or changed operations, new required headers or version values) is reported as a repository issue with the affected requests listed; it never edits collections by itself.
5. AC-P20-S02-05: Given the pinned snapshots, then the Library shows the revision date of the specification each collection was verified against.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P20-S02-01 | integration | Verifies AC-P20-S02-01. Given each shipped request, then its method, path, required parameters, request body shape and authentication scheme are validated automatically against the vendor's machine-readable specification kept in the repository as a pinned snapshot: OpenAI (`openai/openai-openapi` `openapi.yaml`), xAI (`https://api.x.ai/api-docs/openapi.json`), Slack (`slackapi/slack-api-specs` Web API), Google Drive (Google Discovery document `drive/v3`), Microsoft Graph (`microsoftgraph/msgraph-metadata` v1.0). |
| TC-P20-S02-02 | integration | Verifies AC-P20-S02-02. Given a vendor with no usable specification for a surface (Anthropic, OpenCode, the OpenAI Agents API beta, the Slack external file upload methods, the OneDrive paths missing from the Graph file), then the request is validated against a recorded snapshot of the vendor's official documentation page, stored with its URL and retrieval date, and the validator states which source it used. |
| TC-P20-S02-03 | integration | Verifies AC-P20-S02-03. Given a request whose path, method or required parameter does not exist in the specification, then `make verify` fails and names the request and the specification line. |
| TC-P20-S02-04 | integration | Verifies AC-P20-S02-04. Given the scheduled monthly job, when it fetches the latest vendor specifications and documentation, then drift (removed or changed operations, new required headers or version values) is reported as a repository issue with the affected requests listed; it never edits collections by itself. |
| TC-P20-S02-05 | unit | Verifies AC-P20-S02-05. Given the pinned snapshots, then the Library shows the revision date of the specification each collection was verified against. |
| TC-P20-S02-06 | unit | Validator unit tests with fixtures of valid and invalid requests per specification format (OpenAPI 3.x, Swagger 2.0, Google Discovery). |
| TC-P20-S02-07 | integration | Snapshot refresh script produces a diff and updates the recorded retrieval date only when content changed. |

**Code structure:**

- `modules/library/application`: SpecValidator port; adapters for OpenAPI 3.x and Swagger 2.0 (via the design module parsers), Google Discovery, and documentation snapshots (structured JSON recorded per request group).
- `tools/`: snapshot refresh and drift report scripts; a scheduled CI workflow calling them through a make target.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P20-S02-T01 | SpecValidator port and OpenAPI/Swagger adapters. |  |
| P20-S02-T02 | Google Discovery adapter. |  |
| P20-S02-T03 | Documentation snapshot format and validator. |  |
| P20-S02-T04 | Pinned snapshots with provenance (URL, date, revision) in the repository. |  |
| P20-S02-T05 | Validation in `make verify`. |  |
| P20-S02-T06 | Monthly drift workflow and report. |  |
| P20-S02-T07 | Tests. |  |

**Dependencies:** P20-S01, P06-S06

**Risks and spikes:** Microsoft Graph publishes only part of the OneDrive paths in the v1.0 file (checked 2026-11-28: `/me/drive` and `/me/drives` only), so OneDrive requests rely on documentation snapshots; Slack Web API file upload methods are not in the published Swagger file.

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P20-S03 — Check my credentials and live verification

**Jira type:** Story (parent: Epic P20)

**BR features:** F-DEMO-01 Library of ready-made collections

**Functional requirements covered:**

- FR-DEMO-01-6: "Check my credentials" (app) and `apiclient library verify <provider>` (CLI) run the collection's read-only requests with the user's credentials, show a pass/fail table with the vendor's errors explained, and never run l

**User stories (from the BR):**

- US-DEMO-01-1: As a new user, I want ready collections for the APIs I use (AI providers, Google Drive, OneDrive, Slack), so that I can send a real request within minutes.
- US-DEMO-01-2: As a developer, I want to check that my key or sign-in works with one action, so that I know the setup is right before I build anything.
- US-DEMO-01-3: As a cautious user, I want requests that change data or cost money to be labelled and skipped in runs by default, so that a run never surprises me.
- US-DEMO-01-4: As a team lead, I want the collections to follow the vendors' published specifications, so that I can trust them.

**Use cases (from the BR):** UC-DEMO-01

**Acceptance criteria:**

1. AC-P20-S03-01: [e2e] Given an installed collection, then "Check my credentials" runs the provider's read-only identity request (for example `GET /v1/models`, `auth.test`, `GET /me/drive`, Drive `about.get`) and shows pass or fail with the vendor's error explained in plain words.
2. AC-P20-S03-02: Given `apiclient library verify <provider> [--profile ...]`, then it runs every read-only request of the collection with the user's credentials, prints a table (request, status, tests) and exits non-zero on failure; labelled requests are never run.
3. AC-P20-S03-03: Given verification, then credentials are read from the vault or environment variables, are masked in all output, and no request goes anywhere except the vendor's own host (or localhost for OpenCode).

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P20-S03-01 | e2e | Verifies AC-P20-S03-01. [e2e] Given an installed collection, then "Check my credentials" runs the provider's read-only identity request (for example `GET /v1/models`, `auth.test`, `GET /me/drive`, Drive `about.get`) and shows pass or fail with the vendor's error explained in plain words. |
| TC-P20-S03-02 | integration | Verifies AC-P20-S03-02. Given `apiclient library verify <provider> [--profile ...]`, then it runs every read-only request of the collection with the user's credentials, prints a table (request, status, tests) and exits non-zero on failure; labelled requests are never run. |
| TC-P20-S03-03 | security | Verifies AC-P20-S03-03. Given verification, then credentials are read from the vault or environment variables, are masked in all output, and no request goes anywhere except the vendor's own host (or localhost for OpenCode). |
| TC-P20-S03-04 | integration | Verification against a local fake vendor server for each provider shape (success, 401, 403, 429, 5xx). |
| TC-P20-S03-05 | security | Output scan for secrets. |

**Code structure:**

- `modules/library/application`: VerifyCollection use case (runner with read-only filter); `apps/cli` `library` command group (list, install, verify).

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P20-S03-T01 | Read-only identity request per provider in the collection contract. |  |
| P20-S03-T02 | Verify use case on the runner. |  |
| P20-S03-T03 | App action and result view. |  |
| P20-S03-T04 | CLI `library` commands. |  |
| P20-S03-T05 | Fake vendor servers for tests. |  |
| P20-S03-T06 | Tests. |  |

**Dependencies:** P20-S01, P06-S05

**Out of scope:** Live verification inside CI (it needs the owner's credentials, which CI never holds).

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P20-S04 — OpenAI collection (API, Codex models and Agents API)

**Jira type:** Story (parent: Epic P20)

**Business requirement:** Vendor facts verified 2026-11-28: base `https://api.openai.com/v1`, bearer API key; the public specification lists 245 paths including `/responses`, `/chat/completions`, `/models`, `/embeddings`, `/conversations`, `/files`, `/batches`, `/images/generations`, `/audio/transcriptions`, `/moderations`. Codex models are called through the Responses API (OpenAI announced API-key access to GPT-5-Codex on 2025-09-23 and GPT-5.2-Codex in the Responses API in January 2026). OpenAI documents an Agents API (the Codex harness as a managed API, beta); its endpoints are not in the public OpenAPI file and come from the official reference. ChatGPT has no separate public API: ChatGPT subscriptions and API usage are billed separately and API access is the OpenAI API platform.

**BR features:** F-DEMO-01 Library of ready-made collections

**Functional requirements covered:**

- FR-DEMO-01-3: The Library ships collections for: OpenAI (the public API and the Codex models through the Responses API, plus the Agents API marked beta; ChatGPT has no separate public API, so its entry explains that); Anthropic Claude

**User stories (from the BR):**

- US-DEMO-01-1: As a new user, I want ready collections for the APIs I use (AI providers, Google Drive, OneDrive, Slack), so that I can send a real request within minutes.
- US-DEMO-01-2: As a developer, I want to check that my key or sign-in works with one action, so that I know the setup is right before I build anything.
- US-DEMO-01-3: As a cautious user, I want requests that change data or cost money to be labelled and skipped in runs by default, so that a run never surprises me.
- US-DEMO-01-4: As a team lead, I want the collections to follow the vendors' published specifications, so that I can trust them.

**Use cases (from the BR):** UC-DEMO-01

**Acceptance criteria:**

1. AC-P20-S04-01: Given the collection, then it contains folders Models, Responses, Chat Completions, Embeddings, Conversations, Files, Batches, Images, Audio, Moderations, Codex, Agents (beta), each request validated by P20-S02.
2. AC-P20-S04-02: [e2e] Given `List models`, then its post-response script stores the first available model id of the account in a collection variable, and requests use `{{openaiModel}}` so no model name goes stale; a separate variable `{{codexModel}}` is filled from the models list entry whose id contains "codex" when one exists, otherwise the request explains that the account has no Codex model.
3. AC-P20-S04-03: Given `Create response` and `Create response (streaming)`, then they send a minimal valid body and the streaming one is shown as a server-sent event stream (P09-S04) with a test on the completion event.
4. AC-P20-S04-04: Given Codex requests, then they use the Responses API with the Codex model variable and a short coding prompt, labelled "may incur cost".
5. AC-P20-S04-05: Given Agents API requests, then they follow the official reference at implementation time, carry the label "beta", and the collection README states the version of the reference they were written against.
6. AC-P20-S04-06: [e2e] Given ChatGPT, then the Library entry explains in one paragraph that ChatGPT has no standalone API and that this collection is the programmatic access to the same models.
7. AC-P20-S04-07: Given the owner's key, then `apiclient library verify openai` passes for every read-only request.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P20-S04-01 | integration | Verifies AC-P20-S04-01. Given the collection, then it contains folders Models, Responses, Chat Completions, Embeddings, Conversations, Files, Batches, Images, Audio, Moderations, Codex, Agents (beta), each request validated by P20-S02. |
| TC-P20-S04-02 | e2e | Verifies AC-P20-S04-02. [e2e] Given `List models`, then its post-response script stores the first available model id of the account in a collection variable, and requests use `{{openaiModel}}` so no model name goes stale; a separate variable `{{codexModel}}` is filled from the models list entry whose id contains "codex" when one exists, otherwise the request explains that the account has no Codex model. |
| TC-P20-S04-03 | integration | Verifies AC-P20-S04-03. Given `Create response` and `Create response (streaming)`, then they send a minimal valid body and the streaming one is shown as a server-sent event stream (P09-S04) with a test on the completion event. |
| TC-P20-S04-04 | integration | Verifies AC-P20-S04-04. Given Codex requests, then they use the Responses API with the Codex model variable and a short coding prompt, labelled "may incur cost". |
| TC-P20-S04-05 | integration | Verifies AC-P20-S04-05. Given Agents API requests, then they follow the official reference at implementation time, carry the label "beta", and the collection README states the version of the reference they were written against. |
| TC-P20-S04-06 | e2e | Verifies AC-P20-S04-06. [e2e] Given ChatGPT, then the Library entry explains in one paragraph that ChatGPT has no standalone API and that this collection is the programmatic access to the same models. |
| TC-P20-S04-07 | integration | Verifies AC-P20-S04-07. Given the owner's key, then `apiclient library verify openai` passes for every read-only request. |
| TC-P20-S04-08 | integration | Contract validation of every request (P20-S02). |
| TC-P20-S04-09 | unit | Environment template contains only `OPENAI_API_KEY` as a vault reference plus optional organization and project headers. |

**Code structure:**

- Shipped catalogue entry `openai` (v3 folder format) with environment template, setup guide (create a key in the OpenAI platform, store it in the vault), request documentation links to developers.openai.com.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P20-S04-T01 | Read the current official reference for each surface and record the sources. |  |
| P20-S04-T02 | Models and Responses folders with scripts and tests. |  |
| P20-S04-T03 | Chat Completions, Embeddings, Moderations folders. |  |
| P20-S04-T04 | Conversations, Files, Batches folders. |  |
| P20-S04-T05 | Images and Audio folders (labelled cost). |  |
| P20-S04-T06 | Codex folder. |  |
| P20-S04-T07 | Agents (beta) folder from the official reference. |  |
| P20-S04-T08 | Setup guide and ChatGPT note. |  |
| P20-S04-T09 | Contract validation, live verification by the owner. |  |

**Dependencies:** P20-S01, P20-S02

**Out of scope:** Realtime and webhook endpoints not listed above.

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P20-S05 — Anthropic Claude collection

**Jira type:** Story (parent: Epic P20)

**Business requirement:** Vendor facts verified 2026-11-28 on platform.claude.com: base `https://api.anthropic.com`; endpoints `/v1/messages`, `/v1/messages/count_tokens`, `/v1/messages/batches`, `/v1/models`; the `anthropic-version` header is required and the current reference examples use `2026-10-21` (older pages show `2023-06-01`); the overview documents `x-api-key` while the reference curl examples use `Authorization: Bearer`. The collection follows the current reference and reads these values from variables so a change is a one-line edit.

**BR features:** F-DEMO-01 Library of ready-made collections

**Functional requirements covered:**

- FR-DEMO-01-3: The Library ships collections for: OpenAI (the public API and the Codex models through the Responses API, plus the Agents API marked beta; ChatGPT has no separate public API, so its entry explains that); Anthropic Claude

**User stories (from the BR):**

- US-DEMO-01-1: As a new user, I want ready collections for the APIs I use (AI providers, Google Drive, OneDrive, Slack), so that I can send a real request within minutes.
- US-DEMO-01-2: As a developer, I want to check that my key or sign-in works with one action, so that I know the setup is right before I build anything.
- US-DEMO-01-3: As a cautious user, I want requests that change data or cost money to be labelled and skipped in runs by default, so that a run never surprises me.
- US-DEMO-01-4: As a team lead, I want the collections to follow the vendors' published specifications, so that I can trust them.

**Use cases (from the BR):** UC-DEMO-01

**Acceptance criteria:**

1. AC-P20-S05-01: Given the collection, then it contains folders Models, Messages, Token counting, Message batches, each request validated by P20-S02 against the documentation snapshot.
2. AC-P20-S05-02: Given the environment template, then `anthropicVersion` holds the version value the snapshot documents, and the authentication header form is the one the current reference documents; a test fails when the snapshot no longer lists the value.
3. AC-P20-S05-03: [e2e] Given `List models`, then its script stores the first model id in `{{claudeModel}}`; `Create message`, `Create message (streaming)` and `Count tokens` use it.
4. AC-P20-S05-04: Given Message batches requests, then they are labelled "may incur cost" and excluded from runs by default.
5. AC-P20-S05-05: Given the owner's key, then `apiclient library verify anthropic` passes for every read-only request.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P20-S05-01 | integration | Verifies AC-P20-S05-01. Given the collection, then it contains folders Models, Messages, Token counting, Message batches, each request validated by P20-S02 against the documentation snapshot. |
| TC-P20-S05-02 | integration | Verifies AC-P20-S05-02. Given the environment template, then `anthropicVersion` holds the version value the snapshot documents, and the authentication header form is the one the current reference documents; a test fails when the snapshot no longer lists the value. |
| TC-P20-S05-03 | e2e | Verifies AC-P20-S05-03. [e2e] Given `List models`, then its script stores the first model id in `{{claudeModel}}`; `Create message`, `Create message (streaming)` and `Count tokens` use it. |
| TC-P20-S05-04 | integration | Verifies AC-P20-S05-04. Given Message batches requests, then they are labelled "may incur cost" and excluded from runs by default. |
| TC-P20-S05-05 | integration | Verifies AC-P20-S05-05. Given the owner's key, then `apiclient library verify anthropic` passes for every read-only request. |
| TC-P20-S05-06 | unit | Header form and version value come from the documentation snapshot, not from code. |

**Code structure:**

- Shipped catalogue entry `anthropic` with environment template, setup guide and documentation links.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P20-S05-T01 | Record the current reference pages and versions. |  |
| P20-S05-T02 | Models and Messages folders with scripts and tests. |  |
| P20-S05-T03 | Streaming message request. |  |
| P20-S05-T04 | Token counting and batches (labelled). |  |
| P20-S05-T05 | Setup guide. |  |
| P20-S05-T06 | Contract validation, live verification by the owner. |  |

**Dependencies:** P20-S01, P20-S02

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P20-S06 — xAI Grok collection

**Jira type:** Story (parent: Epic P20)

**Business requirement:** Vendor facts verified 2026-11-28 from `https://api.x.ai/api-docs/openapi.json` (39 paths, OpenAPI 3.1, bearer authentication): `/v1/chat/completions`, `/v1/responses` (with compact, by id and input items), `/v1/models`, `/v1/models/{model_id}`, `/v1/api-key`, and `/v1/messages` (an Anthropic-style messages endpoint). The owner wrote "Crop"; the plan reads it as Grok (xAI) and the owner confirms in the pull request description.

**BR features:** F-DEMO-01 Library of ready-made collections

**Functional requirements covered:**

- FR-DEMO-01-3: The Library ships collections for: OpenAI (the public API and the Codex models through the Responses API, plus the Agents API marked beta; ChatGPT has no separate public API, so its entry explains that); Anthropic Claude

**User stories (from the BR):**

- US-DEMO-01-1: As a new user, I want ready collections for the APIs I use (AI providers, Google Drive, OneDrive, Slack), so that I can send a real request within minutes.
- US-DEMO-01-2: As a developer, I want to check that my key or sign-in works with one action, so that I know the setup is right before I build anything.
- US-DEMO-01-3: As a cautious user, I want requests that change data or cost money to be labelled and skipped in runs by default, so that a run never surprises me.
- US-DEMO-01-4: As a team lead, I want the collections to follow the vendors' published specifications, so that I can trust them.

**Use cases (from the BR):** UC-DEMO-01

**Acceptance criteria:**

1. AC-P20-S06-01: Given the collection, then it contains folders API key, Models, Chat Completions, Responses and Messages, each request validated against the xAI specification.
2. AC-P20-S06-02: [e2e] Given `GET /v1/api-key`, then it is the credential check; `List models` fills `{{grokModel}}`.
3. AC-P20-S06-03: Given `Create response`, `Chat completion` and `Messages`, then each sends a minimal valid body with the model variable and has status and shape tests.
4. AC-P20-S06-04: Given the owner's key, then `apiclient library verify xai` passes for every read-only request.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P20-S06-01 | integration | Verifies AC-P20-S06-01. Given the collection, then it contains folders API key, Models, Chat Completions, Responses and Messages, each request validated against the xAI specification. |
| TC-P20-S06-02 | e2e | Verifies AC-P20-S06-02. [e2e] Given `GET /v1/api-key`, then it is the credential check; `List models` fills `{{grokModel}}`. |
| TC-P20-S06-03 | integration | Verifies AC-P20-S06-03. Given `Create response`, `Chat completion` and `Messages`, then each sends a minimal valid body with the model variable and has status and shape tests. |
| TC-P20-S06-04 | integration | Verifies AC-P20-S06-04. Given the owner's key, then `apiclient library verify xai` passes for every read-only request. |
| TC-P20-S06-05 | integration | Contract validation (P20-S02). |

**Code structure:**

- Shipped catalogue entry `xai`.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P20-S06-T01 | Folders and requests from the specification. |  |
| P20-S06-T02 | Scripts and tests. |  |
| P20-S06-T03 | Setup guide (console key). |  |
| P20-S06-T04 | Contract validation, live verification by the owner. |  |

**Dependencies:** P20-S01, P20-S02

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P20-S07 — OpenCode local server collection

**Jira type:** Story (parent: Epic P20)

**Business requirement:** Vendor facts verified 2026-11-28: OpenCode (repository `anomalyco/opencode`, MIT, active) runs `opencode serve`, a headless HTTP server; default port 4096 and basic authentication when `OPENCODE_SERVER_PASSWORD` is set (user name `opencode` unless `OPENCODE_SERVER_USERNAME`); the OpenAPI document is served by the running server at `/doc`; `GET /global/health` returns server health and version. The documentation has two versions (a V1 page and a newer `/api` reference of 190 operations), so the collection is generated from the server the user actually runs.

**BR features:** F-DEMO-01 Library of ready-made collections

**Functional requirements covered:**

- FR-DEMO-01-3: The Library ships collections for: OpenAI (the public API and the Codex models through the Responses API, plus the Agents API marked beta; ChatGPT has no separate public API, so its entry explains that); Anthropic Claude
- FR-DEMO-01-9: OpenCode runs on the user's computer: its collection includes the steps to start `opencode serve` with a server password, uses basic authentication, and can generate its requests from the OpenAPI document that the user's

**User stories (from the BR):**

- US-DEMO-01-1: As a new user, I want ready collections for the APIs I use (AI providers, Google Drive, OneDrive, Slack), so that I can send a real request within minutes.
- US-DEMO-01-2: As a developer, I want to check that my key or sign-in works with one action, so that I know the setup is right before I build anything.
- US-DEMO-01-3: As a cautious user, I want requests that change data or cost money to be labelled and skipped in runs by default, so that a run never surprises me.
- US-DEMO-01-4: As a team lead, I want the collections to follow the vendors' published specifications, so that I can trust them.

**Use cases (from the BR):** UC-DEMO-01

**Acceptance criteria:**

1. AC-P20-S07-01: [e2e] Given the setup guide, then it explains starting `opencode serve --port 4096` with `OPENCODE_SERVER_PASSWORD` and storing the password in the vault.
2. AC-P20-S07-02: Given `Health` (`GET /global/health`) and `Fetch OpenAPI (/doc)`, then they work against a running server and no cloud account is needed.
3. AC-P20-S07-03: [e2e] Given "Generate requests from my server", then the collection imports the OpenAPI document from `/doc` of the user's own server (import from URL, P07-S02) into a folder, so the requests always match the installed OpenCode version.
4. AC-P20-S07-04: Given requests that create sessions or send prompts, then they are labelled "may incur cost" (they use the user's configured model provider).
5. AC-P20-S07-05: Given a local OpenCode server started in CI from the pinned release, then the Health request and the generated collection pass; credentials are the test password only.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P20-S07-01 | e2e | Verifies AC-P20-S07-01. [e2e] Given the setup guide, then it explains starting `opencode serve --port 4096` with `OPENCODE_SERVER_PASSWORD` and storing the password in the vault. |
| TC-P20-S07-02 | integration | Verifies AC-P20-S07-02. Given `Health` (`GET /global/health`) and `Fetch OpenAPI (/doc)`, then they work against a running server and no cloud account is needed. |
| TC-P20-S07-03 | e2e | Verifies AC-P20-S07-03. [e2e] Given "Generate requests from my server", then the collection imports the OpenAPI document from `/doc` of the user's own server (import from URL, P07-S02) into a folder, so the requests always match the installed OpenCode version. |
| TC-P20-S07-04 | integration | Verifies AC-P20-S07-04. Given requests that create sessions or send prompts, then they are labelled "may incur cost" (they use the user's configured model provider). |
| TC-P20-S07-05 | integration | Verifies AC-P20-S07-05. Given a local OpenCode server started in CI from the pinned release, then the Health request and the generated collection pass; credentials are the test password only. |
| TC-P20-S07-06 | integration | CI starts `opencode serve` on a free port with a generated password and runs `apiclient library verify opencode` against it. |

**Code structure:**

- Shipped catalogue entry `opencode` with a verified minimal request set plus the generator action; basic authentication through the auth registry (P04-S02).

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P20-S07-T01 | Minimal verified requests (health, doc). |  |
| P20-S07-T02 | Generate-from-server action using the importer. |  |
| P20-S07-T03 | Setup guide for serve and password. |  |
| P20-S07-T04 | CI job starting a pinned OpenCode release. |  |
| P20-S07-T05 | Labels for prompt-sending requests. |  |

**Dependencies:** P20-S01

**Risks and spikes:** The OpenCode release pinned in CI follows the latest stable tag at implementation time (version policy V1).

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P20-S08 — Google Drive collection

**Jira type:** Story (parent: Epic P20)

**Business requirement:** Vendor facts verified 2026-11-28 from the Google Discovery document `drive/v3` (revision 20261117): root `https://www.googleapis.com/`, service path `drive/v3/`; resources include files, permissions, about, changes, comments, replies, revisions, drives, approvals and accessproposals; file methods include copy, create, delete, download, emptyTrash, export, generateIds, get, list, update, watch; OAuth 2.0 scopes include `drive`, `drive.file`, `drive.readonly`, `drive.metadata`, `drive.metadata.readonly`, `drive.appdata`.

**BR features:** F-DEMO-01 Library of ready-made collections

**Functional requirements covered:**

- FR-DEMO-01-3: The Library ships collections for: OpenAI (the public API and the Codex models through the Responses API, plus the Agents API marked beta; ChatGPT has no separate public API, so its entry explains that); Anthropic Claude
- FR-DEMO-01-4: Credentials are always the user's own: stored in the vault or typed, never bundled; for OAuth providers the user registers their own application and no client secret is shipped; default scopes are the least privileged th

**User stories (from the BR):**

- US-DEMO-01-1: As a new user, I want ready collections for the APIs I use (AI providers, Google Drive, OneDrive, Slack), so that I can send a real request within minutes.
- US-DEMO-01-2: As a developer, I want to check that my key or sign-in works with one action, so that I know the setup is right before I build anything.
- US-DEMO-01-3: As a cautious user, I want requests that change data or cost money to be labelled and skipped in runs by default, so that a run never surprises me.
- US-DEMO-01-4: As a team lead, I want the collections to follow the vendors' published specifications, so that I can trust them.

**Use cases (from the BR):** UC-DEMO-01

**Acceptance criteria:**

1. AC-P20-S08-01: Given the collection, then it contains folders About, Files, Permissions, Changes, Comments, Revisions and Drives, each request validated against the Discovery document (methods, parameters, scopes).
2. AC-P20-S08-02: [e2e] Given OAuth 2.0 authorization code with PKCE, the least-privilege default scope `drive.readonly`, and the setup guide for creating the user's own Google Cloud OAuth client (no client secret is shipped), then Get New Access Token opens the browser and the token manager stores the token (P04-S06).
3. AC-P20-S08-03: Given `About: get` (the credential check), `Files: list` with `pageSize` and `fields`, `Files: get`, `Files: export` and `Changes: list`, then they run read-only and their tests check status and shape.
4. AC-P20-S08-04: Given `Files: create`, `copy`, `update`, `delete` and `emptyTrash`, then they are labelled "writes data", need a broader scope documented per request, and are excluded from runs by default.
5. AC-P20-S08-05: Given the owner's Google account, then `apiclient library verify google-drive` passes for every read-only request.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P20-S08-01 | integration | Verifies AC-P20-S08-01. Given the collection, then it contains folders About, Files, Permissions, Changes, Comments, Revisions and Drives, each request validated against the Discovery document (methods, parameters, scopes). |
| TC-P20-S08-02 | e2e | Verifies AC-P20-S08-02. [e2e] Given OAuth 2.0 authorization code with PKCE, the least-privilege default scope `drive.readonly`, and the setup guide for creating the user's own Google Cloud OAuth client (no client secret is shipped), then Get New Access Token opens the browser and the token manager stores the token (P04-S06). |
| TC-P20-S08-03 | integration | Verifies AC-P20-S08-03. Given `About: get` (the credential check), `Files: list` with `pageSize` and `fields`, `Files: get`, `Files: export` and `Changes: list`, then they run read-only and their tests check status and shape. |
| TC-P20-S08-04 | integration | Verifies AC-P20-S08-04. Given `Files: create`, `copy`, `update`, `delete` and `emptyTrash`, then they are labelled "writes data", need a broader scope documented per request, and are excluded from runs by default. |
| TC-P20-S08-05 | integration | Verifies AC-P20-S08-05. Given the owner's Google account, then `apiclient library verify google-drive` passes for every read-only request. |
| TC-P20-S08-06 | integration | Contract validation against the Discovery document. |
| TC-P20-S08-07 | unit | Scope per request is a subset of the document's scope list. |

**Code structure:**

- Shipped catalogue entry `google-drive` with OAuth 2.0 configuration (authorization URL, token URL, scopes) in the collection auth.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P20-S08-T01 | Requests from the Discovery document per resource. |  |
| P20-S08-T02 | OAuth 2.0 configuration and setup guide for a Google Cloud OAuth client. |  |
| P20-S08-T03 | Scripts for pagination (`nextPageToken`) and tests. |  |
| P20-S08-T04 | Labels for write requests. |  |
| P20-S08-T05 | Contract validation, live verification by the owner. |  |

**Dependencies:** P20-S01, P20-S02, P04-S06

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P20-S09 — Microsoft OneDrive collection (Microsoft Graph)

**Jira type:** Story (parent: Epic P20)

**Business requirement:** Vendor facts verified 2026-11-28: OneDrive is accessed through Microsoft Graph, `https://graph.microsoft.com/v1.0`; the published v1.0 OpenAPI file (about 45 MB) contains `/me/drive` and `/me/drives` for this area, so the other OneDrive requests (drive items, children, content, search, sharing links, upload sessions) are validated against the Microsoft Learn documentation snapshots (P20-S02). Authentication is OAuth 2.0 through the Microsoft identity platform.

**BR features:** F-DEMO-01 Library of ready-made collections

**Functional requirements covered:**

- FR-DEMO-01-3: The Library ships collections for: OpenAI (the public API and the Codex models through the Responses API, plus the Agents API marked beta; ChatGPT has no separate public API, so its entry explains that); Anthropic Claude

**User stories (from the BR):**

- US-DEMO-01-1: As a new user, I want ready collections for the APIs I use (AI providers, Google Drive, OneDrive, Slack), so that I can send a real request within minutes.
- US-DEMO-01-2: As a developer, I want to check that my key or sign-in works with one action, so that I know the setup is right before I build anything.
- US-DEMO-01-3: As a cautious user, I want requests that change data or cost money to be labelled and skipped in runs by default, so that a run never surprises me.
- US-DEMO-01-4: As a team lead, I want the collections to follow the vendors' published specifications, so that I can trust them.

**Use cases (from the BR):** UC-DEMO-01

**Acceptance criteria:**

1. AC-P20-S09-01: Given the collection, then it contains folders Drive, Items, Children, Content, Search, Sharing and Upload sessions, each request validated by P20-S02 (specification where present, documentation snapshot otherwise, source named).
2. AC-P20-S09-02: [e2e] Given OAuth 2.0 authorization code with PKCE and the least-privilege default scope `Files.Read`, and the setup guide for registering the user's own application in Microsoft Entra (no client secret shipped), then a token is obtained and stored.
3. AC-P20-S09-03: Given `GET /me/drive` (the credential check), `GET /me/drive/root/children`, `GET /me/drive/items/{id}`, `GET .../content` and search, then they run read-only with tests on status and shape; large downloads follow redirects.
4. AC-P20-S09-04: Given upload, delete, move and share-link requests, then they are labelled "writes data" and excluded from runs by default.
5. AC-P20-S09-05: Given the owner's Microsoft account, then `apiclient library verify onedrive` passes for every read-only request.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P20-S09-01 | integration | Verifies AC-P20-S09-01. Given the collection, then it contains folders Drive, Items, Children, Content, Search, Sharing and Upload sessions, each request validated by P20-S02 (specification where present, documentation snapshot otherwise, source named). |
| TC-P20-S09-02 | e2e | Verifies AC-P20-S09-02. [e2e] Given OAuth 2.0 authorization code with PKCE and the least-privilege default scope `Files.Read`, and the setup guide for registering the user's own application in Microsoft Entra (no client secret shipped), then a token is obtained and stored. |
| TC-P20-S09-03 | integration | Verifies AC-P20-S09-03. Given `GET /me/drive` (the credential check), `GET /me/drive/root/children`, `GET /me/drive/items/{id}`, `GET .../content` and search, then they run read-only with tests on status and shape; large downloads follow redirects. |
| TC-P20-S09-04 | integration | Verifies AC-P20-S09-04. Given upload, delete, move and share-link requests, then they are labelled "writes data" and excluded from runs by default. |
| TC-P20-S09-05 | integration | Verifies AC-P20-S09-05. Given the owner's Microsoft account, then `apiclient library verify onedrive` passes for every read-only request. |
| TC-P20-S09-06 | integration | Contract validation (P20-S02). |

**Code structure:**

- Shipped catalogue entry `onedrive` with OAuth 2.0 configuration for the Microsoft identity platform.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P20-S09-T01 | Requests from the Learn documentation per area. |  |
| P20-S09-T02 | OAuth 2.0 configuration and Entra app registration guide. |  |
| P20-S09-T03 | Paging with `@odata.nextLink` in scripts and tests. |  |
| P20-S09-T04 | Labels for write requests. |  |
| P20-S09-T05 | Contract validation, live verification by the owner. |  |

**Dependencies:** P20-S01, P20-S02, P04-S06

**Risks and spikes:** Microsoft documents more than one account type (personal, work or school); the guide states which scopes and tenants each needs.

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P20-S10 — Slack collection

**Jira type:** Story (parent: Epic P20)

**Business requirement:** Vendor facts verified 2026-11-28 from `slackapi/slack-api-specs` (Swagger 2.0, host `slack.com`, base path `/api`, 174 methods): `auth.test`, `chat.postMessage`, `chat.update`, `conversations.list`, `conversations.history`, `conversations.replies`, `conversations.join`, `users.list`, `reactions.add`, `search.messages`, `files.upload`; the Slack documentation lists the external upload methods `files.getUploadURLExternal` and `files.completeUploadExternal`, which are not in that Swagger file.

**BR features:** F-DEMO-01 Library of ready-made collections

**Functional requirements covered:**

- FR-DEMO-01-3: The Library ships collections for: OpenAI (the public API and the Codex models through the Responses API, plus the Agents API marked beta; ChatGPT has no separate public API, so its entry explains that); Anthropic Claude

**User stories (from the BR):**

- US-DEMO-01-1: As a new user, I want ready collections for the APIs I use (AI providers, Google Drive, OneDrive, Slack), so that I can send a real request within minutes.
- US-DEMO-01-2: As a developer, I want to check that my key or sign-in works with one action, so that I know the setup is right before I build anything.
- US-DEMO-01-3: As a cautious user, I want requests that change data or cost money to be labelled and skipped in runs by default, so that a run never surprises me.
- US-DEMO-01-4: As a team lead, I want the collections to follow the vendors' published specifications, so that I can trust them.

**Use cases (from the BR):** UC-DEMO-01

**Acceptance criteria:**

1. AC-P20-S10-01: Given the collection, then it contains folders Auth, Conversations, Chat, Users, Reactions, Search and Files, each request validated by P20-S02 (specification, with the documentation snapshot for the external upload methods).
2. AC-P20-S10-02: [e2e] Given a bot token (`xoxb-…`) stored in the vault and sent as bearer, and the setup guide for creating a Slack app with the listed scopes, then `auth.test` is the credential check; OAuth installation is documented as an alternative.
3. AC-P20-S10-03: Given `conversations.list`, `conversations.history`, `conversations.replies`, `users.list` and `search.messages`, then they run read-only with tests that treat Slack's `ok: false` JSON body (HTTP 200) as a failure and show the `error` field.
4. AC-P20-S10-04: Given `chat.postMessage`, `chat.update`, `reactions.add`, `conversations.join` and the external file upload flow, then they are labelled "writes data" (they post in the user's workspace) and excluded from runs by default; a variable `{{slackTestChannel}}` is required before they can be sent.
5. AC-P20-S10-05: Given pagination by `cursor` and rate limit responses (HTTP 429 with `Retry-After`), then scripts follow the cursor and tests report the retry hint.
6. AC-P20-S10-06: Given the owner's workspace, then `apiclient library verify slack` passes for every read-only request.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P20-S10-01 | integration | Verifies AC-P20-S10-01. Given the collection, then it contains folders Auth, Conversations, Chat, Users, Reactions, Search and Files, each request validated by P20-S02 (specification, with the documentation snapshot for the external upload methods). |
| TC-P20-S10-02 | e2e | Verifies AC-P20-S10-02. [e2e] Given a bot token (`xoxb-…`) stored in the vault and sent as bearer, and the setup guide for creating a Slack app with the listed scopes, then `auth.test` is the credential check; OAuth installation is documented as an alternative. |
| TC-P20-S10-03 | integration | Verifies AC-P20-S10-03. Given `conversations.list`, `conversations.history`, `conversations.replies`, `users.list` and `search.messages`, then they run read-only with tests that treat Slack's `ok: false` JSON body (HTTP 200) as a failure and show the `error` field. |
| TC-P20-S10-04 | integration | Verifies AC-P20-S10-04. Given `chat.postMessage`, `chat.update`, `reactions.add`, `conversations.join` and the external file upload flow, then they are labelled "writes data" (they post in the user's workspace) and excluded from runs by default; a variable `{{slackTestChannel}}` is required before they can be sent. |
| TC-P20-S10-05 | integration | Verifies AC-P20-S10-05. Given pagination by `cursor` and rate limit responses (HTTP 429 with `Retry-After`), then scripts follow the cursor and tests report the retry hint. |
| TC-P20-S10-06 | integration | Verifies AC-P20-S10-06. Given the owner's workspace, then `apiclient library verify slack` passes for every read-only request. |
| TC-P20-S10-07 | integration | Contract validation (P20-S02). |
| TC-P20-S10-08 | unit | Test helper that maps Slack's `ok` field to a test result is covered for ok true, ok false and rate limit. |

**Code structure:**

- Shipped catalogue entry `slack`.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P20-S10-T01 | Requests from the specification per area. |  |
| P20-S10-T02 | External upload flow from the documentation. |  |
| P20-S10-T03 | Slack-aware test helper (package in the Library). |  |
| P20-S10-T04 | Setup guide for the Slack app and scopes. |  |
| P20-S10-T05 | Labels for write requests. |  |
| P20-S10-T06 | Contract validation, live verification by the owner. |  |

**Dependencies:** P20-S01, P20-S02

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P20-S11 — XCrawler (JavMeta) collection: API v1 and MCP over HTTP

**Jira type:** Story (parent: Epic P20)

**Business requirement:** Project facts read on 2026-11-28 from `jooservices/javmeta` (Laravel 13, PHP 8.5; XCrawler is the JavMeta application, CrawlerX is its crawling library and has no HTTP API). API v1: public `GET /api/health`, `GET /api/health/live`, `GET /api/openapi.json`; key-protected routes with the `X-API-Key` header (keys `jvm_…`): `GET /api/v1/auth/verify`, `GET /api/v1/movies`, `GET /api/v1/movies/{code}`, `GET /api/v1/movies/{code}/media` (kind magnet, hls, sample or gallery), `POST /api/v1/movies:bulk`, `GET /api/v1/performers`, `GET /api/v1/performers/{id}`, `GET /api/v1/performers/{id}/photos`, `GET /api/v1/meta/genres`, status and media routes; administration under `/api/v1/admin/*` with the `X-Owner-Token` header; MCP over HTTP at `POST /api/v1/mcp` (JSON-RPC 2.0 with initialize, tools/list, tools/call; `GET` opens an SSE stream) with 12 tools: lookup_movies, get_movie, search, lookup_performers, get_counts, crawl_status, system_status, get_performer, get_catalog, suggest, get_related_movies, get_release_calendar. Errors are `application/problem+json` (401 unauthorized, 400 invalid_filter, 404 movie_not_found and performer_not_found, 429 rate_limited with Retry-After). The repository publishes `resources/openapi/javmeta.json` (OpenAPI 3.0.3, 36 paths, 39 operations, security scheme ApiKey) and documents the contract in `docs/03-operations/api-contract.md` and `mcp.md`.

**BR features:** F-DEMO-01 Library of ready-made collections

**Functional requirements covered:**

- FR-DEMO-01-3: The Library ships collections for: OpenAI (the public API and the Codex models through the Responses API, plus the Agents API marked beta; ChatGPT has no separate public API, so its entry explains that); Anthropic Claude
- FR-DEMO-01-12: Collections for the owner's own platform default to a local instance; a production or staging address is entered by the user as a variable and is never a default; requests that change data or call an administration route

**User stories (from the BR):**

- US-DEMO-01-1: As a new user, I want ready collections for the APIs I use (AI providers, Google Drive, OneDrive, Slack), so that I can send a real request within minutes.
- US-DEMO-01-2: As a developer, I want to check that my key or sign-in works with one action, so that I know the setup is right before I build anything.
- US-DEMO-01-3: As a cautious user, I want requests that change data or cost money to be labelled and skipped in runs by default, so that a run never surprises me.
- US-DEMO-01-4: As a team lead, I want the collections to follow the vendors' published specifications, so that I can trust them.

**Use cases (from the BR):** UC-DEMO-01

**Acceptance criteria:**

1. AC-P20-S11-01: Given the collection, then it contains folders Health, Auth, Movies, Performers, Media, Meta, Status, Administration and MCP, every request validated against `javmeta.json` (P20-S02) and every MCP request against the tool list documented in `mcp.md`.
2. AC-P20-S11-02: [e2e] Given the environment template, then `baseUrl` defaults to `http://localhost:8080` (the repository's local stack), `apiKey` is a vault reference and `ownerToken` a separate vault reference, and no staging or production address is shipped as a default.
3. AC-P20-S11-03: Given `Health`, `Health live` and `OpenAPI document`, then they run without credentials and tests check status and the documented `ok`, `degraded` or `down` values.
4. AC-P20-S11-04: Given the key-protected movie and performer requests, then tests check the `data` envelope, `meta.pagination`, the field catalogue of `api-contract.md` and the error cases 401, 400 invalid_filter, 404 and 429 (the rate-limit request is a single labelled request that reads the Retry-After header and never loops).
5. AC-P20-S11-05: Given the MCP folder, then `initialize`, `tools/list` and one `tools/call` per tool run with JSON-RPC ids, tests check the JSON-RPC result shape, and the tool list returned by the server equals the 12 documented tools.
6. AC-P20-S11-06: Given requests under Administration and any request that creates, revokes or changes data, then they are labelled "writes data" or "administration" and excluded from runs by default.
7. AC-P20-S11-07: Given the owner's own key and a production or staging address he enters, then `apiclient library verify xcrawler` runs the read-only requests only.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P20-S11-01 | integration | Verifies AC-P20-S11-01. Given the collection, then it contains folders Health, Auth, Movies, Performers, Media, Meta, Status, Administration and MCP, every request validated against `javmeta.json` (P20-S02) and every MCP request against the tool list documented in `mcp.md`. |
| TC-P20-S11-02 | e2e | Verifies AC-P20-S11-02. [e2e] Given the environment template, then `baseUrl` defaults to `http://localhost:8080` (the repository's local stack), `apiKey` is a vault reference and `ownerToken` a separate vault reference, and no staging or production address is shipped as a default. |
| TC-P20-S11-03 | integration | Verifies AC-P20-S11-03. Given `Health`, `Health live` and `OpenAPI document`, then they run without credentials and tests check status and the documented `ok`, `degraded` or `down` values. |
| TC-P20-S11-04 | integration | Verifies AC-P20-S11-04. Given the key-protected movie and performer requests, then tests check the `data` envelope, `meta.pagination`, the field catalogue of `api-contract.md` and the error cases 401, 400 invalid_filter, 404 and 429 (the rate-limit request is a single labelled request that reads the Retry-After header and never loops). |
| TC-P20-S11-05 | integration | Verifies AC-P20-S11-05. Given the MCP folder, then `initialize`, `tools/list` and one `tools/call` per tool run with JSON-RPC ids, tests check the JSON-RPC result shape, and the tool list returned by the server equals the 12 documented tools. |
| TC-P20-S11-06 | integration | Verifies AC-P20-S11-06. Given requests under Administration and any request that creates, revokes or changes data, then they are labelled "writes data" or "administration" and excluded from runs by default. |
| TC-P20-S11-07 | integration | Verifies AC-P20-S11-07. Given the owner's own key and a production or staging address he enters, then `apiclient library verify xcrawler` runs the read-only requests only. |
| TC-P20-S11-08 | integration | Contract validation against `javmeta.json` at the pinned repository tag. |
| TC-P20-S11-09 | unit | Environment template contains no production address and no secret. |

**Code structure:**

- Shipped catalogue entry `xcrawler` (v1 folders and MCP) with environment template, setup guide (start the local stack, create an API key with the owner token) and documentation links to the repository docs.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P20-S11-T01 | Read the pinned repository tag and record the contract sources. |  |
| P20-S11-T02 | Health, Auth, Movies, Performers, Media, Meta, Status folders from `javmeta.json`. |  |
| P20-S11-T03 | MCP folder | initialize, tools/list and one call per tool. |
| P20-S11-T04 | Administration folder (labelled). |  |
| P20-S11-T05 | Scripts for pagination and cursor handling; tests per error case. |  |
| P20-S11-T06 | Setup guide for the local stack and key creation. |  |
| P20-S11-T07 | Contract validation. |  |

**Dependencies:** P20-S01, P20-S02, P20-S03

**Risks and spikes:** The pinned repository tag follows the latest stable release of `jooservices/javmeta` at implementation time (version policy V1).

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P20-S12 — XCrawler (JavMeta) collection: API v2 of the web application

**Jira type:** Story (parent: Epic P20)

**Business requirement:** Project facts read on 2026-11-28 from `docs/api/openapi.yaml` of `jooservices/javmeta` (OpenAPI 3.1, title "XCrawler UI API", base path `/api/v2`, 113 paths and 139 operations: 94 GET, 19 POST, 11 DELETE, 6 PUT, 9 PATCH; tags Sessions, Users, Movies, Performers, Catalogs, Search, Discovery, Statistics, Me, Download requests, Library, System, Operations, Administration). Credentials are the cookie session `xcr_session` with an `X-CSRF-Token` header on every unsafe request (the token comes from `POST /sessions` and `GET /sessions/current`); scopes are public, owner and admin; while the setting `ui_security.login_required` is on (the default) a guest may only call the session and password-reset operations. Errors are RFC 9457 problem documents with a machine `code`; validation errors carry `errors[{field, code}]`. The same document is served by the application at `/api/v2/openapi.json`.

**BR features:** F-DEMO-01 Library of ready-made collections

**Functional requirements covered:**

- FR-DEMO-01-3: The Library ships collections for: OpenAI (the public API and the Codex models through the Responses API, plus the Agents API marked beta; ChatGPT has no separate public API, so its entry explains that); Anthropic Claude
- FR-DEMO-01-12: Collections for the owner's own platform default to a local instance; a production or staging address is entered by the user as a variable and is never a default; requests that change data or call an administration route

**User stories (from the BR):**

- US-DEMO-01-1: As a new user, I want ready collections for the APIs I use (AI providers, Google Drive, OneDrive, Slack), so that I can send a real request within minutes.
- US-DEMO-01-2: As a developer, I want to check that my key or sign-in works with one action, so that I know the setup is right before I build anything.
- US-DEMO-01-3: As a cautious user, I want requests that change data or cost money to be labelled and skipped in runs by default, so that a run never surprises me.
- US-DEMO-01-4: As a team lead, I want the collections to follow the vendors' published specifications, so that I can trust them.

**Use cases (from the BR):** UC-DEMO-01

**Acceptance criteria:**

1. AC-P20-S12-01: Given the collection, then it has one folder per tag, every request generated from `docs/api/openapi.yaml` at the pinned tag and validated against it (P20-S02).
2. AC-P20-S12-02: [e2e] Given the Sessions folder, then `Sign in` stores the cookie in the cookie jar (P04-S08) and its post-response script stores the CSRF token in a variable that a collection-level pre-request script adds as `X-CSRF-Token` to every unsafe request; `Current session` refreshes the token; `Sign out` clears it.
3. AC-P20-S12-03: Given requests by scope, then each is tagged public, owner or admin in its description, a test asserts 401 for a guest and 403 for a signed-in user without the scope on one representative request per scope, and administration and operations requests are labelled "administration".
4. AC-P20-S12-04: Given list requests, then tests check `data`, `meta.pagination` (`page`, `per_page`, `total`, `pages`) and the problem-document shape on errors, and validation failures (422) check `errors[{field, code}]`.
5. AC-P20-S12-05: Given any request that changes data (users, favourites and marks, saved searches, download requests, settings, operations), then it is labelled "writes data" and excluded from runs by default.
6. AC-P20-S12-06: Given the environment template, then `baseUrl` defaults to the local instance and `username` and `password` are a vault reference pair.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P20-S12-01 | integration | Verifies AC-P20-S12-01. Given the collection, then it has one folder per tag, every request generated from `docs/api/openapi.yaml` at the pinned tag and validated against it (P20-S02). |
| TC-P20-S12-02 | e2e | Verifies AC-P20-S12-02. [e2e] Given the Sessions folder, then `Sign in` stores the cookie in the cookie jar (P04-S08) and its post-response script stores the CSRF token in a variable that a collection-level pre-request script adds as `X-CSRF-Token` to every unsafe request; `Current session` refreshes the token; `Sign out` clears it. |
| TC-P20-S12-03 | integration | Verifies AC-P20-S12-03. Given requests by scope, then each is tagged public, owner or admin in its description, a test asserts 401 for a guest and 403 for a signed-in user without the scope on one representative request per scope, and administration and operations requests are labelled "administration". |
| TC-P20-S12-04 | integration | Verifies AC-P20-S12-04. Given list requests, then tests check `data`, `meta.pagination` (`page`, `per_page`, `total`, `pages`) and the problem-document shape on errors, and validation failures (422) check `errors[{field, code}]`. |
| TC-P20-S12-05 | integration | Verifies AC-P20-S12-05. Given any request that changes data (users, favourites and marks, saved searches, download requests, settings, operations), then it is labelled "writes data" and excluded from runs by default. |
| TC-P20-S12-06 | integration | Verifies AC-P20-S12-06. Given the environment template, then `baseUrl` defaults to the local instance and `username` and `password` are a vault reference pair. |
| TC-P20-S12-07 | unit | The CSRF script adds the header only to POST, PUT, PATCH and DELETE and only after sign-in. |
| TC-P20-S12-08 | integration | Contract validation against the pinned OpenAPI file. |

**Code structure:**

- Shipped catalogue entry `xcrawler-ui-api` generated from the OpenAPI file by the importer (P07-S02) and then curated: scripts, tests, labels, documentation links.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P20-S12-T01 | Generate the folders from the pinned OpenAPI 3.1 file. |  |
| P20-S12-T02 | Session, cookie and CSRF scripts. |  |
| P20-S12-T03 | Scope annotations and 401/403 representative tests. |  |
| P20-S12-T04 | Pagination and problem-document tests. |  |
| P20-S12-T05 | Labels for write and administration requests. |  |
| P20-S12-T06 | Contract validation. |  |

**Dependencies:** P20-S11, P04-S08

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Task P20-S13 — End-to-end tests against a real XCrawler and OpenCode instance in CI

**Jira type:** Task (parent: Epic P20)

**Business requirement:** The repository `jooservices/javmeta` already has an end-to-end harness (journeys J1 to J10: health, API key lifecycle, movie lookup and search, performers, MCP, a fixture-crawled movie found by REST and MCP, key revocation, a source outage) that runs against its real HTTP kernel with checked-in HTML fixtures and makes no request to public sites; it ships a Docker Compose stack with profiles app, data (PostgreSQL, MongoDB, Elasticsearch), openobserve, flare, control, embed and mcp. Its environments document names a staging instance and a UAT instance with a sample dataset that may be reset at any time; the UAT instance is recorded as not yet provisioned.

**BR features:** F-DEMO-01 Library of ready-made collections

**Functional requirements covered:**

- FR-DEMO-01-11: Every collection has end-to-end tests at the strongest level its API allows, and the Library states which level each collection reached: (a) contract level, every request validated against the vendor source (FR-DEMO-01-5
- FR-DEMO-01-12: Collections for the owner's own platform default to a local instance; a production or staging address is entered by the user as a variable and is never a default; requests that change data or call an administration route

**User stories (from the BR):**

- US-DEMO-01-1: As a new user, I want ready collections for the APIs I use (AI providers, Google Drive, OneDrive, Slack), so that I can send a real request within minutes.
- US-DEMO-01-2: As a developer, I want to check that my key or sign-in works with one action, so that I know the setup is right before I build anything.
- US-DEMO-01-3: As a cautious user, I want requests that change data or cost money to be labelled and skipped in runs by default, so that a run never surprises me.
- US-DEMO-01-4: As a team lead, I want the collections to follow the vendors' published specifications, so that I can trust them.

**Use cases (from the BR):** UC-DEMO-01

**Acceptance criteria:**

1. AC-P20-S13-01: [e2e] Given a CI job, then it starts the JavMeta stack from the pinned repository tag with the profiles needed for the API (api, PostgreSQL, MongoDB, Elasticsearch), migrates, loads the deterministic fixture catalogue with the repository's own seeding and fixture-crawl commands, and waits for `GET /api/health` to report ok.
2. AC-P20-S13-02: [e2e] Given the running stack, then the job creates an API key with the owner token (through the collection's own administration request, run once with the exclusion switched off), runs the whole `xcrawler` collection with `apiclient collection run` and the JUnit reporter, and all read-only requests pass.
3. AC-P20-S13-03: [e2e] Given the scenarios of the repository's journeys, then the plan reproduces them as collection runs: key lifecycle (create, authenticate, list, revoke, then 401 on the revoked key), movie lookup and bulk lookup with a miss, search with filters and cursor pagination, performer detail with URL-only photo references, MCP initialize/tools/list/tools/call for every tool, a fixture-crawled movie found by REST and by MCP, and the source-outage health transition.
4. AC-P20-S13-04: [e2e] Given the v2 collection, then the job creates an owner user through the application's documented bootstrap, signs in through `Sign in`, runs the read-only owner requests with the cookie and CSRF flow, and asserts 401 for a guest and 403 for a user without the admin scope.
5. AC-P20-S13-05: [e2e] Given a pinned OpenCode release started with `opencode serve` on a free port and a generated password, then the `opencode` collection runs against it (P20-S07).
6. AC-P20-S13-06: Given the CI job, then it targets only containers it started itself; the job refuses any `baseUrl` that is not `localhost` or a container address, and never runs against the staging, UAT or production addresses.
7. AC-P20-S13-07: [e2e] Given a failure, then the job uploads the JUnit report, the run results and the container logs with secrets masked.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P20-S13-01 | e2e | Verifies AC-P20-S13-01. [e2e] Given a CI job, then it starts the JavMeta stack from the pinned repository tag with the profiles needed for the API (api, PostgreSQL, MongoDB, Elasticsearch), migrates, loads the deterministic fixture catalogue with the repository's own seeding and fixture-crawl commands, and waits for `GET /api/health` to report ok. |
| TC-P20-S13-02 | e2e | Verifies AC-P20-S13-02. [e2e] Given the running stack, then the job creates an API key with the owner token (through the collection's own administration request, run once with the exclusion switched off), runs the whole `xcrawler` collection with `apiclient collection run` and the JUnit reporter, and all read-only requests pass. |
| TC-P20-S13-03 | e2e | Verifies AC-P20-S13-03. [e2e] Given the scenarios of the repository's journeys, then the plan reproduces them as collection runs: key lifecycle (create, authenticate, list, revoke, then 401 on the revoked key), movie lookup and bulk lookup with a miss, search with filters and cursor pagination, performer detail with URL-only photo references, MCP initialize/tools/list/tools/call for every tool, a fixture-crawled movie found by REST and by MCP, and the source-outage health transition. |
| TC-P20-S13-04 | e2e | Verifies AC-P20-S13-04. [e2e] Given the v2 collection, then the job creates an owner user through the application's documented bootstrap, signs in through `Sign in`, runs the read-only owner requests with the cookie and CSRF flow, and asserts 401 for a guest and 403 for a user without the admin scope. |
| TC-P20-S13-05 | e2e | Verifies AC-P20-S13-05. [e2e] Given a pinned OpenCode release started with `opencode serve` on a free port and a generated password, then the `opencode` collection runs against it (P20-S07). |
| TC-P20-S13-06 | security | Verifies AC-P20-S13-06. Given the CI job, then it targets only containers it started itself; the job refuses any `baseUrl` that is not `localhost` or a container address, and never runs against the staging, UAT or production addresses. |
| TC-P20-S13-07 | e2e | Verifies AC-P20-S13-07. [e2e] Given a failure, then the job uploads the JUnit report, the run results and the container logs with secrets masked. |
| TC-P20-S13-08 | unit | The base URL guard rejects non-local addresses and accepts localhost and container names. |
| TC-P20-S13-09 | unit | [e2e] Negative control: a deliberately wrong expectation in a throwaway collection makes the job fail. |

**Code structure:**

- `tools/` scripts and a CI workflow calling make targets (stack start, seed, run, stop); JUnit output consumed by the workflow summary.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P20-S13-T01 | Pin the JavMeta repository tag and record the seeding, fixture-crawl and bootstrap commands from its documentation. |  |
| P20-S13-T02 | Stack start and readiness script with the minimal profiles. |  |
| P20-S13-T03 | Key lifecycle and v1 run. |  |
| P20-S13-T04 | Journey scenarios as collection runs. |  |
| P20-S13-T05 | v2 bootstrap and run. |  |
| P20-S13-T06 | OpenCode job. |  |
| P20-S13-T07 | Base URL guard. |  |
| P20-S13-T08 | Report and log upload with masking. |  |

**Dependencies:** P20-S11, P20-S12, P20-S07, P06-S08

**Risks and spikes:** The full stack (Elasticsearch) is heavy for a CI runner; if it cannot run within the matrix budget, the job runs on a self-hosted runner on the Dev Workspace VM, which the owner approves first.

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Task P20-S14 — Live end-to-end verification workflow with the owner's credentials

**Jira type:** Task (parent: Epic P20)

**BR features:** F-DEMO-01 Library of ready-made collections

**Functional requirements covered:**

- FR-DEMO-01-11: Every collection has end-to-end tests at the strongest level its API allows, and the Library states which level each collection reached: (a) contract level, every request validated against the vendor source (FR-DEMO-01-5

**User stories (from the BR):**

- US-DEMO-01-1: As a new user, I want ready collections for the APIs I use (AI providers, Google Drive, OneDrive, Slack), so that I can send a real request within minutes.
- US-DEMO-01-2: As a developer, I want to check that my key or sign-in works with one action, so that I know the setup is right before I build anything.
- US-DEMO-01-3: As a cautious user, I want requests that change data or cost money to be labelled and skipped in runs by default, so that a run never surprises me.
- US-DEMO-01-4: As a team lead, I want the collections to follow the vendors' published specifications, so that I can trust them.

**Use cases (from the BR):** UC-DEMO-01

**Acceptance criteria:**

1. AC-P20-S14-01: [e2e] Given a workflow that is started manually and on a monthly schedule, then it runs `apiclient library verify` for each hosted provider whose repository secret exists (OpenAI, Anthropic, xAI, Slack bot token; Google Drive and OneDrive through the refresh tokens the owner stores), skips the others with a message, and never fails because a secret is absent.
2. AC-P20-S14-02: Given the live run, then it runs read-only requests only, uses the vendor's own hosts only, masks every secret in logs and reports, and uploads a table of request, status and tests as the run summary.
3. AC-P20-S14-03: [e2e] Given a failure caused by vendor drift, then the report names the request and links the drift issue of P20-S02.
4. AC-P20-S14-04: [e2e] Given the owner starts the workflow with his keys, then every provider reaches live level (c) of FR-DEMO-01-11 and the Library shows the date of the last successful live run.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P20-S14-01 | e2e | Verifies AC-P20-S14-01. [e2e] Given a workflow that is started manually and on a monthly schedule, then it runs `apiclient library verify` for each hosted provider whose repository secret exists (OpenAI, Anthropic, xAI, Slack bot token; Google Drive and OneDrive through the refresh tokens the owner stores), skips the others with a message, and never fails because a secret is absent. |
| TC-P20-S14-02 | security | Verifies AC-P20-S14-02. Given the live run, then it runs read-only requests only, uses the vendor's own hosts only, masks every secret in logs and reports, and uploads a table of request, status and tests as the run summary. |
| TC-P20-S14-03 | e2e | Verifies AC-P20-S14-03. [e2e] Given a failure caused by vendor drift, then the report names the request and links the drift issue of P20-S02. |
| TC-P20-S14-04 | e2e | Verifies AC-P20-S14-04. [e2e] Given the owner starts the workflow with his keys, then every provider reaches live level (c) of FR-DEMO-01-11 and the Library shows the date of the last successful live run. |
| TC-P20-S14-05 | unit | Workflow definition lint; secret names documented in the setup guide. |

**Code structure:**

- One workflow definition calling the `library verify` make target; documentation of the secret names.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P20-S14-T01 | Workflow with manual and monthly triggers. |  |
| P20-S14-T02 | Per-provider secret handling and skip logic. |  |
| P20-S14-T03 | Summary and masking. |  |
| P20-S14-T04 | Library "last live verified" field from the run result. |  |

**Dependencies:** P20-S03, P20-S04, P20-S05, P20-S06, P20-S08, P20-S09, P20-S10, P20-S13

**Risks and spikes:** The owner must add the secrets; until then those providers stay at contract level.

**Out of scope:** Any request that writes data or costs money.

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P20-S15 — Getting started collection

**Jira type:** Story (parent: Epic P20)

**BR features:** F-UX-01 End-user refinements

**Functional requirements covered:**

- FR-UX-01-1: A "Getting started" collection of four steps (send a first request, send JSON, use a variable, write a test) runs against the bundled local echo server; a guest session opens on it; it can be deleted and restored from th

**User stories (from the BR):**

- US-UX-01-1: As a new user, I want a ready first collection, so that I know what to do on the first minute.
- US-UX-01-2: As a developer, I want undefined variables flagged under the URL, so that I do not send a broken request.
- US-UX-01-3: As a user, I want to see which authorization a request really uses, so that I do not guess.
- US-UX-01-4: As a user, I want to undo a delete at once, so that a slip costs nothing.
- US-UX-01-5: As a tester, I want to see how far a run has gone and how long it will take.

**Use cases (from the BR):** UC-UX-01

**Acceptance criteria:**

1. AC-P20-S15-01: [e2e] Given a new guest session, then the app opens on the Getting started collection with four steps (send a first request, send JSON, use a variable, write a test) against the bundled local echo server.
2. AC-P20-S15-02: [e2e] Given Send on step 1, then a response from the local echo server appears without internet access.
3. AC-P20-S15-03: [e2e] Given the collection is deleted, then it can be installed again from the Library.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P20-S15-01 | e2e | Verifies AC-P20-S15-01. [e2e] Given a new guest session, then the app opens on the Getting started collection with four steps (send a first request, send JSON, use a variable, write a test) against the bundled local echo server. |
| TC-P20-S15-02 | e2e | Verifies AC-P20-S15-02. [e2e] Given Send on step 1, then a response from the local echo server appears without internet access. |
| TC-P20-S15-03 | e2e | Verifies AC-P20-S15-03. [e2e] Given the collection is deleted, then it can be installed again from the Library. |
| TC-P20-S15-04 | unit | [e2e] The four steps run in the Collection Runner and pass. |

**Code structure:**

- Shipped catalogue entry `getting-started`; the guest start flow opens it.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P20-S15-T01 | Four steps with tests and documentation. |  |
| P20-S15-T02 | Guest start wiring. |  |
| P20-S15-T03 | Library entry. |  |
| P20-S15-T04 | Tests. |  |

**Dependencies:** P18-S02, P20-S01

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.

