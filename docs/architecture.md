# API Client — Architecture and Engineering Standards (high level)

| Item | Value |
|---|---|
| Project | API Client (working name) |
| Document | High-level architecture, infrastructure of the code base, engineering standards |
| Version | 1.0 (draft for owner review) |
| Date | 2026-11-28 |
| Based on | `business-requirements.md` (same folder): goals BR-01..09, principles PR-01..06, global rules GR-01..30, features F-*, NFR-* |
| Binding standards | `standards/engineering-principles.md` of the Workspaces repository (SOLID, KISS, YAGNI, DRY, hard gates, testing policy, development flow); the official standards of each language and framework named in Section 16 |
| Owner decisions applied | Desktop stack Electron + TypeScript (2026-11-28); guest session = temporary profile inside the same SQLite file (2026-11-28); desktop on Windows, macOS and Linux, no web version; CLI included; free, no paid tier |
| Language | English |
| Version policy | Latest LTS where the project publishes LTS lines, otherwise the latest stable release (npm dist-tag `latest`); never alpha, beta, rc, next or nightly (owner rule, 2026-11-28). Section 3.0 |
| Audit | Audited 2026-11-28; findings and changes in Section 24 |

---

## 0. Purpose and scope

This document describes how API Client is built: the processes, the modules and their boundaries, the data architecture, the technology, the cross-cutting concerns (security, performance, extensibility, maintainability), and the engineering standards every line of code must meet. It is high level: it fixes the structure and the rules, not the code. Detailed designs belong to the tickets that implement each feature; they must stay inside the structure set here, and any change to this structure is an Architecture Decision Record (ADR, Section 21).

Scope: every `In scope` feature of the business requirements. `Deferred` features are not designed in detail, but the architecture must not block them; Section 15.3 states how each deferred group would attach.

Verification note: package versions and licences cited in this document were read from the npm registry and GitHub on 2026-11-28. Versions are pinned in the repository at implementation time (Section 17.4); this document names them so that feasibility is grounded in what exists today.

---

## 1. Architecture drivers

The architecture is shaped by the following requirements of the BR. Each driver names the decision that answers it.

| # | Driver (BR source) | Consequence for the architecture | Section |
|---|---|---|---|
| D1 | Postman scripts run unchanged (PR-04, F-SCR-02, F-SCR-03, NFR-COMP-02) | Script execution reuses Postman's open-source sandbox; HTTP execution reuses Postman's open-source runtime | 3, 9 |
| D2 | App and CLI give the same results (BR-06, PR-03, NFR-Q-02) | One execution core shared by every front end; front ends contain no business logic | 4, 5, 13 |
| D3 | One SQLite file, profiles separated, secrets encrypted, guest as temporary profile (GR-10..21, FR-ACC-01-1) | Single database module owning schema, migrations, scoping and encryption | 10 |
| D4 | Every feature usable offline, no API Client server (PR-01, GR-26) | No backend; all services run locally as processes of the app or the CLI | 4 |
| D5 | Many protocols, many auth types, many import/export formats, more later (F-PROT-*, F-AUTH-*, F-IO-*) | Each variant is a plug-in implementation of a small port, registered in a registry (open/closed) | 6, 15 |
| D6 | Untrusted content: third-party collections, scripts, HTML previews, visualizers (GR-29, NFR-SEC-02, NFR-SEC-08) | Isolation by process and by Electron sandbox; least privilege per process | 9, 14 |
| D7 | Performance budgets (NFR-PERF-01..07) | Work off the UI thread, streaming, virtualised rendering, prepared statements, bounded memory | 15.1 |
| D8 | Same features on Windows, macOS, Linux, x64 and arm64 (BR-05, NFR-PLT-*) | Chromium bundled (Electron) for identical rendering; native modules built per platform in CI | 3, 17 |
| D9 | Long-running local services: mock servers, capture proxy, webhook listener, scheduled runs, performance tests (F-MOCK-*, F-CAP-01, F-PROT-10, F-RUN-05, F-PERF-01) | Each service is a supervised utility process; a background daemon for schedules when the window is closed | 4, 12 |
| D10 | Cloud and AI features deferred but fully specified (GR-30, BR-09) | Ports where those features would attach; no code for them now (YAGNI) | 15.3 |
| D11 | Quality bar: 100 percent line and branch coverage, complexity at most 10, no duplication, no unused code, no suppressions, architecture rules (engineering principles Section 3) | Toolchain and module boundaries chosen so these gates are measurable and enforced in `make precheck` and CI | 16, 18 |

---

## 2. Architecture overview

API Client is a **local, multi-process, modular monolith** written in TypeScript:

- **Modular monolith.** One code base, one repository, deployed as a desktop app, a CLI and an editor extension. Inside it, code is grouped by feature module (requests, auth, protocols, scripting, runner, storage, …). Modules talk only through public application interfaces (ports) or events (engineering principles, Section 2).
- **Hexagonal inside each module.** `domain` (pure rules, no I/O) ← `application` (use cases, depend on ports they own) ← `adapters` (technology: SQLite, network, file system, Electron, OS keychain). Dependencies point inward.
- **Multi-process at run time.** The user interface, the execution core, the script sandbox and each long-running service run in separate operating-system processes, for isolation, crash containment and responsiveness.
- **Shared core.** The same core packages run inside the Electron main/utility processes, inside the CLI process, and inside the editor extension host.

```
                    +------------------------------------------------------------+
                    |                    Shared core (TypeScript)                 |
                    |  domain + application modules + adapters (SQLite, network)  |
                    +------------------------------------------------------------+
                         ^                     ^                      ^
          composition    |                     |                      |
          root           |                     |                      |
   +---------------------+---+       +---------+--------+      +------+-------------+
   | Desktop app (Electron)  |       | CLI (Node)       |      | Editor extension   |
   |  main + utility procs   |       |  apiclient ...   |      |  (VS Code host)    |
   |  renderer (React UI)    |       |  + daemon mode   |      |                    |
   +-------------------------+       +------------------+      +--------------------+
                         \                     |                      /
                          \                    v                     /
                           +-----> one SQLite database file <-------+
                                  (profiles, guest, elements, secrets)
```

---

## 3. Technology stack

All choices below are evaluated against the drivers. Every library is open source with a licence compatible with free distribution (MIT, Apache-2.0, ISC, BSD).

### 3.0 Version policy

