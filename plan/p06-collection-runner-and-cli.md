# P06 — Collection runner and CLI

| Item | Value |
|---|---|
| Jira type | Epic |
| Goal | Collections run end to end, repeatedly and with data, in the app and from the command line with identical results and CI-ready reports. |
| Visible and usable at the end | Runner tab (select and reorder requests, iterations, delay, data file, environment, advanced settings), live results with filters and history; `apiclient` commands for login, running collections with reporters, managing elements and sending one request; GitHub Action. |
| Real test that closes the phase | The owner runs a collection with a 20-row CSV in the app and then the same collection with `apiclient collection run ... --reporters cli,junit` and compares: same passes and failures; adds the GitHub Action to a test repository and sees the JUnit report. |
| Depends on | P05 |
| Stories and tasks | 10 |

Read the plan rules in `README.md` first. The Definition of Done of `README.md` Section 4 applies to every item below in addition to its own criteria.

## Contents

- Story P06-S01 — Collection Runner
- Story P06-S02 — Run results, export and history
- Story P06-S03 — Data files and data variables
- Story P06-S04 — Request workflows in runs
- Story P06-S05 — CLI basics, profiles and sessions
- Story P06-S06 — CLI collection runs and reporters
- Story P06-S07 — Manage elements from the CLI
- Story P06-S08 — CI/CD integration
- Story P06-S09 — Runner progress
- Story P06-S10 — Protected environments in runs and the CLI

---

## Story P06-S01 — Collection Runner

**Jira type:** Story (parent: Epic P06)

**BR features:** F-RUN-01 Collection Runner

**Functional requirements covered:**

- FR-RUN-01-1: Run a collection or a folder; select and reorder requests; "Select all / Deselect all / Reset order".
- FR-RUN-01-2: Choice of run mode: Run manually, Schedule runs (F-RUN-05), Automate in CLI (shows the CLI command, F-CLI-03), Performance (F-PERF-01).
- FR-RUN-01-3: Iterations; Delay between requests (ms); Environment for the run.
- FR-RUN-01-4: Iteration data: data file (CSV, JSON) with preview and data type (text or JSON), or dataset and view with iteration strategy (F-DATA-02).
- FR-RUN-01-5: Advanced settings: Persist responses for a session; Turn off logs during run; Stop run if an error occurs; Keep variable values (persist variable changes after the run); Run collection without using stored cookies; Save 
- FR-RUN-01-6: Requests of all runner-supported protocols run: HTTP, GraphQL, gRPC (unary), SOAP, Kafka, MCP; protocols not supported by the runner are marked and skipped.
- FR-RUN-01-7: Run again with the same configuration; edit configuration and run again.
- FR-RUN-01-8: Large runs: results are written incrementally so memory stays bounded; guidance for very large runs (turn off persisted responses, turn off logs).

**Non-functional requirements:** NFR-PERF-06 A collection run of 10,000 requests completes with bounded memory (results streamed, FR-RUN-01-8).

**User stories (from the BR):**

- US-RUN-01-1: As a tester, I want to run all requests of a collection in order and see which tests pass.
- US-RUN-01-2: As a tester, I want to choose and reorder the requests of a run.
- US-RUN-01-3: As a tester, I want to run 10 iterations with a 500 ms delay.

**Use cases (from the BR):** UC-RUN-01

**Acceptance criteria:**

