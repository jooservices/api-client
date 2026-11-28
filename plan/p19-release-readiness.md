# P19 — Release readiness

| Item | Value |
|---|---|
| Jira type | Epic |
| Goal | API Client is installable, updatable, diagnosable and verified against every non-functional requirement on every platform; the first release ships on macOS. |
| Visible and usable at the end | Signed and notarized macOS installers (then Windows and Linux), auto-update, diagnostics export, multiple windows, final verification reports and the generated traceability with zero gaps. |
| Real test that closes the phase | The owner installs the signed macOS build on a clean machine, receives an update, exports diagnostics, works in two windows, and reviews the verification report and the traceability table. |
| Depends on | P18 P20 |
| Stories and tasks | 4 |

Read the plan rules in `README.md` first. The Definition of Done of `README.md` Section 4 applies to every item below in addition to its own criteria.

## Contents

- Story P19-S01 — Installers, signing and updates
- Story P19-S02 — Troubleshooting and diagnostics
- Story P19-S03 — Multiple windows
- Task P19-S04 — Non-functional verification

---

## Story P19-S01 — Installers, signing and updates

**Jira type:** Story (parent: Epic P19)

**BR features:** F-APP-08 Installation, update and system requirements

**Functional requirements covered:**

- FR-APP-08-1: Installers for Windows (x64, arm64), macOS (Apple silicon and Intel) and Linux (x64, arm64) in the platform-native formats; a portable archive.
- FR-APP-08-2: The app must not require administrator rights for a per-user install.
- FR-APP-08-3: Linux: no root needed to run; read/write access to the config folder; clear error if a required system library is missing.
- FR-APP-08-4: Published minimum system requirements per operating system.
- FR-APP-08-5: Documented list of hosts the app may contact (update server only) for firewall configuration; the app works fully when they are blocked.
- FR-APP-08-6: Update troubleshooting messages: "Update failed", "Update not available", with next steps.

**Non-functional requirements:** NFR-SEC-09 Signed installers and binaries on every platform.; NFR-OPS-02 Updates never require deleting user data.; NFR-PLT-03 Supported versions: the operating system versions still supported by their vendors at release time; the exact list is published with each re; NFR-PLT-04 CPU architectures: x64 and arm64 on every operating system where the vendor supports arm64.

**User stories (from the BR):**

- US-APP-08-1: As a user, I want to install API Client with the normal installer of my operating system.
- US-APP-08-2: As a user, I want to be told about updates and install them without losing data.
- US-APP-08-3: As an administrator, I want to know which network hosts the app contacts, so that I can allow them in a firewall.

**Use cases (from the BR):** UC-APP-08

**Acceptance criteria:**

1. AC-P19-S01-01: Given release builds, then installers exist for Windows x64/arm64 (signed, per-user without admin rights, portable archive), macOS Apple silicon and Intel (signed and notarized DMG and ZIP) and Linux x64/arm64 (AppImage, deb, rpm).
2. AC-P19-S01-02: Given Linux, then the app runs without root and explains a missing system library.
3. AC-P19-S01-03: Given published minimum requirements (macOS 13+, Windows 10+, supported Linux distributions), then the installer refuses unsupported versions with a message.
4. AC-P19-S01-04: Given an update on the stable or beta channel, then electron-updater 6.8.11 verifies signed metadata, downloads in the background and installs at restart; the database migrates with backup; failures keep the current version with "Update failed" or "Update not available" messages.
5. AC-P19-S01-05: Given the documented list of hosts (update server only), then the app works fully when they are blocked.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P19-S01-01 | smoke | Verifies AC-P19-S01-01. Given release builds, then installers exist for Windows x64/arm64 (signed, per-user without admin rights, portable archive), macOS Apple silicon and Intel (signed and notarized DMG and ZIP) and Linux x64/arm64 (AppImage, deb, rpm). |
| TC-P19-S01-02 | smoke | Verifies AC-P19-S01-02. Given Linux, then the app runs without root and explains a missing system library. |
| TC-P19-S01-03 | smoke | Verifies AC-P19-S01-03. Given published minimum requirements (macOS 13+, Windows 10+, supported Linux distributions), then the installer refuses unsupported versions with a message. |
| TC-P19-S01-04 | integration | Verifies AC-P19-S01-04. Given an update on the stable or beta channel, then electron-updater 6.8.11 verifies signed metadata, downloads in the background and installs at restart; the database migrates with backup; failures keep the current version with "Update failed" or "Update not available" messages. |
| TC-P19-S01-05 | smoke | Verifies AC-P19-S01-05. Given the documented list of hosts (update server only), then the app works fully when they are blocked. |
| TC-P19-S01-06 | smoke | Clean-machine install and update test per OS. |

