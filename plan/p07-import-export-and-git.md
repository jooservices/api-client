# P07 — Import, export and Git

| Item | Value |
|---|---|
| Jira type | Epic |
| Goal | Work moves freely in and out of API Client: import from Postman and every listed tool and format, export in standard formats, and sync a workspace with a folder of files for Git. |
| Visible and usable at the end | Import dialog (files, folder, link, raw text, repository, drag and drop) with format detection and a summary; migration wizard; Export dialogs; Share by file; Local Files sidebar with folder sync, lint problems, terminal and branch indicator; database backup and restore. |
| Real test that closes the phase | The owner imports a Postman data dump and an Insomnia export, exports a collection as v2.1 and imports it into Postman, connects a workspace to a Git repository folder, edits a request in the app and sees a one-line diff in Git, pulls a teammate's change into the app, and backs up and restores the database. |
| Depends on | P06 |
| Stories and tasks | 7 |

Read the plan rules in `README.md` first. The Definition of Done of `README.md` Section 4 applies to every item below in addition to its own criteria.

## Contents

- Story P07-S01 — Import framework and Postman formats
- Story P07-S02 — Importers for other tools and formats
- Story P07-S03 — Export and share by file
- Story P07-S04 — Collection file format and lint
- Story P07-S05 — Folder sync and Git
- Story P07-S06 — CLI lint, migrate, import, export, docs, backup
- Story P07-S07 — Database backup, restore and data settings

---

## Story P07-S01 — Import framework and Postman formats

**Jira type:** Story (parent: Epic P07)

**BR features:** F-IO-01 Import, F-VAR-02 Environments

**Functional requirements covered:**

