# P13 — Mocks and simulation

| Item | Value |
|---|---|
| Jira type | Epic |
| Goal | Teams work without the real back end: example-based mock servers, stateful code mocks, failure scenarios, multi-service simulations, gRPC mocks, and collection runs against mocks. |
| Visible and usable at the end | Create mock server from a collection; call log; code mocks with logs, state and history; scenarios with delay, error, rate limit and chaos; simulations; gRPC mocks; runner "run with mock"; `apiclient mock` and simulation commands. |
| Real test that closes the phase | The owner builds a mock from a collection with examples, points a front-end at it, forces a 404 example with a header, adds a stateful code mock, applies a chaos scenario, groups two mocks in a simulation, and runs a collection against the mock from the CLI. |
| Depends on | P12 |
| Stories and tasks | 8 |

Read the plan rules in `README.md` first. The Definition of Done of `README.md` Section 4 applies to every item below in addition to its own criteria.

## Contents

- Story P13-S01 — Collection-based mock server
- Story P13-S02 — Example matching algorithm
- Story P13-S03 — Code-based mocks
- Story P13-S04 — Scenarios and behaviors
- Story P13-S05 — Simulator
- Story P13-S06 — gRPC mock server
- Story P13-S07 — Run collections and performance tests with a mock
- Story P13-S08 — Mocks and simulations in the CLI

---

## Story P13-S01 — Collection-based mock server

**Jira type:** Story (parent: Epic P13)

**BR features:** F-MOCK-01 Collection-based mock server

**Functional requirements covered:**

- FR-MOCK-01-1: Configuration: name, collection, environment, delay, port, start on app launch.
- FR-MOCK-01-2: Match request body and headers (options) and optional required custom headers.
- FR-MOCK-01-3: Dynamic responses: variables and dynamic variables (`{{$randomFirstName}}`) in example bodies are resolved per call; contextual templates reference the incoming request (path variables, query, headers, body values).
- FR-MOCK-01-4: Wildcard variables in example paths (`:id`, `{{var}}`) match any value and can be echoed in the response.
- FR-MOCK-01-5: Call log: every call with request, matched example, response, time; filter; troubleshooting tips for unexpected matches.
- FR-MOCK-01-6: Start, stop, delete a mock server; it runs while the app or the CLI (`mock run`) runs.
- FR-MOCK-01-7: CORS headers optional; HTTP access control (allowed origins).
- FR-MOCK-01-9: Mock servers for GraphQL queries (examples keyed by operation).
- FR-MOCK-01-8: Private mocks requiring an API key header, and hosted public URLs: Deferred (cloud). Locally, an optional access token header protects the mock.

**User stories (from the BR):**

- US-MOCK-01-1: As a front-end developer, I want a local URL that returns the examples of a collection.
- US-MOCK-01-2: As a designer, I want a fixed network delay on the mock to see how my UI handles slowness.
- US-MOCK-01-3: As a developer, I want the mock URL saved as an environment variable automatically.

**Use cases (from the BR):** UC-MOCK-01

**Acceptance criteria:**

