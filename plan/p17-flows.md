# P17 — Flows

| Item | Value |
|---|---|
| Jira type | Epic |
| Goal | Users build API workflows visually with blocks, run them locally and from the CLI. |
| Visible and usable at the end | Flow canvas with every non-AI block type, connections, FQL and TypeScript evaluation, snapshots and scenarios, visualisation and slides, connectors, local runs and `apiclient flows` commands. |
| Real test that closes the phase | The owner builds a flow that pages through an API with a loop, filters records with FQL, posts each to another API, shows a table, saves a snapshot and runs it from the CLI. |
| Depends on | P16 |
| Stories and tasks | 2 |

Read the plan rules in `README.md` first. The Definition of Done of `README.md` Section 4 applies to every item below in addition to its own criteria.

## Contents

- Story P17-S01 — Flow editor and runtime
- Story P17-S02 — Flows in the CLI

---

## Story P17-S01 — Flow editor and runtime

**Jira type:** Story (parent: Epic P17)

**BR features:** F-FLOW-01 Flow editor and local execution

**Functional requirements covered:**

- FR-FLOW-01-1: Canvas: add, move, delete, clone blocks; create connections; zoom, pan, fit; comments; group and organise; undo/redo.
- FR-FLOW-01-3: Action blocks: HTTP Request, API Request (saved request from a collection), GraphQL Request, gRPC Request, Connector (third-party action), MCP, Flow Module (call another flow), Output Module, Response.
- FR-FLOW-01-4: Logic blocks: Condition, If, Validate, Evaluate (FQL or TypeScript), Delay, Or.
- FR-FLOW-01-5: Looping blocks: Repeat, For, Collect; patterns for external data, pagination and polling.
- FR-FLOW-01-6: Visualize blocks: Output Display (table, chart, text, JSON), Log.
- FR-FLOW-01-7: Data blocks: String, Bool, Number, Null, Select, Now, Date, Date and Time, List, Record, Create Variable, Get Variable, Template, Get Configuration.
- FR-FLOW-01-9: Flows Query Language (FQL): basic value selection, conditional selection, structured results, data manipulation, function reference; TypeScript in Evaluate blocks.
- FR-FLOW-01-10: Configuration: requests and variables used by a flow; snapshots (save and restore versions); scenarios (sets of input values); configure values of actions.
- FR-FLOW-01-11: Date and time handling, find and filter data, form-data actions.
- FR-FLOW-01-13: Connectors catalogue of third-party actions (each needs the user's own credentials for that service).
- FR-FLOW-01-14: Run locally in the app and from the CLI (`flows run`, `flows list`, `flows list-runs`, `flows get-run`).
- FR-FLOW-01-16: Flows are synced as files with folder sync (F-IO-04).
- FR-FLOW-01-17: Troubleshooting help, cookbook examples and beginner/advanced tutorials available from the app's help.
- FR-FLOW-01-2: Trigger blocks: Start, Schedule, Request (incoming request when deployed — deployment Deferred (cloud)).
- FR-FLOW-01-12: Analyze: visualize data, run analytics, slides (present results); credits report: Deferred (cloud).

**User stories (from the BR):**

- US-FLOW-01-1: As an integration engineer, I want to chain requests visually, passing data from one response into the next.
- US-FLOW-01-2: As a tester, I want loops over a list, pagination and polling without code.
- US-FLOW-01-3: As an analyst, I want to visualise the result of a flow as a table or chart.
- US-FLOW-01-4: As a user, I want to run a flow on a schedule.

**Use cases (from the BR):** UC-FLOW-01

**Acceptance criteria:**

1. AC-P17-S01-01: [e2e] Given New > Flow, then a canvas with a Start block opens; blocks are added from the list or by dragging from an output; move, delete, clone, connect, zoom, pan, fit, comments, grouping and undo/redo work.
2. AC-P17-S01-02: Given trigger blocks Start and Schedule (Request trigger needs deployment, deferred), then flows start accordingly.
3. AC-P17-S01-03: Given action blocks HTTP Request, API Request, GraphQL Request, gRPC Request, Connector, MCP, Flow Module, Output Module, Response, then each executes through the request pipeline or its module.
4. AC-P17-S01-04: Given logic blocks Condition, If, Validate, Evaluate (FQL or TypeScript), Delay, Or, then each behaves as documented; TypeScript runs in the script sandbox.
5. AC-P17-S01-05: Given looping blocks Repeat, For, Collect with iteration limits, then external data, pagination and polling patterns work.
6. AC-P17-S01-06: [e2e] Given visualise blocks Output Display (table, chart, text, JSON) and Log, and data blocks String, Bool, Number, Null, Select, Now, Date, Date and Time, List, Record, Create Variable, Get Variable, Template, Get Configuration, then each works.
7. AC-P17-S01-07: Given Flows Query Language expressions (values, conditional selection, structured results, data manipulation, functions), then the interpreter returns documented results.
8. AC-P17-S01-08: [e2e] Given requests and variables used by a flow, snapshots, scenarios and action value configuration, then they work; analysis views, analytics and slides work (credits report deferred).
9. AC-P17-S01-09: [e2e] Given connectors, then the catalogue lists third-party actions configured with the user's own credentials.
10. AC-P17-S01-10: Given folder sync, then flows are written and read as files; help, cookbook and tutorials are available.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P17-S01-01 | e2e | Verifies AC-P17-S01-01. [e2e] Given New > Flow, then a canvas with a Start block opens; blocks are added from the list or by dragging from an output; move, delete, clone, connect, zoom, pan, fit, comments, grouping and undo/redo work. |
| TC-P17-S01-02 | integration | Verifies AC-P17-S01-02. Given trigger blocks Start and Schedule (Request trigger needs deployment, deferred), then flows start accordingly. |
| TC-P17-S01-03 | integration | Verifies AC-P17-S01-03. Given action blocks HTTP Request, API Request, GraphQL Request, gRPC Request, Connector, MCP, Flow Module, Output Module, Response, then each executes through the request pipeline or its module. |
| TC-P17-S01-04 | integration | Verifies AC-P17-S01-04. Given logic blocks Condition, If, Validate, Evaluate (FQL or TypeScript), Delay, Or, then each behaves as documented; TypeScript runs in the script sandbox. |
| TC-P17-S01-05 | integration | Verifies AC-P17-S01-05. Given looping blocks Repeat, For, Collect with iteration limits, then external data, pagination and polling patterns work. |
| TC-P17-S01-06 | e2e | Verifies AC-P17-S01-06. [e2e] Given visualise blocks Output Display (table, chart, text, JSON) and Log, and data blocks String, Bool, Number, Null, Select, Now, Date, Date and Time, List, Record, Create Variable, Get Variable, Template, Get Configuration, then each works. |
| TC-P17-S01-07 | unit | Verifies AC-P17-S01-07. Given Flows Query Language expressions (values, conditional selection, structured results, data manipulation, functions), then the interpreter returns documented results. |
| TC-P17-S01-08 | e2e | Verifies AC-P17-S01-08. [e2e] Given requests and variables used by a flow, snapshots, scenarios and action value configuration, then they work; analysis views, analytics and slides work (credits report deferred). |
| TC-P17-S01-09 | e2e | Verifies AC-P17-S01-09. [e2e] Given connectors, then the catalogue lists third-party actions configured with the user's own credentials. |
| TC-P17-S01-10 | integration | Verifies AC-P17-S01-10. Given folder sync, then flows are written and read as files; help, cookbook and tutorials are available. |
| TC-P17-S01-11 | unit | Graph validation (type-compatible connections, one start per trigger). |
| TC-P17-S01-12 | unit | Scheduler order and loop limits. |
| TC-P17-S01-13 | contract | Each block executor passes the block contract. |

**Code structure:**

- `modules/flows`: FlowGraph, BlockExecutor registry (one entry per block), GraphRunner (topological scheduling, loops), FqlInterpreter (pure), TypeScript Evaluate via the TypeScript compiler API and the sandbox; connectors registry.
- Renderer: flow canvas.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P17-S01-T01 | Graph model and validation. |  |
| P17-S01-T02 | Runner with loops and limits. |  |
| P17-S01-T03 | FQL interpreter. |  |
| P17-S01-T04 | Block executors by group (actions, logic, loops, visualise, data). |  |
| P17-S01-T05 | TypeScript Evaluate in the sandbox. |  |
| P17-S01-T06 | Canvas UI. |  |
| P17-S01-T07 | Snapshots and scenarios. |  |
| P17-S01-T08 | Analysis, analytics and slides. |  |
| P17-S01-T09 | Connectors catalogue. |  |
| P17-S01-T10 | Folder sync of flows. |  |
| P17-S01-T11 | Tests. |  |

**Dependencies:** P05-S01, P06-S01

**Out of scope:** AI blocks, evals, MCP server flows, deploy, share and embed, credits (P99).

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P17-S02 — Flows in the CLI

**Jira type:** Story (parent: Epic P17)

**BR features:** F-CLI-14 Flows, flows runs and application tests in the CLI

**Functional requirements covered:**

- FR-CLI-14-1: `flows list|run|list-runs|get-run` locally; `flows create|update|delete` on the local database; `flows deploy|trigger`: Deferred (cloud).

**User stories (from the BR):**

- US-CLI-14-1: As an integration engineer, I want a cron job to run a flow locally.

**Use cases (from the BR):** UC-CLI-14

**Acceptance criteria:**

1. AC-P17-S02-01: Given `apiclient flows list|run|list-runs|get-run`, then local flows run and their outputs are shown; `flows create|update|delete` act on the local database.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P17-S02-01 | integration | Verifies AC-P17-S02-01. Given `apiclient flows list\|run\|list-runs\|get-run`, then local flows run and their outputs are shown; `flows create\|update\|delete` act on the local database. |
| TC-P17-S02-02 | parity | Same outputs as the app. |

**Code structure:**

- `apps/cli` flows commands over `modules/flows`.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P17-S02-T01 | flows commands. |  |
| P17-S02-T02 | Tests. |  |

**Dependencies:** P17-S01, P06-S05

**Out of scope:** deploy and trigger (P99).

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.

