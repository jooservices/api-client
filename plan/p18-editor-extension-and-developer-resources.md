# P18 — Editor extension and developer resources

| Item | Value |
|---|---|
| Jira type | Epic |
| Goal | Developers use API Client inside VS Code against the same data, and tool builders have published references. |
| Visible and usable at the end | VS Code extension with sign-in to a local profile or a synced folder, requests, collections, environments, scripts, runner, documentation; published reference documentation. |
| Real test that closes the phase | The owner sends a request and runs a collection from VS Code, edits a post-response script as a .js file, and reads the published collection format reference. |
| Depends on | P17 |
| Stories and tasks | 2 |

Read the plan rules in `README.md` first. The Definition of Done of `README.md` Section 4 applies to every item below in addition to its own criteria.

## Contents

- Story P18-S01 — VS Code extension
- Story P18-S02 — Developer resources

---

## Story P18-S01 — VS Code extension

**Jira type:** Story (parent: Epic P18)

**BR features:** F-INT-02 Code editor extension

**Functional requirements covered:**

- FR-INT-02-1: Extension for VS Code (and compatible editors) that signs in to a local profile or opens a folder-synced workspace.
- FR-INT-02-2: Send HTTP and multi-protocol requests; create and manage collections and environments; import data and environment variables (including from `.env` files).
- FR-INT-02-3: Scripts and tests, edit scripts as JavaScript files, package library, Collection Runner.
- FR-INT-02-4: Documentation writing and viewing; certificates; share via export.
- FR-INT-02-5: Shortcuts: open the extension, create a collection, create an environment, open a new request tab, open the Console (chord shortcuts as in Postman's extension).

**User stories (from the BR):**

- US-INT-02-1: As a developer, I want to send a request from my collection inside VS Code. US-INT-02-2: As a developer, I want to edit a request's script as a JavaScript file in my editor.

**Use cases (from the BR):** UC-INT-02

**Acceptance criteria:**

1. AC-P18-S01-01: [e2e] Given the extension installed, then it signs in to a local profile or opens a folder-synced workspace.
2. AC-P18-S01-02: [e2e] Given the extension, then HTTP and multi-protocol requests send; collections and environments are created and managed; Postman data and environment variables (including from .env files) import.
3. AC-P18-S01-03: [e2e] Given scripts and tests, then they run; scripts can be edited as JavaScript files; the package library and the Collection Runner work.
4. AC-P18-S01-04: [e2e] Given documentation, certificates and share-by-export, then they work.
5. AC-P18-S01-05: [e2e] Given the chord shortcuts (open extension, new collection, new environment, new request tab, Console), then they work on macOS and Windows/Linux.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P18-S01-01 | e2e | Verifies AC-P18-S01-01. [e2e] Given the extension installed, then it signs in to a local profile or opens a folder-synced workspace. |
| TC-P18-S01-02 | e2e | Verifies AC-P18-S01-02. [e2e] Given the extension, then HTTP and multi-protocol requests send; collections and environments are created and managed; Postman data and environment variables (including from .env files) import. |
| TC-P18-S01-03 | e2e | Verifies AC-P18-S01-03. [e2e] Given scripts and tests, then they run; scripts can be edited as JavaScript files; the package library and the Collection Runner work. |
| TC-P18-S01-04 | e2e | Verifies AC-P18-S01-04. [e2e] Given documentation, certificates and share-by-export, then they work. |
| TC-P18-S01-05 | e2e | Verifies AC-P18-S01-05. [e2e] Given the chord shortcuts (open extension, new collection, new environment, new request tab, Console), then they work on macOS and Windows/Linux. |
| TC-P18-S01-06 | parity | Corpus results identical in the extension. |

**Code structure:**

- `apps/vscode-extension`: composition root in the extension host reusing module public interfaces; webview UI reusing `ui/` components.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P18-S01-T01 | Extension host composition. |  |
| P18-S01-T02 | Sign-in and workspace selection. |  |
| P18-S01-T03 | Requests, collections, environments. |  |
| P18-S01-T04 | Scripts, packages, runner. |  |
| P18-S01-T05 | Docs, certificates, share. |  |
| P18-S01-T06 | Shortcuts. |  |
| P18-S01-T07 | Marketplace packaging. |  |
| P18-S01-T08 | Tests. |  |

**Dependencies:** P06-S02, P07-S05

**Out of scope:** MCP server integration (P99).

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P18-S02 — Developer resources

**Jira type:** Story (parent: Epic P18)

**BR features:** F-REF-01 Developer resources

**Functional requirements covered:**

- FR-REF-01-1: Published reference for the collection formats, the environment format, the script sandbox API, the CLI, and the folder-sync manifest; the reference is versioned with the app.
- FR-REF-01-2: The code generators, format conversion library, collection SDK and runtime library used by API Client are available as libraries for tool builders.
- FR-REF-01-3: An echo test service usable from examples and tutorials (local echo server bundled with the app, since a hosted echo API is a cloud service).

**User stories (from the BR):**

- US-REF-01-1: As a tool builder, I want the collection format and runtime documented so that I can generate collections from my code.

**Use cases (from the BR):** UC-REF-01

**Acceptance criteria:**

1. AC-P18-S02-01: [e2e] Given the published references, then the collection formats, environment format, sandbox API, CLI and folder-sync manifest are documented and versioned with the app.
2. AC-P18-S02-02: Given the code generators, format conversion library, collection SDK and runtime library used by API Client, then they are consumable as libraries by tool builders.
3. AC-P18-S02-03: Given the bundled local echo server, then examples and tutorials use it without internet access.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P18-S02-01 | e2e | Verifies AC-P18-S02-01. [e2e] Given the published references, then the collection formats, environment format, sandbox API, CLI and folder-sync manifest are documented and versioned with the app. |
| TC-P18-S02-02 | integration | Verifies AC-P18-S02-02. Given the code generators, format conversion library, collection SDK and runtime library used by API Client, then they are consumable as libraries by tool builders. |
| TC-P18-S02-03 | integration | Verifies AC-P18-S02-03. Given the bundled local echo server, then examples and tutorials use it without internet access. |
| TC-P18-S02-04 | unit | Reference docs generated from the same schemas as the code (no drift check). |

**Code structure:**

- `docs/reference` generated from schemas; echo server in `platform/testing` exposed as `apiclient echo`.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P18-S02-T01 | Reference generation. |  |
| P18-S02-T02 | Library packaging for tool builders. |  |
| P18-S02-T03 | Local echo server. |  |
| P18-S02-T04 | Tests. |  |

**Dependencies:** P07-S04

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.

