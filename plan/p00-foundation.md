# P00 — Foundation

| Item | Value |
|---|---|
| Jira type | Epic |
| Goal | Create the repository, toolchain, quality gates, shared platform layers and the empty application shell, and answer the spikes that later phases depend on. |
| Visible and usable at the end | The desktop app (unsigned development build) opens on macOS with an About box showing versions; `apiclient --version` and `apiclient db info` print results; CI runs every gate on Windows, macOS and Linux. |
| Real test that closes the phase | The owner downloads the CI build for macOS, opens it, reads the About box, runs `apiclient --version` and `apiclient db info`, and sees a failing pull request blocked by a deliberately broken gate. |
| Depends on | — |
| Stories and tasks | 6 |

Read the plan rules in `README.md` first. The Definition of Done of `README.md` Section 4 applies to every item below in addition to its own criteria.

## Contents

- Task P00-S01 — Repository, workspace and project files
- Task P00-S02 — Quality gates and make targets
- Task P00-S03 — Continuous integration on three operating systems
- Task P00-S04 — Platform layers: storage, crypto, IPC, process, logging, i18n, testing
- Task P00-S05 — Desktop shell and CLI skeleton
- Task P00-S06 — Spikes that later phases depend on

---

## Task P00-S01 — Repository, workspace and project files

**Jira type:** Task (parent: Epic P00)

**Business requirement:** Engineering principles Section 8: every project contains AGENTS.md, a project profile, a developer guide, ADRs and a baseline; architecture Section 17.5.

**Non-functional requirements:** NFR-Q-01 Each feature of this document has acceptance tests derived from its use cases and functional requirements before it is considered done.

**Acceptance criteria:**

1. AC-P00-S01-01: Given a fresh clone, when `pnpm install --frozen-lockfile` runs, then it succeeds on Windows, macOS and Linux with the pinned Node 24.22.3 and pnpm 12.23.0.
2. AC-P00-S01-02: Given the repository, when the project profile validator (`scripts/dev/check list`) reads `.ai/project.json`, then it reports a complete profile.
3. AC-P00-S01-03: Given the monorepo, when the workspace layout is listed, then `apps/desktop`, `apps/cli`, `apps/vscode-extension`, `modules/*`, `platform/*`, `ui/`, `tools/`, `docs/` exist exactly as in architecture Section 5.1.
4. AC-P00-S01-04: Given `docs/adr/`, when it is listed, then ADR-001 to ADR-012 exist with status, context, decision and consequences.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P00-S01-01 | smoke | Verifies AC-P00-S01-01. Given a fresh clone, when `pnpm install --frozen-lockfile` runs, then it succeeds on Windows, macOS and Linux with the pinned Node 24.22.3 and pnpm 12.23.0. |
| TC-P00-S01-02 | smoke | Verifies AC-P00-S01-02. Given the repository, when the project profile validator (`scripts/dev/check list`) reads `.ai/project.json`, then it reports a complete profile. |
| TC-P00-S01-03 | unit | Verifies AC-P00-S01-03. Given the monorepo, when the workspace layout is listed, then `apps/desktop`, `apps/cli`, `apps/vscode-extension`, `modules/*`, `platform/*`, `ui/`, `tools/`, `docs/` exist exactly as in architecture Section 5.1. |
| TC-P00-S01-04 | smoke | Verifies AC-P00-S01-04. Given `docs/adr/`, when it is listed, then ADR-001 to ADR-012 exist with status, context, decision and consequences. |
| TC-P00-S01-05 | unit | A repository check fails when a production dependency uses a version range instead of an exact version (version policy V3). |

**Code structure:**

- Root workspace definition for pnpm with `apps/*`, `modules/*`, `platform/*`, `ui`, `tools` packages.
- One versions file read by local scripts and CI (Node, pnpm, Electron, TypeScript, tool versions; version policy V3).
- `AGENTS.md` pointing to the engineering principles and the architecture; `.ai/project.json`; `docs/developer-guide.md`; `docs/adr/`.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P00-S01-T01 | Create monorepo skeleton | pnpm workspace, package boundaries matching architecture 5.1, root TypeScript project references. |
| P00-S01-T02 | Pin versions | Node 24.22.3 (engines), pnpm 12.23.0, exact dependency versions, `.npmrc` with frozen lockfile and install-script allowlist (architecture 14.4). |
| P00-S01-T03 | Write project files | AGENTS.md, .ai/project.json (validated by the Workspaces project-profile tool), developer guide skeleton, ADR template. |
| P00-S01-T04 | Write ADR-001..ADR-012 from architecture Section 21 (status Accepted or Proposed). |  |
| P00-S01-T05 | Add the exact-version repository check as a script with tests. |  |