1. AC-P06-S01-01: [e2e] Given Run on a collection or folder (or the footer Runner with drag-in), then the Runner lists requests with checkboxes in order; Select all, Deselect all, Reset order and drag reordering work.
2. AC-P06-S01-02: [e2e] Given run modes, then Run manually is available now; Schedule runs (P15), Automate in CLI (shows the CLI command, P06-S06) and Performance (P15) appear as they are delivered.
3. AC-P06-S01-03: Given iterations, delay, environment and advanced settings (persist responses, turn off logs, stop on error, keep variable values, run without stored cookies, save cookies after run), then each behaves as described in BR FR-RUN-01-5.
4. AC-P06-S01-04: Given requests of runner-supported protocols, then they run; unsupported ones are marked and skipped.
5. AC-P06-S01-05: [e2e] Given Run again, then the same configuration reruns; Edit lets the user change and rerun.
6. AC-P06-S01-06: Given a 10,000-request run with persisted responses off, then memory stays under the documented ceiling and results stream to the database in batches.
7. AC-P06-S01-07: Given Stop, then the run stops after cancelling the in-flight request.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P06-S01-01 | e2e | Verifies AC-P06-S01-01. [e2e] Given Run on a collection or folder (or the footer Runner with drag-in), then the Runner lists requests with checkboxes in order; Select all, Deselect all, Reset order and drag reordering work. |
| TC-P06-S01-02 | e2e | Verifies AC-P06-S01-02. [e2e] Given run modes, then Run manually is available now; Schedule runs (P15), Automate in CLI (shows the CLI command, P06-S06) and Performance (P15) appear as they are delivered. |
| TC-P06-S01-03 | integration | Verifies AC-P06-S01-03. Given iterations, delay, environment and advanced settings (persist responses, turn off logs, stop on error, keep variable values, run without stored cookies, save cookies after run), then each behaves as described in BR FR-RUN-01-5. |
| TC-P06-S01-04 | integration | Verifies AC-P06-S01-04. Given requests of runner-supported protocols, then they run; unsupported ones are marked and skipped. |
| TC-P06-S01-05 | e2e | Verifies AC-P06-S01-05. [e2e] Given Run again, then the same configuration reruns; Edit lets the user change and rerun. |
| TC-P06-S01-06 | perf | Verifies AC-P06-S01-06. Given a 10,000-request run with persisted responses off, then memory stays under the documented ceiling and results stream to the database in batches. |
| TC-P06-S01-07 | integration | Verifies AC-P06-S01-07. Given Stop, then the run stops after cancelling the in-flight request. |
| TC-P06-S01-08 | unit | Run state machine: configured -> running -> (completed \| stopped \| failed) with iteration and request cursors. |
| TC-P06-S01-09 | parity | Corpus runs give identical results in the app runner and the CLI. |

**Code structure:**

- `modules/runner/domain`: RunConfiguration, RunState machine, RunResult (append-only); `application`: StartRun, StopRun, RerunRun; runs execute in the executor process through the request pipeline.
- Renderer: Runner tab and live results.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P06-S01-T01 | Run domain and state machine. |  |
| P06-S01-T02 | Runner orchestration over the pipeline with directives. |  |
| P06-S01-T03 | Batch persistence of results. |  |
| P06-S01-T04 | Runner configuration UI. |  |
| P06-S01-T05 | Live results UI. |  |
| P06-S01-T06 | Memory benchmark. |  |
| P06-S01-T07 | Tests. |  |

**Dependencies:** P05-S05

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P06-S02 — Run results, export and history

**Jira type:** Story (parent: Epic P06)

**BR features:** F-RUN-02 Run results and history

**Functional requirements covered:**

- FR-RUN-02-1: Results view: summary (passed, failed, skipped, errors, duration, average response time), per iteration and per request rows with status, time, size and test results; filter All, Passed, Failed, Skipped, Errors; open a r
- FR-RUN-02-2: Errors tab listing script errors and network errors per request; mock events tab when run with a mock.
- FR-RUN-02-3: Keyboard navigation in results (Home, End, Page Up, Page Down with the OS-specific keys).
- FR-RUN-02-4: Export results to JSON; also JUnit XML and HTML (as CLI reporters).
- FR-RUN-02-5: Run history per collection (Runs tab): past runs, scheduled runs, performance runs; open, rerun, delete.

**User stories (from the BR):**

- US-RUN-02-1: As a tester, I want to filter a run's results to failed tests and open the failing request.
- US-RUN-02-2: As a tester, I want to export results for a report.

**Use cases (from the BR):** UC-RUN-02

**Acceptance criteria:**

1. AC-P06-S02-01: [e2e] Given a finished run, then the summary shows passed, failed, skipped, errors, duration and average response time; rows per iteration and request show status, time, size and tests; filters All/Passed/Failed/Skipped/Errors work; a request opens its full request and response when persisted.
2. AC-P06-S02-02: [e2e] Given errors, then an Errors tab lists script and network errors per request (mock events tab arrives with P13).
3. AC-P06-S02-03: [e2e] Given keyboard navigation, then Home, End, Page Up, Page Down move through results with OS-specific keys.
4. AC-P06-S02-04: Given Export, then JSON, JUnit XML and HTML exports are written with the same reporter code as the CLI.
5. AC-P06-S02-05: [e2e] Given the collection Runs tab, then past runs are listed; open, rerun and delete work.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P06-S02-01 | e2e | Verifies AC-P06-S02-01. [e2e] Given a finished run, then the summary shows passed, failed, skipped, errors, duration and average response time; rows per iteration and request show status, time, size and tests; filters All/Passed/Failed/Skipped/Errors work; a request opens its full request and response when persisted. |
| TC-P06-S02-02 | e2e | Verifies AC-P06-S02-02. [e2e] Given errors, then an Errors tab lists script and network errors per request (mock events tab arrives with P13). |
| TC-P06-S02-03 | e2e | Verifies AC-P06-S02-03. [e2e] Given keyboard navigation, then Home, End, Page Up, Page Down move through results with OS-specific keys. |
| TC-P06-S02-04 | integration | Verifies AC-P06-S02-04. Given Export, then JSON, JUnit XML and HTML exports are written with the same reporter code as the CLI. |
| TC-P06-S02-05 | e2e | Verifies AC-P06-S02-05. [e2e] Given the collection Runs tab, then past runs are listed; open, rerun and delete work. |
| TC-P06-S02-06 | unit | Reporters produce schema-valid JSON and JUnit; HTML snapshot. |