**Code structure:**

- electron-builder 26.18.0 targets, signing and notarization (@electron/notarize 3.1.2) in the release pipeline; update feed hosting per AO-01.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P19-S01-T01 | Signing identities per AO-02. |  |
| P19-S01-T02 | Release pipeline with signing and notarization. |  |
| P19-S01-T03 | Update feed and channels. |  |
| P19-S01-T04 | Requirements check in installers. |  |
| P19-S01-T05 | Clean-machine tests. |  |

**Dependencies:** P00-S03

**Risks and spikes:** AO-01 (hosting), AO-02 (signing identities).

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P19-S02 — Troubleshooting and diagnostics

**Jira type:** Story (parent: Epic P19)

**BR features:** F-APP-09 Troubleshooting and diagnostics

**Functional requirements covered:**

- FR-APP-09-1: Menu entries: open logs folder, show developer tools, toggle hardware acceleration (applies after restart), reset app window layout.
- FR-APP-09-2: Logs rotate and never contain secrets (GR-28).
- FR-APP-09-3: A diagnostics export (version, OS, settings without secrets, recent errors) the user can attach to a bug report.

**Non-functional requirements:** NFR-OPS-01 Logs rotate, contain no secrets, and are reachable from the Help menu (F-APP-09).; NFR-OPS-03 A managed installation can ship default settings (proxy, certificates, update policy, telemetry off) through a configuration file.

**User stories (from the BR):**

- US-APP-09-1: As a user with a crash or a rendering problem, I want to find the logs and turn off hardware acceleration.
- US-APP-09-2: As an advanced user, I want developer tools for the app window.

**Use cases (from the BR):** UC-APP-09

**Acceptance criteria:**

1. AC-P19-S02-01: [e2e] Given Help > Troubleshooting, then open logs folder, developer tools, hardware acceleration toggle (after restart) and reset window layout work.
2. AC-P19-S02-02: Given logs, then they rotate and contain no secrets.
3. AC-P19-S02-03: [e2e] Given Export diagnostics, then version, OS, settings without secrets, recent errors and local crash dumps are packaged.
4. AC-P19-S02-04: Given a managed-install policy file, then its defaults (proxy, certificates, update policy, telemetry off) apply before user settings.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P19-S02-01 | e2e | Verifies AC-P19-S02-01. [e2e] Given Help > Troubleshooting, then open logs folder, developer tools, hardware acceleration toggle (after restart) and reset window layout work. |
| TC-P19-S02-02 | security | Verifies AC-P19-S02-02. Given logs, then they rotate and contain no secrets. |
| TC-P19-S02-03 | e2e | Verifies AC-P19-S02-03. [e2e] Given Export diagnostics, then version, OS, settings without secrets, recent errors and local crash dumps are packaged. |
| TC-P19-S02-04 | integration | Verifies AC-P19-S02-04. Given a managed-install policy file, then its defaults (proxy, certificates, update policy, telemetry off) apply before user settings. |
| TC-P19-S02-05 | unit | Diagnostics bundle excludes secret fields (redaction list). |

**Code structure:**

- `modules/settings`: PolicyFile reader; diagnostics exporter using platform/logging and Electron crashReporter with uploads disabled.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P19-S02-T01 | Troubleshooting menu. |  |
| P19-S02-T02 | Diagnostics export. |  |
| P19-S02-T03 | Policy file. |  |
| P19-S02-T04 | Tests. |  |

**Dependencies:** P00-S04

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P19-S03 — Multiple windows

**Jira type:** Story (parent: Epic P19)

**BR features:** F-APP-11 Multiple windows

**Functional requirements covered:**

- FR-APP-11-1: New window from the menu; each window has its own workspace and tabs; the same profile can be open in several windows.
- FR-APP-11-2: Changes saved in one window appear in the others without restart.

**Non-functional requirements:** NFR-REL-03 Concurrent use of the same database by the app (several windows) and the CLI is safe; writers never corrupt each other; the UI refreshes on 

**User stories (from the BR):**