**Dependencies:** none beyond the epic dependencies

**Out of scope:** Application code; CI (P00-S02).

**Demo (what the owner does to see it):** Clone, install, open AGENTS.md and the ADR folder.

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Task P00-S02 — Quality gates and make targets

**Jira type:** Task (parent: Epic P00)

**Business requirement:** Engineering principles Sections 3 and 4; architecture Sections 16 and 18.

**Non-functional requirements:** NFR-Q-01 Each feature of this document has acceptance tests derived from its use cases and functional requirements before it is considered done.; NFR-Q-02 Behaviour shared by app and CLI (request building, scripts, variables, runner, reporters) is covered by the same tests run against both (PR-

**Acceptance criteria:**

1. AC-P00-S02-01: Given a function with cyclomatic complexity 11, when `make precheck` runs, then it fails and names the function.
2. AC-P00-S02-02: Given a duplicated block of 100 tokens, an unused export, an `eslint-disable` comment, an import that breaks rules R1–R8, or a file under 100 percent line or branch coverage, when `make precheck` runs, then it fails with one digest listing every failure.
3. AC-P00-S02-03: Given a clean tree, when `make verify` runs, then it runs exactly the checks CI runs and prints OK.
4. AC-P00-S02-04: Given a commit message not in conventional format or a committed secret, when `make precheck` runs, then commitlint or Gitleaks fails it.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P00-S02-01 | smoke | Verifies AC-P00-S02-01. Given a function with cyclomatic complexity 11, when `make precheck` runs, then it fails and names the function. |
| TC-P00-S02-02 | smoke | Verifies AC-P00-S02-02. Given a duplicated block of 100 tokens, an unused export, an `eslint-disable` comment, an import that breaks rules R1–R8, or a file under 100 percent line or branch coverage, when `make precheck` runs, then it fails with one digest listing every failure. |
| TC-P00-S02-03 | smoke | Verifies AC-P00-S02-03. Given a clean tree, when `make verify` runs, then it runs exactly the checks CI runs and prints OK. |
| TC-P00-S02-04 | smoke | Verifies AC-P00-S02-04. Given a commit message not in conventional format or a committed secret, when `make precheck` runs, then commitlint or Gitleaks fails it. |
| TC-P00-S02-05 | unit | Each gate script returns a non-zero exit and a digest line per failure (fixtures with known violations). |
| TC-P00-S02-06 | unit | The parity script fails when a CI job calls a command that is not a make target. |

**Code structure:**

- `tools/` package: one script per make target, each printing a digest and OK or FAILED.
- ESLint flat config: typescript-eslint strict-type-checked, complexity 10 as error, react, react-hooks, jsx-a11y, import-x; size rules as warnings (review signals).
- dependency-cruiser rules R1–R8; knip; jscpd threshold 100 tokens; Vitest V8 coverage 100 percent lines and branches per changed file; Prettier; Stylelint; markdownlint; commitlint; Gitleaks 8.30.1; ShellCheck 0.11.0.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P00-S02-T01 | Configure TypeScript 6.0.3 strict options of architecture 16.2 in a shared base config. |  |
| P00-S02-T02 | Configure ESLint with plugins and the no-suppression rule; repository grep for suppression comments. |  |
| P00-S02-T03 | Configure dependency-cruiser rules R1–R8 with example violations as fixtures. |  |
| P00-S02-T04 | Configure knip, jscpd, Prettier, Stylelint, markdownlint, commitlint. |  |
| P00-S02-T05 | Configure Vitest workspace with per-file 100 percent line and branch thresholds for changed files and a baseline mechanism that can only shrink. |  |
| P00-S02-T06 | Write make targets precheck, verify, test, test-integration, smoke, e2e, sonar, codegen with digests. |  |
| P00-S02-T07 | Write the local/CI parity script. |  |

**Dependencies:** P00-S01

**Out of scope:** anything not listed in the acceptance criteria

**Demo (what the owner does to see it):** Run `make precheck` on a branch with a deliberate complexity-11 function and see the failure digest.

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Task P00-S03 — Continuous integration on three operating systems

**Jira type:** Task (parent: Epic P00)

**Business requirement:** Architecture Section 18.3; BR NFR-PLT-01..04.

**Non-functional requirements:** NFR-PLT-01 The desktop app runs on Windows, macOS and Linux with the same features. Platform differences are limited to native conventions (menus, shor; NFR-PLT-02 The CLI runs on the same three operating systems and in Linux containers.; NFR-PLT-03 Supported versions: the operating system versions still supported by their vendors at release time; the exact list is published with each re; NFR-PLT-04 CPU architectures: x64 and arm64 on every operating system where the vendor supports arm64.; NFR-PLT-05 No web version is provided.

**Acceptance criteria:**

1. AC-P00-S03-01: Given a pull request, when CI runs, then `make precheck` and `make verify` run on Windows, macOS and Linux x64, and the CLI test jobs run on Node 24 LTS and Node 26 LTS.
2. AC-P00-S03-02: Given the main branch, when CI runs, then arm64 builds run for macOS, Windows and Linux.
3. AC-P00-S03-03: Given a successful main-branch build, when artifacts are listed, then an unsigned macOS development build of the app and CLI binaries are downloadable.
4. AC-P00-S03-04: Given any job, when it is inspected, then it contains only make target calls.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P00-S03-01 | smoke | Verifies AC-P00-S03-01. Given a pull request, when CI runs, then `make precheck` and `make verify` run on Windows, macOS and Linux x64, and the CLI test jobs run on Node 24 LTS and Node 26 LTS. |
| TC-P00-S03-02 | smoke | Verifies AC-P00-S03-02. Given the main branch, when CI runs, then arm64 builds run for macOS, Windows and Linux. |
| TC-P00-S03-03 | smoke | Verifies AC-P00-S03-03. Given a successful main-branch build, when artifacts are listed, then an unsigned macOS development build of the app and CLI binaries are downloadable. |
| TC-P00-S03-04 | smoke | Verifies AC-P00-S03-04. Given any job, when it is inspected, then it contains only make target calls. |
| TC-P00-S03-05 | unit | The parity script passes on the CI definition. |

**Code structure:**

- CI workflow definitions calling make targets only; matrix OS x architecture x Node line; caching of the pnpm store keyed by lockfile.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P00-S03-T01 | Write the CI workflow with the OS and Node matrix. |  |
| P00-S03-T02 | Add artifact upload of development builds (app per OS, CLI binaries). |  |
| P00-S03-T03 | Protect the default branch | CI required, review required. |
| P00-S03-T04 | Document CI in the developer guide. |  |

**Dependencies:** P00-S02

**Out of scope:** anything not listed in the acceptance criteria

**Demo (what the owner does to see it):** Open a pull request and watch the three OS jobs.

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Task P00-S04 — Platform layers: storage, crypto, IPC, process, logging, i18n, testing

**Jira type:** Task (parent: Epic P00)

**Business requirement:** Architecture Sections 4, 5, 10, 11.1, 15.5. These generic layers are used by every module.

**Global rules applied:** GR-16 The primary store is one SQLite database file. Its location has an operating-system default and can be changed in Settings and by a CLI opti; GR-17 Element changes are written transactionally: a crash never leaves a half-written element.; GR-18 The database carries a schema version; a newer app version migrates an older file automatically after making a backup copy next to it. An ol; GR-20 The user can back up the database (copy of the file while the app keeps it consistent) and restore from a backup, from Settings and from the

**Non-functional requirements:** NFR-REL-01 No data loss on crash: saved elements are durable (GR-17); unsaved tab content is recoverable after a crash for profiles.; NFR-REL-02 Database migrations are automatic, backed up first and reversible by restoring the backup (GR-18).; NFR-REL-03 Concurrent use of the same database by the app (several windows) and the CLI is safe; writers never corrupt each other; the UI refreshes on ; NFR-OPS-01 Logs rotate, contain no secrets, and are reachable from the Help menu (F-APP-09).; NFR-OPS-04 The database file can be placed on any local path; network file systems are not supported for concurrent use and the app warns when it detec; NFR-SEC-01 Passwords stored as slow salted hashes; secrets encrypted at rest with keys derived from the profile password (GR-12, GR-13).

**Acceptance criteria:**

1. AC-P00-S04-01: Given a new database path, when the storage layer opens it, then WAL, foreign keys, secure_delete, incremental auto_vacuum and busy_timeout are set and `schema_migration` exists.
2. AC-P00-S04-02: Given migrations 1..n and a database at migration k, when the app starts, then a backup is written next to the file, migrations k+1..n apply in order with checksums recorded, and a failure restores the backup.
3. AC-P00-S04-03: Given a database created by a newer schema, when an older build opens it, then it refuses with a message naming both versions.
4. AC-P00-S04-04: Given two processes writing concurrently with `BEGIN IMMEDIATE`, when both commit, then no write is lost and busy retries stay bounded.
5. AC-P00-S04-05: Given a data key, when a value is encrypted with associated data (table, column, row id), then decrypting with other associated data fails.
6. AC-P00-S04-06: Given an IPC message that does not match its zod schema, when the router receives it, then it is rejected and logged without reaching a handler.
7. AC-P00-S04-07: Given a log entry containing a secret marked for redaction, when it is written, then the secret is replaced by a mask.
8. AC-P00-S04-08: Given the database on a network file system, when it is opened, then a warning is shown (NFR-OPS-04).

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P00-S04-01 | integration | Verifies AC-P00-S04-01. Given a new database path, when the storage layer opens it, then WAL, foreign keys, secure_delete, incremental auto_vacuum and busy_timeout are set and `schema_migration` exists. |
| TC-P00-S04-02 | integration | Verifies AC-P00-S04-02. Given migrations 1..n and a database at migration k, when the app starts, then a backup is written next to the file, migrations k+1..n apply in order with checksums recorded, and a failure restores the backup. |
| TC-P00-S04-03 | integration | Verifies AC-P00-S04-03. Given a database created by a newer schema, when an older build opens it, then it refuses with a message naming both versions. |
| TC-P00-S04-04 | integration | Verifies AC-P00-S04-04. Given two processes writing concurrently with `BEGIN IMMEDIATE`, when both commit, then no write is lost and busy retries stay bounded. |
| TC-P00-S04-05 | unit | Verifies AC-P00-S04-05. Given a data key, when a value is encrypted with associated data (table, column, row id), then decrypting with other associated data fails. |
| TC-P00-S04-06 | unit | Verifies AC-P00-S04-06. Given an IPC message that does not match its zod schema, when the router receives it, then it is rejected and logged without reaching a handler. |
| TC-P00-S04-07 | unit | Verifies AC-P00-S04-07. Given a log entry containing a secret marked for redaction, when it is written, then the secret is replaced by a mask. |
| TC-P00-S04-08 | integration | Verifies AC-P00-S04-08. Given the database on a network file system, when it is opened, then a warning is shown (NFR-OPS-04). |
| TC-P00-S04-09 | unit | Migration runner refuses when an applied migration checksum changed. |
| TC-P00-S04-10 | unit | Backup uses the online backup API and produces a database that passes `integrity_check`. |
| TC-P00-S04-11 | unit | KDF parameters are stored per wrap and verified on unwrap. |
| TC-P00-S04-12 | unit | Supervisor restarts a crashed utility process with bounded back-off and stops after the limit. |
| TC-P00-S04-13 | unit | i18n: every message key used in code exists in the English catalogue (codegen check). |

**Code structure:**

- `platform/storage`: connection factory with pragmas, unit of work (one transaction per command), migration runner (numbered SQL, checksums, backup/restore), Kysely instance with generated types, change-notice table and data-version polling.
- `platform/crypto`: KDF (Argon2id or scrypt per spike S-04), data-key wrap/unwrap, AES-256-GCM field encryption with associated data, zeroing helpers.
- `platform/ipc`: channel registry with zod request/response schemas, main-side router with sender validation, preload bridge generator, renderer client.
- `platform/process`: utility-process supervisor, typed message channels, cancellation propagation with AbortSignal.
- `platform/logging`: pino per process, rotation, shared redaction list.
- `platform/i18n`: ICU message catalogues, codegen of message keys.
- `platform/testing`: contract-test harness, temporary database fixtures, fake clock.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P00-S04-T01 | Storage | connection, pragmas, unit of work, change notices. |
| P00-S04-T02 | Storage | migration runner with checksums, backup/restore, version refusal; `make codegen` for Kysely types. |
| P00-S04-T03 | Crypto | KDF, envelope encryption, associated data; unit tests with known vectors. |
| P00-S04-T04 | IPC | contracts, router, preload bridge, renderer client. |
| P00-S04-T05 | Process | supervisor, channels, cancellation. |
| P00-S04-T06 | Logging with redaction; i18n catalogues and key codegen. |  |
| P00-S04-T07 | Testing utilities and the contract-test harness. |  |
| P00-S04-T08 | Network file system detection and warning. |  |

**Dependencies:** P00-S02

**Risks and spikes:** S-03 (SQLite driver), S-04 (KDF availability).

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Task P00-S05 — Desktop shell and CLI skeleton

**Jira type:** Task (parent: Epic P00)

**Business requirement:** Architecture Sections 4.1, 4.2, 13, 14.2. The empty, hardened shells that every later feature plugs into.

**Non-functional requirements:** NFR-SEC-05 No telemetry without opt-in (GR-27); no network calls other than those caused by user actions and the optional update check (GR-26).; NFR-SEC-02 Scripts, visualizers, HTML previews and documentation previews run sandboxed with no access to the database, file system or processes (GR-29

**Acceptance criteria:**

1. AC-P00-S05-01: [e2e] Given the development build, when it starts, then one window opens with the application shell (header, empty sidebar, empty workbench, footer) and Help > About shows app version, Electron 45.5.0, Node 24.22.3, Chromium and SQLite versions.
2. AC-P00-S05-02: Given the renderer, when its web preferences are inspected, then contextIsolation and sandbox are on, nodeIntegration is off, navigation and new windows are denied, and the Content Security Policy is applied.
3. AC-P00-S05-03: Given the packaged app, when its fuses are read, then RunAsNode is off, NODE_OPTIONS and inspect arguments are disabled, cookie encryption and ASAR integrity are on.
4. AC-P00-S05-04: Given the CLI binary, when `apiclient --version` and `apiclient db info` run, then they print the version and the database path, schema version and size.
5. AC-P00-S05-05: [e2e] Given a second launch of the app, when it starts, then the single-instance lock focuses the existing window.
6. AC-P00-S05-06: Given the app at rest, when network traffic is observed for one minute, then no request is made (GR-26).

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P00-S05-01 | e2e | Verifies AC-P00-S05-01. [e2e] Given the development build, when it starts, then one window opens with the application shell (header, empty sidebar, empty workbench, footer) and Help > About shows app version, Electron 45.5.0, Node 24.22.3, Chromium and SQLite versions. |
| TC-P00-S05-02 | security | Verifies AC-P00-S05-02. Given the renderer, when its web preferences are inspected, then contextIsolation and sandbox are on, nodeIntegration is off, navigation and new windows are denied, and the Content Security Policy is applied. |
| TC-P00-S05-03 | security | Verifies AC-P00-S05-03. Given the packaged app, when its fuses are read, then RunAsNode is off, NODE_OPTIONS and inspect arguments are disabled, cookie encryption and ASAR integrity are on. |
| TC-P00-S05-04 | smoke | Verifies AC-P00-S05-04. Given the CLI binary, when `apiclient --version` and `apiclient db info` run, then they print the version and the database path, schema version and size. |
| TC-P00-S05-05 | e2e | Verifies AC-P00-S05-05. [e2e] Given a second launch of the app, when it starts, then the single-instance lock focuses the existing window. |
| TC-P00-S05-06 | security | Verifies AC-P00-S05-06. Given the app at rest, when network traffic is observed for one minute, then no request is made (GR-26). |
| TC-P00-S05-07 | unit | CLI global options parsing: --json, --db, --profile, --guest, --yes, --quiet, --verbose, --no-color. |
| TC-P00-S05-08 | unit | Composition roots register no business logic (architecture rule R5 check). |

**Code structure:**

- `apps/desktop/main`: composition root, window factory with hardened web preferences, single-instance lock, menus, About.
- `apps/desktop/preload`: generated contextBridge API.
- `apps/desktop/renderer`: React 19 root, app shell layout from `ui/`, i18n provider, error boundary.
- `apps/cli`: commander 15.1.0 entry, global options, output formatter (human/JSON), exit-code table, `db info` command.
- `ui/`: design tokens, theme provider, layout primitives (header, sidebars, workbench, footer).

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P00-S05-T01 | Main process composition root and hardened window. |  |
| P00-S05-T02 | Electron fuses and ASAR integrity in packaging; development build pipeline with electron-builder 26.18.0. |  |
| P00-S05-T03 | Renderer shell with layout primitives and tokens. |  |
| P00-S05-T04 | CLI entry, global options, formatters, exit codes, `--version`, `db info`. |  |
| P00-S05-T05 | Playwright Electron harness and the first e2e test. |  |

**Dependencies:** P00-S04

**Out of scope:** anything not listed in the acceptance criteria

**Demo (what the owner does to see it):** Open the app, open About; run `apiclient --version` and `apiclient db info`.

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Task P00-S06 — Spikes that later phases depend on

**Jira type:** Task (parent: Epic P00)

**Business requirement:** Architecture Section 20: resolve feasibility risks before dependent work starts; each spike ends with an ADR.

**Acceptance criteria:**

1. AC-P00-S06-01: S-02: the Postman compatibility corpus seed (at least one collection per `pm` API group and per auth type) runs through postman-runtime and postman-sandbox inside an Electron 45 utility process; results, overhead and cancellation behaviour are recorded in ADR-005.
2. AC-P00-S06-02: S-03: better-sqlite3 and node:sqlite are benchmarked for open, write, read and backup on three OS and packaged in the app and CLI; the decision is recorded in ADR-006.
3. AC-P00-S06-03: S-04: Argon2id availability in the Electron-bundled Node 24.22.3 is checked; KDF parameters giving about 0.5 s on a reference laptop are recorded in ADR-007.
4. AC-P00-S06-04: S-05: CodeMirror 6 and Monaco are measured on a 10 MB JSON document (open, scroll, fold, search), accessibility and bundle size; decision in ADR-008.
5. AC-P00-S06-05: S-06: a standalone CLI binary containing the native SQLite module runs on six OS/architecture targets; decision in ADR-011.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P00-S06-01 | integration | Verifies AC-P00-S06-01. S-02: the Postman compatibility corpus seed (at least one collection per `pm` API group and per auth type) runs through postman-runtime and postman-sandbox inside an Electron 45 utility process; results, overhead and cancellation behaviour are recorded in ADR-005. |
| TC-P00-S06-02 | integration | Verifies AC-P00-S06-02. S-03: better-sqlite3 and node:sqlite are benchmarked for open, write, read and backup on three OS and packaged in the app and CLI; the decision is recorded in ADR-006. |
| TC-P00-S06-03 | integration | Verifies AC-P00-S06-03. S-04: Argon2id availability in the Electron-bundled Node 24.22.3 is checked; KDF parameters giving about 0.5 s on a reference laptop are recorded in ADR-007. |
| TC-P00-S06-04 | perf | Verifies AC-P00-S06-04. S-05: CodeMirror 6 and Monaco are measured on a 10 MB JSON document (open, scroll, fold, search), accessibility and bundle size; decision in ADR-008. |
| TC-P00-S06-05 | smoke | Verifies AC-P00-S06-05. S-06: a standalone CLI binary containing the native SQLite module runs on six OS/architecture targets; decision in ADR-011. |
| TC-P00-S06-06 | unit | Each spike prototype is deleted or promoted; no spike code remains unreviewed in the main branch (repository check). |

**Code structure:**

- Spike code lives in short-lived branches; only the corpus seed (`platform/testing/corpus`) and measurements are merged.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P00-S06-T01 | S-02 postman-runtime and postman-sandbox in a utility process; corpus seed. |  |
| P00-S06-T02 | S-03 SQLite driver comparison and packaging. |  |
| P00-S06-T03 | S-04 KDF availability and tuning. |  |
| P00-S06-T04 | S-05 editor comparison. |  |
| P00-S06-T05 | S-06 standalone CLI binaries with native modules. |  |
| P00-S06-T06 | Update ADR-005..ADR-008 and ADR-011 with the outcomes. |  |

**Dependencies:** P00-S04

**Risks and spikes:** S-02, S-03, S-04, S-05, S-06.

**Out of scope:** Spikes S-07..S-14 run in the phases that need them.

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.