**Code structure:**

- `modules/runner/application`: Reporter port with json, junit, html, cli implementations shared with the CLI; RunHistoryQuery.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P06-S02-T01 | Results summary and filters. |  |
| P06-S02-T02 | Errors tab. |  |
| P06-S02-T03 | Reporter implementations. |  |
| P06-S02-T04 | Run history in the collection. |  |
| P06-S02-T05 | Tests. |  |

**Dependencies:** P06-S01

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P06-S03 — Data files and data variables

**Jira type:** Story (parent: Epic P06)

**BR features:** F-RUN-01 Collection Runner, F-RUN-03 Data files, F-VAR-08 Data variables

**Functional requirements covered:**

- FR-RUN-03-1: CSV: first row is variable names; each subsequent row one iteration; quoted values and custom delimiter supported.
- FR-RUN-03-2: JSON: an array of objects; each object one iteration.
- FR-RUN-03-3: Preview of the file before the run; the iteration count defaults to the number of rows.
- FR-RUN-03-4: Values available as data variables (F-VAR-08).
- FR-RUN-03-5: Size guidance: data files are a static snapshot; for large or live data use datasets (F-DATA-01).
- FR-VAR-08-1: During a run with a data file or dataset, each column of the current row is available as `{{column}}` and through `pm.iterationData`.
- FR-VAR-08-2: Data variables exist only during the run.
- FR-RUN-01-4: Iteration data: data file (CSV, JSON) with preview and data type (text or JSON), or dataset and view with iteration strategy (F-DATA-02).

**User stories (from the BR):**

- US-RUN-01-1: As a tester, I want to run all requests of a collection in order and see which tests pass.
- US-RUN-01-2: As a tester, I want to choose and reorder the requests of a run.
- US-RUN-01-3: As a tester, I want to run 10 iterations with a 500 ms delay.
- US-RUN-03-1: As a tester, I want to run my collection once per row of a CSV file.
- US-VAR-08-1: As a tester, I want each row of my CSV available as variables during the run.

**Use cases (from the BR):** UC-RUN-01, UC-RUN-03, UC-VAR-08

**Acceptance criteria:**

1. AC-P06-S03-01: [e2e] Given a CSV (header row, quoted values, custom delimiter) or a JSON array file, then a preview shows rows and the iteration count defaults to the row count.
2. AC-P06-S03-02: Given a run with a data file, then `{{column}}` and `pm.iterationData` resolve per iteration and exist only during the run.
3. AC-P06-S03-03: [e2e] Given a malformed CSV, then the error names the line.
4. AC-P06-S03-04: [e2e] Given a large file, then the user is told that data files are static snapshots and pointed to datasets (P15).

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P06-S03-01 | e2e | Verifies AC-P06-S03-01. [e2e] Given a CSV (header row, quoted values, custom delimiter) or a JSON array file, then a preview shows rows and the iteration count defaults to the row count. |
| TC-P06-S03-02 | integration | Verifies AC-P06-S03-02. Given a run with a data file, then `{{column}}` and `pm.iterationData` resolve per iteration and exist only during the run. |
| TC-P06-S03-03 | e2e | Verifies AC-P06-S03-03. [e2e] Given a malformed CSV, then the error names the line. |
| TC-P06-S03-04 | e2e | Verifies AC-P06-S03-04. [e2e] Given a large file, then the user is told that data files are static snapshots and pointed to datasets (P15). |
| TC-P06-S03-05 | unit | CSV and JSON parsing with edge cases. |
| TC-P06-S03-06 | compat | Corpus data-driven runs match Postman. |

**Code structure:**

- `modules/runner/application`: IterationDataSource port with CSV and JSON file adapters (dataset adapter added in P15); data scope injected into the variable scope chain.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P06-S03-T01 | Parsers and preview. |  |
| P06-S03-T02 | Data scope integration. |  |
| P06-S03-T03 | Errors. |  |
| P06-S03-T04 | Tests. |  |

**Dependencies:** P06-S01

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P06-S04 — Request workflows in runs

**Jira type:** Story (parent: Epic P06)

**BR features:** F-RUN-04 Request workflows

**Functional requirements covered:**

