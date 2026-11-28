# P05 — Scripts and tests

| Item | Value |
|---|---|
| Jira type | Epic |
| Goal | Requests carry JavaScript logic and tests with the full Postman `pm` API, running safely in a sandbox; results, logs and visualizations are shown. |
| Visible and usable at the end | Scripts tab (Pre-request, Post-response) on requests, folders and collections with snippets and autocomplete; Test Results tab with filter and rerun; Console with script logs; Visualize tab; package library. |
| Real test that closes the phase | The owner imports nothing new but writes a login request whose post-response script stores a token, a second request that uses it and asserts status, schema and response time; adds a collection-level test; renders a response as a table in Visualize; shares a helper through a package; and runs a third-party script that tries to read a file and sees it blocked. |
| Depends on | P04 |
| Stories and tasks | 8 |

Read the plan rules in `README.md` first. The Definition of Done of `README.md` Section 4 applies to every item below in addition to its own criteria.

## Contents

- Task P05-S01 — Script sandbox host
- Story P05-S02 — Script editor with snippets
- Story P05-S03 — The pm API
- Story P05-S04 — Tests and the Test Results tab
- Story P05-S05 — Requests from scripts and execution control
- Story P05-S06 — Visualizer
- Story P05-S07 — Console with script logs
- Story P05-S08 — Packages

---

## Task P05-S01 — Script sandbox host

**Jira type:** Task (parent: Epic P05)

**BR features:** F-SCR-02 Script execution model

**Functional requirements covered:**

