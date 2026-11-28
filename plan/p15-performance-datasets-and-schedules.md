# P15 — Performance, datasets and schedules

| Item | Value |
|---|---|
| Jira type | Epic |
| Goal | Teams test APIs under load locally, use large and live test data through datasets and data requests, and run collections on schedules even when the window is closed. |
| Visible and usable at the end | Performance tab in the Runner with load profiles, live metrics, errors, timeline and comparisons; datasets with file and database sources and SQL views; data requests; scheduled runs with a background daemon; `apiclient performance`, `dataset` and schedule commands. |
| Real test that closes the phase | The owner runs 50 virtual users with a ramp-up and a p95 threshold, compares two runs, creates a dataset joining a CSV and a Postgres table, uses it as iteration data with round robin, schedules a smoke run every hour, closes the app and finds the results the next morning. |
| Depends on | P14 |
| Stories and tasks | 5 |

Read the plan rules in `README.md` first. The Definition of Done of `README.md` Section 4 applies to every item below in addition to its own criteria.

## Contents

- Story P15-S01 — Performance tests
- Story P15-S02 — Datasets and data requests
- Story P15-S03 — Iteration strategies
- Story P15-S04 — Scheduled runs and background daemon
- Story P15-S05 — Datasets and performance in the CLI

---

## Story P15-S01 — Performance tests

**Jira type:** Story (parent: Epic P15)

**BR features:** F-PERF-01 Performance tests

**Functional requirements covered:**

- FR-PERF-01-2: Load profiles: Fixed, Ramp up, Spike, Peak, each with draggable handles on a load graph.
- FR-PERF-01-3: Metrics view: average, p90, p95, p99 response times, error rate, throughput, per request breakdown; customise the view; compare two runs.
- FR-PERF-01-4: Errors view: top errors, error trends over time, drill-down to failing requests.
- FR-PERF-01-5: Test assertion failures: when failures occur over time, failures by virtual-user load, failure trends, patterns.
- FR-PERF-01-6: Run timeline: stages (initialising, ramping, steady, ramping down, finishing), progress, activity log events.
- FR-PERF-01-7: Test data: data file per virtual user (CSV, JSON) or dataset with iteration strategies; access in scripts.
- FR-PERF-01-8: Setup and teardown collections run before and after the load phase, passing state between phases.
- FR-PERF-01-9: Packages usable in performance scripts; local vault secrets usable.
- FR-PERF-01-10: Rename runs; view past performance runs (F-RUN-02).
- FR-PERF-01-11: Run with a mock (F-RUN-06).
- FR-PERF-01-12: Machine resource limits: the app warns when the requested virtual users exceed what the machine can generate, showing CPU and memory use.
- FR-PERF-01-13: Import load tests from JMeter test plans as collections (F-IO-01).
- FR-PERF-01-14: Troubleshooting: initialisation errors explained.
- FR-PERF-01-1: Where to run: App (local) and CLI (local or CI); Cloud: Deferred (cloud).

**Non-functional requirements:** NFR-PERF-07 Performance tests report the generating machine's resource use and warn before the machine becomes the bottleneck (FR-PERF-01-12).

**User stories (from the BR):**

- US-PERF-01-1: As a QA engineer, I want to run my collection with 100 virtual users for 10 minutes with a ramp-up and see p95 latency and error rate.
- US-PERF-01-2: As a QA engineer, I want the test to pass or fail against thresholds, so that CI can gate on it.
- US-PERF-01-3: As a QA engineer, I want to compare two runs.
- US-PERF-01-4: As a QA engineer, I want to import my JMeter test plan.

**Use cases (from the BR):** UC-PERF-01

**Acceptance criteria:**