- US-APP-11-1: As a user with two monitors, I want a second window showing another workspace, so that I can compare them side by side.

**Use cases (from the BR):** UC-APP-11

**Acceptance criteria:**

1. AC-P19-S03-01: [e2e] Given File > New Window, then a second window opens on the same profile with its own workspace and tabs.
2. AC-P19-S03-02: Given a change saved in one window or by the CLI, then the other window refreshes without restart.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P19-S03-01 | e2e | Verifies AC-P19-S03-01. [e2e] Given File > New Window, then a second window opens on the same profile with its own workspace and tabs. |
| TC-P19-S03-02 | integration | Verifies AC-P19-S03-02. Given a change saved in one window or by the CLI, then the other window refreshes without restart. |
| TC-P19-S03-03 | integration | Concurrent writes from two windows and the CLI keep data consistent. |

**Code structure:**

- Window manager in the main process; change notices broadcast to renderers.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P19-S03-T01 | Window manager. |  |
| P19-S03-T02 | Change notice broadcast. |  |
| P19-S03-T03 | Tests. |  |

**Dependencies:** P02-S06

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Task P19-S04 — Non-functional verification

**Jira type:** Task (parent: Epic P19)

**Global rules applied:** GR-02 In a guest session the user can use every in-scope feature: create workspaces, collections, folders, requests, environments, globals, vault ; GR-26 API Client sends no data anywhere except where the user's action requires it (sending a request, importing from a URL, checking for updates ; GR-30 Features marked `Deferred (cloud)` or `Deferred (AI)` are not built and not shown in the UI until the owner decides to build them. Where an 