- FR-SCR-02-1: Order for each request: collection pre-request, folder pre-request (outer to inner), request pre-request, send, collection post-response, folder post-response (outer to inner), request post-response.
- FR-SCR-02-2: Scripts may be asynchronous (promises, `await`, timers); the request waits for pre-request scripts to settle; a script timeout setting stops runaway scripts.
- FR-SCR-02-3: Sandbox: no file system, process, or network access other than `pm.sendRequest`, `pm.execution.runRequest` and the documented objects (GR-29).
- FR-SCR-02-4: Global objects available: standard JavaScript built-ins (Array, ArrayBuffer, Atomics, BigInt and typed arrays, Boolean, DataView, Date, Error types, Intl, JSON, Map, Math, Number, Object, Promise, Proxy, Reflect, RegExp,
- FR-SCR-02-5: Built-in libraries available through `require`: ajv, chai, cheerio, csv-parse/lib/sync, lodash, moment, postman-collection, uuid, xml2js, and the Node.js-compatible modules path, assert, buffer, util, url, punycode, quer
- FR-SCR-02-6: Errors in a script are reported with line and column in the Console and the response pane; an error in a pre-request script prevents sending.
- FR-SCR-02-7: Compatibility: scripts written for Postman's `pm` API run unchanged. Support for the older pre-`pm` syntax (`postman.*`, `tests[]`) is an open decision (Section 32).

**Global rules applied:** GR-29 Scripts run in a sandbox with no access to the file system, processes or the API Client database, except through the documented `pm` API and

**Non-functional requirements:** NFR-SEC-02 Scripts, visualizers, HTML previews and documentation previews run sandboxed with no access to the database, file system or processes (GR-29; NFR-COMP-02 Scripts written for Postman's `pm` API run unchanged (FR-SCR-02-7).

**User stories (from the BR):**

- US-SCR-02-1: As a tester, I want collection scripts to run before folder and request scripts, so that shared setup happens first.
- US-SCR-02-2: As a user importing a third-party collection, I want its scripts unable to touch my files.

**Use cases (from the BR):** UC-SCR-02

**Acceptance criteria:**

1. AC-P05-S01-01: Given a script, when it runs, then it executes in the sandbox utility process through postman-sandbox; the main process never runs user code.
2. AC-P05-S01-02: Given scripts that try to use require("fs"), child_process, process, the database file, or network sockets directly, then each attempt fails with an error and nothing is accessed.
3. AC-P05-S01-03: Given an infinite loop or memory blow-up, then the per-script timeout or memory limit terminates the sandbox, the script fails with a clear error, and the sandbox restarts.
4. AC-P05-S01-04: Given asynchronous scripts (promises, await, timers), then the request waits for pre-request scripts to settle.
5. AC-P05-S01-05: Given the order collection -> folders (outer to inner) -> request for pre-request and post-response, then logs show that order.
6. AC-P05-S01-06: Given the global objects and libraries of BR FR-SCR-02-4 and FR-SCR-02-5, then each is available; deprecated libraries follow decision OD-05.
7. AC-P05-S01-07: Given a script error, then line and column are reported in the Console and the response pane; a pre-request error prevents sending.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P05-S01-01 | integration | Verifies AC-P05-S01-01. Given a script, when it runs, then it executes in the sandbox utility process through postman-sandbox; the main process never runs user code. |
| TC-P05-S01-02 | security | Verifies AC-P05-S01-02. Given scripts that try to use require("fs"), child_process, process, the database file, or network sockets directly, then each attempt fails with an error and nothing is accessed. |
| TC-P05-S01-03 | integration | Verifies AC-P05-S01-03. Given an infinite loop or memory blow-up, then the per-script timeout or memory limit terminates the sandbox, the script fails with a clear error, and the sandbox restarts. |
| TC-P05-S01-04 | integration | Verifies AC-P05-S01-04. Given asynchronous scripts (promises, await, timers), then the request waits for pre-request scripts to settle. |
| TC-P05-S01-05 | integration | Verifies AC-P05-S01-05. Given the order collection -> folders (outer to inner) -> request for pre-request and post-response, then logs show that order. |
| TC-P05-S01-06 | unit | Verifies AC-P05-S01-06. Given the global objects and libraries of BR FR-SCR-02-4 and FR-SCR-02-5, then each is available; deprecated libraries follow decision OD-05. |
| TC-P05-S01-07 | integration | Verifies AC-P05-S01-07. Given a script error, then line and column are reported in the Console and the response pane; a pre-request error prevents sending. |
| TC-P05-S01-08 | compat | Corpus scripts for every `pm` group pass with the same results as Postman. |
| TC-P05-S01-09 | security | Sandbox escape test suite (prototype pollution of host objects, constructor tricks, timers after timeout) all fail to escape. |

**Code structure:**

- `modules/scripting/application`: ScriptRunner port, ScriptHooks per protocol, ExecutionOrder; `adapters`: PostmanSandboxRunner in the sandbox utility process.
- Pipeline stages 3 and 8 in `modules/execution` call ScriptRunner.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P05-S01-T01 | Sandbox utility process entry with limits. |  |
| P05-S01-T02 | PostmanSandboxRunner adapter and message contract. |  |
| P05-S01-T03 | Pipeline integration for pre-request and post-response stages with order. |  |
| P05-S01-T04 | Error mapping with line/column. |  |
| P05-S01-T05 | Escape test suite. |  |
| P05-S01-T06 | Decision OD-05 and OD-06 applied as configuration. |  |

**Dependencies:** P00-S06, P01-S06

**Risks and spikes:** S-02 results; OD-05, OD-06.

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P05-S02 — Script editor with snippets

**Jira type:** Story (parent: Epic P05)

**BR features:** F-SCR-01 Script editor

**Functional requirements covered:**

- FR-SCR-01-1: Scripts tab with two editors: Pre-request and Post-response, on requests, folders and collections (and protocol-specific hooks for gRPC, Kafka, MCP, webhooks, Socket.IO where applicable).
- FR-SCR-01-2: Editor: JavaScript highlighting, autocomplete of the `pm` API and of variables, linting, formatting, find/replace, line numbers, folding, settings from FR-APP-07-5, "open in a larger editor" view.
- FR-SCR-01-3: Snippets panel (collapsible) with at least: Get an environment variable, Get a global variable, Get a variable, Get a collection variable, Set an environment variable, Set a global variable, Set a collection variable, Cl
- FR-SCR-01-4: Script documentation: comments rendered in documentation (Add documentation to pre-request/post-response scripts).
- FR-SCR-01-5: Packages from the package library inserted with `pm.require` (F-SCR-07).

**User stories (from the BR):**

- US-SCR-01-1: As a tester, I want to write JavaScript after the response to assert status and body.
- US-SCR-01-2: As a developer, I want to compute a signature in a pre-request script.
- US-SCR-01-3: As a beginner, I want snippets I can click to insert common tests.
- US-SCR-01-4: As a team, we want shared setup code on the collection that runs for every request.

**Use cases (from the BR):** UC-SCR-01

**Acceptance criteria:**

1. AC-P05-S02-01: [e2e] Given a request, folder or collection, then a Scripts tab shows Pre-request and Post-response editors (protocol hooks added by protocol epics).
2. AC-P05-S02-02: [e2e] Given the editor, then JavaScript highlighting, `pm` API and variable autocomplete, linting, formatting, find/replace, line numbers, folding and a larger editor view work, using editor settings.
3. AC-P05-S02-03: [e2e] Given the snippets panel, when a snippet from BR FR-SCR-01-3 is clicked, then its code is inserted at the cursor.
4. AC-P05-S02-04: [e2e] Given comments in scripts, then they appear in the documentation of the request (P14 rendering).
5. AC-P05-S02-05: [e2e] Given `pm.require` with a package (P05-S08), then autocomplete lists packages.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P05-S02-01 | e2e | Verifies AC-P05-S02-01. [e2e] Given a request, folder or collection, then a Scripts tab shows Pre-request and Post-response editors (protocol hooks added by protocol epics). |
| TC-P05-S02-02 | e2e | Verifies AC-P05-S02-02. [e2e] Given the editor, then JavaScript highlighting, `pm` API and variable autocomplete, linting, formatting, find/replace, line numbers, folding and a larger editor view work, using editor settings. |
| TC-P05-S02-03 | e2e | Verifies AC-P05-S02-03. [e2e] Given the snippets panel, when a snippet from BR FR-SCR-01-3 is clicked, then its code is inserted at the cursor. |
| TC-P05-S02-04 | e2e | Verifies AC-P05-S02-04. [e2e] Given comments in scripts, then they appear in the documentation of the request (P14 rendering). |
| TC-P05-S02-05 | e2e | Verifies AC-P05-S02-05. [e2e] Given `pm.require` with a package (P05-S08), then autocomplete lists packages. |
| TC-P05-S02-06 | unit | Snippet catalogue contains every snippet of the BR list and each snippet passes the corpus run. |

**Code structure:**

- CodeMirror JavaScript language with `pm` type definitions for autocomplete; snippet catalogue registry; renderer Scripts tab.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P05-S02-T01 | Scripts tab on requests, folders, collections. |  |
| P05-S02-T02 | `pm` typings and autocomplete source. |  |
| P05-S02-T03 | Snippets catalogue and panel. |  |
| P05-S02-T04 | Tests. |  |

**Dependencies:** P05-S01, P03-S03

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P05-S03 — The pm API

**Jira type:** Story (parent: Epic P05)

**BR features:** F-SCR-03 The `pm` scripting API

**Functional requirements covered:**

- FR-SCR-03-1: `pm.request`: url, headers (`add`, `remove`, `upsert`, `get`, `has`, `toObject`), method, body, auth, name, id; editable in pre-request scripts; protocol-specific properties for HTTP, gRPC (metadata, messages, method pat
- FR-SCR-03-2: `pm.response`: `code`, `status`, `headers`, `cookies`, `responseTime`, `responseSize`, `text()`, `json()`, `to.have.*` and `to.be.*` assertion helpers; protocol-specific properties for gRPC (statusCode, metadata, trailer
- FR-SCR-03-3: `pm.info`: `eventName` (prerequest or test), `iteration`, `iterationCount`, `requestName`, `requestId`.
- FR-SCR-03-4: `pm.cookies`: `has`, `get`, `toObject`; `pm.cookies.jar()`: `set(url, name, value, cb)`, `set(url, {name, value, httpOnly}, cb)`, `get`, `getAll(url, options, cb)`, `unset`, `clear`; restricted to allowlisted domains (FR
- FR-SCR-03-5: Variables: `pm.globals`, `pm.collectionVariables`, `pm.environment` each with `has`, `get`, `set`, `replaceIn`, `toObject`, `unset`, `clear`; `pm.environment.name`; `pm.iterationData` with `has`, `get`, `toObject`, `toJS
- FR-SCR-03-6: `pm.sendRequest(urlOrRequest, callback)` and promise form: send an arbitrary request from a script; response object as `pm.response`.
- FR-SCR-03-7: `pm.execution`: `setNextRequest(nameOrId | null)`, `skipRequest()`, `runRequest(id, options)` with variable resolution rules, `location` (path of the current item) and `location.current`.
- FR-SCR-03-8: `pm.test(name, fn)` (sync and async), `pm.test.skip`, `pm.expect` (Chai BDD), `pm.expect.fail`.
- FR-SCR-03-9: `pm.require('@scope/package')`, `pm.require('npm:package@version')`, `pm.require('jsr:package')`.
- FR-SCR-03-10: `pm.vault.get`, `set`, `unset` (F-VLT-02).
- FR-SCR-03-11: `pm.visualizer.set`, `pm.visualizer.clear`, `pm.getData` (F-RES-06).
- FR-SCR-03-12: `pm.datasets(id)`, `dataset.executeView(viewId, params)`, `dataset.executeQuery(sql, params, options)` (F-DATA-01).
- FR-SCR-03-13: `pm.mock.matchRequest()`, `pm.mock.sendExample()` with path variable, query parameter and body matching rules (F-MOCK-03).
- FR-SCR-03-14: `pm.state`: `get`, `set`, `delete`, `has`, `keys`, `size`, `clear`, `toObject`, `increment(key, delta)`, `push(key, items)`, `addToSet(key, item)` (mocks).
- FR-SCR-03-15: `pm.message` for message-based protocols (Kafka On message, webhook events, Socket.IO and WebSocket where scripts apply).
- FR-SCR-03-16: Legacy (pre-`pm`) globals such as `postman.setEnvironmentVariable`, `responseBody` and `tests[...]`: provided only if the owner decides so (Section 32).

**Non-functional requirements:** NFR-COMP-02 Scripts written for Postman's `pm` API run unchanged (FR-SCR-02-7).

**User stories (from the BR):**

- US-SCR-03-1: As a tester, I want to read the response JSON and set an environment variable from it.
- US-SCR-03-2: As a developer, I want my Postman scripts to run unchanged.

**Use cases (from the BR):** UC-SCR-03

**Acceptance criteria:**

1. AC-P05-S03-01: Given the corpus, then every member listed in BR FR-SCR-03-1 to FR-SCR-03-15 behaves as in Postman: request (including header add/remove/upsert), response (text, json, assertion helpers, JSON Schema), info, cookies and jar (allowlisted domains), globals, collectionVariables, environment, iterationData, variables, sendRequest, execution, test/expect, require, vault (P08), visualizer, datasets (P15), mock (P13), state (P13), message (protocol epics).
2. AC-P05-S03-02: Given variable changes from scripts, then they persist according to scope rules (current values) and appear in the variables pane.
3. AC-P05-S03-03: Given FR-SCR-03-16 (pre-`pm` syntax), then it is enabled or disabled according to decision OD-06.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P05-S03-01 | compat | Verifies AC-P05-S03-01. Given the corpus, then every member listed in BR FR-SCR-03-1 to FR-SCR-03-15 behaves as in Postman: request (including header add/remove/upsert), response (text, json, assertion helpers, JSON Schema), info, cookies and jar (allowlisted domains), globals, collectionVariables, environment, iterationData, variables, sendRequest, execution, test/expect, require, vault (P08), visualizer, datasets (P15), mock (P13), state (P13), message (protocol epics). |
| TC-P05-S03-02 | integration | Verifies AC-P05-S03-02. Given variable changes from scripts, then they persist according to scope rules (current values) and appear in the variables pane. |
| TC-P05-S03-03 | unit | Verifies AC-P05-S03-03. Given FR-SCR-03-16 (pre-`pm` syntax), then it is enabled or disabled according to decision OD-06. |
| TC-P05-S03-04 | compat | One corpus case per method listed in the BR. |
| TC-P05-S03-05 | unit | Bridge mapping between sandbox results and domain variable updates. |

**Code structure:**

- `modules/scripting/application`: ScriptContextBuilder (request, response, variables, cookies, info) and ScriptResultApplier (variable writes, cookie writes, next-request directives, test results, console, visualizer).

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P05-S03-T01 | Context builder for HTTP. |  |
| P05-S03-T02 | Result applier. |  |
| P05-S03-T03 | Corpus cases per method. |  |
| P05-S03-T04 | OD-06 configuration. |  |
| P05-S03-T05 | Tests. |  |

**Dependencies:** P05-S01

**Risks and spikes:** OD-06.

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P05-S04 — Tests and the Test Results tab

**Jira type:** Story (parent: Epic P05)

**BR features:** F-RES-04 Test results tab, F-SCR-04 Test assertions

**Functional requirements covered:**

- FR-SCR-04-1: Assertion patterns supported: status code and status name, response time, headers existence and value, cookies, body contains, JSON value, deep equality, type checks, array includes/length, object properties, value in a 
- FR-SCR-04-2: Multiple assertions per test; a test fails at the first failed assertion with a readable message ("expected X to equal Y").
- FR-SCR-04-3: Custom failure messages through `pm.expect(value, message)`.
- FR-SCR-04-4: Test results are reported per request in the response pane, the runner, the CLI reporters and the Console.
- FR-SCR-04-5: Troubleshooting guidance for common errors: deep equality, variable not defined, assertion on undefined, test not failing (missing `pm.test` wrapper or async without await).
- FR-RES-04-1: Tab title shows passed/total.
- FR-RES-04-2: Filter: All, Passed, Skipped, Failed.
- FR-RES-04-3: Each test shows name, result and failure message (expected vs actual).
- FR-RES-04-4: Refresh results: rerun post-response tests against the current response without resending.

**User stories (from the BR):**

- US-RES-04-1: As a tester, I want to see which tests passed or failed for the last response.
- US-RES-04-2: As a tester, I want to rerun my tests after editing them without calling the API again.
- US-SCR-04-1: As a tester, I want to assert status, headers, cookies, body values, types, array and object properties, and response time.
- US-SCR-04-2: As a tester, I want collection- and folder-level tests that apply to every request.

**Use cases (from the BR):** UC-RES-04, UC-SCR-04

**Acceptance criteria:**

1. AC-P05-S04-01: [e2e] Given post-response tests, then the Test Results tab shows passed/total in its title, filters All/Passed/Skipped/Failed, and each test with its failure message (expected vs actual).
2. AC-P05-S04-02: [e2e] Given Refresh results, then tests rerun on the current response without sending.
3. AC-P05-S04-03: Given the assertion patterns of BR FR-SCR-04-1 (status, response time, headers, cookies, body contains, JSON value, deep equality, types, arrays, objects, sets, containment, environment name, JSON Schema, XML to JSON), then each passes and fails as in Postman.
4. AC-P05-S04-04: [e2e] Given collection- and folder-level tests, then they run for every request and appear with the request.
5. AC-P05-S04-05: [e2e] Given common mistakes (deep equality, variable not defined, assertion on undefined, missing pm.test, async without await), then the Console and help explain them.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P05-S04-01 | e2e | Verifies AC-P05-S04-01. [e2e] Given post-response tests, then the Test Results tab shows passed/total in its title, filters All/Passed/Skipped/Failed, and each test with its failure message (expected vs actual). |
| TC-P05-S04-02 | e2e | Verifies AC-P05-S04-02. [e2e] Given Refresh results, then tests rerun on the current response without sending. |
| TC-P05-S04-03 | compat | Verifies AC-P05-S04-03. Given the assertion patterns of BR FR-SCR-04-1 (status, response time, headers, cookies, body contains, JSON value, deep equality, types, arrays, objects, sets, containment, environment name, JSON Schema, XML to JSON), then each passes and fails as in Postman. |
| TC-P05-S04-04 | e2e | Verifies AC-P05-S04-04. [e2e] Given collection- and folder-level tests, then they run for every request and appear with the request. |
| TC-P05-S04-05 | e2e | Verifies AC-P05-S04-05. [e2e] Given common mistakes (deep equality, variable not defined, assertion on undefined, missing pm.test, async without await), then the Console and help explain them. |
| TC-P05-S04-06 | unit | Test result model and aggregation for runner and reporters (shared, DRY). |

**Code structure:**

- `modules/scripting/domain`: TestResult, TestSummary; renderer Test Results tab.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P05-S04-T01 | Test result model and aggregation. |  |
| P05-S04-T02 | Test Results tab with filter and refresh. |  |
| P05-S04-T03 | Troubleshooting help content. |  |
| P05-S04-T04 | Tests. |  |

**Dependencies:** P05-S03

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P05-S05 — Requests from scripts and execution control

**Jira type:** Story (parent: Epic P05)

**BR features:** F-SCR-05 Requests from scripts, F-SCR-06 Execution control

**Functional requirements covered:**

- FR-SCR-05-1: `pm.sendRequest` with a URL string or a request definition (method, url, header, body modes), callback and promise forms, honouring proxy, certificates and cookie settings.
- FR-SCR-05-2: `pm.execution.runRequest(requestId, options)` runs a saved request of the collection with its own scripts and returns its response, with variable overrides.
- FR-SCR-05-3: Requests sent from scripts appear in the Console, nested under the parent request.
- FR-SCR-06-1: `setNextRequest(name or id)` in pre-request or post-response scripts sets the next request of a collection run; `setNextRequest(null)` stops the run; the call takes effect after the current request completes and only wit
- FR-SCR-06-2: `skipRequest()` in a pre-request script skips sending the current request (and its post-response scripts).
- FR-SCR-06-3: Guidance and warnings: setNextRequest only works when running the whole collection or a folder in the runner; infinite loops are stopped by a maximum-iterations safety setting.

**User stories (from the BR):**

- US-SCR-05-1: As a developer, I want to fetch a token from a pre-request script before the main request is sent.
- US-SCR-06-1: As a tester, I want to loop over a request until a condition is met.
- US-SCR-06-2: As a tester, I want to skip a request based on a variable.

**Use cases (from the BR):** UC-SCR-05, UC-SCR-06

**Acceptance criteria:**

1. AC-P05-S05-01: Given `pm.sendRequest` with a URL string or request definition (callback and promise forms), then the request goes through the executor honouring proxy, certificates and cookies, and appears nested under its parent in the Console.
2. AC-P05-S05-02: Given `pm.execution.runRequest(id, options)`, then the saved request runs with its own scripts and variable overrides and returns its response.
3. AC-P05-S05-03: Given `skipRequest()` in a pre-request script, then the request is not sent and its post-response scripts do not run.
4. AC-P05-S05-04: Given `setNextRequest(name or id)` and `setNextRequest(null)`, then the runner (P06) follows or stops; outside the runner a warning explains it has no effect.
5. AC-P05-S05-05: Given a loop with setNextRequest, then the maximum-iterations safety setting stops it with a message.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P05-S05-01 | integration | Verifies AC-P05-S05-01. Given `pm.sendRequest` with a URL string or request definition (callback and promise forms), then the request goes through the executor honouring proxy, certificates and cookies, and appears nested under its parent in the Console. |
| TC-P05-S05-02 | integration | Verifies AC-P05-S05-02. Given `pm.execution.runRequest(id, options)`, then the saved request runs with its own scripts and variable overrides and returns its response. |
| TC-P05-S05-03 | integration | Verifies AC-P05-S05-03. Given `skipRequest()` in a pre-request script, then the request is not sent and its post-response scripts do not run. |
| TC-P05-S05-04 | integration | Verifies AC-P05-S05-04. Given `setNextRequest(name or id)` and `setNextRequest(null)`, then the runner (P06) follows or stops; outside the runner a warning explains it has no effect. |
| TC-P05-S05-05 | integration | Verifies AC-P05-S05-05. Given a loop with setNextRequest, then the maximum-iterations safety setting stops it with a message. |
| TC-P05-S05-06 | unit | Next-request directive resolution by name and id within the same collection. |

**Code structure:**

- `modules/scripting/application`: ScriptRequestBridge (executor calls from the sandbox via the main process), ExecutionDirectives.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P05-S05-T01 | sendRequest bridge. |  |
| P05-S05-T02 | runRequest bridge. |  |
| P05-S05-T03 | skipRequest and setNextRequest directives. |  |
| P05-S05-T04 | Loop safety setting. |  |
| P05-S05-T05 | Tests. |  |

**Dependencies:** P05-S03

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P05-S06 — Visualizer

**Jira type:** Story (parent: Epic P05)

**BR features:** F-RES-06 Visualizer

**Functional requirements covered:**

- FR-RES-06-1: `pm.visualizer.set(template, data, options)` with a Handlebars template; `pm.visualizer.clear()`; `pm.getData(callback)` inside the template to read data.
- FR-RES-06-2: The template may load external libraries by `<script src>` and styles; it runs in a sandboxed frame with no access to API Client.
- FR-RES-06-3: Visualize tab shows the result; errors appear with a link to debugging instructions (open developer tools for the visualizer frame).

**Non-functional requirements:** NFR-SEC-02 Scripts, visualizers, HTML previews and documentation previews run sandboxed with no access to the database, file system or processes (GR-29

**User stories (from the BR):**

- US-RES-06-1: As a developer, I want to render a JSON array as an HTML table in the Visualize tab.
- US-RES-06-2: As a developer, I want to use a chart library to plot response data.

**Use cases (from the BR):** UC-RES-06

**Acceptance criteria:**

1. AC-P05-S06-01: [e2e] Given `pm.visualizer.set(template, data, options)` with a Handlebars table template, then the Visualize tab renders the table; `pm.visualizer.clear()` clears it.
2. AC-P05-S06-02: [e2e] Given a template that loads a chart library by `<script src>`, then the chart renders and `pm.getData(callback)` returns the data.
3. AC-P05-S06-03: Given a template, then it runs in a sandboxed view without access to IPC or the app; its only channel is the validated postMessage for pm.getData.
4. AC-P05-S06-04: [e2e] Given a template error, then the error is shown with a link to open developer tools for the visualizer frame.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P05-S06-01 | e2e | Verifies AC-P05-S06-01. [e2e] Given `pm.visualizer.set(template, data, options)` with a Handlebars table template, then the Visualize tab renders the table; `pm.visualizer.clear()` clears it. |
| TC-P05-S06-02 | e2e | Verifies AC-P05-S06-02. [e2e] Given a template that loads a chart library by `<script src>`, then the chart renders and `pm.getData(callback)` returns the data. |
| TC-P05-S06-03 | security | Verifies AC-P05-S06-03. Given a template, then it runs in a sandboxed view without access to IPC or the app; its only channel is the validated postMessage for pm.getData. |
| TC-P05-S06-04 | e2e | Verifies AC-P05-S06-04. [e2e] Given a template error, then the error is shown with a link to open developer tools for the visualizer frame. |
| TC-P05-S06-05 | unit | Template rendering with handlebars 4.7.10 and data passing. |

**Code structure:**

- Untrusted view host from `ui/` reused; VisualizerPresenter in the renderer.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P05-S06-T01 | Visualizer view with Handlebars rendering. |  |
| P05-S06-T02 | pm.getData bridge. |  |
| P05-S06-T03 | Error display and developer tools. |  |
| P05-S06-T04 | Tests. |  |

**Dependencies:** P05-S03, P01-S07

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P05-S07 — Console with script logs

**Jira type:** Story (parent: Epic P05)

**BR features:** F-SCR-08 Console

**Functional requirements covered:**

- FR-SCR-08-2: Log levels from scripts: `console.log`, `info`, `warn`, `error`; objects expandable.

**User stories (from the BR):**

- US-SCR-08-1: As a developer, I want to see the raw request and response of every call, including redirects and script requests.
- US-SCR-08-2: As a developer, I want `console.log` output from my scripts.

**Use cases (from the BR):** UC-SCR-08

**Acceptance criteria:**

1. AC-P05-S07-01: [e2e] Given `console.log`, `info`, `warn`, `error` in scripts, then entries appear with level, are filterable, and objects are expandable.
2. AC-P05-S07-02: [e2e] Given a script logs a secret, then it is masked.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P05-S07-01 | e2e | Verifies AC-P05-S07-01. [e2e] Given `console.log`, `info`, `warn`, `error` in scripts, then entries appear with level, are filterable, and objects are expandable. |
| TC-P05-S07-02 | e2e | Verifies AC-P05-S07-02. [e2e] Given a script logs a secret, then it is masked. |
| TC-P05-S07-03 | unit | Log entry serialization of objects with depth limit. |

**Code structure:**

- Console event types extended with script log entries.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P05-S07-T01 | Script log events. |  |
| P05-S07-T02 | Console rendering of levels and objects. |  |
| P05-S07-T03 | Tests. |  |

**Dependencies:** P01-S10, P05-S01

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P05-S08 — Packages

**Jira type:** Story (parent: Epic P05)

**BR features:** F-SCR-07 Packages

**Functional requirements covered:**

- FR-SCR-07-1: Package library per profile: add a package (name, summary, code), add existing code to a package, write code with exports, documentation (Markdown), edit, delete, import into scripts.
- FR-SCR-07-2: Packages may use the built-in libraries and other packages.
- FR-SCR-07-3: External registries: `npm:` and `jsr:` prefixes, public packages, private packages with registry credentials, pinned version or latest, list of external packages used by a script.
- FR-SCR-07-4: Constraints: packages over 50 MB, top-level `await`, and packages needing unsupported Node.js built-ins are rejected with an explanation; default and named exports accessible (`.default`).
- FR-SCR-07-5: External packages are cached locally so runs work offline after the first download.

**User stories (from the BR):**

- US-SCR-07-1: As a team lead, I want a package of shared test helpers that every collection imports.
- US-SCR-07-2: As a developer, I want to import a public npm or JSR package into my script.

**Use cases (from the BR):** UC-SCR-07

**Acceptance criteria:**

1. AC-P05-S08-01: [e2e] Given the package library, then add a package (name, summary, code), add existing code to a package, write documentation, edit and delete work; `pm.require("@scope/name")` imports it.
2. AC-P05-S08-02: Given `pm.require("npm:package@version")` and `pm.require("jsr:package")`, then public packages download once, are cached locally and work offline afterwards; private registries use stored credentials.
3. AC-P05-S08-03: Given a package over 50 MB, with top-level await, or needing unsupported Node built-ins, then it is rejected with an explanation; default and named exports are accessible.
4. AC-P05-S08-04: [e2e] Given a script, then the external packages it uses are listed.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P05-S08-01 | e2e | Verifies AC-P05-S08-01. [e2e] Given the package library, then add a package (name, summary, code), add existing code to a package, write documentation, edit and delete work; `pm.require("@scope/name")` imports it. |
| TC-P05-S08-02 | integration | Verifies AC-P05-S08-02. Given `pm.require("npm:package@version")` and `pm.require("jsr:package")`, then public packages download once, are cached locally and work offline afterwards; private registries use stored credentials. |
| TC-P05-S08-03 | integration | Verifies AC-P05-S08-03. Given a package over 50 MB, with top-level await, or needing unsupported Node built-ins, then it is rejected with an explanation; default and named exports are accessible. |
| TC-P05-S08-04 | e2e | Verifies AC-P05-S08-04. [e2e] Given a script, then the external packages it uses are listed. |
| TC-P05-S08-05 | unit | Package resolution order: library, cache, registry. |
| TC-P05-S08-06 | security | Downloaded package integrity verified against the registry integrity hash. |

**Code structure:**

- `modules/scripting/application`: PackageLibrary (CRUD, versions), PackageResolver (library, cache, npm/jsr registries) run in the main process; resolved code passed to the sandbox.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P05-S08-T01 | Package library storage and UI. |  |
| P05-S08-T02 | Resolver with cache and integrity checks. |  |
| P05-S08-T03 | Private registry credentials (secrets). |  |
| P05-S08-T04 | Limits and errors. |  |
| P05-S08-T05 | Tests. |  |

**Dependencies:** P05-S03

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.