1. AC-P15-S01-01: [e2e] Given Runner > Performance, then virtual users, duration, load profile (Fixed, Ramp up, Spike, Peak with draggable handles), data per virtual user, pass/fail conditions (Average, p90, p95, p99, Error %, Requests per second with condition and value) and setup/teardown collections are configured; location App or CLI (cloud deferred).
2. AC-P15-S01-02: [e2e] Given a run, then a live dashboard shows virtual users, requests per second, response times, error rate and the generating machine's CPU and memory, and warns before saturation.
3. AC-P15-S01-03: [e2e] Given results, then metrics (percentiles per request), errors (top errors, trends, drill-down), assertion failures (over time, by load), timeline (stages, activity log) are shown; two runs can be compared; runs can be renamed and listed.
4. AC-P15-S01-04: Given packages and local vault secrets, then they work in performance scripts.
5. AC-P15-S01-05: [e2e] Given a JMeter plan imported (P07), then it runs as a performance test.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P15-S01-01 | e2e | Verifies AC-P15-S01-01. [e2e] Given Runner > Performance, then virtual users, duration, load profile (Fixed, Ramp up, Spike, Peak with draggable handles), data per virtual user, pass/fail conditions (Average, p90, p95, p99, Error %, Requests per second with condition and value) and setup/teardown collections are configured; location App or CLI (cloud deferred). |
| TC-P15-S01-02 | e2e | Verifies AC-P15-S01-02. [e2e] Given a run, then a live dashboard shows virtual users, requests per second, response times, error rate and the generating machine's CPU and memory, and warns before saturation. |
| TC-P15-S01-03 | e2e | Verifies AC-P15-S01-03. [e2e] Given results, then metrics (percentiles per request), errors (top errors, trends, drill-down), assertion failures (over time, by load), timeline (stages, activity log) are shown; two runs can be compared; runs can be renamed and listed. |
| TC-P15-S01-04 | integration | Verifies AC-P15-S01-04. Given packages and local vault secrets, then they work in performance scripts. |
| TC-P15-S01-05 | e2e | Verifies AC-P15-S01-05. [e2e] Given a JMeter plan imported (P07), then it runs as a performance test. |
| TC-P15-S01-06 | unit | Load profile functions of time. |
| TC-P15-S01-07 | unit | Fixed-memory histogram percentile accuracy within documented error. |
| TC-P15-S01-08 | perf | Generator throughput per core measured and recorded (spike S-12). |

**Code structure:**

- `modules/performance`: LoadProfile (pure), VirtualUserScheduler over worker threads in the perf process, lightweight pipeline mode, MetricsAggregator (histograms), ResourceSampler.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P15-S01-T01 | Load profiles and scheduler. |  |
| P15-S01-T02 | Lightweight pipeline mode. |  |
| P15-S01-T03 | Metrics aggregation and storage. |  |
| P15-S01-T04 | Live dashboard. |  |
| P15-S01-T05 | Results views and comparison. |  |
| P15-S01-T06 | Setup/teardown phases. |  |
| P15-S01-T07 | Tests and benchmarks. |  |

**Dependencies:** P06-S01

**Risks and spikes:** S-12.

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P15-S02 — Datasets and data requests

**Jira type:** Story (parent: Epic P15)

**BR features:** F-DATA-01 Datasets, F-PROT-13 Data requests

**Functional requirements covered:**