- FR-RUN-04-1: The runner honours `setNextRequest`, `skipRequest` and `runRequest` (F-SCR-06), shows jumps in the results, and documents the tips (use with whole-collection runs, can be set in either script, accepts request ID, runs la

**User stories (from the BR):**

- US-RUN-04-1: As a tester, I want the run to jump to a cleanup request when a step fails.

**Use cases (from the BR):** UC-RUN-04

**Acceptance criteria:**

1. AC-P06-S04-01: Given setNextRequest jumps, loops and null, skipRequest and runRequest, then the runner follows them and the results show the jumps.
2. AC-P06-S04-02: [e2e] Given the tips of BR FR-RUN-04-1, then they appear as inline help in the runner.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P06-S04-01 | integration | Verifies AC-P06-S04-01. Given setNextRequest jumps, loops and null, skipRequest and runRequest, then the runner follows them and the results show the jumps. |
| TC-P06-S04-02 | e2e | Verifies AC-P06-S04-02. [e2e] Given the tips of BR FR-RUN-04-1, then they appear as inline help in the runner. |
| TC-P06-S04-03 | compat | Corpus workflow collections produce the same order as Postman. |

**Code structure:**

- Runner cursor logic consuming ExecutionDirectives.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P06-S04-T01 | Directive handling in the runner. |  |
| P06-S04-T02 | Result rendering of jumps. |  |
| P06-S04-T03 | Inline help. |  |
| P06-S04-T04 | Tests. |  |

**Dependencies:** P06-S01, P05-S05

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P06-S05 — CLI basics, profiles and sessions

**Jira type:** Story (parent: Epic P06)

**BR features:** F-ACC-01 Guest session, F-CLI-01 CLI basics, F-CLI-02 Profiles and sessions in the CLI

**Functional requirements covered:**

- FR-CLI-01-1: Install methods: bundled with the app (Add-ons), npm package, standalone binaries for Windows, macOS, Linux (x64, arm64), container image; uninstall instructions.
- FR-CLI-01-2: `apiclient` (help), `apiclient --version`, `apiclient update`, `apiclient status` (version, database location, signed-in profile, lock state).
- FR-CLI-01-3: Global options: `--json` (machine-readable output), `-y/--yes` (skip confirmations), `--db <path>` (database file), `--profile <name>`, `--guest`, `--workspace <id|name>`, `--no-color`, `--quiet`, `--verbose`.
- FR-CLI-01-4: Exit codes: 0 success; non-zero on failure; documented per command; `request` and `collection run` exit with a failure code when any test fails.
- FR-CLI-01-5: Non-interactive mode: never prompts when stdin is not a terminal or `--yes` is set; secrets come from environment variables or a profile unlocked with a key from an environment variable.
- FR-CLI-01-6: Newman compatibility: a `newman`-compatible command alias accepting Newman's main options; a migration guide mapping Newman options to API Client options.
- FR-CLI-01-7: Shell completion scripts for bash, zsh, fish, PowerShell.
- FR-CLI-01-8: Troubleshooting guide (authentication, proxy, certificates, file access).
- FR-CLI-02-1: `apiclient login [--profile name]` (password prompt, or `APICLIENT_PASSWORD` / key file in non-interactive mode), `logout`, `whoami`, `profile create`, `profile list`.
- FR-CLI-02-2: Guest mode: `--guest` runs a command in a temporary session (GR-04); `--save-to-profile <name>` saves the session into a profile at the end (GR-07).
- FR-CLI-02-3: Credential precedence documented: command option > environment variable > signed-in session.
- FR-CLI-02-4: File mode: commands that accept a path (collection file or folder-synced workspace) work without any database.
- FR-ACC-01-4: The CLI can run in a guest session (F-CLI-02); such a session ends when the command ends.

**Global rules applied:** GR-15 The CLI uses the same database file and the same profiles (Section 26).

**Non-functional requirements:** NFR-COMP-03 The CLI accepts Newman's main options (FR-CLI-01-6).; NFR-PLT-02 The CLI runs on the same three operating systems and in Linux containers.

**User stories (from the BR):**

- US-ACC-01-1: As a guest, I want to use every feature, so that I can evaluate the product completely.
- US-ACC-01-2: As a guest, I want to be warned before my work disappears, so that I can keep it.
- US-ACC-01-3: As a guest, I want to export my collections to files, so that I can keep them without a profile.
- US-CLI-01-1: As a DevOps engineer, I want to install the CLI with one command on Linux, macOS and Windows, including in a container.
- US-CLI-01-2: As a DevOps engineer, I want JSON output and documented exit codes, so that pipelines can react.
- US-CLI-01-3: As a Newman user, I want my existing Newman commands to keep working with minimal changes.
- US-CLI-02-1: As a DevOps engineer, I want CI runs to use a throw-away guest session.
- US-CLI-02-2: As a developer, I want the CLI to use my profile's collections and unlocked vault.

**Use cases (from the BR):** UC-ACC-01, UC-CLI-01, UC-CLI-02

**Acceptance criteria:**

1. AC-P06-S05-01: Given npm, standalone binaries (six targets) and the container image, then `apiclient --version` works in each.
2. AC-P06-S05-02: Given `apiclient update` and `apiclient status`, then they report version, database location, signed-in profile and lock state.
3. AC-P06-S05-03: Given global options --json, -y/--yes, --db, --profile, --guest, --workspace, --no-color, --quiet, --verbose, then each behaves as documented; JSON output follows versioned schemas.
4. AC-P06-S05-04: Given `apiclient login --profile dev` (password prompt or APICLIENT_PASSWORD or key file when non-interactive), `logout`, `whoami`, `profile create`, `profile list`, then they use the same database and profiles as the app.
5. AC-P06-S05-05: Given `--guest`, then a temporary profile is used and removed at exit; `--save-to-profile name` saves it into a profile.
6. AC-P06-S05-06: Given stdin is not a terminal or --yes is set, then no prompt blocks.
7. AC-P06-S05-07: Given the newman alias with Newman's main options, then the run behaves as the native command.
8. AC-P06-S05-08: Given bash, zsh, fish and PowerShell, then completion scripts install and complete commands.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P06-S05-01 | smoke | Verifies AC-P06-S05-01. Given npm, standalone binaries (six targets) and the container image, then `apiclient --version` works in each. |
| TC-P06-S05-02 | smoke | Verifies AC-P06-S05-02. Given `apiclient update` and `apiclient status`, then they report version, database location, signed-in profile and lock state. |
| TC-P06-S05-03 | integration | Verifies AC-P06-S05-03. Given global options --json, -y/--yes, --db, --profile, --guest, --workspace, --no-color, --quiet, --verbose, then each behaves as documented; JSON output follows versioned schemas. |
| TC-P06-S05-04 | integration | Verifies AC-P06-S05-04. Given `apiclient login --profile dev` (password prompt or APICLIENT_PASSWORD or key file when non-interactive), `logout`, `whoami`, `profile create`, `profile list`, then they use the same database and profiles as the app. |
| TC-P06-S05-05 | integration | Verifies AC-P06-S05-05. Given `--guest`, then a temporary profile is used and removed at exit; `--save-to-profile name` saves it into a profile. |
| TC-P06-S05-06 | integration | Verifies AC-P06-S05-06. Given stdin is not a terminal or --yes is set, then no prompt blocks. |
| TC-P06-S05-07 | integration | Verifies AC-P06-S05-07. Given the newman alias with Newman's main options, then the run behaves as the native command. |
| TC-P06-S05-08 | smoke | Verifies AC-P06-S05-08. Given bash, zsh, fish and PowerShell, then completion scripts install and complete commands. |
| TC-P06-S05-09 | unit | Credential precedence: option > environment variable > session. |
| TC-P06-S05-10 | unit | Exit code table per command. |
| TC-P06-S05-11 | parity | Newman invocation suite. |

**Code structure:**

- `apps/cli`: command groups mapped to module application interfaces; formatter and exit-code table; profile session handling; newman alias mapping table.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P06-S05-T01 | Distribution builds | npm, binaries, container image. |
| P06-S05-T02 | update, status, completion. |  |
| P06-S05-T03 | Profile commands and credential precedence. |  |
| P06-S05-T04 | Guest mode and save-to-profile. |  |
| P06-S05-T05 | Newman alias. |  |
| P06-S05-T06 | Tests. |  |

**Dependencies:** P00-S05, P02-S02

**Risks and spikes:** S-06 (binaries).

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P06-S06 — CLI collection runs and reporters

**Jira type:** Story (parent: Epic P06)

**BR features:** F-CLI-03 Run collections

**Functional requirements covered:**

- FR-CLI-03-1: Collection source: database ID or name, collection file (v2.0, v2.1, v3), folder-synced workspace path, URL.
- FR-CLI-03-2: Options: `-e/--environment` (ID or file), `-g/--globals` (ID or file), `--env-var name=value` (repeatable), `--global-var name=value` (repeatable), `-i` (request or folder by name, ID or path, repeatable), `-n/--iteratio
- FR-CLI-03-3: Reporters: `cli` (default), `json`, `junit`, `html`, selectable together with `--reporters cli,json,junit,html`; export paths per reporter (`--reporter-<name>-export`).
- FR-CLI-03-4: CLI reporter options: `--reporter-cli-silent`, `--reporter-cli-show-timestamps`, `--reporter-cli-no-summary`, `--reporter-cli-no-failures`, `--reporter-cli-no-assertions`, `--reporter-cli-no-success-assertions`, `--repor
- FR-CLI-03-5: All runner-supported protocols (HTTP, GraphQL, gRPC unary, SOAP, Kafka, MCP) run in the CLI with no plan restriction (Postman restricts gRPC, GraphQL and Kafka CLI runs to paid plans; API Client does not, PR-02).
- FR-CLI-03-6: Kafka runs produce reports with the documented Kafka-specific content.
- FR-CLI-03-7: Secrets in reports and logs are masked (GR-28).
- FR-CLI-03-8: Results are optionally stored in the profile's run history (`--save-run`), visible in the app.

**Non-functional requirements:** NFR-Q-02 Behaviour shared by app and CLI (request building, scripts, variables, runner, reporters) is covered by the same tests run against both (PR-

**User stories (from the BR):**

- US-CLI-03-1: As a DevOps engineer, I want `apiclient collection run ./api.json -e staging.json --reporters cli,junit` in my pipeline.
- US-CLI-03-2: As a tester, I want to run only one folder with a data file and 5 iterations.

**Use cases (from the BR):** UC-CLI-03

**Acceptance criteria:**

1. AC-P06-S06-01: Given a collection by database ID or name, by v2.0/v2.1/v3 file, by folder-synced workspace path or by URL, then `apiclient collection run` runs it.
2. AC-P06-S06-02: Given the options of BR FR-CLI-03-2 (environment, globals, env-var, global-var, -i, iteration count/data, dataset options when P15 is done, delays, timeouts, bail, ignore redirects, insecure, cookie jars, working dir, no insecure file read, disable unicode, allow stdio, color, client certificates, extra CA, export environment/globals, mock when P13 is done), then each applies.
3. AC-P06-S06-03: Given `--reporters cli,json,junit,html` with export paths and the CLI reporter options of BR FR-CLI-03-4, then reports are produced; exit code is non-zero when a test fails.
4. AC-P06-S06-04: Given `--save-run`, then the run appears in the app's run history.
5. AC-P06-S06-05: Given secrets, then reports and logs mask them.
6. AC-P06-S06-06: [e2e] Given the Runner, then "Automate in CLI" shows the exact command for the current configuration.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P06-S06-01 | integration | Verifies AC-P06-S06-01. Given a collection by database ID or name, by v2.0/v2.1/v3 file, by folder-synced workspace path or by URL, then `apiclient collection run` runs it. |
| TC-P06-S06-02 | integration | Verifies AC-P06-S06-02. Given the options of BR FR-CLI-03-2 (environment, globals, env-var, global-var, -i, iteration count/data, dataset options when P15 is done, delays, timeouts, bail, ignore redirects, insecure, cookie jars, working dir, no insecure file read, disable unicode, allow stdio, color, client certificates, extra CA, export environment/globals, mock when P13 is done), then each applies. |
| TC-P06-S06-03 | integration | Verifies AC-P06-S06-03. Given `--reporters cli,json,junit,html` with export paths and the CLI reporter options of BR FR-CLI-03-4, then reports are produced; exit code is non-zero when a test fails. |
| TC-P06-S06-04 | integration | Verifies AC-P06-S06-04. Given `--save-run`, then the run appears in the app's run history. |
| TC-P06-S06-05 | security | Verifies AC-P06-S06-05. Given secrets, then reports and logs mask them. |
| TC-P06-S06-06 | e2e | Verifies AC-P06-S06-06. [e2e] Given the Runner, then "Automate in CLI" shows the exact command for the current configuration. |
| TC-P06-S06-07 | parity | Corpus runs compare app and CLI results. |
| TC-P06-S06-08 | unit | Option parsing and mapping to RunConfiguration. |

**Code structure:**

- `apps/cli` run command mapping options to `modules/runner` RunConfiguration; reporters reused.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P06-S06-T01 | Collection sources (database, file, folder, URL). |  |
| P06-S06-T02 | Run options. |  |
| P06-S06-T03 | Reporters and export paths. |  |
| P06-S06-T04 | Save run to history. |  |
| P06-S06-T05 | Automate in CLI tab. |  |
| P06-S06-T06 | Tests. |  |

**Dependencies:** P06-S02, P06-S05

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P06-S07 — Manage elements from the CLI

**Jira type:** Story (parent: Epic P06)

**BR features:** F-CLI-04 Manage elements from the CLI

**Functional requirements covered:**

- FR-CLI-04-1: `collection new|get|list|delete`; `collection folder add|get|update|rm`; `collection request add|get|update|rm`; `collection example add|get|list|update|rm`.
- FR-CLI-04-2: `environment new|list|get|delete`; `environment var set|get|unset`; `globals get`; `globals var get|set|unset`.
- FR-CLI-04-3: `request <url> [options]`: send one ad-hoc request with method, headers, body, auth, tests from a file; exit code is the number of failed tests (0 = success, 2xx–3xx response and all tests passed), as Postman documents f
- FR-CLI-04-4: `workspace list|get|new|delete|use`.
- FR-CLI-04-5: `describe` prints a machine-readable description of the commands for coding agents.

**User stories (from the BR):**

- US-CLI-04-1: As an automation script, I want to add a request to a collection without the GUI.
- US-CLI-04-2: As a developer, I want to send one quick request from the terminal with tests.

**Use cases (from the BR):** UC-CLI-04

**Acceptance criteria:**

1. AC-P06-S07-01: Given collection, folder, request and example commands (new, get, list, update, rm/delete), then they change the database and the app shows the changes.
2. AC-P06-S07-02: Given environment and globals commands (new, list, get, delete, var set/get/unset), then they work.
3. AC-P06-S07-03: Given `apiclient request <url>` with method, headers, body, auth and a test file, then it sends one request and exits with the number of failed tests (0 for 2xx–3xx with all tests passing).
4. AC-P06-S07-04: Given workspace list/get/new/delete/use, then they work.
5. AC-P06-S07-05: Given `apiclient describe`, then a machine-readable description of every command is printed.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P06-S07-01 | integration | Verifies AC-P06-S07-01. Given collection, folder, request and example commands (new, get, list, update, rm/delete), then they change the database and the app shows the changes. |
| TC-P06-S07-02 | integration | Verifies AC-P06-S07-02. Given environment and globals commands (new, list, get, delete, var set/get/unset), then they work. |
| TC-P06-S07-03 | integration | Verifies AC-P06-S07-03. Given `apiclient request <url>` with method, headers, body, auth and a test file, then it sends one request and exits with the number of failed tests (0 for 2xx–3xx with all tests passing). |
| TC-P06-S07-04 | integration | Verifies AC-P06-S07-04. Given workspace list/get/new/delete/use, then they work. |
| TC-P06-S07-05 | unit | Verifies AC-P06-S07-05. Given `apiclient describe`, then a machine-readable description of every command is printed. |
| TC-P06-S07-06 | unit | Each command maps to exactly one application use case. |

**Code structure:**

- `apps/cli` command groups over `modules/workspaces`, `modules/requests`, `modules/variables` public interfaces.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P06-S07-T01 | Collection/folder/request/example commands. |  |
| P06-S07-T02 | Environment and globals commands. |  |
| P06-S07-T03 | request command. |  |
| P06-S07-T04 | workspace commands and describe. |  |
| P06-S07-T05 | Tests. |  |

**Dependencies:** P06-S05

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P06-S08 — CI/CD integration

**Jira type:** Story (parent: Epic P06)

**BR features:** F-CLI-13 CI/CD integration

**Functional requirements covered:**

- FR-CLI-13-1: Official GitHub Action and documented examples for GitHub Actions, GitLab CI, Jenkins, Azure Pipelines, Bitbucket Pipelines, CircleCI, Travis CI.
- FR-CLI-13-2: Runner "Automate in CLI" tab generates the exact command for the current runner configuration.
- FR-CLI-13-3: Recipes: lint collection files on pull request; run collections on merge; validate specifications.

**User stories (from the BR):**

- US-CLI-13-1: As a DevOps engineer, I want a ready GitHub Action that runs my collection and publishes the JUnit report.

**Use cases (from the BR):** UC-CLI-13

**Acceptance criteria:**

1. AC-P06-S08-01: Given the official GitHub Action in a test repository, then it installs the CLI, runs a collection and uploads a JUnit report.
2. AC-P06-S08-02: Given the documented examples for GitLab CI, Jenkins, Azure Pipelines, Bitbucket Pipelines, CircleCI and Travis CI, then each example runs in a sample pipeline or a local runner where available.
3. AC-P06-S08-03: [e2e] Given the recipes (lint on pull request, run on merge, validate specifications), then they are in the documentation and the lint and spec parts work once P07 and P14 deliver them.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P06-S08-01 | smoke | Verifies AC-P06-S08-01. Given the official GitHub Action in a test repository, then it installs the CLI, runs a collection and uploads a JUnit report. |
| TC-P06-S08-02 | smoke | Verifies AC-P06-S08-02. Given the documented examples for GitLab CI, Jenkins, Azure Pipelines, Bitbucket Pipelines, CircleCI and Travis CI, then each example runs in a sample pipeline or a local runner where available. |
| TC-P06-S08-03 | e2e | Verifies AC-P06-S08-03. [e2e] Given the recipes (lint on pull request, run on merge, validate specifications), then they are in the documentation and the lint and spec parts work once P07 and P14 deliver them. |
| TC-P06-S08-04 | unit | Action inputs validation. |

**Code structure:**

- GitHub Action package in the repository; documentation pages.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P06-S08-T01 | GitHub Action. |  |
| P06-S08-T02 | CI examples for other systems. |  |
| P06-S08-T03 | Recipes documentation. |  |

**Dependencies:** P06-S06

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P06-S09 — Runner progress

**Jira type:** Story (parent: Epic P06)

**BR features:** F-UX-01 End-user refinements

**Functional requirements covered:**

- FR-UX-01-9: A running collection shows a progress bar, "iteration x of y, request n of m", live passed, failed and error counts, elapsed time and the estimated remaining time.

**User stories (from the BR):**

- US-UX-01-1: As a new user, I want a ready first collection, so that I know what to do on the first minute.
- US-UX-01-2: As a developer, I want undefined variables flagged under the URL, so that I do not send a broken request.
- US-UX-01-3: As a user, I want to see which authorization a request really uses, so that I do not guess.
- US-UX-01-4: As a user, I want to undo a delete at once, so that a slip costs nothing.
- US-UX-01-5: As a tester, I want to see how far a run has gone and how long it will take.

**Use cases (from the BR):** UC-UX-01

**Acceptance criteria:**

1. AC-P06-S09-01: [e2e] Given a running collection, then a progress bar, "iteration x of y, request n of m", live passed, failed and error counts, elapsed time and estimated remaining time are shown.
2. AC-P06-S09-02: Given the estimate, then it uses the average of completed iterations and is hidden until two iterations are done.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P06-S09-01 | e2e | Verifies AC-P06-S09-01. [e2e] Given a running collection, then a progress bar, "iteration x of y, request n of m", live passed, failed and error counts, elapsed time and estimated remaining time are shown. |
| TC-P06-S09-02 | unit | Verifies AC-P06-S09-02. Given the estimate, then it uses the average of completed iterations and is hidden until two iterations are done. |
| TC-P06-S09-03 | unit | Estimate function with uneven iteration times. |

**Code structure:**

- `modules/runner/domain`: ProgressEstimator (pure); renderer progress view fed by run events.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P06-S09-T01 | ProgressEstimator. |  |
| P06-S09-T02 | Progress view. |  |
| P06-S09-T03 | Tests. |  |

**Dependencies:** P06-S01

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P06-S10 — Protected environments in runs and the CLI

**Jira type:** Story (parent: Epic P06)

**BR features:** F-SAFE-01 Production protection

**Functional requirements covered:**

- FR-SAFE-01-4: In the Collection Runner and the CLI, such requests are refused against a protected environment unless the user turns on "Allow writes to protected environments" for that run (CLI option `--allow-protected`).

**User stories (from the BR):**

- US-SAFE-01-1: As a developer, I want Production to look different and ask before I send a write, so that I never change production by accident.
- US-SAFE-01-2: As a DevOps engineer, I want runs against a protected environment to refuse writes unless I allow them explicitly, so that a pipeline cannot change production by accident.

**Use cases (from the BR):** UC-SAFE-01

**Acceptance criteria:**

1. AC-P06-S10-01: Given a run against a protected environment, then write requests are refused with a clear message unless "Allow writes to protected environments" is on for that run.
2. AC-P06-S10-02: Given `apiclient collection run --allow-protected`, then writes are allowed; without it the CLI refuses them and exits with a documented non-zero code.
3. AC-P06-S10-03: Given the same collection, then the app runner and the CLI decide identically.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P06-S10-01 | integration | Verifies AC-P06-S10-01. Given a run against a protected environment, then write requests are refused with a clear message unless "Allow writes to protected environments" is on for that run. |
| TC-P06-S10-02 | integration | Verifies AC-P06-S10-02. Given `apiclient collection run --allow-protected`, then writes are allowed; without it the CLI refuses them and exits with a documented non-zero code. |
| TC-P06-S10-03 | parity | Verifies AC-P06-S10-03. Given the same collection, then the app runner and the CLI decide identically. |
| TC-P06-S10-04 | unit | The runner uses the same ProtectionGuard as the pipeline. |

**Code structure:**

- `modules/runner` passes the run flag into the ProtectionGuard; `apps/cli` option and exit code.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P06-S10-T01 | Run flag and guard wiring. |  |
| P06-S10-T02 | CLI option and exit code. |  |
| P06-S10-T03 | Parity tests. |  |

**Dependencies:** P03-S12, P06-S06

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.