- FR-IO-01-1: Sources: files (multiple), folders (recursive), URL, raw text (JSON, YAML, cURL), local Git repository, remote repository (GitHub, GitLab, Bitbucket, Azure DevOps) with branch selection.
- FR-IO-01-2: API Client and Postman formats: collection v2.0, v2.1 (JSON), v3 (YAML folder format), environments, globals, data dump (ZIP with collections, environments, globals), Postman v12 workspace folders (`.postman` with `resou
- FR-IO-01-7: Import conflicts: same element ID already exists: keep both, replace, skip.
- FR-IO-01-8: Large imports run in the background with progress; no rate limit (Postman limits the Free plan to five collections per minute over 500 KB; API Client has no such limit, PR-02).
- FR-IO-01-9: Migration wizard ("Migrate to API Client") that guides the user from another client step by step.
- FR-VAR-02-1: Create, rename, duplicate, delete, export, import environments.

**Global rules applied:** GR-08 Import and export work in a guest session. Exporting writes files outside API Client; it does not save anything into a profile.

**Non-functional requirements:** NFR-COMP-01 Postman collections v2.0, v2.1 and v3, environments, globals and data dumps import without loss of supported features; unsupported items are; NFR-REL-04 Import and export round-trip: exporting a Postman v2.1 collection and importing it back yields an equivalent collection (same requests, scri

**User stories (from the BR):**

- US-IO-01-1: As a Postman user, I want to import my collections, environments and globals, or a full data dump, without losing scripts and examples.
- US-IO-01-2: As an Insomnia, Hoppscotch, Thunder Client, SoapUI or ReadyAPI user, I want my data migrated.
- US-IO-01-3: As a designer, I want to import an OpenAPI file and get a specification and a collection.
- US-IO-01-4: As a developer, I want to drag a folder of files into the app and import everything.
- US-VAR-02-1: As a developer, I want to create Local, Staging and Production environments and switch with one click.
- US-VAR-02-2: As a developer, I want production coloured red so that I notice I am using it.
- US-VAR-02-3: As a developer, I want a collection to always use a specific environment.

**Use cases (from the BR):** UC-IO-01, UC-VAR-02

**Acceptance criteria:**

1. AC-P07-S01-01: [e2e] Given Import (button, Ctrl/Cmd+O, drag and drop onto the window), then the dialog accepts files, folders (recursive), a URL, raw text, a local Git repository or a remote repository (GitHub, GitLab, Bitbucket, Azure DevOps) with branch selection.
2. AC-P07-S01-02: Given Postman collection v2.0, v2.1 and v3 (YAML folder), environments, globals, a data dump ZIP and a Postman v12 `.postman` workspace folder, then the format is detected, a preview lists elements and counts, and the import creates them; a v1 collection is refused with conversion instructions.
3. AC-P07-S01-03: Given an element id that already exists, then keep both, replace or skip is offered.
4. AC-P07-S01-04: Given 100 collections imported at once, then the import runs in the background with progress and no rate limit.
5. AC-P07-S01-05: [e2e] Given the migration wizard, then it guides the user step by step from another client.
6. AC-P07-S01-06: [e2e] Given a guest session, then import works and creates elements in the session.
7. AC-P07-S01-07: Given the round-trip corpus, then exporting a v2.1 collection and importing it back yields an equivalent collection (requests, scripts, examples, variables, auth).

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P07-S01-01 | e2e | Verifies AC-P07-S01-01. [e2e] Given Import (button, Ctrl/Cmd+O, drag and drop onto the window), then the dialog accepts files, folders (recursive), a URL, raw text, a local Git repository or a remote repository (GitHub, GitLab, Bitbucket, Azure DevOps) with branch selection. |
| TC-P07-S01-02 | integration | Verifies AC-P07-S01-02. Given Postman collection v2.0, v2.1 and v3 (YAML folder), environments, globals, a data dump ZIP and a Postman v12 `.postman` workspace folder, then the format is detected, a preview lists elements and counts, and the import creates them; a v1 collection is refused with conversion instructions. |
| TC-P07-S01-03 | integration | Verifies AC-P07-S01-03. Given an element id that already exists, then keep both, replace or skip is offered. |
| TC-P07-S01-04 | integration | Verifies AC-P07-S01-04. Given 100 collections imported at once, then the import runs in the background with progress and no rate limit. |
| TC-P07-S01-05 | e2e | Verifies AC-P07-S01-05. [e2e] Given the migration wizard, then it guides the user step by step from another client. |
| TC-P07-S01-06 | e2e | Verifies AC-P07-S01-06. [e2e] Given a guest session, then import works and creates elements in the session. |
| TC-P07-S01-07 | compat | Verifies AC-P07-S01-07. Given the round-trip corpus, then exporting a v2.1 collection and importing it back yields an equivalent collection (requests, scripts, examples, variables, auth). |
| TC-P07-S01-08 | contract | Every importer passes the importer contract: returns the intermediate model plus a list of unsupported items, never throws on unknown fields. |
| TC-P07-S01-09 | unit | Format detection for each supported input. |

**Code structure:**

- `modules/interop/domain`: ImportPlan (intermediate model, unsupported items); `application`: ImportService, ImporterRegistry, ConflictResolver; `adapters`: Postman v2.x (postman-collection, postman-collection-transformer), Postman v3/v12 folder (own adapter per spike S-10), environment/globals/dump readers, repository fetchers.
- Renderer: Import dialog, preview, summary, migration wizard.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P07-S01-T01 | Importer port, registry and contract suite. |  |
| P07-S01-T02 | Postman v2.x, environments, globals, dump. |  |
| P07-S01-T03 | Postman v3 and v12 folders. |  |
| P07-S01-T04 | Sources | files, folder, URL, raw text, Git local and remote. |
| P07-S01-T05 | Conflicts, background progress, summary. |  |
| P07-S01-T06 | Migration wizard. |  |
| P07-S01-T07 | Round-trip corpus. |  |
| P07-S01-T08 | Tests. |  |

**Dependencies:** P02-S06, P03-S02

**Risks and spikes:** S-10 (v3/v12 format).

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P07-S02 — Importers for other tools and formats

**Jira type:** Story (parent: Epic P07)

**BR features:** F-IO-01 Import

**Functional requirements covered:**

- FR-IO-01-3: Specifications: OpenAPI 2.0/3.0/3.1/3.2 (single and multi-file), AsyncAPI 2.0/3.0, protobuf 2/3, GraphQL SDL and introspection JSON, RAML 1.0, Smithy 2.0, WSDL (F-PROT-07).
- FR-IO-01-4: cURL commands (F-REQ-11).
- FR-IO-01-5: Other clients: Insomnia (detect default data directory or select files), Hoppscotch, Thunder Client (detect default directory or select files), SoapUI and ReadyAPI XML projects (with conversion of test steps and scripts,
- FR-IO-01-6: Load-test tools: JMeter test plans into collections ready for performance tests.

**User stories (from the BR):**

- US-IO-01-1: As a Postman user, I want to import my collections, environments and globals, or a full data dump, without losing scripts and examples.
- US-IO-01-2: As an Insomnia, Hoppscotch, Thunder Client, SoapUI or ReadyAPI user, I want my data migrated.
- US-IO-01-3: As a designer, I want to import an OpenAPI file and get a specification and a collection.
- US-IO-01-4: As a developer, I want to drag a folder of files into the app and import everything.

**Use cases (from the BR):** UC-IO-01

**Acceptance criteria:**

1. AC-P07-S02-01: Given OpenAPI 2.0/3.0/3.1/3.2 (single and multi-file), AsyncAPI 2.0/3.0, protobuf 2/3, GraphQL SDL and introspection JSON, RAML 1.0, Smithy 2.0 and WSDL, then each imports into the expected elements (specifications are completed in P14; until then they import as collections where possible).
2. AC-P07-S02-02: Given cURL commands, then they import (converter of P04-S11).
3. AC-P07-S02-03: Given Insomnia (default directory detection or selected files), Hoppscotch, Thunder Client (default directory detection or files), SoapUI and ReadyAPI XML projects (test steps and scripts converted with a conversion summary) and HAR files, then each imports.
4. AC-P07-S02-04: Given a JMeter test plan, then a collection ready for performance tests is created.
5. AC-P07-S02-05: [e2e] Given unsupported items in any source, then they are listed in the summary.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P07-S02-01 | integration | Verifies AC-P07-S02-01. Given OpenAPI 2.0/3.0/3.1/3.2 (single and multi-file), AsyncAPI 2.0/3.0, protobuf 2/3, GraphQL SDL and introspection JSON, RAML 1.0, Smithy 2.0 and WSDL, then each imports into the expected elements (specifications are completed in P14; until then they import as collections where possible). |
| TC-P07-S02-02 | integration | Verifies AC-P07-S02-02. Given cURL commands, then they import (converter of P04-S11). |
| TC-P07-S02-03 | integration | Verifies AC-P07-S02-03. Given Insomnia (default directory detection or selected files), Hoppscotch, Thunder Client (default directory detection or files), SoapUI and ReadyAPI XML projects (test steps and scripts converted with a conversion summary) and HAR files, then each imports. |
| TC-P07-S02-04 | integration | Verifies AC-P07-S02-04. Given a JMeter test plan, then a collection ready for performance tests is created. |
| TC-P07-S02-05 | e2e | Verifies AC-P07-S02-05. [e2e] Given unsupported items in any source, then they are listed in the summary. |
| TC-P07-S02-06 | contract | Each new importer passes the importer contract. |
| TC-P07-S02-07 | compat | Sample exports from each tool are kept as fixtures with expected results. |

**Code structure:**

- Importer adapters: openapi-to-postmanv2, @asyncapi/parser, protobufjs, graphql, strong-soap (WSDL), fast-xml-parser (SoapUI, ReadyAPI, JMeter), own adapters for Insomnia, Hoppscotch, Thunder Client, HAR; RAML and Smithy per spike S-11.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P07-S02-T01 | OpenAPI and AsyncAPI importers. |  |
| P07-S02-T02 | protobuf and GraphQL importers. |  |
| P07-S02-T03 | WSDL importer. |  |
| P07-S02-T04 | Insomnia, Hoppscotch, Thunder Client importers. |  |
| P07-S02-T05 | SoapUI and ReadyAPI importers with script conversion. |  |
| P07-S02-T06 | HAR and JMeter importers. |  |
| P07-S02-T07 | RAML and Smithy per S-11. |  |
| P07-S02-T08 | Fixtures and tests. |  |

**Dependencies:** P07-S01

**Risks and spikes:** S-11.

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P07-S03 — Export and share by file

**Jira type:** Story (parent: Epic P07)

**BR features:** F-ACC-01 Guest session, F-IO-02 Export, F-IO-03 Share by file

**Functional requirements covered:**

- FR-IO-02-1: Export a collection: Postman v2.1 JSON (default), v2.0 JSON, v3 YAML folder; option to include or exclude secret values and current values.
- FR-IO-02-2: Export environments and globals (JSON), with the same secret options.
- FR-IO-02-3: Export a specification (YAML or JSON, single or bundled).
- FR-IO-02-4: Export all data of the profile or session: data dump ZIP (collections, environments, globals, specifications, mocks, flows, datasets definitions, packages; vault excluded unless explicitly included and encrypted).
- FR-IO-02-5: Export from the CLI (F-CLI-06).
- FR-IO-03-1: "Share" menu on elements offers: export to file, copy as JSON to clipboard, copy as cURL (requests), export documentation (F-DOC-03), and, when the workspace is synced to Git, "copy path in repository".
- FR-ACC-01-2: The guest banner (GR-06) is shown at all times.

**Global rules applied:** GR-08 Import and export work in a guest session. Exporting writes files outside API Client; it does not save anything into a profile.; GR-28 Secrets are masked in the UI by default, excluded from exports unless the user explicitly includes them, and masked in the Console and in re

**Non-functional requirements:** NFR-COMP-04 Exported collections import into Postman.

**User stories (from the BR):**

- US-ACC-01-1: As a guest, I want to use every feature, so that I can evaluate the product completely.
- US-ACC-01-2: As a guest, I want to be warned before my work disappears, so that I can keep it.
- US-ACC-01-3: As a guest, I want to export my collections to files, so that I can keep them without a profile.
- US-IO-02-1: As a user, I want to export a collection as Postman v2.1 JSON so that a Postman user can import it.
- US-IO-02-2: As a user, I want a full backup of all my data as one archive.
- US-IO-03-1: As a user, I want to send a colleague a request by copying it as JSON or cURL.

**Use cases (from the BR):** UC-ACC-01, UC-IO-02, UC-IO-03

**Acceptance criteria:**

1. AC-P07-S03-01: [e2e] Given a collection, then Export offers Postman v2.1 JSON (default), v2.0 JSON and v3 YAML folder, with options to include secret values and current values (off by default).
2. AC-P07-S03-02: [e2e] Given environments and globals, then they export as JSON with the same secret options; specifications export as YAML or JSON, single or bundled (P14).
3. AC-P07-S03-03: [e2e] Given Export all, then a data dump ZIP of the profile or session is written (vault excluded unless explicitly included and encrypted with a passphrase).
4. AC-P07-S03-04: [e2e] Given the Share menu, then export to file, copy as JSON, copy as cURL (requests), export documentation (P14) and, for synced workspaces, copy path in repository are offered.
5. AC-P07-S03-05: [e2e] Given a guest closing the app, then the Export choice of the close dialog opens this export with every element selected.
6. AC-P07-S03-06: Given an exported v2.1 collection, then Postman 12 imports it without errors (verified manually per release and by schema validation in CI).

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P07-S03-01 | e2e | Verifies AC-P07-S03-01. [e2e] Given a collection, then Export offers Postman v2.1 JSON (default), v2.0 JSON and v3 YAML folder, with options to include secret values and current values (off by default). |
| TC-P07-S03-02 | e2e | Verifies AC-P07-S03-02. [e2e] Given environments and globals, then they export as JSON with the same secret options; specifications export as YAML or JSON, single or bundled (P14). |
| TC-P07-S03-03 | e2e | Verifies AC-P07-S03-03. [e2e] Given Export all, then a data dump ZIP of the profile or session is written (vault excluded unless explicitly included and encrypted with a passphrase). |
| TC-P07-S03-04 | e2e | Verifies AC-P07-S03-04. [e2e] Given the Share menu, then export to file, copy as JSON, copy as cURL (requests), export documentation (P14) and, for synced workspaces, copy path in repository are offered. |
| TC-P07-S03-05 | e2e | Verifies AC-P07-S03-05. [e2e] Given a guest closing the app, then the Export choice of the close dialog opens this export with every element selected. |
| TC-P07-S03-06 | compat | Verifies AC-P07-S03-06. Given an exported v2.1 collection, then Postman 12 imports it without errors (verified manually per release and by schema validation in CI). |
| TC-P07-S03-07 | contract | Every exporter passes the exporter contract (schema-valid output, secrets excluded by default). |

**Code structure:**

- `modules/interop/application`: ExportService, ExporterRegistry; adapters for Postman v2.0/v2.1/v3, environment/globals, dump ZIP.
- Renderer: export dialogs and Share menu.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P07-S03-T01 | Exporter port, registry and contract. |  |
| P07-S03-T02 | Collection, environment, globals exporters. |  |
| P07-S03-T03 | Data dump export. |  |
| P07-S03-T04 | Share menu. |  |
| P07-S03-T05 | Guest close-dialog export wiring. |  |
| P07-S03-T06 | Tests. |  |

**Dependencies:** P07-S01

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P07-S04 — Collection file format and lint

**Jira type:** Story (parent: Epic P07)

**BR features:** F-COL-06 Collection format on disk

**Functional requirements covered:**

- FR-COL-06-1: Folder representation: one directory per collection and per folder, one YAML file per request, examples in an examples directory, scripts as separate `.js` files, collection and folder definition files, variables file.
- FR-COL-06-2: Naming rules: file names derived from element names, case-insensitive collision handling, no backslashes, paths stay inside the collection root.
- FR-COL-06-3: Ordering of children stored explicitly; unknown fields preserved (extensibility).
- FR-COL-06-4: Validation with error and warning codes equivalent to Postman's FMT001–FMT019 (errors) and FMT201–FMT209 (warnings), shown in the Local Files view and by the CLI `lint` command.
- FR-COL-06-5: Read and write compatibility with Postman's v12 collection format (v3, YAML) and the v2.1 JSON format.

**User stories (from the BR):**

- US-COL-06-1: As a developer, I want each request stored as a readable file so that a Git diff shows exactly what changed.

**Use cases (from the BR):** UC-COL-06

**Acceptance criteria:**

1. AC-P07-S04-01: Given a collection, when written as files, then it becomes one directory per collection and folder, one YAML file per request, examples in an examples directory, scripts as `.js` files, definition and variables files, with explicit child order and unknown fields preserved.
2. AC-P07-S04-02: Given names with case-insensitive collisions, backslashes or paths escaping the root, then file names are derived safely and lint reports them.
3. AC-P07-S04-03: Given invalid files, then lint reports error codes equivalent to FMT001–FMT019 and warnings FMT201–FMT209 with file and message.
4. AC-P07-S04-04: Given a Postman v12 folder and a v2.1 JSON, then read and write round-trip preserves content.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P07-S04-01 | integration | Verifies AC-P07-S04-01. Given a collection, when written as files, then it becomes one directory per collection and folder, one YAML file per request, examples in an examples directory, scripts as `.js` files, definition and variables files, with explicit child order and unknown fields preserved. |
| TC-P07-S04-02 | unit | Verifies AC-P07-S04-02. Given names with case-insensitive collisions, backslashes or paths escaping the root, then file names are derived safely and lint reports them. |
| TC-P07-S04-03 | unit | Verifies AC-P07-S04-03. Given invalid files, then lint reports error codes equivalent to FMT001–FMT019 and warnings FMT201–FMT209 with file and message. |
| TC-P07-S04-04 | compat | Verifies AC-P07-S04-04. Given a Postman v12 folder and a v2.1 JSON, then read and write round-trip preserves content. |
| TC-P07-S04-05 | unit | One test per lint code. |
| TC-P07-S04-06 | unit | Writer/reader round trip property test on generated collections. |

**Code structure:**

- `modules/folder-sync/domain`: CollectionFileModel, NamingRules, LintRules (registry, one entry per code); `adapters`: YAML reader/writer.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P07-S04-T01 | File model and naming rules. |  |
| P07-S04-T02 | Writer and reader. |  |
| P07-S04-T03 | Lint rules with codes. |  |
| P07-S04-T04 | Round-trip tests. |  |

**Dependencies:** P07-S01

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P07-S05 — Folder sync and Git

**Jira type:** Story (parent: Epic P07)

**BR features:** F-IO-04 Folder sync and Git

**Functional requirements covered:**

- FR-IO-04-1: Manifest file (equivalent to Postman's `resources.yaml`) maps local paths to element IDs and lists local resources to sync.
- FR-IO-04-2: Element types synced: collections, environments (without current values or secrets), globals, specifications, mocks, simulations, datasets definitions, flows, workspace documents.
- FR-IO-04-3: Switch between "Database view" and "Local files view" of the workspace; disconnect a folder.
- FR-IO-04-4: Linting with the FMT codes (FR-COL-06-4) and workspace/environment/globals configuration checks; problems listed in Local Files and by the CLI.
- FR-IO-04-5: Built-in terminal in the folder; Git branch indicator; the app does not run Git commands itself except on explicit user action (initialise repository, show status).
- FR-IO-04-6: CI automation guidance: lint on pull request, publish on merge (CLI, F-CLI-13).
- FR-IO-04-7: Interoperability: a folder written by Postman v12 Native Git (`.postman/`) can be opened and converted.

**Global rules applied:** GR-21 Besides the database, the user can sync a workspace with a folder of plain files for Git (F-IO-04). The database remains the source of truth

**User stories (from the BR):**

- US-IO-04-1: As a developer, I want my workspace mirrored into `.apiclient/` in my service repository, so that collection changes go through code review.
- US-IO-04-2: As a developer, I want changes pulled from Git (after `git pull`) to appear in the app.
- US-IO-04-3: As a developer in a monorepo, I want one workspace folder per service.
- US-IO-04-4: As a developer, I want invalid files reported with clear codes.

**Use cases (from the BR):** UC-IO-04

**Acceptance criteria:**

1. AC-P07-S05-01: [e2e] Given Local Files > Open Folder on a repository root (or a service folder of a monorepo), then a workspace folder with a manifest is created and every element is written as files.
2. AC-P07-S05-02: [e2e] Given a folder that already contains a workspace folder, then the user can create a workspace from it or connect an existing workspace.
3. AC-P07-S05-03: Given a save in the app, then the files change atomically (temporary file then rename) after the database commit.
4. AC-P07-S05-04: Given a file changed on disk (for example after git pull), then the app detects it, validates it and offers to reload; a simultaneous change offers keep app, keep disk or compare.
5. AC-P07-S05-05: [e2e] Given the footer, then the Git branch is shown and the built-in terminal opens in the folder; the app runs Git only on explicit user actions (initialise, status).
6. AC-P07-S05-06: [e2e] Given Database view and Local files view, then the user switches between them; Disconnect folder works; folder and workspace mismatch is explained with fixes.
7. AC-P07-S05-07: Given environments in the folder, then current values and secrets are never written.
8. AC-P07-S05-08: [e2e] Given CI recipes, then lint on pull request and publish on merge examples work with the CLI.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P07-S05-01 | e2e | Verifies AC-P07-S05-01. [e2e] Given Local Files > Open Folder on a repository root (or a service folder of a monorepo), then a workspace folder with a manifest is created and every element is written as files. |
| TC-P07-S05-02 | e2e | Verifies AC-P07-S05-02. [e2e] Given a folder that already contains a workspace folder, then the user can create a workspace from it or connect an existing workspace. |
| TC-P07-S05-03 | integration | Verifies AC-P07-S05-03. Given a save in the app, then the files change atomically (temporary file then rename) after the database commit. |
| TC-P07-S05-04 | integration | Verifies AC-P07-S05-04. Given a file changed on disk (for example after git pull), then the app detects it, validates it and offers to reload; a simultaneous change offers keep app, keep disk or compare. |
| TC-P07-S05-05 | e2e | Verifies AC-P07-S05-05. [e2e] Given the footer, then the Git branch is shown and the built-in terminal opens in the folder; the app runs Git only on explicit user actions (initialise, status). |
| TC-P07-S05-06 | e2e | Verifies AC-P07-S05-06. [e2e] Given Database view and Local files view, then the user switches between them; Disconnect folder works; folder and workspace mismatch is explained with fixes. |
| TC-P07-S05-07 | integration | Verifies AC-P07-S05-07. Given environments in the folder, then current values and secrets are never written. |
| TC-P07-S05-08 | e2e | Verifies AC-P07-S05-08. [e2e] Given CI recipes, then lint on pull request and publish on merge examples work with the CLI. |
| TC-P07-S05-09 | integration | Watcher debounce and ignore of own writes. |
| TC-P07-S05-10 | security | Secret values never appear in synced files (scan after sync). |

**Code structure:**

- `modules/folder-sync/application`: BindFolder, SyncOut (on commit events), SyncIn (watcher events), ConflictResolution; manifest model; indexer-process watcher (chokidar 6.0.0).
- Renderer: Local Files sidebar, terminal pane (pseudo-terminal), branch indicator.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P07-S05-T01 | Manifest and binding. |  |
| P07-S05-T02 | Sync out on commit. |  |
| P07-S05-T03 | Watcher and sync in with conflicts. |  |
| P07-S05-T04 | Local Files UI and view switching. |  |
| P07-S05-T05 | Terminal and branch indicator. |  |
| P07-S05-T06 | CI recipes. |  |
| P07-S05-T07 | Tests. |  |

**Dependencies:** P07-S04

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P07-S06 — CLI lint, migrate, import, export, docs, backup

**Jira type:** Story (parent: Epic P07)

**BR features:** F-CLI-05 Lint, migrate, convert, F-CLI-06 Import, export, documentation, backup

**Functional requirements covered:**

- FR-CLI-05-1: `collection lint`, `environment lint`, `globals lint`: FMT rules (FR-COL-06-4) with severity and exit codes.
- FR-CLI-05-2: `collection migrate`: v2.1 JSON to v3 YAML folder format and back.
- FR-CLI-05-3: `collection import --type curl|har|jmeter|readyapi|openapi|insomnia|hoppscotch|thunder-client`.
- FR-CLI-06-1: `import <source>` and `export <element> --format ...` mirroring F-IO-01 and F-IO-02.
- FR-CLI-06-2: `docs export <collection|spec> --format html|markdown --out <path>` (F-DOC-03).
- FR-CLI-06-3: `db backup <path>`, `db restore <path>`, `db info`, `db migrate` (GR-18, GR-20).
- FR-CLI-06-4: `collection generate spec`, `collection sync spec` (F-DES-05).

**User stories (from the BR):**

- US-CLI-05-1: As a DevOps engineer, I want pull requests that break collection files to fail lint.
- US-CLI-06-1: As a DevOps engineer, I want a nightly backup of the database.
- US-CLI-06-2: As a writer, I want documentation exported in the build.

**Use cases (from the BR):** UC-CLI-05, UC-CLI-06

**Acceptance criteria:**

1. AC-P07-S06-01: Given `collection lint`, `environment lint`, `globals lint`, then FMT results print with severity and exit codes.
2. AC-P07-S06-02: Given `collection migrate`, then v2.1 JSON converts to the v3 folder and back.
3. AC-P07-S06-03: Given `collection import --type curl|har|jmeter|readyapi|openapi|insomnia|hoppscotch|thunder-client` and `import <source>`, then the importers of P07 run.
4. AC-P07-S06-04: Given `export <element> --format ...`, then the exporters run.
5. AC-P07-S06-05: Given `docs export` (P14 renderer), `db backup`, `db restore`, `db info`, `db migrate`, `db check`, then they work; `collection generate spec` and `collection sync spec` work once P14 delivers them.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P07-S06-01 | integration | Verifies AC-P07-S06-01. Given `collection lint`, `environment lint`, `globals lint`, then FMT results print with severity and exit codes. |
| TC-P07-S06-02 | integration | Verifies AC-P07-S06-02. Given `collection migrate`, then v2.1 JSON converts to the v3 folder and back. |
| TC-P07-S06-03 | integration | Verifies AC-P07-S06-03. Given `collection import --type curl\|har\|jmeter\|readyapi\|openapi\|insomnia\|hoppscotch\|thunder-client` and `import <source>`, then the importers of P07 run. |
| TC-P07-S06-04 | integration | Verifies AC-P07-S06-04. Given `export <element> --format ...`, then the exporters run. |
| TC-P07-S06-05 | integration | Verifies AC-P07-S06-05. Given `docs export` (P14 renderer), `db backup`, `db restore`, `db info`, `db migrate`, `db check`, then they work; `collection generate spec` and `collection sync spec` work once P14 delivers them. |
| TC-P07-S06-06 | parity | Import and export results are identical between app and CLI. |

**Code structure:**

- `apps/cli` commands over `modules/interop`, `modules/folder-sync`, `platform/storage`.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P07-S06-T01 | Lint and migrate commands. |  |
| P07-S06-T02 | Import and export commands. |  |
| P07-S06-T03 | Database commands. |  |
| P07-S06-T04 | Tests. |  |

**Dependencies:** P07-S03, P07-S05, P06-S05

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P07-S07 — Database backup, restore and data settings

**Jira type:** Story (parent: Epic P07)

**BR features:** F-APP-07 Application settings

**Functional requirements covered:**

- FR-APP-07-7: Data: import a full data dump (ZIP), export a full data dump, back up and restore the database (GR-20), show the database location, change the database location.

**Global rules applied:** GR-20 The user can back up the database (copy of the file while the app keeps it consistent) and restore from a backup, from Settings and from the

**User stories (from the BR):**

- US-APP-07-1: As a developer calling slow APIs, I want to change the request timeout.
- US-APP-07-2: As a developer on a corporate network, I want to configure proxies and certificates once.
- US-APP-07-3: As a user, I want my editor font and indentation in scripts and bodies.

**Use cases (from the BR):** UC-APP-07

**Acceptance criteria:**

1. AC-P07-S07-01: [e2e] Given Settings > Data, then import and export of a full data dump, back up now, restore from backup, the database location and change location are available.
2. AC-P07-S07-02: Given a backup while the app is writing, then the backup is consistent (online backup API) and passes integrity_check.
3. AC-P07-S07-03: [e2e] Given restore, then the current database is backed up first and the app restarts on the restored file.
4. AC-P07-S07-04: [e2e] Given database size, page counts and largest tables, then they are shown; integrity check and FTS rebuild can be run.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P07-S07-01 | e2e | Verifies AC-P07-S07-01. [e2e] Given Settings > Data, then import and export of a full data dump, back up now, restore from backup, the database location and change location are available. |
| TC-P07-S07-02 | integration | Verifies AC-P07-S07-02. Given a backup while the app is writing, then the backup is consistent (online backup API) and passes integrity_check. |
| TC-P07-S07-03 | e2e | Verifies AC-P07-S07-03. [e2e] Given restore, then the current database is backed up first and the app restarts on the restored file. |
| TC-P07-S07-04 | e2e | Verifies AC-P07-S07-04. [e2e] Given database size, page counts and largest tables, then they are shown; integrity check and FTS rebuild can be run. |
| TC-P07-S07-05 | integration | Restore of a backup made by the previous release migrates correctly. |

**Code structure:**

- `platform/storage` backup/restore and maintenance exposed through a `modules/settings` DataAdministration use case.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P07-S07-T01 | Backup and restore use cases. |  |
| P07-S07-T02 | Data tab UI. |  |
| P07-S07-T03 | Maintenance actions (integrity check, FTS rebuild, incremental vacuum). |  |
| P07-S07-T04 | Tests. |  |

**Dependencies:** P03-S06

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.