- FR-DATA-01-1: Data source types: local file (CSV, JSON, NDJSON, spreadsheet), MySQL, Postgres, SQL Server, and custom JDBC sources (driver JAR, Java runtime; templates for Postgres, MySQL, SQL Server, Oracle, MariaDB, Snowflake, Datab
- FR-DATA-01-2: Start from a sample source; dataset definition stored as a file in folder sync (YAML).
- FR-DATA-01-3: Manage datasets: rename, add source, edit definition (YAML), delete; manage sources: add, view, update, remove, test; manage views: rename, preview, delete.
- FR-DATA-01-4: SQL views: select all, filter rows, create new columns, join multiple sources; parameters.
- FR-DATA-01-5: Use in collection runs, performance tests, mocks, scripts (`pm.datasets`), including writing to a database source and validating a response against a dataset.
- FR-DATA-01-6: Troubleshooting: dataset out of sync, invalid dataset files.
- FR-PROT-13-1: Address bar to choose the source type and connection details (each part editable).
- FR-PROT-13-2: Source types: local file (CSV, JSON, NDJSON, spreadsheet), MySQL, Postgres, SQL Server, and JDBC sources (F-DATA-01); SSH tunnel options.
- FR-PROT-13-3: Query tab: schema explorer (tables, columns), SQL editor with autocomplete, error highlighting and formatting.
- FR-PROT-13-4: View tab: results table with sorting, search and pagination.
- FR-PROT-13-5: Save a query as a dataset view (F-DATA-01).

**User stories (from the BR):**

- US-DATA-01-1: As a tester, I want to combine a CSV of users with a Postgres table of orders and query them with SQL as iteration data.
- US-DATA-01-2: As a tester, I want a mock to answer with rows from a dataset.
- US-DATA-01-3: As a tester, I want to validate a response against the expected rows in a dataset.
- US-PROT-13-1: As a tester, I want to run a SQL query against my test database and see the rows.
- US-PROT-13-2: As a tester, I want to query a CSV file as a table.

**Use cases (from the BR):** UC-DATA-01, UC-PROT-13

**Acceptance criteria:**

1. AC-P15-S02-01: [e2e] Given New > Dataset, then sources local file (CSV, JSON, NDJSON, spreadsheet), MySQL, Postgres, SQL Server (host, port, database, user, password, table, schema, SSH tunnel) and custom JDBC (driver JAR, Java 25 bridge, URL templates) can be added and tested.
2. AC-P15-S02-02: [e2e] Given views, then SQL with select, filter, computed columns, joins across sources and parameters is validated, previewed and saved; manage datasets, sources and views (rename, edit YAML in local files view, delete) works.
3. AC-P15-S02-03: Given a dataset in a run, a mock, a performance test or `pm.datasets` in scripts (executeView, executeQuery), then rows are returned; writing to a database source and validating a response against a dataset work.
4. AC-P15-S02-04: [e2e] Given New > Data request, then the address bar selects source type and connection, the Query tab has a schema explorer and SQL editor with autocomplete, errors and formatting, and the View tab shows a sortable, searchable, paginated results table; a query can be saved as a dataset view.
5. AC-P15-S02-05: [e2e] Given out-of-sync or invalid dataset files, then troubleshooting explains them.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P15-S02-01 | e2e | Verifies AC-P15-S02-01. [e2e] Given New > Dataset, then sources local file (CSV, JSON, NDJSON, spreadsheet), MySQL, Postgres, SQL Server (host, port, database, user, password, table, schema, SSH tunnel) and custom JDBC (driver JAR, Java 25 bridge, URL templates) can be added and tested. |
| TC-P15-S02-02 | e2e | Verifies AC-P15-S02-02. [e2e] Given views, then SQL with select, filter, computed columns, joins across sources and parameters is validated, previewed and saved; manage datasets, sources and views (rename, edit YAML in local files view, delete) works. |
| TC-P15-S02-03 | integration | Verifies AC-P15-S02-03. Given a dataset in a run, a mock, a performance test or `pm.datasets` in scripts (executeView, executeQuery), then rows are returned; writing to a database source and validating a response against a dataset work. |
| TC-P15-S02-04 | e2e | Verifies AC-P15-S02-04. [e2e] Given New > Data request, then the address bar selects source type and connection, the Query tab has a schema explorer and SQL editor with autocomplete, errors and formatting, and the View tab shows a sortable, searchable, paginated results table; a query can be saved as a dataset view. |
| TC-P15-S02-05 | e2e | Verifies AC-P15-S02-05. [e2e] Given out-of-sync or invalid dataset files, then troubleshooting explains them. |
| TC-P15-S02-06 | contract | Each data source adapter passes the data source contract. |
| TC-P15-S02-07 | integration | DuckDB file queries, database drivers and JDBC bridge against containers. |

**Code structure:**

- `modules/datasets`: Dataset, DataSource registry (DuckDB 1.4.5-r.1 LTS for files, pg 8.23.1, mysql2 3.24.6, mssql 12.8.3, Java 25 JDBC bridge process), ViewService, SqlValidator; credentials in the vault.
- Renderer: dataset editor and data request editor.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P15-S02-T01 | Dataset model and storage. |  |
| P15-S02-T02 | File sources on DuckDB. |  |
| P15-S02-T03 | Database sources. |  |
| P15-S02-T04 | JDBC bridge process. |  |
| P15-S02-T05 | Views and SQL validation. |  |
| P15-S02-T06 | Runtime access from runs, mocks, performance, scripts. |  |
| P15-S02-T07 | Data request editor. |  |
| P15-S02-T08 | Tests. |  |

**Dependencies:** P06-S03

**Risks and spikes:** S-14.

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P15-S03 — Iteration strategies

**Jira type:** Story (parent: Epic P15)

**BR features:** F-DATA-02 Iteration strategies, F-RUN-01 Collection Runner

**Functional requirements covered:**

- FR-DATA-02-1: Iterations count independent of row count; when rows run out: Round robin (start again from the first row), Repeat last (keep using the last row), Stop at end.
- FR-DATA-02-2: For performance tests, rows are distributed across virtual users with the same strategies.
- FR-DATA-02-3: Create a dataset from a data file in one step.
- FR-RUN-01-4: Iteration data: data file (CSV, JSON) with preview and data type (text or JSON), or dataset and view with iteration strategy (F-DATA-02).

**User stories (from the BR):**

- US-DATA-02-1: As a tester, I want 100 iterations over 10 rows, cycling through the rows.
- US-RUN-01-1: As a tester, I want to run all requests of a collection in order and see which tests pass.
- US-RUN-01-2: As a tester, I want to choose and reorder the requests of a run.
- US-RUN-01-3: As a tester, I want to run 10 iterations with a 500 ms delay.

**Use cases (from the BR):** UC-DATA-02, UC-RUN-01

**Acceptance criteria:**

1. AC-P15-S03-01: Given more iterations than rows, then Round robin, Repeat last and Stop at end behave as described; performance tests distribute rows across virtual users with the same strategies.
2. AC-P15-S03-02: [e2e] Given a data file, then "Create dataset from file" works in one step.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P15-S03-01 | integration | Verifies AC-P15-S03-01. Given more iterations than rows, then Round robin, Repeat last and Stop at end behave as described; performance tests distribute rows across virtual users with the same strategies. |
| TC-P15-S03-02 | e2e | Verifies AC-P15-S03-02. [e2e] Given a data file, then "Create dataset from file" works in one step. |
| TC-P15-S03-03 | unit | Strategy functions. |

**Code structure:**

- IterationDataSource adapter for datasets with strategies in `modules/runner`.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P15-S03-T01 | Strategies. |  |
| P15-S03-T02 | Dataset iteration source. |  |
| P15-S03-T03 | One-step dataset from file. |  |
| P15-S03-T04 | Tests. |  |

**Dependencies:** P15-S02

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P15-S04 — Scheduled runs and background daemon

**Jira type:** Story (parent: Epic P15)

**BR features:** F-RUN-05 Scheduled runs

**Functional requirements covered:**

- FR-RUN-05-1: Scheduled run list: view, run now, pause, resume, edit, change run order, delete.
- FR-RUN-05-2: Scheduled run results: summary, filters by type and result (Successful, Failure, Error, Abort), time traverse (navigate across past runs on a timeline), test results, errors, console log.
- FR-RUN-05-3: A background scheduler process (installed optionally) runs schedules even when the app window is closed, using the same database.
- FR-RUN-05-4: Email notifications to recipients: Deferred (cloud); local notifications and optional notification to a webhook URL are in scope.

**User stories (from the BR):**

- US-RUN-05-1: As a tester, I want my smoke collection to run every hour and tell me when it fails.

**Use cases (from the BR):** UC-RUN-05

**Acceptance criteria:**

1. AC-P15-S04-01: [e2e] Given Runner > Schedule runs, then name, frequency (every N minutes, hourly, daily at time, weekly on days), environment, iterations (max 50), data file, desktop notification on failure, stop notifying after N failures, retry count, request timeout, delay, follow redirects and SSL validation are configured.
2. AC-P15-S04-02: [e2e] Given scheduled runs, then view, run now, pause, resume, edit, change order and delete work; results show summary, filters by type and result (Successful, Failure, Error, Abort), time traverse, tests, errors and console log.
3. AC-P15-S04-03: Given the app closed and the daemon installed (launchd, systemd user unit, Task Scheduler), then schedules still run; only one scheduler runs per database (lease); missed runs are recorded and can be run at startup.
4. AC-P15-S04-04: Given a failure, then a local notification and the optional outgoing webhook notification are sent (email deferred).

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P15-S04-01 | e2e | Verifies AC-P15-S04-01. [e2e] Given Runner > Schedule runs, then name, frequency (every N minutes, hourly, daily at time, weekly on days), environment, iterations (max 50), data file, desktop notification on failure, stop notifying after N failures, retry count, request timeout, delay, follow redirects and SSL validation are configured. |
| TC-P15-S04-02 | e2e | Verifies AC-P15-S04-02. [e2e] Given scheduled runs, then view, run now, pause, resume, edit, change order and delete work; results show summary, filters by type and result (Successful, Failure, Error, Abort), time traverse, tests, errors and console log. |
| TC-P15-S04-03 | integration | Verifies AC-P15-S04-03. Given the app closed and the daemon installed (launchd, systemd user unit, Task Scheduler), then schedules still run; only one scheduler runs per database (lease); missed runs are recorded and can be run at startup. |
| TC-P15-S04-04 | integration | Verifies AC-P15-S04-04. Given a failure, then a local notification and the optional outgoing webhook notification are sent (email deferred). |
| TC-P15-S04-05 | unit | Schedule expression evaluation and missed-run detection. |
| TC-P15-S04-06 | integration | Lease takeover when the holder dies. |

**Code structure:**

- `modules/runner/application`: Scheduler with lease, ScheduleRepository, Notification port (desktop, webhook); `apps/cli` daemon mode and service installers.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P15-S04-T01 | Schedule model and evaluation. |  |
| P15-S04-T02 | Scheduler with lease in app and daemon. |  |
| P15-S04-T03 | OS service installers. |  |
| P15-S04-T04 | Notifications. |  |
| P15-S04-T05 | Scheduled run UI and results. |  |
| P15-S04-T06 | Tests. |  |

**Dependencies:** P06-S02

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P15-S05 — Datasets and performance in the CLI

**Jira type:** Story (parent: Epic P15)

**BR features:** F-CLI-09 Datasets in the CLI, F-CLI-11 Performance tests in the CLI

**Functional requirements covered:**

- FR-CLI-09-1: All dataset, source and view operations of F-DATA-01, plus `dataset query <sql>` and `dataset jdbc inspect <driver>`.
- FR-CLI-11-1: `performance run <collection>` with virtual users, duration, load profile, data, pass/fail conditions; summary output, JSON output and exit code by pass/fail.

**User stories (from the BR):**

- US-CLI-09-1: As a tester, I want to run a dataset view from the CLI to check the data before a run.
- US-CLI-11-1: As a QA engineer, I want CI to fail when p95 exceeds 300 ms under 50 users.

**Use cases (from the BR):** UC-CLI-09, UC-CLI-11

**Acceptance criteria:**

1. AC-P15-S05-01: Given dataset commands (create, list, get, query, jdbc inspect, source list/add/update/remove/test, view list/create/update/delete/run, delete), then they work.
2. AC-P15-S05-02: Given `performance run <collection>` with users, duration, profile, data and `--assert`, then a summary and JSON output are printed and the exit code reflects pass/fail.
3. AC-P15-S05-03: Given `collection run` dataset options, then they work.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P15-S05-01 | integration | Verifies AC-P15-S05-01. Given dataset commands (create, list, get, query, jdbc inspect, source list/add/update/remove/test, view list/create/update/delete/run, delete), then they work. |
| TC-P15-S05-02 | integration | Verifies AC-P15-S05-02. Given `performance run <collection>` with users, duration, profile, data and `--assert`, then a summary and JSON output are printed and the exit code reflects pass/fail. |
| TC-P15-S05-03 | integration | Verifies AC-P15-S05-03. Given `collection run` dataset options, then they work. |
| TC-P15-S05-04 | parity | Performance and dataset results consistent between app and CLI. |

**Code structure:**

- `apps/cli` dataset and performance commands.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P15-S05-T01 | dataset commands. |  |
| P15-S05-T02 | performance command. |  |
| P15-S05-T03 | run dataset options. |  |
| P15-S05-T04 | Tests. |  |

**Dependencies:** P15-S01, P15-S02, P06-S05

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.