**Non-functional requirements:** NFR-PLT-01 The desktop app runs on Windows, macOS and Linux with the same features. Platform differences are limited to native conventions (menus, shor; NFR-PLT-05 No web version is provided.; NFR-PERF-01 Cold start to a usable window in under 3 seconds on a typical developer laptop with a database of 10,000 requests.; NFR-PERF-02 Opening a request tab, switching tabs and switching environments respond in under 100 ms.; NFR-PERF-03 The overhead added by API Client to a request (building, scripts excluded) is under 10 ms.; NFR-PERF-04 The response viewer stays responsive with a 10 MB JSON body (pretty view virtualised) and can save responses up to the configured maximum si; NFR-PERF-05 Search returns first results within 200 ms for 10,000 elements.; NFR-PERF-06 A collection run of 10,000 requests completes with bounded memory (results streamed, FR-RUN-01-8).; NFR-PERF-07 Performance tests report the generating machine's resource use and warn before the machine becomes the bottleneck (FR-PERF-01-12).; NFR-REL-01 No data loss on crash: saved elements are durable (GR-17); unsaved tab content is recoverable after a crash for profiles.; NFR-REL-02 Database migrations are automatic, backed up first and reversible by restoring the backup (GR-18).; NFR-REL-03 Concurrent use of the same database by the app (several windows) and the CLI is safe; writers never corrupt each other; the UI refreshes on ; NFR-REL-04 Import and export round-trip: exporting a Postman v2.1 collection and importing it back yields an equivalent collection (same requests, scri; NFR-SEC-01 Passwords stored as slow salted hashes; secrets encrypted at rest with keys derived from the profile password (GR-12, GR-13).; NFR-SEC-02 Scripts, visualizers, HTML previews and documentation previews run sandboxed with no access to the database, file system or processes (GR-29; NFR-SEC-03 Secrets are masked in UI, Console, logs, reports, code snippets and exports by default (GR-28).; NFR-SEC-04 Vault secrets are only sent to allowed domains (FR-VLT-02-2).; NFR-SEC-05 No telemetry without opt-in (GR-27); no network calls other than those caused by user actions and the optional update check (GR-26).; NFR-SEC-06 TLS verification is on by default; turning it off is visible on the request.; NFR-SEC-07 The capture proxy root certificate is unique per installation and never shared.; NFR-SEC-08 Third-party collections cannot read files outside the working directory unless the user allows it (FR-REQ-09-3).; NFR-UX-01 Every action reachable by keyboard; full shortcut list (F-APP-05); command palette (F-APP-04).; NFR-UX-02 Screen-reader labels for controls; focus order follows layout; colour is never the only carrier of meaning (method badges have text, variabl; NFR-UX-03 Light and dark themes meet WCAG 2.2 AA contrast for text and controls.; NFR-UX-04 Interface zoom from 50 to 200 percent without loss of function.; NFR-UX-05 Empty states explain what to do next; errors explain the cause and the fix (F-RES-01).; NFR-UX-06 Layout adapts to small windows (collapsing tabs into dropdowns, FR-APP-02-9).; NFR-L10N-01 The interface language is selectable (FR-APP-07-6); English is the source language; the text is externalised for translation.; NFR-L10N-02 Dates, times and numbers follow the selected locale; request data is never altered by locale.; NFR-COMP-01 Postman collections v2.0, v2.1 and v3, environments, globals and data dumps import without loss of supported features; unsupported items are; NFR-COMP-02 Scripts written for Postman's `pm` API run unchanged (FR-SCR-02-7).; NFR-COMP-03 The CLI accepts Newman's main options (FR-CLI-01-6).; NFR-COMP-04 Exported collections import into Postman.; NFR-OPS-04 The database file can be placed on any local path; network file systems are not supported for concurrent use and the app warns when it detec; NFR-Q-01 Each feature of this document has acceptance tests derived from its use cases and functional requirements before it is considered done.; NFR-Q-02 Behaviour shared by app and CLI (request building, scripts, variables, runner, reporters) is covered by the same tests run against both (PR-

**Acceptance criteria:**

1. AC-P19-S04-01: Given the benchmark suite on reference machines for each OS, then every performance budget of BR Section 31.2 is met and recorded.
2. AC-P19-S04-02: [a11y] Given a full keyboard-only and screen-reader pass over every screen, then no blocking issue remains; automated checks are clean.
3. AC-P19-S04-03: Given an external-style review checklist (Electron checklist, sandbox escapes, vault domains, secrets in logs/exports, capture CA), then every item passes.
4. AC-P19-S04-04: Given the full compatibility corpus, then Postman parity results are 100 percent for supported features and the unsupported list is documented.
5. AC-P19-S04-05: [e2e] Given a guest session, then every in-scope feature is usable (GR-02) — a scripted walkthrough of all epics as a guest.
6. AC-P19-S04-06: [e2e] Given the UI, then no deferred feature is visible (GR-30), and no network call happens without a user action (GR-26).
7. AC-P19-S04-07: Given `plan/tools/generate.py`, then the traceability shows zero uncovered in-scope requirements and every NFR verified.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P19-S04-01 | perf | Verifies AC-P19-S04-01. Given the benchmark suite on reference machines for each OS, then every performance budget of BR Section 31.2 is met and recorded. |
| TC-P19-S04-02 | e2e | Verifies AC-P19-S04-02. [a11y] Given a full keyboard-only and screen-reader pass over every screen, then no blocking issue remains; automated checks are clean. |
| TC-P19-S04-03 | security | Verifies AC-P19-S04-03. Given an external-style review checklist (Electron checklist, sandbox escapes, vault domains, secrets in logs/exports, capture CA), then every item passes. |
| TC-P19-S04-04 | compat | Verifies AC-P19-S04-04. Given the full compatibility corpus, then Postman parity results are 100 percent for supported features and the unsupported list is documented. |
| TC-P19-S04-05 | e2e | Verifies AC-P19-S04-05. [e2e] Given a guest session, then every in-scope feature is usable (GR-02) — a scripted walkthrough of all epics as a guest. |
| TC-P19-S04-06 | e2e | Verifies AC-P19-S04-06. [e2e] Given the UI, then no deferred feature is visible (GR-30), and no network call happens without a user action (GR-26). |
| TC-P19-S04-07 | unit | Verifies AC-P19-S04-07. Given `plan/tools/generate.py`, then the traceability shows zero uncovered in-scope requirements and every NFR verified. |
| TC-P19-S04-08 | smoke | Release candidate smoke on six OS/architecture targets. |

**Code structure:**

- Verification reports generated into `docs/verification/` from test outputs (no hand-written results).

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P19-S04-T01 | Performance verification per OS. |  |
| P19-S04-T02 | Accessibility audit. |  |
| P19-S04-T03 | Security review. |  |
| P19-S04-T04 | Compatibility corpus final run. |  |
| P19-S04-T05 | Guest-mode walkthrough. |  |
| P19-S04-T06 | Deferred-feature visibility and network silence check. |  |
| P19-S04-T07 | Final traceability report. |  |

**Dependencies:** P19-S01

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.