1. AC-P13-S01-01: [e2e] Given Create mock server with name, collection (existing or a new one from a method/path/status/body table), environment, fixed delay (none, 2G, 3G, custom), port and "save URL as environment variable", then a local server starts and its URL is shown.
2. AC-P13-S01-02: [e2e] Given request history entries, when "Create mock from history" is chosen, then requests and examples are created first.
3. AC-P13-S01-03: Given example bodies with variables and dynamic variables, then each call resolves them; contextual templates reference the incoming path variables, query, headers and body.
4. AC-P13-S01-04: Given wildcard path variables in examples, then any value matches and can be echoed.
5. AC-P13-S01-05: [e2e] Given the call log, then every call shows request, matched example, response and time with filters and troubleshooting tips.
6. AC-P13-S01-06: Given match request body and headers options and required custom headers, then matching follows them; CORS and allowed origins can be configured; an optional local access token protects the mock (hosted private mocks deferred).
7. AC-P13-S01-07: Given GraphQL examples keyed by operation, then the mock answers GraphQL queries.
8. AC-P13-S01-08: [e2e] Given start, stop, delete and "start on launch", then they work.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P13-S01-01 | e2e | Verifies AC-P13-S01-01. [e2e] Given Create mock server with name, collection (existing or a new one from a method/path/status/body table), environment, fixed delay (none, 2G, 3G, custom), port and "save URL as environment variable", then a local server starts and its URL is shown. |
| TC-P13-S01-02 | e2e | Verifies AC-P13-S01-02. [e2e] Given request history entries, when "Create mock from history" is chosen, then requests and examples are created first. |
| TC-P13-S01-03 | integration | Verifies AC-P13-S01-03. Given example bodies with variables and dynamic variables, then each call resolves them; contextual templates reference the incoming path variables, query, headers and body. |
| TC-P13-S01-04 | integration | Verifies AC-P13-S01-04. Given wildcard path variables in examples, then any value matches and can be echoed. |
| TC-P13-S01-05 | e2e | Verifies AC-P13-S01-05. [e2e] Given the call log, then every call shows request, matched example, response and time with filters and troubleshooting tips. |
| TC-P13-S01-06 | integration | Verifies AC-P13-S01-06. Given match request body and headers options and required custom headers, then matching follows them; CORS and allowed origins can be configured; an optional local access token protects the mock (hosted private mocks deferred). |
| TC-P13-S01-07 | integration | Verifies AC-P13-S01-07. Given GraphQL examples keyed by operation, then the mock answers GraphQL queries. |
| TC-P13-S01-08 | e2e | Verifies AC-P13-S01-08. [e2e] Given start, stop, delete and "start on launch", then they work. |
| TC-P13-S01-09 | contract | Mock server passes the listener contract. |

**Code structure:**

- `modules/mocks/domain`: MockServer definition; `application`: Create/Start/Stop/Delete, CallLog; mock host process runs HTTP servers.
- Renderer: mock server views.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P13-S01-T01 | Mock server definition and storage. |  |
| P13-S01-T02 | Mock host process and lifecycle. |  |
| P13-S01-T03 | Dynamic and contextual responses. |  |
| P13-S01-T04 | Call log. |  |
| P13-S01-T05 | Options | matching, CORS, access token. |
| P13-S01-T06 | GraphQL examples. |  |
| P13-S01-T07 | Tests. |  |

**Dependencies:** P02-S07

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P13-S02 — Example matching algorithm

**Jira type:** Story (parent: Epic P13)

**BR features:** F-MOCK-02 Example matching

**Functional requirements covered:**