| Rule | Detail |
|---|---|
| V1 | Use the latest LTS release where the project publishes LTS lines (Node.js, Java, DuckDB); otherwise the latest stable release (the npm dist-tag `latest`, or the project's latest non-prerelease tag) |
| V2 | Never ship or build on alpha, beta, release-candidate, `next`, canary or nightly versions |
| V3 | Exact versions pinned in one place (lockfile, `engines`, a versions file read by CI); no ranges in production dependencies |
| V4 | When two tools constrain each other, take the newest combination that is compatible and record the constraint in an ADR (example: TypeScript is held at 6.0.3 because typescript-eslint 8.74.0 requires `typescript >=4.8.4 <6.1.0`) |
| V5 | Monthly dependency review with the full `make verify`; security fixes immediately |
| V6 | Electron: always the latest stable major. Its bundled Node.js line decides the app runtime; the CLI follows rule 4.2 |

All versions in this section were read on 2026-11-28 from the npm registry dist-tags, the Node.js release schedule (`nodejs/Release` `schedule.json`), the Electron releases feed, Eclipse Adoptium, GitHub releases and the Apache Kafka download site.

### 3.1 Platform and language

| Concern | Choice | Version seen 2026-11-28 | Licence | Reason |
|---|---|---|---|---|
| Desktop shell | Electron | 45.5.0, dist-tag `latest` (bundles Node 24.22.3, Chromium 156.0.8078.109) | MIT | Owner decision; identical rendering on every OS (D8); Node in the main and utility processes runs the shared core (D2) |
| Language | TypeScript, strict | 6.0.3 | Apache-2.0 | Type safety at module boundaries; one language for UI, core, CLI and extension. TypeScript 7.0.2 is the latest stable, but typescript-eslint 8.74.0 (latest) declares `typescript >=4.8.4 <6.1.0`, so 6.0.3, the newest version inside that range, is used (rule V4); move to 7.x when typescript-eslint supports it |
| Runtime for CLI | Node.js LTS: 24.22.3 (Krypton, the line bundled by Electron 45) for the packaged CLI binaries; 26.13.1 (Lithium, Active LTS since 2026-10-28) also supported and tested | 24.22.3 / 26.13.1 | MIT | The packaged CLI uses the same Node line as the app for identical behaviour (D2). Node 24 is in maintenance LTS until 2028-04-30; Electron 46, which bundles Node 26.13.1, is still alpha (46.0.0-alpha.14), so the app cannot use Node 26 yet under rule V2. When Electron 46 is stable, app and packaged CLI move to Node 26 together |
| Package manager | pnpm workspaces | 12.23.0 | MIT | Strict dependency isolation (no phantom dependencies), workspaces for the monorepo, content-addressed store |
| Build of UI | Vite with electron-vite | 8.4.0 / 6.0.0 | MIT | Fast builds; separate bundles for main, preload and renderer |
| Packaging | electron-builder | 26.18.0 | MIT | Installers for all three OS, code signing, auto-update feed |
| Hardening | @electron/fuses | 2.1.3 | MIT | Turn off risky Electron features at package time (Section 14) |

### 3.2 Execution core

| Concern | Choice | Version | Licence | Reason |
|---|---|---|---|---|
| HTTP execution, auth helpers, collection runs | postman-runtime | 7.57.0 | Apache-2.0 | Postman's own engine: request sending (postman-request), cookie jar, server-sent events processing, and authorizers for API key, basic, bearer, digest, NTLM, OAuth 1.0, OAuth 2.0, Hawk, AWS SigV4, Akamai EdgeGrid, JWT and ASAP (directory `lib/authorizer` of the repository). This gives D1 compatibility for HTTP and the runner |
| Script sandbox | postman-sandbox | 6.9.0 | Apache-2.0 | Postman's own `pm` implementation (D1) |
| Collection model and formats | postman-collection, postman-collection-transformer | 5.3.1 / 4.1.14 | Apache-2.0 | Postman collection v2.x object model and format conversion |
| Code snippets | postman-code-generators | 2.1.1 | Apache-2.0 | The generators behind Postman's code snippet list (F-REQ-10) |
| Specification to collection | openapi-to-postmanv2 | 6.4.5 | Apache-2.0 | OpenAPI import and generation options (F-DES-04) |
| Specification linting | @stoplight/spectral-core and rulesets | 1.24.1 / 1.23.1 | Apache-2.0 | Spectral rule format required by F-DES-03 |
| AsyncAPI | @asyncapi/parser | 3.6.6 | Apache-2.0 | AsyncAPI 2/3 parsing (F-PROT-06, F-DES-04) |
| gRPC | @grpc/grpc-js, @grpc/proto-loader, protobufjs | 1.14.7 / 0.8.1 / 8.8.1 | Apache-2.0 / BSD-3 | Pure-JS gRPC with reflection and `.proto` loading (F-PROT-02) |
| GraphQL | graphql, graphql-ws | 17.1.0 / 6.4.3 | MIT | Schema, introspection, validation, subscriptions (F-PROT-01) |
| WebSocket, Socket.IO | ws, socket.io-client | 8.23.1 / 4.8.4 | MIT | F-PROT-03, F-PROT-04 |
| MQTT | mqtt | 5.16.1 | MIT | MQTT 3.1.1 and 5 (F-PROT-05) |
| Kafka | @confluentinc/kafka-javascript | 1.11.0 (updated 2026-10-07) | MIT | Maintained client based on librdkafka. kafkajs is not chosen: its last publish was 2023-02-27 |
| MCP | @modelcontextprotocol/sdk | 1.32.2 | MIT | Official MCP SDK (F-PROT-11, F-CLI-10) |
| Additional HTTP needs (mock servers, listeners, capture proxy) | Node `http`/`https`/`net` and undici | undici 8.14.0 | MIT | Standard library first (KISS); undici where a modern client is needed outside postman-runtime |
| JSONPath | jsonpath-plus | 11.3.0 | MIT | Response filter (FR-RES-02-5) |
| Templates | handlebars | 4.7.10 | MIT | Visualizer templates (F-RES-06), already a dependency of postman-runtime |
| Validation of untrusted data | zod | 4.6.7 | MIT | Runtime validation at every boundary (IPC, files, imports, CLI input) |

### 3.3 Storage

| Concern | Choice | Version | Licence | Reason |
|---|---|---|---|---|
| SQLite driver | better-sqlite3 | 13.2.0 (updated 2026-11-14) | MIT | Mature synchronous driver, fastest for local single-file use, transactions and prepared statements; native module built per Electron ABI and per Node for the CLI |
| Typed queries | Kysely with kysely-codegen | 0.29.9 / 0.20.0 | MIT | Type-safe SQL query builder whose types are generated from the real schema (engineering principles: typed, generated query code; no ORM hiding SQL) |
| Full-text search | SQLite FTS5 (built into SQLite) | — | Public domain | Global search (F-APP-04) without another engine |
| Key derivation, encryption | Node `crypto` (scrypt or Argon2id where available; AES-256-GCM) | Node 24.22.3 | MIT | Standard library; no custom cryptography |
| OS secret storage | Electron `safeStorage` | Electron 45 | MIT | "Stay signed in" without storing the password (FR-ACC-03-4) |

Alternative evaluated: the `node:sqlite` module built into Node. It is present in the local Node 26.13.0 (exports `DatabaseSync`, `backup`, sessions). It is not chosen now because better-sqlite3 has a long production record in Electron applications; a spike (S-03) compares both, and switching later is contained in one adapter.

### 3.4 User interface

| Concern | Choice | Version | Licence | Reason |
|---|---|---|---|---|
| UI library | React | 19.3.1 | MIT | Component model, ecosystem, accessibility tooling |
| Code editors (body, scripts, specifications, responses) | CodeMirror 6 | @codemirror/view 6.44.2 | MIT | Modular, small, accessible, handles large documents with viewport rendering; one editor for every text surface (DRY). Monaco 0.58.0 is the alternative evaluated in spike S-05 |
| UI state machines | XState | 5.33.4 | MIT | Explicit flows (sign-in, guest save, import wizard, runner) as required by engineering principles Section 10 |
| Remote state over IPC | TanStack Query | 5.108.4 | MIT | Cache, invalidation and loading/error states for data fetched from the main process |
| Local UI state | Zustand | 5.1.0 | MIT | Small store for view state (tabs, layout) where a state machine is not needed |
| Styling | CSS Modules with design tokens (CSS custom properties) | — | — | No runtime CSS-in-JS cost; themes switch tokens (F-APP-06) |

### 3.5 Tooling

| Concern | Choice | Version | Licence |
|---|---|---|---|
| Type checking | `tsc` strict | TypeScript 6.0.3 (see 3.1) | Apache-2.0 |
| Linting | ESLint with typescript-eslint, eslint-plugin-react, react-hooks, jsx-a11y, import rules | eslint 10.16.0, typescript-eslint 8.74.0 | MIT |
| Formatting | Prettier | 3.10.1 | MIT |
| Unused code | knip | 6.49.0 | ISC |
| Duplication | jscpd (100-token threshold) and SonarQube | 5.4.3 | MIT |
| Architecture rules, cycles | dependency-cruiser | 18.9.0 | MIT |
| Unit and integration tests, coverage | Vitest with V8 coverage | 5.1.2 | MIT |
| End-to-end tests | Playwright (Electron support) | 1.65.1 | Apache-2.0 |
| Mutation testing (review signal) | StrykerJS | 10.1.1 | Apache-2.0 |
| CSS lint | Stylelint | 18.1.0 | MIT |
| Commit messages | commitlint | 21.2.4 | MIT |
| Secret scan | Gitleaks (Workspaces `scripts/tools/gitleaks`) | — | MIT |
| Shell scripts | ShellCheck | — | GPL-3.0 (tool only, not shipped) |

### 3.6 Additional libraries and tools (added by the audit)

| Concern | Choice | Version 2026-11-28 | Licence | Use |
|---|---|---|---|---|
| Auto-update | electron-updater | 6.8.11 | MIT | Signed update feed (Section 17.3) |
| Native module rebuild | @electron/rebuild | 4.2.1 | MIT | Rebuild better-sqlite3 and the Kafka client for the Electron ABI |
| macOS notarization | @electron/notarize | 3.1.2 | MIT | Release signing (Section 14.4) |
| Virtualised lists and tables | @tanstack/react-virtual | 3.14.28 | MIT | Large sidebars, history, run results (NFR-PERF-02) |
| Editor core | @codemirror/state, @codemirror/view, @lezer/highlight | 6.7.6 / 6.44.2 / 1.2.5 | MIT | Editor component (ADR-008) |
| Internationalisation | react-intl (FormatJS, ICU messages) | 12.2.2 | BSD-3-Clause | NFR-L10N-01 |
| Logging | pino | 10.4.0 | MIT | Structured logs with redaction (Section 15.4) |
| XML (SOAP, JMeter, SoapUI/ReadyAPI imports, XPath filter input) | fast-xml-parser | 5.12.1 | MIT | F-PROT-07, F-IO-01 |
| WSDL | strong-soap | 6.0.5 | MIT | Generate requests from WSDL (FR-PROT-07-3) |
| OpenAPI parsing and dereferencing | @apidevtools/swagger-parser | 13.1.0 | MIT | Specification editor validation and references (F-DES-01) |
| Capture proxy (HTTP/HTTPS interception) | mockttp | 4.7.0 | Apache-2.0 | F-CAP-01, with a per-installation CA |
| Certificate generation | node-forge (used under its BSD-3-Clause option) | 1.4.4 | BSD-3-Clause or GPL-2.0 | Root CA for capture (NFR-SEC-07) |
| SQL over files for datasets | @duckdb/node-api, LTS line | 1.4.5-r.1 (dist-tag `lts-v1.4`; `latest` is 2.0.1-r.1) | MIT | Query CSV, JSON, NDJSON and spreadsheets with SQL (F-DATA-01, F-PROT-13) |
| Database sources | pg / mysql2 / mssql | 8.23.1 / 3.24.6 / 12.8.3 | MIT | Postgres, MySQL, SQL Server sources (F-DATA-01) |
| JDBC sources | Java runtime, LTS | Java 25 (most recent LTS per Eclipse Adoptium) | GPL-2.0 with Classpath Exception (OpenJDK) | Custom JDBC sources run in a separate Java bridge process (F-DATA-01); the BR's Postman reference recommends Java 17, API Client uses the latest LTS (rule V1) |
| External vaults | @aws-sdk/client-secrets-manager / @azure/keyvault-secrets / @1password/sdk / node-vault | 3.1179.0 / 4.12.0 / 0.5.0 / 0.13.0 | Apache-2.0 / MIT / MIT / MIT | F-VLT-04 (each behind the vault connector port) |
| UI testing | @testing-library/react, @testing-library/user-event | 16.3.3 / 14.6.13 | MIT | Component behaviour tests (Section 19) |
| Coverage | @vitest/coverage-v8 | 5.1.2 | MIT | Line and branch coverage gate |
| Accessibility tests | @axe-core/playwright | 4.14.1 | MPL-2.0 (development tool, not shipped) | NFR-UX-02 |
| ESLint plugins | eslint-plugin-react / eslint-plugin-react-hooks / eslint-plugin-jsx-a11y / eslint-plugin-import-x | 7.37.5 / 7.1.1 / 6.10.2 / 4.18.1 | MIT | Section 16 |
| SBOM | @cyclonedx/cyclonedx-npm | 7.0.1 | Apache-2.0 | Release SBOM (Section 14.4) |
| Licence inventory and notices | license-checker-rseidelsohn | 5.0.1 | BSD-3-Clause | Licence gate and the About page notices (FR-APP-07-11) |
| Markdown lint | markdownlint-cli2 | 0.24.2 | MIT | Section 16.6 |
| Secret scan | Gitleaks | 8.30.1 | MIT | `make precheck` |
| Shell lint | ShellCheck | 0.11.0 | GPL-3.0 (tool only) | Section 16.6 |
| SQLite engine | SQLite bundled by better-sqlite3 13.2.0 | 3.54.1 (equal to the current release on sqlite.org) | Public domain | Section 10 |
| Kafka broker for integration tests | Apache Kafka | 4.4.0 | Apache-2.0 | `make test-integration` |
| MQTT broker for tests | aedes | 1.2.0 | MIT | `make test-integration` |

Dependency of note: postman-collection 5.3.1 depends on @faker-js/faker 5.5.3 for dynamic variables, while the current faker is 10.6.0. API Client keeps the version Postman's library uses, because dynamic-variable output must match Postman (D1); this is recorded as an accepted exception to rule V1 in ADR-005 and reviewed when postman-collection updates it.

### 3.7 Supported operating systems

Electron (README, platform support) provides binaries for macOS Ventura (13) and later, Intel and Apple silicon; Windows 10 and later, x64 and arm64; Linux x64 and arm64 on major distributions still supported by both Chromium and the distribution maker. These are API Client's minimum platforms (NFR-PLT-03).

---

## 4. Process model

### 4.1 Desktop app

```
+-------------------------------------------------------------------------------------+
| Electron main process  (composition root of the app; no business logic of its own)  |
|  - window and menu management, IPC router (validated), single-instance lock          |
|  - Core host: application services of the shared core, database connection (writer) |
|  - Supervisor of utility processes (start, health, restart with back-off, stop)     |
+-------------------------------------------------------------------------------------+
     |  typed IPC (contextBridge, zod-validated)          |  MessagePort / IPC
     v                                                    v
+---------------------------+      +-----------------------------------------------+
| Renderer (per window)     |      | Utility processes (Electron utilityProcess)   |
|  React UI, sandboxed,     |      |  - executor: request execution and runs       |
|  contextIsolation on,     |      |  - sandbox: script execution (postman-sandbox)|
|  no Node integration      |      |  - mock host: mock servers and simulations    |
+---------------------------+      |  - capture: proxy and webhook listeners       |
                                   |  - perf: load generator (worker_threads)      |
+---------------------------+      |  - indexer: search index and folder sync watch|
| Untrusted views           |      +-----------------------------------------------+
|  HTML preview, visualizer,|
|  docs preview: separate   |
|  sandboxed frames, no     |
|  preload, own partition   |
+---------------------------+
```

| Process | Responsibility | Why separate |
|---|---|---|
| Main | Windows, menus, IPC routing, composition, database writer, supervision | Must stay responsive; holds the single write connection |
| Renderer | UI only (React); asks the main process for data and actions | Security (no Node), and UI never blocks on I/O |
| Executor | Builds and sends requests of every protocol; runs collections; streams results | Network and CPU work off the main process; a crash in a protocol library does not crash the app |
| Sandbox | Runs user scripts with resource limits | Untrusted code isolation (D6); can be killed on timeout without side effects |
| Mock host | Local HTTP/gRPC mock servers, simulations, scenarios | Long-running servers survive UI reloads; one crash does not affect others |
| Capture | Capture proxy, HTTPS interception, webhook listeners | Listens on ports; isolated from the core |
| Perf | Performance tests with many virtual users | CPU-heavy; uses worker threads; resource metrics |
| Indexer | FTS index updates, folder-sync file watching | Background work without blocking writes |

Rules:

- A utility process receives only the capabilities it needs (for example the sandbox gets no database handle and no file-system access; GR-29).
- Read connections to SQLite may exist in utility processes that need them; writes go through the main process's write path (Section 10.6) so that ordering and changelog recording are guaranteed.
- Every message across a process boundary has a versioned schema validated with zod on receipt.
- Long operations are cancellable end to end with `AbortSignal` (FR-REQ-07-2, runner Stop).

### 4.2 CLI

The CLI is a Node program (`apiclient`) with its own composition root. It loads the same core packages, opens the same database file (or works on files only, FR-CLI-02-4), and runs executor, sandbox and mock host as child processes or worker threads with the same contracts as the app. Packaged CLI binaries use the Node line bundled by Electron (24.22.3 today); the npm distribution supports Node 24 LTS and Node 26 LTS, and CI runs the parity suite on both. It has a `daemon` mode that runs scheduled runs while the desktop app is closed (FR-RUN-05-3), installable as a per-user OS service (launchd on macOS, systemd user unit on Linux, Task Scheduler on Windows).

### 4.3 Editor extension

The VS Code extension (F-INT-02) runs in the editor's extension host (Node). It reuses the core packages through the same application interfaces and opens the same database or a folder-synced workspace. Its UI uses the editor's webview API with the same React components where possible.

### 4.4 Concurrency between app, CLI and extension

Several processes may use the same database file (NFR-REL-03): SQLite in WAL mode allows many readers and one writer at a time; every writer uses `BEGIN IMMEDIATE` transactions with a busy timeout and retries with bounded back-off; a change-notification table plus the file's data-version check lets the app refresh views after writes made by another process (FR-APP-11-2).

---

## 5. Code organisation

### 5.1 Repository layout (monorepo)

```
api-client/
  apps/
    desktop/            Electron app: main/, preload/, renderer/ (composition roots only + UI)
    cli/                CLI entry point, command definitions, output formatters (composition root)
    vscode-extension/   Editor extension (composition root + webview UI)
  modules/              Feature modules (business capability), each with domain/ application/ adapters/
    profiles/           Profiles, guest session, sign-in, encryption keys        (F-ACC-*)
    workspaces/         Workspaces, element tree, trash, changelog, documents    (F-WS-01, F-COL-*)
    requests/           Request model, editing rules, history                    (F-REQ-*, F-HIS-01)
    variables/          Scopes, resolution, dynamic variables                    (F-VAR-*)
    vault/              Secrets, allowed domains, external vault connectors      (F-VLT-*)
    auth/               Authorization types (registry), OAuth 2.0 token manager  (F-AUTH-*)
    network/            Cookies, certificates, proxy settings                    (F-NET-*)
    execution/          Request pipeline, protocol port and registry             (F-REQ-07, Section 8)
    protocols/          One sub-module per protocol adapter (http, graphql, grpc, websocket,
                        socketio, mqtt, kafka, mcp, data, sse, uds)              (F-PROT-*)
    scripting/          Sandbox host, pm API bridge, packages, console           (F-SCR-*)
    runner/             Collection runs, data files, schedules, reporters        (F-RUN-*)
    performance/        Load profiles, virtual users, metrics                    (F-PERF-01)
    datasets/           Data sources, views, SQL                                 (F-DATA-*, F-PROT-13)
    mocks/              Example matching, code mocks, scenarios, simulations     (F-MOCK-*)
    design/             Specifications, validation, generation, sync             (F-DES-*)
    docs/               Documentation model, export                              (F-DOC-*)
    interop/            Importers, exporters, code generators (registries)       (F-IO-*, F-REQ-10, F-REQ-11)
    folder-sync/        File format, manifest, watcher, lint (FMT rules)         (F-IO-04, F-COL-06)
    capture/            Proxy, interceptor bridge, embedded browser tool         (F-CAP-*)
    flows/              Flow model, blocks registry, FQL, local run              (F-FLOW-01)
    library/            Ready-made collections of real APIs, contract validation (F-DEMO-01)
    settings/           Typed settings with defaults and overrides               (F-APP-07)
    search/             Search index and queries                                 (F-APP-04)
    security/           Secret detection, masking                                (F-SEC-01, GR-28)
  platform/             Generic, business-free infrastructure shared by modules
    storage/            SQLite connection, migrations, unit of work, codegen types
    crypto/             Key derivation, envelope encryption helpers
    ipc/                Typed IPC contracts and router
    process/            Utility-process supervision, message channels
    logging/            Structured logging with redaction
    i18n/               Message catalogues
    testing/            Test utilities, contract-test harness, fixtures (dev only)
  ui/                   Design system: tokens, primitives, layout, editor wrapper (React)
  tools/                Repository scripts (make targets, codegen, parity check)
  docs/                 business-requirements.md, architecture.md, ADRs, developer guide
```

### 5.2 Inside a module

```
modules/<name>/
  domain/        entities, value objects, domain services, domain events, errors — pure TypeScript
  application/   use cases (commands and queries), ports (interfaces this module needs), DTOs
  adapters/      implementations of ports: storage repositories, network clients, file system, OS
  index.ts       the module's public application interface (the only import allowed from outside)
```

### 5.3 Dependency rules (enforced by dependency-cruiser in `make precheck`)

| Rule | Detail |
|---|---|
| R1 Inward dependencies | `domain` imports nothing outside its module's `domain` and pure shared types; `application` imports its `domain` and ports; `adapters` import `application`, `domain` and `platform` |
| R2 Module boundary | A module imports another module only through that module's `index.ts`, never its internals |
| R3 No cycles | No cycle between modules or files |
| R4 Platform is business-free | `platform/*` never imports `modules/*` |
| R5 Front ends are thin | `apps/*` import module public interfaces and `ui/`; they contain composition, presentation and argument parsing only |
| R6 Renderer isolation | Renderer code imports only `ui/`, IPC contracts and presentation code; never Node built-ins, Electron main APIs or `platform/storage` |
| R7 Third-party containment | A protocol, storage or format library is imported only by the adapter that wraps it |
| R8 Test code | Production code never imports `platform/testing` or test files |

### 5.4 Composition roots

There is exactly one composition root per process type (engineering principles Section 2): desktop main, each utility process entry, CLI entry, extension entry. Composition creates adapters, injects them into use cases, and registers plug-ins in registries. No module creates its own dependencies; no service locator is used inside modules.

---

## 6. Design patterns used on purpose

Patterns are used only where they remove a concrete problem (KISS); each is tied to a requirement.

| Pattern | Where | Problem it removes | Requirement |
|---|---|---|---|
| Ports and adapters (hexagonal) | Every module | Business rules independent of SQLite, Electron, network libraries; testable without I/O | Engineering principles 1 (D), 2 |
| Strategy + registry (plug-in contract) | Protocols, auth types, importers, exporters, code generators, reporters, lint rule sets, dynamic variables, Flow blocks, vault connectors, data source types | Adding a variant adds one implementation and one registry entry; callers never grow a `switch` (open/closed) | D5; engineering principles 1 (O) and 10 (contracts the compiler enforces) |
| Pipeline (ordered stages) | Request execution (Section 8) | One clear order of variable resolution, scripts, auth, sending, recording, identical in app and CLI | FR-SCR-02-1, PR-03 |
| State machine | Session lifecycle (guest, signed in, locked), save-guest-to-profile, sign-in, import wizard, runner, performance run, scheduled run, mock lifecycle, OAuth 2.0 browser flow | Explicit allowed transitions, resumable flows, steps return the id of the next step (engineering principles 10); the OAuth redirect return is its own step | F-ACC-*, F-RUN-*, F-AUTH-08 |
| Command + unit of work | Every change to elements | One transaction per user action; each command records a changelog entry and an undo record | F-COL-04, GR-17, FR-APP-04-4 (undo of replace) |
| Repository | Storage access per aggregate | Queries live in one place per aggregate, typed by generated schema types | Engineering principles 2 |
| Domain events + in-process event bus | Element changed, request sent, run finished, schedule failed | Search index, history, notifications and UI refresh react without the writer knowing them | F-APP-04, F-HIS-01, F-APP-10 |
| Supervisor | Utility processes and services | Restart with back-off, health checks, clean shutdown | D9 |
| Anti-corruption layer | Around postman-runtime, postman-sandbox, postman-collection | Postman's object model does not leak into API Client's domain; a library upgrade changes one adapter | D1, R7 |
| Envelope encryption | Secrets | A per-profile data key encrypts fields; the password only wraps the key, so a password change does not re-encrypt all data | GR-13, FR-ACC-05-2 |
| Observer (UI) | TanStack Query invalidation on domain events | Views refresh after writes from any process | FR-APP-11-2 |

Patterns explicitly **not** used now (YAGNI): a public third-party plug-in system, microservices, an event-sourced store, a generic repository base class, dependency-injection containers with reflection. Each would add cost without a current second user; Section 15.2 says when one of them would be justified.

---

## 7. Core domain model

The domain mirrors the element model of BR Section 5. Key aggregates and their invariants:

| Aggregate | Root and contents | Main invariants |
|---|---|---|
| Profile | Profile (temporary flag for guests), credentials (hash), wrapped data keys, settings | Username unique (case-insensitive); exactly one data key per profile; a temporary profile cannot be signed into |
| Workspace | Workspace, documents, globals, environment list | At least one workspace per profile (GR-22); names unique per profile |
| Collection | Collection → folders → requests → examples; collection auth, scripts, variables | Tree without cycles; child order explicit; a request's protocol is fixed after first save (FR-REQ-01-4) |
| Environment | Variables with initial/current values, secret flag, colour | Variable names unique per environment |
| Vault | Secrets with allowed domains, enabled flag, external link | Values always encrypted; resolution only for allowed domains (FR-VLT-02-2) |
| Run | Run configuration, iterations, results | Results append-only; a run belongs to one collection and one workspace |
| Specification | Files, root file, linked collections | Exactly one root file; references resolvable or reported |
| Mock / Simulation | Definition, scenarios, state | Port unique among running mocks; one default scenario |
| Dataset | Sources, views | View SQL validated; source credentials stored as secrets |
| Flow | Blocks, connections, snapshots | Connections type-compatible; one start block per trigger |

Identifiers: every element has a UUID version 7 (time-ordered, collision-safe across profiles and imports), generated in the domain. Imported elements keep their source IDs in a separate field for round-trip export (NFR-REL-04).

---

## 8. Request execution pipeline

All protocols and all front ends use one pipeline (D2). Stages are small single-responsibility units composed in order; protocol-specific behaviour lives behind the protocol port.

```
 Send / Run / CLI request
        |
        v
 1. Snapshot        freeze the request, its ancestors (auth, scripts, variables), environment, globals, settings
 2. Resolve scope   build the variable scope chain: local > data > environment > collection > global (FR-VAR-01-2)
 3. Pre-request     run collection -> folder(s) -> request pre-request scripts in the sandbox (FR-SCR-02-1)
 4. Resolve values  substitute {{variables}}, {{$dynamic}}, {{vault:key}} (allowed domains checked)
 5. Authorize       auth strategy from the auth registry adds headers/params/signatures (F-AUTH-*)
 6. Network policy  proxy, certificates, cookie jar, TLS options, timeouts, redirects (F-NET-*, F-REQ-06)
 7. Execute         protocol adapter sends and streams the response (cancellable, bounded memory)
 8. Post-response   run collection -> folder(s) -> request post-response scripts; collect test results
 9. Record          history entry, console events, cookies saved, variables persisted per run settings
10. Present         result events streamed to the caller (UI, runner, CLI reporter)
```

Protocol port (simplified contract):

```ts
interface ProtocolAdapter<Req, Session> {
  readonly id: ProtocolId;                       // 'http' | 'grpc' | 'mqtt' | ...
  readonly capabilities: ProtocolCapabilities;   // runner support, streaming, scripts hooks, auth types
  validate(request: Req): ValidationResult;
  execute(request: ResolvedRequest<Req>, ctx: ExecutionContext): AsyncIterable<ExecutionEvent>;
  open?(request: ResolvedRequest<Req>, ctx: ExecutionContext): Promise<Session>; // long-lived: WS, MQTT, gRPC streams, Kafka, MCP
}
```

- HTTP (including GraphQL over HTTP, SOAP, Unix sockets and named pipes, server-sent events) is executed by **postman-runtime** behind the HTTP adapter, which keeps Postman's exact request building, auth helpers and script hooks.
- Other protocols use their adapters (Section 3.2) and call the sandbox through the same scripting port with protocol-specific hooks (gRPC: before invoke, on message, after response; Kafka: before/after produce, before consume, on message, after consume; MCP: before/after connect, after response, after disconnect; webhooks: on event, after response).
- Every adapter passes the same **contract test suite** (engineering principles Section 1, L; Section 5, contract tests): cancellation, timeouts, error mapping, streaming events, secret masking in events, bounded memory with large payloads.
- Large responses beyond the configured maximum stream to a temporary file; the UI receives a handle, not the bytes (FR-RES-02-7).
- Timing phases (FR-RES-01-2) are measured by the adapter and reported as events.

---

## 9. Script sandbox

| Aspect | Design |
|---|---|
| Engine | postman-sandbox (Postman's `pm` implementation) hosted in the dedicated sandbox utility process (CLI: child process or worker with the same contract) |
| Isolation | No Node integration for user code beyond what postman-sandbox exposes; no file system, process, or database access (GR-29); outbound requests only via `pm.sendRequest` / `pm.execution.runRequest`, which go back through the executor and therefore through proxy, certificate and vault-domain rules |
| Limits | Per-script timeout (setting), memory limit for the process, maximum console output per run; on breach the process is terminated and restarted, and the script fails with a clear error |
| Vault access | Script access to `pm.vault` only after the user's grant (collection or workspace scope, FR-VLT-02-3); the grant is checked in the main process, never inside the sandbox |
| Packages | Package library code and external `npm:`/`jsr:` packages resolved by the main process, cached locally (FR-SCR-07-5) and passed to the sandbox as code; size and syntax limits enforced before execution (FR-SCR-07-4) |
| Libraries | The library set of FR-SCR-02-5 is provided by postman-sandbox; decisions OD-05 and OD-06 of the BR (deprecated libraries, legacy syntax) are applied as sandbox configuration |
| Console | `console.*` calls stream to the Console with masking (GR-28) |
| Visualizer | `pm.visualizer.set` output is rendered in an untrusted view (Section 14.3), never in the main UI document |

---

## 9a. Feature engines (added by the audit)

The audit found that several BR features need an engine of their own beyond the request pipeline. Each lives in its module, behind ports, with contract tests.

| Engine | Module | Design | BR |
|---|---|---|---|
| Flows runtime | `modules/flows` | A graph executor: validates the block graph, topologically schedules blocks, passes typed values along connections, supports loops (Repeat, For, Collect) with iteration limits, delays and conditions; every block type is a registry entry implementing a `BlockExecutor` port. Request blocks call the request pipeline (Section 8). Flows Query Language is implemented as an interpreter in the domain layer (pure, fully unit-tested). TypeScript in Evaluate blocks is transpiled with the TypeScript compiler API and executed in the script sandbox (Section 9), never in the main process | F-FLOW-01 |
| Dataset engine | `modules/datasets` | File sources (CSV, JSON, NDJSON, spreadsheets) are queried with embedded DuckDB (LTS line); Postgres, MySQL and SQL Server through their Node drivers; JDBC sources through a separate Java 25 bridge process that receives the query and returns rows as a stream; SSH tunnels by the Node standard library; credentials from the vault. Views are SQL validated before saving; results are paginated and bounded | F-DATA-*, F-PROT-13 |
| Format engine (import/export) | `modules/interop` | One `Importer` and one `Exporter` port; one registry entry per format: Postman v2.0/v2.1/v3 and data dumps, OpenAPI 2/3.x, AsyncAPI, protobuf, GraphQL, WSDL, RAML, Smithy, cURL, HAR, Insomnia, Hoppscotch, Thunder Client, SoapUI/ReadyAPI, JMeter. Every importer returns the same intermediate model plus a list of unsupported items (FR-IO-01-3, NFR-COMP-01) | F-IO-*, F-DES-01 |
| Code snippet engine | `modules/interop` | postman-code-generators behind a `SnippetGenerator` port; generators added by the project (grpcurl, API Client CLI) are extra registry entries | F-REQ-10 |
| Mock engine | `modules/mocks` | Example-matching algorithm in the domain (pure, scored as in FR-MOCK-02-1); code mocks executed in the script sandbox; HTTP servers in the mock host process; scenarios as a decorator chain (delay, error, rate limit, chaos) | F-MOCK-* |
| Load generator | `modules/performance` | Virtual users scheduled across worker threads in the perf process; each virtual user runs the request pipeline in a lightweight mode (no UI events, sampled logging); metrics aggregated with fixed-memory histograms (percentiles without storing every sample); load profiles as pure functions of time | F-PERF-01 |
| Capture | `modules/capture` | mockttp-based proxy with the installation CA; filters as composable predicates; browser extension (Manifest V3) talking to a native-messaging host that forwards to the capture process; the embedded browser tool is an Electron `WebContentsView` in its own session partition with network events forwarded to the capture module | F-CAP-* |
| Specification engine | `modules/design` | Parsers per format behind a `SpecParser` port; Spectral for rules; generation and two-way sync between specifications and collections as pure diff-and-apply functions with a preview | F-DES-* |
| Documentation renderer | `modules/docs` | Markdown rendering with sanitisation; a static-site exporter producing self-contained HTML with no scripts from untrusted content | F-DOC-* |

---

## 10. Data architecture

### 10.1 Database file

- One SQLite database file per installation (GR-16), default location per operating system (application-data folder), changeable through settings, `--db` option or `APICLIENT_DB` environment variable.
- Connection settings on open: `journal_mode=WAL` (concurrent readers with one writer), `foreign_keys=ON`, `secure_delete=ON` (deleted content overwritten, required for guest data and secrets), `busy_timeout` set, `synchronous=NORMAL` in WAL mode (durable on commit at the transaction boundary SQLite guarantees for WAL), `temp_store=MEMORY` where memory allows.
- Network file systems are detected and warned about (NFR-OPS-04).

### 10.2 Logical schema (main tables)

| Area | Tables (logical) | Notes |
|---|---|---|
| Identity | `profile`, `profile_key`, `profile_setting`, `app_session` | `profile.is_temporary` marks guest sessions; `profile_key` holds the wrapped data key(s) (password-wrapped, recovery-wrapped, keychain-wrapped) |
| Workspace tree | `workspace`, `collection`, `folder`, `request`, `example`, `element_order` | Every row has `profile_id` and `workspace_id`; foreign keys with cascade inside a profile |
| Variables | `environment`, `variable`, `globals` | Secret values stored encrypted |
| Vault | `vault_secret`, `vault_grant`, `vault_connector` | Values encrypted; grants per collection or workspace |
| Network | `cookie`, `certificate`, `header_preset`, `proxy_setting` | Passphrases encrypted |
| History and runs | `history_entry`, `run`, `run_result`, `schedule`, `schedule_run`, `perf_run`, `perf_metric` | Append-only; retention settings |
| Design and docs | `specification`, `spec_file`, `component_file`, `ruleset` | |
| Mocks | `mock`, `mock_scenario`, `mock_log`, `simulation`, `mock_server` | Logs bounded with retention |
| Datasets and flows | `dataset`, `data_source`, `dataset_view`, `flow`, `flow_snapshot` | Source credentials encrypted |
| Scripting | `package`, `package_version`, `external_package_cache` | |
| Change tracking | `changelog_entry`, `undo_record`, `trash_item`, `change_notice` | Supports F-COL-04 and cross-process refresh |
| Files | `embedded_file` (BLOB) | Optional embedded request files (FR-REQ-09-4) |
| Search | `search_index` (FTS5 virtual table) | Updated by the indexer from domain events |
| Folder sync | `sync_binding`, `sync_state` | Folder path, manifest hash, per-element file hashes |
| Meta | `schema_migration` | Applied migrations with checksums |

Large, free-form parts of an element (body, scripts, auth configuration, protocol-specific settings) are stored as JSON text columns validated by zod schemas in the adapter, with a `schema_version` per JSON document so formats can evolve. Columns that are filtered, sorted, joined or uniquely constrained are real columns with indexes.

### 10.3 Profile scoping and guest sessions

- Every query of profile data is built by repository functions that require a `ProfileScope`; there is no repository method without it (prevents cross-profile leaks by construction, GR-11). A contract test asserts that every repository method filters by profile.
- A guest session is a row in `profile` with `is_temporary = 1` and an in-memory data key that is never written to disk (BR FR-ACC-01-1).
- Saving a guest session into a new profile: one transaction re-assigns `profile_id` of every row, re-encrypts encrypted values with the new profile's key, and deletes the temporary profile (FR-ACC-04-1). Into an existing profile: the same, plus conflict resolution per GR-07 computed before the transaction and applied inside it.
- Ending a guest session deletes the temporary profile with cascade; `secure_delete` overwrites the content.
- Startup recovery: temporary profiles left by a crash are listed; the user may recover the last one once (OD-03) or they are deleted.

### 10.4 Encryption

| Item | Design |
|---|---|
| Data key | One random 256-bit key per profile |
| Wrapping | The data key is wrapped (AES-256-GCM) by a key-encryption key derived from the password with a memory-hard KDF (Argon2id where the bundled Node provides it, otherwise scrypt; spike S-04 confirms in Electron 45 / Node 24.22.3), with per-profile salt and stored parameters |
| Recovery | A second wrap with a key derived from the recovery key (FR-ACC-02-3, OD-02) |
| Stay signed in | A third wrap protected by Electron `safeStorage` (OS keychain) when the user chooses it |
| Field encryption | AES-256-GCM per value, random nonce, associated data = table + column + row id (prevents moving ciphertext between rows) |
| Password change | Re-wraps the data key only (FR-ACC-05-2) |
| In memory | Data keys kept only in the main process and zeroed on lock or sign-out; never sent to the renderer or the sandbox |
| Exports | Secrets excluded by default; included only on explicit choice, then encrypted with a user passphrase (FR-VLT-03-1) |

### 10.5 Migrations

- Forward-only, numbered SQL migration files, each with a checksum recorded in `schema_migration`; the application refuses to start if an applied migration's checksum differs.
- Before migrating, the database is backed up with SQLite's online backup API next to the file (GR-18); a failed migration restores the backup.
- A newer database opened by an older app is refused with a message (GR-18).
- Kysely types are regenerated from the migrated schema by one command (`make codegen`); generated files are never edited (engineering principles Section 2) and CI fails if they are stale.
- Every migration has an integration test on a copy of a database created by the previous release (upgrade path) and checks query plans of hot queries (no full scans on large tables, engineering principles Section 5).

### 10.6 Write path and consistency

- All writes go through application commands executed in a unit of work: one SQLite transaction per user action, including the changelog entry, undo record and change notice (GR-17).
- In the desktop app the main process is the single writer; utility processes send write commands to it. The CLI and the extension write directly with `BEGIN IMMEDIATE` and busy-timeout retries (Section 4.4).
- Reads use prepared statements; list queries are always paginated or bounded (engineering principles Section 1, bounded by default).

### 10.7 Folder sync (Git)

- The folder format (collection-as-files, manifest, environments, specifications, datasets, flows) is a separate adapter (`modules/folder-sync`) that maps elements to files and back, with the FMT lint rules (FR-COL-06-4).
- Writes to files follow database commits (database remains the source of truth, GR-21); file changes on disk are detected by a watcher in the indexer process, parsed, validated, and offered as a pull with conflict resolution.
- File writes are atomic (write to temporary file, then rename) so Git never sees half-written files.

### 10.7a Database maintenance (added by the audit)

- `auto_vacuum=INCREMENTAL` set at database creation, and incremental vacuum after large deletes (guest session end, history retention), so that the file shrinks and deleted pages do not accumulate; together with `secure_delete` this keeps deleted secrets off disk.
- `PRAGMA optimize` on close; `PRAGMA integrity_check` available from Settings > Data and `apiclient db check`.
- FTS index rebuild command for recovery.
- Database size, page counts and largest tables shown in Settings > Data.

### 10.8 Backup, export and retention

- Backup and restore use the SQLite online backup API (consistent while the app runs) from Settings and `apiclient db backup|restore` (GR-20).
- Retention settings bound history, mock logs, run results and trash (defaults in settings; OD-10).

---

## 11. User interface architecture

### 11.1 Renderer and IPC

- The renderer is a React single-page application per window with `contextIsolation`, `sandbox`, no `nodeIntegration`, a strict Content Security Policy, and no remote content.
- The preload script exposes one typed API object through `contextBridge`. Each IPC channel is declared once in `platform/ipc` with a zod schema for request and response; the main process validates every message and the sender frame before acting.
- Data flows: queries return DTOs (never domain objects with behaviour); commands return results or typed errors; domain events stream to the renderer and invalidate TanStack Query caches.

### 11.2 UI structure

| Layer | Content |
|---|---|
| `ui/` design system | Tokens (colour, spacing, typography, method colours), primitives (buttons, inputs, tables, tabs, dialogs, menus), layout (header, sidebars, workbench, footer), CodeMirror editor wrapper, virtualised list and table |
| Feature views (`apps/desktop/renderer/features/*`) | One folder per feature area matching the modules (request editor, response viewer, collections sidebar, environments, runner, mocks, design, flows, settings, …). Container components talk to IPC through hooks; presentational components are pure |
| Flows | XState machines for multi-step flows (start screen, sign-in, save guest session, import, runner, OAuth 2.0 token flow) |
| App shell | Tabs (preview and permanent, unsaved markers, restore), command palette, search, shortcuts registry, theme switching, i18n |

Rules: presentational components contain no data loading or business rules (engineering principles Section 1, S); every list or table that can be large is virtualised; every async view models loading, empty, error and success states (BR NFR-UX-05); every interactive element has an accessible name and keyboard access (NFR-UX-01, NFR-UX-02); stable `data-testid` selectors for end-to-end tests.

### 11.3 Shortcuts, commands, i18n, themes

- One command registry: every user action is a command with an id, a label key, a default shortcut per OS, and an enablement condition. Menus, the command palette and shortcuts read the registry (DRY; F-APP-04, F-APP-05).
- Text is externalised in message catalogues (ICU message format) from the start (NFR-L10N-01).
- Themes are token sets; the OS appearance is followed by default (F-APP-06).

---

## 12. Local services

| Service | Process | Lifecycle | Requirements |
|---|---|---|---|
| Mock servers and simulations | Mock host | Started by the user or the runner; stopped on request or app exit unless "start on launch" | F-MOCK-* |
| Capture proxy, HTTPS interception, webhook listeners, browser-extension bridge | Capture | Started per session; root CA generated once per installation and stored in the profile data folder | F-CAP-*, F-PROT-10, NFR-SEC-07 |
| Scheduler | Main (app open) or CLI daemon (app closed) | A single scheduler instance per database is guaranteed by a lease row in the database; missed runs recorded | F-RUN-05 |
| Performance generator | Perf | One run at a time; worker threads per CPU core; resource sampling | F-PERF-01 |
| Folder watcher and indexer | Indexer | Always on while the app runs | F-IO-04, F-APP-04 |
| OAuth 2.0 callback listener | Executor | Bound to localhost for the duration of a token flow | F-AUTH-08 |

All listening services bind to `127.0.0.1` by default; binding to other interfaces (needed for phone capture) is an explicit user choice with a visible indicator.

---

## 13. CLI architecture

| Aspect | Design |
|---|---|
| Entry and parsing | `apps/cli` with commander (15.1.0, MIT); each command group maps to a module's application interface; no business logic in commands |
| Output | Formatter per output mode: human (tables, colours), `--json` (stable, versioned schemas), reporters for runs (`cli`, `json`, `junit`, `html`) implemented once in `modules/runner` and shared with the app's export (F-RUN-02, F-CLI-03) |
| Exit codes | One table of exit codes per command, defined in code and documented from the same source (F-CLI-01-4) |
| Non-interactive | Detected from TTY and `--yes`; prompts never block CI (FR-CLI-01-5) |
| Sessions | Profile sign-in shares the database; `--guest` creates a temporary profile removed at exit (F-CLI-02) |
| Distribution | npm package; standalone binaries per OS and architecture; container image (FR-CLI-01-1). Single-file binaries with a native SQLite module are confirmed in spike S-06 |
| Newman compatibility | An alias command maps Newman's options to the run command (FR-CLI-01-6); verified by a test suite of Newman invocations |
| Parity | The parity test suite runs the same collections through the app's executor path and the CLI and compares results (NFR-Q-02) |

---

## 14. Security architecture

### 14.1 Threat model (summary)

| Threat | Source | Control |
|---|---|---|
| Malicious script in an imported collection reads files, secrets or other profiles | Third-party collections | Sandbox process without file system or database (Section 9); vault grants; working-directory rule (FR-REQ-09-3) |
| Secret sent to an attacker's host by a crafted request | Third-party collections | Vault allowed domains enforced at resolution (FR-VLT-02-2); secret detection on export (F-SEC-01) |
| Script or HTML in a response executes with app privileges | Responses, visualizers, documentation | Untrusted views (Section 14.3) |
| Another local user reads a profile | Shared computer | Envelope encryption (Section 10.4); profile lock |
| Compromised dependency | Supply chain | Lockfile, provenance and audit, install-script allowlist, SBOM (Section 14.4) |
| Tampering with the app binary or running it as plain Node | Local attacker | Code signing, Electron fuses, ASAR integrity (Section 14.2) |
| Exposure of local listeners | Mock, capture, webhook | Bind to localhost by default; explicit opt-in for other interfaces |
| Leak of secrets through logs, Console, reports, crash data | Normal operation | Central redaction in `platform/logging` and in every reporter (GR-28) |

### 14.2 Electron hardening

Following the Electron security checklist (https://www.electronjs.org/docs/latest/tutorial/security):

- `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, `webSecurity: true` for every window; no `remote` module; no `allowRunningInsecureContent`.
- Strict Content Security Policy for the app UI; app content loaded from the packaged bundle through a custom protocol, never from the network.
- Validate the sender of every IPC message; expose only explicit, typed functions through `contextBridge`.
- Deny navigation and new windows by default; open external links only in the system browser after URL validation.
- Permission request handler denies all permissions by default.
- Fuses set at package time with @electron/fuses: disable `RunAsNode`, disable `NODE_OPTIONS` and `--inspect` arguments, enable cookie encryption, enable embedded ASAR integrity validation, only load the app from ASAR.
- Keep Electron on a supported major version (Section 17.4).

### 14.3 Untrusted views

HTML response preview, visualizer output, Markdown documentation preview and the embedded browser tool run in separate sandboxed views: no preload, dedicated session partition, `sandbox` iframe attributes without `allow-same-origin` for previews, no access to IPC. Their only channel to the app is a narrow, validated `postMessage` for the visualizer's `pm.getData`.

### 14.4 Supply chain and code

- pnpm lockfile committed; installs in CI use the frozen lockfile; dependency install scripts disabled except an explicit allowlist (native modules such as better-sqlite3 and the Kafka client).
- Dependency audit and licence check in `make verify`; SBOM (CycloneDX) generated for every release.
- Gitleaks secret scan in `make precheck` (Workspaces tool).
- Code signing: Windows (Authenticode), macOS (Developer ID signing and notarization), Linux packages signed; update metadata signed (electron-updater verifies signatures).

---

## 15. Quality attributes

### 15.1 Performance

| Budget (BR) | Architectural measure | How it is verified |
|---|---|---|
| Start under 3 s with 10,000 requests (NFR-PERF-01) | Lazy-load feature bundles; main process opens the database and serves the first view from indexed queries; utility processes start on demand | Startup benchmark in CI on each OS with a seeded 10,000-request database |
| Tab and environment switching under 100 ms (NFR-PERF-02) | Element data cached in TanStack Query; small DTOs; no re-render of unaffected views | Interaction benchmarks in end-to-end tests |
| Request overhead under 10 ms (NFR-PERF-03) | Prepared snapshot of ancestors, cached compiled variable templates, no sandbox start when no script exists | Micro-benchmark of the pipeline without network |
| 10 MB JSON response responsive (NFR-PERF-04) | Response streamed by the executor; pretty-printing and folding in CodeMirror's viewport rendering; JSONPath filtering in a worker | Benchmark with generated payloads |
| Search under 200 ms (NFR-PERF-05) | SQLite FTS5 index maintained by the indexer | Query benchmark on the seeded database |
| 10,000-request runs with bounded memory (NFR-PERF-06) | Results streamed to the database in batches; responses persisted only when "persist responses" is on | Memory ceiling assertion in an integration test |
| Load generation honest about limits (NFR-PERF-07) | Perf process samples CPU and memory; warns before saturation | Performance-run self-test |

Benchmarks run in `make verify` with thresholds; a regression beyond the threshold fails the build.

### 15.2 Maintainability and extensibility

- **Adding a protocol, auth type, importer, exporter, code generator, reporter, data source, vault connector or Flow block** = one new implementation of the module's port + one registry entry + its contract tests. No existing caller changes (open/closed, engineering principles Section 10, contracts the compiler enforces).
- **Formats evolve** through `schema_version` on JSON documents and numbered migrations (Section 10).
- **Libraries are contained** behind adapters (R7); replacing postman-runtime, a protocol library or the SQLite driver touches one adapter and its contract tests.
- **Public extension points for third parties** (plug-in API) are not built now (YAGNI). They become justified when a second, external user needs one; then the existing registries are exposed through a versioned plug-in API defined by an ADR.
- **Hotspot and refactor rules** of the engineering principles (Section 3b) apply from the first commit.

### 15.3 How deferred features attach

| Deferred group (BR) | Attachment point prepared by this architecture |
|---|---|
| Cloud sync, team workspaces, sharing, comments, forks (F-ACC-06, F-WS-02, F-COLLAB-*, F-COL-07) | Changelog entries with stable UUIDv7 element ids and per-element versions make a sync adapter possible; workspaces already carry ids independent of the database |
| Hosted mocks, monitors, scheduled cloud runs (F-MOCK-07, F-MON-01, F-RUN-05 cloud part) | Mock host and runner are process-independent services with serialisable definitions; the same definitions can run on a server |
| Platform REST API (F-PAPI-01) | Application interfaces are already transport-agnostic (used by IPC, CLI and extension) |
| AI features (F-AI-*, F-PROT-12, F-DES-09, Flow AI blocks) | A protocol adapter for AI requests; an `AssistantPort` would call application interfaces with user approval of diffs; the CLI's `--json` and `describe` output serve coding agents |
| Governance, Insights, reports, SDK and CLI generators, integrations, administration | Separate services in the future; none requires changes to the local core beyond new adapters |

### 15.4 Reliability

- Transactions per user action; crash-safe writes (GR-17, NFR-REL-01).
- Unsaved tab content of profiles journaled to the database every few seconds and on blur, restored after a crash.
- Utility processes supervised and restarted with back-off; a crashed protocol adapter fails only its request with a clear error.
- Import/export round-trip tests with a corpus of real collections (NFR-REL-04).

### 15.5 Diagnostics (added by the audit)

- Logs: pino JSON logs per process, rotated by size and count, with a redaction list shared with the Console and reporters (GR-28); log level configurable.
- Crash reports: Electron's crash reporter with uploading disabled; minidumps stay local and can be attached to the diagnostics export (FR-APP-09-3).
- No telemetry unless the user opts in (GR-27); if opted in, the event schema is documented and contains no request data.
- Managed installations read a policy file (proxy, certificates, update policy, telemetry off) from an OS-specific location before user settings (NFR-OPS-03).

---

## 16. Engineering standards

The rules of `standards/engineering-principles.md` apply without exception; this section makes them concrete for each language and file type in this repository. "Hard gate" means `make precheck` and CI fail; "review signal" means the reviewer asks the question the principles describe.

### 16.1 Principles (restated as they apply here)

| Principle | Concrete rule in this code base |
|---|---|
| S — single responsibility | One reason to change per file, type, function and component; a React component does not mix data loading, form state and layout; an adapter does not contain business rules |
| O — open/closed | Variants (Section 6) are added as registry entries; no growing `switch` over protocol, auth type or format ids in callers |
| L — Liskov | Every implementation of a port passes the same contract test; fakes used in tests pass it too |
| I — interface segregation | Ports are small and split into read and write interfaces where both exist (for example `RequestReader`, `RequestWriter`) |
| D — dependency inversion | Domain and application code depend on ports they own; technology is injected at the composition root |
| KISS | Standard library and framework idioms first; a pattern only where Section 6 names the problem it solves |
| YAGNI | No code for deferred features; no extension point without a second user; no dead code, including code only tests call |
| DRY | One implementation per rule or UI behaviour (for example one variable resolver used by URL, headers, body, auth and scripts; one editor component; one reporter implementation shared by app and CLI) |
| Fail early | Validate inputs at boundaries with zod and in constructors; typed errors with context; no silent catch |
| Bounded by default | Every list query paginated; every queue, retry, log, history and cache has a limit |

### 16.2 TypeScript and JavaScript

- Compiler: `strict: true` plus `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `noPropertyAccessFromIndexSignature`, `useUnknownInCatchVariables`, `verbatimModuleSyntax`, `isolatedModules`; ES modules everywhere; target the Node and Chromium versions bundled by the pinned Electron.
- No `any` (lint error); `unknown` at boundaries followed by zod parsing; no non-null assertions; exhaustive `switch` over discriminated unions with a `never` check.
- ESLint (hard gates): `complexity: 10`; typescript-eslint `strict-type-checked` and `stylistic-type-checked`; `no-floating-promises`, `no-misused-promises`, `switch-exhaustiveness-check`; import order and no cycles; `max-depth`, `max-lines`, `max-lines-per-function`, `max-params` configured as **warnings** (review signals, engineering principles Section 3).
- No suppression comments (`eslint-disable`, `@ts-ignore`, `@ts-expect-error`, `// NOSONAR`): hard gate enforced by a lint rule and a repository check.
- Async: every promise awaited or explicitly handled; cancellation through `AbortSignal` passed down; no unhandled rejections (process-level handler logs and fails tests).
- Errors: domain errors are typed classes with a stable `code` and context; adapters map library errors to domain errors (anti-corruption, Section 6).
- Public interfaces of modules documented with TSDoc.
- Formatting by Prettier (hard gate: formatted or fail).

### 16.3 React

- Function components and hooks only; `eslint-plugin-react-hooks` rules as errors; `eslint-plugin-jsx-a11y` recommended rules as errors.
- Container and presentational split; state owned at the lowest component that needs it; server state in TanStack Query, flow state in XState machines, view state in Zustand.
- No business logic or IPC calls in presentational components; IPC only through typed hooks.
- Lists over 100 items are virtualised; memoisation only where a measured render cost exists (KISS).
- Every component with interaction has tests of behaviour (Testing Library) and accessible names.

### 16.4 SQL and SQLite

- Schema in numbered migration files; `snake_case` names; singular table names; explicit primary keys; foreign keys declared; `NOT NULL` by default; `CHECK` constraints for enums; indexes named `idx_<table>_<columns>`.
- No `SELECT *` in application code; explicit columns; parameters always bound (no string-built SQL).
- Every query of profile data filtered by `profile_id` (Section 10.3).
- Every query on a table that can grow large has an index-supported plan, checked by an integration test with `EXPLAIN QUERY PLAN`.
- Hand-written SQL beyond Kysely requires a one-line recorded reason (engineering principles Section 2).

### 16.5 CSS

- CSS Modules; design tokens as CSS custom properties; no hard-coded colours or sizes outside tokens; Stylelint standard configuration with the project's token rules; contrast checked for both themes (NFR-UX-03).

### 16.6 Other file types

| Type | Standard |
|---|---|
| JSON and YAML (configuration, fixtures, folder-sync format) | Schema-validated; YAML lint; folder-sync files validated by the FMT rules |
| Markdown (docs, ADRs) | markdownlint; English (Workspaces rule for artifacts) |
| Shell scripts (`tools/`) | Bash with `set -euo pipefail`; ShellCheck clean; Workspaces script structure guide |
| Commit messages and pull requests | Conventional commit format checked by commitlint; no AI attribution in commits; English |

### 16.7 Naming and structure conventions

- Files `kebab-case.ts`; React components `PascalCase.tsx`; types and classes `PascalCase`; functions and variables `camelCase`; constants `UPPER_SNAKE_CASE` only for true constants.
- One exported concept per file where practical; tests next to the code as `*.test.ts`; contract tests in `*.contract.test.ts`.
- Module public interface only in `index.ts`.

---

## 17. Build, release and distribution

### 17.1 Builds

- Reproducible builds from a clean checkout with the frozen lockfile; version stamped from Git tags.
- Native modules (better-sqlite3, Kafka client) rebuilt for the Electron ABI for the app and for Node for the CLI, per OS and architecture, in CI.

### 17.2 Artifacts

| Platform | Desktop app | CLI |
|---|---|---|
| Windows x64, arm64 | Signed installer (per-user, no admin rights, FR-APP-08-2) and portable archive | Standalone binary, npm package |
| macOS Apple silicon, Intel | Signed and notarized DMG and ZIP | Standalone binary, npm package |
| Linux x64, arm64 | AppImage, deb, rpm | Standalone binary, npm package, container image |
| Editor | VS Code extension package | — |

### 17.3 Updates

- electron-updater with signed metadata, hosted as static files on the project's release hosting (for example GitHub Releases); automatic check optional and off when the user turns it off (GR-26, FR-APP-07-10); update downloaded in the background, installed at restart; database migrated with backup on first start (GR-18).
- Channels: stable and beta.

### 17.4 Versions and support

- Semantic versioning for the app, the CLI and the file formats.
- Tool and runtime versions pinned in one place (`package.json` engines, `.npmrc`, `pnpm` lockfile, a `versions` file read by CI) as required by engineering principles Section 4.
- Electron kept on a supported major line; a dependency update process runs at least monthly with the full `make verify`.

### 17.5 Project files required by the Workspaces standards (added by the audit)

The repository must contain, from the first commit (engineering principles Section 8; project-profile skill):

| File | Content |
|---|---|
| `AGENTS.md` | Points to `standards/engineering-principles.md` and this document; lists the make targets |
| `.ai/project.json` | Complete project profile (identity, setup, stages, tests, commit rules, branches) used by the Workspaces delivery scripts |
| `docs/developer-guide.md` | What to run when; traps (native module rebuilds, codegen, migration numbering, signing) so a fresh session needs no chat history |
| `docs/adr/` | ADR-001 to ADR-012 of Section 21 and every later decision |
| `docs/business-requirements.md`, `docs/architecture.md` | The two anchor documents |
| Baseline file for the hard gates | Empty at start; it may only shrink |
| CI workflow | Calls only the make targets (Section 18.3) |

Work follows the development flow of engineering principles Sections 6 and 7: Jira ticket from the template (business requirement, acceptance criteria, definition of done, test cases, code structure, dependencies, out of scope), an isolated worktree per ticket, `make precheck` before the pull request, independent review, merge when CI is green.

---

## 18. Quality gates, local and CI

### 18.1 Make targets (engineering principles Section 4)

| Command | Content |
|---|---|
| `make precheck` | Prettier check, ESLint (changed files), `tsc --noEmit`, dependency-cruiser rules, knip (unused), jscpd (duplication), unit tests of changed code with 100 percent line and branch coverage on changed files, commitlint, Gitleaks, generated-code freshness (`make codegen` diff), migration order and checksums |
| `make verify` | Everything CI runs: all of precheck on the whole repository, all unit and contract tests with coverage, integration tests, parity tests (app path vs CLI), compatibility corpus (Postman collections and scripts), benchmarks with thresholds, licence and audit checks, SBOM, build of all artifacts for the host OS |
| `make test` | Unit tests |
| `make test-integration` | Integration tests with real SQLite files, real local servers (HTTP, gRPC, WebSocket, Socket.IO, MQTT broker, MCP servers), a Kafka broker container, real OS keychain where available |
| `make smoke` | Start the packaged app and the CLI, send a request, run a small collection, start a mock |
| `make e2e` | Playwright tests driving the Electron app (scenario list kept in sync with screens) |
| `make sonar` | Local SonarQube scan with its quality gate (shared Workspaces instance) |
| `make codegen` | Regenerate Kysely types from migrations and IPC types from contracts |

Every target prints one digest of all failures and ends with OK or FAILED (engineering principles Section 4).

### 18.2 Hard gates

| Gate | Tool | Threshold |
|---|---|---|
| Cyclomatic complexity per function | ESLint `complexity` | at most 10 |
| Duplication | jscpd and SonarQube | no duplicated block of 100 tokens or more |
| Unused code | knip, TypeScript `noUnused*`, ESLint | none |
| Suppressions | ESLint rule + repository grep | none |
| Coverage | Vitest V8 coverage | 100 percent of lines and branches of every source file written or changed, every test passing |
| Architecture | dependency-cruiser | rules R1–R8, no cycles |
| Types | `tsc` strict | no errors |
| Format | Prettier | formatted |
| Secrets | Gitleaks | none |
| Generated code | `make codegen` diff | clean |

Review signals (never fail the build): file length, function length, parameter count, interface size, number of state hooks per component; mutation score from StrykerJS on core modules.

### 18.3 CI

- CI calls only make targets and has no check logic of its own; a parity script verifies local and CI targets match (engineering principles Section 4).
- Matrix: Windows, macOS and Linux runners; x64 on every pull request, arm64 on the main branch and releases; CLI tests on Node 24 LTS and Node 26 LTS.
- Pull requests: `make precheck` and `make verify`; releases add signing, notarization, artifact smoke tests on each OS and SBOM publication.

---

## 19. Testing strategy

| Level | Scope | Technique | Notes |
|---|---|---|---|
| Unit | Domain and application code | Vitest, no I/O, fakes that pass contract tests | 100 percent line and branch coverage |
| Contract | Every port: protocol adapters, auth strategies, importers/exporters, repositories, vault connectors, reporters, data sources | One shared suite per port; real implementations and fakes must pass | Engineering principles Section 5 |
| Integration | Adapters against real dependencies | Real SQLite files, local test servers for each protocol, broker containers, file-system sync with Git | Includes migration upgrade tests and query-plan checks |
| Compatibility corpus | Postman parity | A versioned corpus of Postman collections, environments and scripts (public examples and purpose-built cases for every `pm` API and auth type) run through API Client; results compared with recorded expected outcomes | D1, NFR-COMP-* |
| Parity | App vs CLI | The same corpus through the app's executor path and the CLI | NFR-Q-02 |
| Security | Sandbox, untrusted views, vault domains | Escape attempts, file access attempts, IPC fuzzing with invalid messages | D6 |
| End-to-end | User flows of the BR use cases | Playwright on the packaged Electron app, stable `data-testid`, no sleeps | One scenario per use case UC-* that has UI |
| Smoke | Packaged artifacts | Start, send, run, mock on each OS | After every build |
| Performance | Budgets of Section 15.1 | Benchmarks with thresholds | In `make verify` |
| Accessibility | UI | Automated accessibility checks in end-to-end tests plus manual screen-reader checks per release | NFR-UX-02 |

Every bug fix starts with a failing test (engineering principles Section 5). Flaky tests are fixed or quarantined with a ticket the same day.

---

## 20. Feasibility: risks and spikes

Each risk is resolved by a time-boxed spike before the dependent feature work starts; the outcome is an ADR.

| ID | Risk | Spike | Fallback |
|---|---|---|---|
| S-01 | Resolved by the audit: typescript-eslint 8.74.0 requires `typescript <6.1.0`; TypeScript pinned at 6.0.3 | — | Re-check monthly for TypeScript 7 support |
| S-02 | postman-runtime and postman-sandbox inside Electron 45 utility processes (Node 24.22.3): behaviour, performance, cancellation, resource limits | Run the compatibility corpus in a utility process; measure overhead | Run them in a child Node process with the same contract |
| S-03 | better-sqlite3 vs `node:sqlite` in Electron and in the CLI binaries | Benchmark and packaging test on three OS | Keep better-sqlite3 (default) |
| S-04 | Argon2id availability in the bundled Node; KDF cost tuned to about 0.5 s on a reference laptop | Measure on three OS | scrypt with documented parameters |
| S-05 | CodeMirror 6 vs Monaco for 10 MB documents, accessibility, bundle size | Benchmark on the response viewer and script editor | Monaco for script editing only, if CodeMirror's JS tooling is insufficient |
| S-06 | Standalone CLI binaries containing native modules | Build and run on six OS/arch targets | Distribute the CLI as npm package plus Node runtime bundle |
| S-07 | Kafka client native builds for all targets; GSSAPI and IAM support | Build matrix; connect to a test broker with SASL variants | Feature flags per mechanism documented |
| S-08 | Capture proxy: HTTPS interception on all OS with the generated root CA | Capture from desktop and mobile devices | Document unsupported cases |
| S-09 | Browser extension bridge (native messaging) on Chrome, Edge, Firefox, Safari | Prototype per browser | Proxy-based capture for unsupported browsers |
| S-10 | Compatibility of Postman v12 folder format (`.postman/`, YAML v3) and v3 collections, given postman-collection works on v2.x | Convert a corpus of v12 folders | Own adapter for v3 written against the published schema |
| S-11 | RAML and Smithy parsers in JavaScript: raml-1-parser was last published 2022-06-25 (unmaintained); no maintained JavaScript Smithy parser was verified | Evaluate maintained options or a converter process (Smithy's reference tooling is Java, which the Java 25 bridge already provides) | Import only through conversion to OpenAPI, documented as a limitation |
| S-12 | Load-generator capacity when every virtual user runs postman-runtime | Measure requests per second per core with the lightweight pipeline mode | A dedicated HTTP fast path for performance runs that shares request building but not the full runtime |
| S-13 | @1password/sdk is pre-1.0 (0.5.0) | Verify API stability and licence on each update | Connector marked experimental until 1.0 |
| S-14 | DuckDB native binaries for six OS/architecture targets in Electron and CLI builds | Build matrix | Query files through SQLite import for unsupported targets |

---

## 21. Architecture Decision Records to create

| ADR | Decision | Status |
|---|---|---|
| ADR-001 | Electron + TypeScript for the desktop app | Accepted (owner, 2026-11-28) |
| ADR-002 | Guest session as a temporary profile in the same SQLite file, with secure delete and startup cleanup | Accepted (owner, 2026-11-28) |
| ADR-003 | Modular monolith with hexagonal modules; dependency rules R1–R8 | Proposed |
| ADR-004 | Multi-process model (renderer, main, utility processes, CLI daemon) | Proposed |
| ADR-005 | postman-runtime for HTTP execution and auth helpers; postman-sandbox for scripts; anti-corruption adapters | Proposed (S-02) |
| ADR-006 | better-sqlite3 + Kysely with generated types; WAL; forward-only migrations with backup | Proposed (S-03) |
| ADR-007 | Envelope encryption of secrets with a per-profile data key; KDF choice | Proposed (S-04) |
| ADR-008 | CodeMirror 6 as the single editor component | Proposed (S-05) |
| ADR-009 | @confluentinc/kafka-javascript instead of kafkajs | Proposed (S-07) |
| ADR-010 | pnpm monorepo, toolchain and quality gates of Section 18; TypeScript 6.0.3 constraint; version policy V1–V6 | Proposed |
| ADR-011 | CLI distribution format | Proposed (S-06) |
| ADR-012 | Folder-sync format and Postman v12 interoperability | Proposed (S-10) |

---

## 22. Traceability: business requirements to architecture

| BR item | Architecture sections |
|---|---|
| BR-01, BR-02 (full Postman feature set) | 3.2, 8, 9, 15.2; compatibility corpus in 19 |
| BR-03, GR-01..09 (guest session) | 10.3, 11.2 (flows), ADR-002 |
| BR-04, GR-10..21 (local data, profiles, storage) | 10, ADR-006, ADR-007 |
| BR-05, NFR-PLT-* (platforms) | 3.1, 17, 18.3 |
| BR-06, PR-03 (app = CLI) | 2, 4.2, 13, 19 (parity) |
| BR-07 (interoperability) | 3.2, 10.7, modules `interop`, `folder-sync`, ADR-012 |
| BR-08, GR-26..29, NFR-SEC-* (security) | 9, 10.4, 14 |
| BR-09, GR-30 (deferred) | 15.3 |
| PR-01 (offline) | 4, 12 |
| PR-04 (compatibility) | 3.2, 8, 9, 19 |
| PR-05 (no data loss) | 10.6, 15.4 |
| PR-06 (transparency) | 8 (stage 9 Console events), 11 |
| NFR-PERF-* | 15.1 |
| NFR-REL-* | 10.5, 10.6, 15.4 |
| NFR-UX-*, NFR-L10N-* | 11 |
| NFR-COMP-* | 3.2, 13, 19 |
| NFR-OPS-* | 10.1, 17 |
| NFR-Q-* | 18, 19 |
| Feature sections 6–30 of the BR | Module map in 5.1 (each module lists the features it owns) |

Feature group to code location (every feature prefix of the BR):

| BR feature prefix | Module or application |
|---|---|
| F-ACC-* | modules/profiles, platform/crypto |
| F-ADM-* | deferred; local equivalent modules/profiles |
| F-AI-* | deferred (Section 15.3) |
| F-APP-* | apps/desktop (shell, tabs, command registry), ui/, modules/settings, modules/search |
| F-AUTH-* | modules/auth (registry; HTTP auth via postman-runtime authorizers) |
| F-BILL-* | not applicable (no billing code) |
| F-CAP-* | modules/capture |
| F-CLI-* | apps/cli (+ the modules it calls) |
| F-COL-* | modules/workspaces, modules/folder-sync |
| F-COLLAB-* | deferred (Section 15.3) |
| F-DATA-* | modules/datasets |
| F-DES-* | modules/design |
| F-DOC-* | modules/docs |
| F-EX-* | modules/workspaces (examples), modules/mocks |
| F-FLOW-* | modules/flows |
| F-UX-* | apps/desktop renderer features and `ui/` (shell refinements); modules/library for the Getting started collection |
| F-SAFE-* | modules/variables (protected flag), modules/execution (guard stage in the pipeline), apps/cli (`--allow-protected`) |
| F-DEMO-* | modules/library (catalogue packaged in the app bundle; validation in `tools/`) |
| F-GOV-* | deferred; local equivalent modules/design |
| F-HIS-* | modules/requests (history) |
| F-INS-* | deferred |
| F-INT-* | apps/vscode-extension (F-INT-02); F-INT-01 deferred |
| F-IO-* | modules/interop, modules/folder-sync |
| F-MOCK-* | modules/mocks |
| F-MON-* | deferred; local equivalent modules/runner schedules |
| F-NET-* | modules/network |
| F-PAPI-* | deferred (Section 15.3) |
| F-PERF-* | modules/performance |
| F-PROT-* | modules/protocols/*, modules/execution |
| F-PUB-* | deferred |
| F-REF-* | docs/ (published references), interop libraries |
| F-REP-* | deferred; local equivalent modules/runner results |
| F-REQ-* | modules/requests, modules/execution, modules/interop (snippets, cURL) |
| F-RES-* | modules/execution (events), apps/desktop renderer response viewer, ui/ editor |
| F-RUN-* | modules/runner |
| F-SCR-* | modules/scripting |
| F-SEC-* | modules/security, platform/logging |
| F-VAR-* | modules/variables |
| F-VLT-* | modules/vault, platform/crypto |
| F-WS-* | modules/workspaces |

---

## 23. Open points for the owner

| ID | Question | Recommendation |
|---|---|---|
| AO-01 | Where are releases hosted (needed for downloads and the update feed)? | A public GitHub repository's Releases (static, free) |
| AO-02 | Code-signing identities (Apple Developer ID, Windows signing certificate) are paid by the publisher; who holds them? | Owner decision; without them macOS and Windows show security warnings |
| AO-03 | Licence of API Client itself (open source or closed source, free in both cases) | Owner decision; affects only distribution, not this architecture |
| AO-04 | The BR open decisions OD-01..OD-11 also affect sandbox configuration (OD-05, OD-06), encryption (OD-01, OD-02) and names (OD-08) | Decide before the related modules start |

---

## 24. Audit of 2026-11-28

The owner asked for an audit of completeness and of versions, with the rule: always the latest LTS or stable version.

### 24.1 Version findings and changes

| Finding (measured) | Change made |
|---|---|
| typescript-eslint 8.74.0 (latest) declares peer `typescript >=4.8.4 <6.1.0`; TypeScript 7.0.2 is outside it | TypeScript pinned at 6.0.3 (rule V4); spike S-01 closed |
| Node.js release schedule: Node 26 (Lithium) is Active LTS since 2026-10-28; Node 24 (Krypton) is Maintenance LTS until 2028-04-30 | Electron 45.5.0 (latest stable) bundles Node 24.22.3 and Electron 46 (Node 26.13.1) is alpha, so the app stays on Electron 45; the npm CLI supports Node 24 and 26 LTS and is tested on both; app and packaged CLI move to Node 26 when Electron 46 is stable |
| Versions were missing for 28 libraries and tools (rows of Section 3.6) (updater, rebuild, notarize, virtualisation, i18n, logging, XML, WSDL, OpenAPI parser, capture proxy, certificate generation, DuckDB, database drivers, Java, vault SDKs, testing, accessibility, ESLint plugins, SBOM, licence check, Markdown lint, Gitleaks, ShellCheck, SQLite engine, Kafka and MQTT test brokers) | Added in Section 3.6 with version and licence |
| DuckDB publishes an LTS line (`lts-v1.4` = 1.4.5-r.1) beside `latest` 2.0.1-r.1 | LTS line chosen (rule V1) |
| Java: most recent LTS is 25 (Eclipse Adoptium) | Java 25 for the JDBC bridge |
| SQLite bundled by better-sqlite3 13.2.0 is 3.54.1, equal to the current release on sqlite.org | No change |
| kafkajs last published 2023-02-27 | Already replaced by @confluentinc/kafka-javascript 1.11.0 |
| postman-collection depends on @faker-js/faker 5.5.3 (current 10.6.0) | Accepted exception for Postman parity, recorded in ADR-005 |
| raml-1-parser last published 2022-06-25 | New risk S-11 |
| Electron platform support: macOS 13+, Windows 10+, supported Linux distributions | Section 3.7 |

All versions listed in Sections 3.1 to 3.6 are the npm `latest` dist-tag (or the LTS line where one exists) as of 2026-11-28, and none is a prerelease, except @1password/sdk whose only published line is 0.x (risk S-13).

### 24.2 Completeness findings and changes

| Gap found against the BR or the standards | Change made |
|---|---|
| No design for the Flows runtime, FQL and TypeScript Evaluate blocks (F-FLOW-01) | Section 9a |
| No engine for datasets: SQL over files, database drivers, JDBC (F-DATA-01, F-PROT-13) | Section 9a, DuckDB and drivers in 3.6 |
| Import/export formats without a named engine (RAML, Smithy, WSDL, HAR, JMeter, other clients) | Section 9a format engine, risk S-11 |
| Capture proxy, browser extension bridge and embedded browser without a design (F-CAP-*) | Section 9a capture engine, libraries in 3.6 |
| Load generator capacity not designed (F-PERF-01, NFR-PERF-07) | Section 9a, risk S-12 |
| Database maintenance (vacuum, integrity, size) missing | Section 10.7a |
| Logging, crash reports, managed-install policy missing | Section 15.5 |
| Project files required by the Workspaces standards (AGENTS.md, `.ai/project.json`, developer guide, ADR folder, baseline) and the development flow not stated | Section 17.5 |
| Minimum operating-system versions not stated | Section 3.7 |

### 24.3 Not verified

| Item | Why it could not be measured now | How it will be settled |
|---|---|---|
| Behaviour of postman-runtime and postman-sandbox inside Electron 45 utility processes | Needs running code | Spike S-02 |
| Argon2id availability in Node 24.22.3 as bundled by Electron | The local Node is 26.13.0 (has `crypto.argon2`); the Electron-bundled Node was not executed | Spike S-04 |
| Native builds (better-sqlite3, Kafka client, DuckDB) on all six targets | Needs the CI build matrix | Spikes S-03, S-07, S-14 |
| Version of the shared SonarQube instance | Not queried (production server, not needed for this document) | Read at project setup |