- FR-MOCK-02-1: Matching steps: 1) fetch all examples; 2) filter by HTTP method; 3) filter by custom headers (`x-mock-response-code`, `x-mock-response-name`, `x-mock-response-id`); 4) score by URL (perfect match, then reductions for tra
- FR-MOCK-02-2: Control headers on incoming calls: `x-mock-response-code`, `x-mock-response-name`, `x-mock-response-id`, `x-mock-match-request-body`, `x-mock-match-request-headers`, `x-mock-response-delay`.
- FR-MOCK-02-3: Troubleshooting guidance: distinct path variables per example, body matching, optional headers, unique example names, filtering by status code.

**User stories (from the BR):**

- US-MOCK-02-1: As a front-end developer, I want to force the mock to return the 404 example by sending `x-mock-response-code: 404`.

**Use cases (from the BR):** UC-MOCK-02

**Acceptance criteria:**

1. AC-P13-S02-01: Given examples and incoming requests, then matching follows the steps of BR FR-MOCK-02-1: method filter, custom header filter, URL scoring with the documented reductions, parameter scoring, header and body matching when enabled, highest score wins.
2. AC-P13-S02-02: Given control headers x-mock-response-code, x-mock-response-name, x-mock-response-id, x-mock-match-request-body, x-mock-match-request-headers, x-mock-response-delay, then each changes selection or timing.
3. AC-P13-S02-03: [e2e] Given ambiguous matches, then the call log explains the scores and shows the troubleshooting tips of BR FR-MOCK-02-3.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P13-S02-01 | unit | Verifies AC-P13-S02-01. Given examples and incoming requests, then matching follows the steps of BR FR-MOCK-02-1: method filter, custom header filter, URL scoring with the documented reductions, parameter scoring, header and body matching when enabled, highest score wins. |
| TC-P13-S02-02 | integration | Verifies AC-P13-S02-02. Given control headers x-mock-response-code, x-mock-response-name, x-mock-response-id, x-mock-match-request-body, x-mock-match-request-headers, x-mock-response-delay, then each changes selection or timing. |
| TC-P13-S02-03 | e2e | Verifies AC-P13-S02-03. [e2e] Given ambiguous matches, then the call log explains the scores and shows the troubleshooting tips of BR FR-MOCK-02-3. |
| TC-P13-S02-04 | unit | Table-driven tests replicating each scoring rule. |
| TC-P13-S02-05 | compat | Mock corpus responses match Postman mock selection for the same examples. |

**Code structure:**

- `modules/mocks/domain`: ExampleMatcher (pure) with ScoreExplanation.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P13-S02-T01 | Matcher implementation. |  |
| P13-S02-T02 | Control headers. |  |
| P13-S02-T03 | Score explanations in the call log. |  |
| P13-S02-T04 | Tests. |  |

**Dependencies:** P13-S01

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P13-S03 — Code-based mocks

**Jira type:** Story (parent: Epic P13)

**BR features:** F-MOCK-03 Code-based mocks

**Functional requirements covered:**

- FR-MOCK-03-1: Handler code uses `pm.mock.matchRequest()`, `pm.mock.sendExample()`, `pm.state.*`, `pm.datasets`, `pm.test`/`pm.expect`, `pm.environment`, `pm.globals`.
- FR-MOCK-03-2: Logs filters: path text, type (Request, State, System), method, status class (2xx, 3xx, 4xx, 5xx), time (last 1, 5, 15 minutes, last hour), header name and value.
- FR-MOCK-03-3: History of mock runs: start time, source (App, CLI), started by, duration, calls, status.
- FR-MOCK-03-4: Forward requests to the origin when no handler matches; maximum request body size setting.
- FR-MOCK-03-5: State sessions: when enabled, each session (identified by a header such as `x-mock-session`) has isolated state.
- FR-MOCK-03-6: Generate a mock from a collection or specification (CLI `mock generate`).
- FR-MOCK-03-7: Push and pull mock files with folder sync (F-IO-04).

**User stories (from the BR):**

- US-MOCK-03-1: As a developer, I want a mock that stores items posted to it and returns them on GET.
- US-MOCK-03-2: As a developer, I want the mock to stand in for a real origin and forward unmatched calls to it.

**Use cases (from the BR):** UC-MOCK-03

**Acceptance criteria:**

1. AC-P13-S03-01: [e2e] Given New > Mock, then handler code and configuration files are created; settings Name, Port (fallback to a free port), Origin, Auto-restart on change (default on) and Enable CORS work.
2. AC-P13-S03-02: Given handlers using pm.mock.matchRequest, pm.mock.sendExample, pm.state (all methods), pm.datasets (P15), pm.test/expect, pm.environment, pm.globals, then a stateful CRUD mock works.
3. AC-P13-S03-03: [e2e] Given Logs, then filters by path, type (Request, State, System), method, status class, time window and header work; the State tab shows state; History lists runs with start time, source (App, CLI), started by, duration, calls, status.
4. AC-P13-S03-04: Given forward-to-origin, then unmatched calls are forwarded; a maximum request body size applies.
5. AC-P13-S03-05: Given state sessions enabled, then each x-mock-session has isolated state.
6. AC-P13-S03-06: Given `mock generate --from <collection|spec>`, then a code mock is generated; mock files sync with folder sync.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P13-S03-01 | e2e | Verifies AC-P13-S03-01. [e2e] Given New > Mock, then handler code and configuration files are created; settings Name, Port (fallback to a free port), Origin, Auto-restart on change (default on) and Enable CORS work. |
| TC-P13-S03-02 | integration | Verifies AC-P13-S03-02. Given handlers using pm.mock.matchRequest, pm.mock.sendExample, pm.state (all methods), pm.datasets (P15), pm.test/expect, pm.environment, pm.globals, then a stateful CRUD mock works. |
| TC-P13-S03-03 | e2e | Verifies AC-P13-S03-03. [e2e] Given Logs, then filters by path, type (Request, State, System), method, status class, time window and header work; the State tab shows state; History lists runs with start time, source (App, CLI), started by, duration, calls, status. |
| TC-P13-S03-04 | integration | Verifies AC-P13-S03-04. Given forward-to-origin, then unmatched calls are forwarded; a maximum request body size applies. |
| TC-P13-S03-05 | integration | Verifies AC-P13-S03-05. Given state sessions enabled, then each x-mock-session has isolated state. |
| TC-P13-S03-06 | integration | Verifies AC-P13-S03-06. Given `mock generate --from <collection\|spec>`, then a code mock is generated; mock files sync with folder sync. |
| TC-P13-S03-07 | security | Handler code runs in the sandbox with the same restrictions as scripts. |
| TC-P13-S03-08 | unit | pm.state semantics. |

**Code structure:**

- `modules/mocks/application`: CodeMockRunner in the mock host using the script sandbox; StateStore per session; MockLogStore with retention.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P13-S03-T01 | Code mock definition and files. |  |
| P13-S03-T02 | Runner with sandbox and state. |  |
| P13-S03-T03 | Logs, state and history views. |  |
| P13-S03-T04 | Forwarding and limits. |  |
| P13-S03-T05 | Sessions. |  |
| P13-S03-T06 | Generator. |  |
| P13-S03-T07 | Tests. |  |

**Dependencies:** P13-S01, P05-S01

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P13-S04 — Scenarios and behaviors

**Jira type:** Story (parent: Epic P13)

**BR features:** F-MOCK-04 Scenarios and behaviors

**Functional requirements covered:**

- FR-MOCK-04-1: Scenarios: create, rename, delete; one default scenario; select the active scenario per call with a header (`x-mock-scenario`) or as the default.
- FR-MOCK-04-2: Behaviors per scenario: Simulate error response (status code), Add response delay (ms), Simulate rate limiting (requests per minute, over-limit calls get 429), Chaos mode (random percentage of calls fail with 5xx).

**User stories (from the BR):**

- US-MOCK-04-1: As a tester, I want a scenario where 20 percent of calls fail with 5xx.

**Use cases (from the BR):** UC-MOCK-04

**Acceptance criteria:**

1. AC-P13-S04-01: [e2e] Given scenarios, then create, rename, delete and a default scenario exist; the active scenario per call is chosen with x-mock-scenario or the default.
2. AC-P13-S04-02: Given behaviors Simulate error response, Add response delay, Simulate rate limiting (over-limit calls get 429) and Chaos mode (random percentage fails with 5xx), then calls behave accordingly.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P13-S04-01 | e2e | Verifies AC-P13-S04-01. [e2e] Given scenarios, then create, rename, delete and a default scenario exist; the active scenario per call is chosen with x-mock-scenario or the default. |
| TC-P13-S04-02 | integration | Verifies AC-P13-S04-02. Given behaviors Simulate error response, Add response delay, Simulate rate limiting (over-limit calls get 429) and Chaos mode (random percentage fails with 5xx), then calls behave accordingly. |
| TC-P13-S04-03 | unit | Behavior decorators composed in order; chaos uses a seedable random source for tests. |

**Code structure:**

- `modules/mocks/domain`: Scenario with Behavior decorator chain.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P13-S04-T01 | Scenario model and selection. |  |
| P13-S04-T02 | Four behaviors. |  |
| P13-S04-T03 | UI. |  |
| P13-S04-T04 | Tests. |  |

**Dependencies:** P13-S03

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P13-S05 — Simulator

**Jira type:** Story (parent: Epic P13)

**BR features:** F-MOCK-05 Simulator

**Functional requirements covered:**

- FR-MOCK-05-1: A simulation contains member mocks; routing to a member by URL path (routing ID as first path segment) or by header.
- FR-MOCK-05-2: Run locally; edit; simulation file definition; scenarios and behaviors (error response, delay, rate limit) per member.
- FR-MOCK-05-3: Logs and history of simulation runs (duration, calls, status).
- FR-MOCK-05-4: Calls from the CLI.

**User stories (from the BR):**

- US-MOCK-05-1: As a tester, I want one address that simulates the payments, shipping and user services together.

**Use cases (from the BR):** UC-MOCK-05

**Acceptance criteria:**

1. AC-P13-S05-01: [e2e] Given a simulation with member mocks, then it runs locally and routes calls by URL path routing ID or by header.
2. AC-P13-S05-02: [e2e] Given edit, the simulation file, scenarios and behaviors per member, then they apply.
3. AC-P13-S05-03: [e2e] Given logs and history, then duration, calls and status per run are shown.
4. AC-P13-S05-04: Given the CLI, then calls through the simulation work.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P13-S05-01 | e2e | Verifies AC-P13-S05-01. [e2e] Given a simulation with member mocks, then it runs locally and routes calls by URL path routing ID or by header. |
| TC-P13-S05-02 | e2e | Verifies AC-P13-S05-02. [e2e] Given edit, the simulation file, scenarios and behaviors per member, then they apply. |
| TC-P13-S05-03 | e2e | Verifies AC-P13-S05-03. [e2e] Given logs and history, then duration, calls and status per run are shown. |
| TC-P13-S05-04 | integration | Verifies AC-P13-S05-04. Given the CLI, then calls through the simulation work. |
| TC-P13-S05-05 | unit | Routing resolution. |

**Code structure:**

- `modules/mocks/domain`: Simulation, RoutingRule; mock host runs the router.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P13-S05-T01 | Simulation model and router. |  |
| P13-S05-T02 | UI. |  |
| P13-S05-T03 | Logs and history. |  |
| P13-S05-T04 | Tests. |  |

**Dependencies:** P13-S04

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P13-S06 — gRPC mock server

**Jira type:** Story (parent: Epic P13)

**BR features:** F-MOCK-06 gRPC mock server, F-PROT-02 gRPC client

**Functional requirements covered:**

- FR-MOCK-06-1: Create a mock from a gRPC request's saved examples; the mock answers the service methods with the example messages; reuse mock responses.
- FR-PROT-02-10: gRPC mock server (F-MOCK-08).

**User stories (from the BR):**

- US-MOCK-06-1: As a developer, I want a gRPC mock answering my service methods from saved examples.
- US-PROT-02-1: As a back-end developer, I want to load methods by server reflection or from my `.proto` files.
- US-PROT-02-2: As a developer, I want to compose the request message in JSON with an example generated from the message type.
- US-PROT-02-3: As a developer, I want to work with client, server and bidirectional streams, sending messages and ending the stream.
- US-PROT-02-4: As a tester, I want to assert on status code, metadata, trailers and messages.

**Use cases (from the BR):** UC-MOCK-06, UC-PROT-02

**Acceptance criteria:**

1. AC-P13-S06-01: Given a gRPC request with examples, when a mock is created from it, then a gRPC server in the mock host answers the methods with example messages; mock responses can be reused.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P13-S06-01 | integration | Verifies AC-P13-S06-01. Given a gRPC request with examples, when a mock is created from it, then a gRPC server in the mock host answers the methods with example messages; mock responses can be reused. |
| TC-P13-S06-02 | contract | gRPC mock passes the listener contract. |

**Code structure:**

- `modules/mocks/adapters`: GrpcMockServer on @grpc/grpc-js using descriptors from the request.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P13-S06-T01 | gRPC mock server. |  |
| P13-S06-T02 | Create-from-request flow. |  |
| P13-S06-T03 | Tests. |  |

**Dependencies:** P13-S01, P10-S02

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P13-S07 — Run collections and performance tests with a mock

**Jira type:** Story (parent: Epic P13)

**BR features:** F-RUN-02 Run results and history, F-RUN-06 Run with a mock

**Functional requirements covered:**

- FR-RUN-06-1: Select a mock (F-MOCK-03) for a run; the mock starts locally and intercepts the origins it stands in for.
- FR-RUN-06-2: Mock events (calls received, scenario applied) shown in the run results.
- FR-RUN-02-2: Errors tab listing script errors and network errors per request; mock events tab when run with a mock.

**User stories (from the BR):**

- US-RUN-02-1: As a tester, I want to filter a run's results to failed tests and open the failing request.
- US-RUN-02-2: As a tester, I want to export results for a report.
- US-RUN-06-1: As a tester, I want to check how my flow behaves when a dependency is slow, by running against a mock scenario.

**Use cases (from the BR):** UC-RUN-02, UC-RUN-06

**Acceptance criteria:**

1. AC-P13-S07-01: [e2e] Given the Runner, when a mock is selected, then it starts locally and intercepts its origins; mock events appear in a Mock events tab of the run results.
2. AC-P13-S07-02: Given a performance test (P15) with a mock, then the same selection works.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P13-S07-01 | e2e | Verifies AC-P13-S07-01. [e2e] Given the Runner, when a mock is selected, then it starts locally and intercepts its origins; mock events appear in a Mock events tab of the run results. |
| TC-P13-S07-02 | integration | Verifies AC-P13-S07-02. Given a performance test (P15) with a mock, then the same selection works. |
| TC-P13-S07-03 | integration | Origin interception routes only the configured hosts. |

**Code structure:**

- Runner integration with the mock host (origin interception through the executor network policy).

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P13-S07-T01 | Mock selection in runs. |  |
| P13-S07-T02 | Origin interception. |  |
| P13-S07-T03 | Mock events tab. |  |
| P13-S07-T04 | Tests. |  |

**Dependencies:** P13-S03, P06-S02

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P13-S08 — Mocks and simulations in the CLI

**Jira type:** Story (parent: Epic P13)

**BR features:** F-CLI-08 Mocks and simulations in the CLI

**Functional requirements covered:**

- FR-CLI-08-1: `mock run <mock|collection> [--port] [--forward-to-origin] [--max-body-size]`, `mock stop`, `mock list`, `mock get`, `mock delete`, `mock log [--follow]`, `mock generate --from <collection|spec>`.
- FR-CLI-08-2: `simulation run|stop|list|log` and calls through a simulation.

**User stories (from the BR):**

- US-CLI-08-1: As a tester, I want CI to start a mock, run tests against it, and stop it.

**Use cases (from the BR):** UC-CLI-08

**Acceptance criteria:**

1. AC-P13-S08-01: Given `mock run <mock|collection> [--port] [--forward-to-origin] [--max-body-size]`, `mock stop`, `mock list`, `mock get`, `mock delete`, `mock log [--follow]`, `mock generate --from`, then they work.
2. AC-P13-S08-02: Given `simulation run|stop|list|log`, then they work.
3. AC-P13-S08-03: Given `collection run --mock <mock>`, then the run uses the mock.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P13-S08-01 | integration | Verifies AC-P13-S08-01. Given `mock run <mock\|collection> [--port] [--forward-to-origin] [--max-body-size]`, `mock stop`, `mock list`, `mock get`, `mock delete`, `mock log [--follow]`, `mock generate --from`, then they work. |
| TC-P13-S08-02 | integration | Verifies AC-P13-S08-02. Given `simulation run\|stop\|list\|log`, then they work. |
| TC-P13-S08-03 | integration | Verifies AC-P13-S08-03. Given `collection run --mock <mock>`, then the run uses the mock. |
| TC-P13-S08-04 | parity | Mock behaviour identical from app and CLI. |

**Code structure:**

- `apps/cli` mock and simulation commands over `modules/mocks`.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P13-S08-T01 | mock commands. |  |
| P13-S08-T02 | simulation commands. |  |
| P13-S08-T03 | run --mock. |  |
| P13-S08-T04 | Tests. |  |

**Dependencies:** P13-S05, P06-S05

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.

