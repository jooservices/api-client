# P09 — GraphQL, SOAP, sockets and event streams

| Item | Value |
|---|---|
| Jira type | Epic |
| Goal | Users call GraphQL APIs with schema help, SOAP services from WSDL, local daemons over Unix sockets and named pipes, and read server-sent event streams. |
| Visible and usable at the end | GraphQL request type with schema explorer, query builder, variables, operations and subscriptions; SOAP requests generated from WSDL; `unix:` and `npipe:` URLs; live event list for event streams. |
| Real test that closes the phase | The owner explores a public GraphQL API by clicking fields, runs a subscription, imports a WSDL and calls an operation, queries the Docker daemon over its socket, and watches a server-sent event stream. |
| Depends on | P08 |
| Stories and tasks | 4 |

Read the plan rules in `README.md` first. The Definition of Done of `README.md` Section 4 applies to every item below in addition to its own criteria.

## Contents

- Story P09-S01 — GraphQL client
- Story P09-S02 — SOAP requests and WSDL
- Story P09-S03 — Unix sockets and named pipes
- Story P09-S04 — Server-sent events

---

## Story P09-S01 — GraphQL client

**Jira type:** Story (parent: Epic P09)

**BR features:** F-PROT-01 GraphQL client

**Functional requirements covered:**

- FR-PROT-01-1: Request tabs: Query (schema explorer, query editor, variables editor), Authorization, Headers, Scripts, Settings, Schema (introspection, select a specification, import a schema file), Docs (generated from the schema, edi
- FR-PROT-01-2: Query editor with schema-aware autocomplete, validation, formatting (prettify), and a field-level documentation hover.
- FR-PROT-01-3: Operation types: query, mutation, subscription (over WebSocket, graphql-ws and subscriptions-transport-ws protocols).
- FR-PROT-01-4: Multiple operations in one document with an operation selector on the Query button.
- FR-PROT-01-5: Response: Body (Pretty, Raw), Headers, Test Results (Passed, Skipped, Failed); multiple responses for subscriptions as a message stream.
- FR-PROT-01-6: Right sidebar: Variables in request, Code snippet, Info, Documentation.
- FR-PROT-01-7: GraphQL over a plain HTTP request is also possible (body mode GraphQL, F-REQ-05; or JSON body with `query` and `variables`; or `Content-Type: application/graphql`).

**User stories (from the BR):**

- US-PROT-01-1: As a front-end developer, I want the schema loaded automatically by introspection so that I can browse types and fields.
- US-PROT-01-2: As a developer, I want to build a query by ticking fields in a schema explorer.
- US-PROT-01-3: As a developer, I want several operations in one request and choose which to run.

**Use cases (from the BR):** UC-PROT-01

**Acceptance criteria:**

1. AC-P09-S01-01: [e2e] Given New > GraphQL and an endpoint URL, then the schema is introspected and the schema explorer shows types and fields; ticking fields and arguments builds the query.
2. AC-P09-S01-02: [e2e] Given introspection disabled, then the Schema tab lets the user link a schema file or specification, or work without schema.
3. AC-P09-S01-03: [e2e] Given the query editor, then schema-aware autocomplete, validation, prettify and field documentation on hover work; the Variables editor accepts JSON.
4. AC-P09-S01-04: [e2e] Given several operations, then the Query button lets the user choose one; mutations run.
5. AC-P09-S01-05: Given a subscription, then it runs over WebSocket with graphql-ws and subscriptions-transport-ws protocols and shows a message stream.
6. AC-P09-S01-06: [e2e] Given the response, then Body (Pretty/Raw), Headers and Test Results (Passed, Skipped, Failed) are shown; the right sidebar offers variables, code snippet, info and documentation; the Docs tab shows editable generated documentation.
7. AC-P09-S01-07: Given GraphQL through an HTTP request (GraphQL body mode, JSON body or application/graphql), then it works and body-mode autocomplete uses the linked schema.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P09-S01-01 | e2e | Verifies AC-P09-S01-01. [e2e] Given New > GraphQL and an endpoint URL, then the schema is introspected and the schema explorer shows types and fields; ticking fields and arguments builds the query. |
| TC-P09-S01-02 | e2e | Verifies AC-P09-S01-02. [e2e] Given introspection disabled, then the Schema tab lets the user link a schema file or specification, or work without schema. |
| TC-P09-S01-03 | e2e | Verifies AC-P09-S01-03. [e2e] Given the query editor, then schema-aware autocomplete, validation, prettify and field documentation on hover work; the Variables editor accepts JSON. |
| TC-P09-S01-04 | e2e | Verifies AC-P09-S01-04. [e2e] Given several operations, then the Query button lets the user choose one; mutations run. |
| TC-P09-S01-05 | integration | Verifies AC-P09-S01-05. Given a subscription, then it runs over WebSocket with graphql-ws and subscriptions-transport-ws protocols and shows a message stream. |
| TC-P09-S01-06 | e2e | Verifies AC-P09-S01-06. [e2e] Given the response, then Body (Pretty/Raw), Headers and Test Results (Passed, Skipped, Failed) are shown; the right sidebar offers variables, code snippet, info and documentation; the Docs tab shows editable generated documentation. |
| TC-P09-S01-07 | integration | Verifies AC-P09-S01-07. Given GraphQL through an HTTP request (GraphQL body mode, JSON body or application/graphql), then it works and body-mode autocomplete uses the linked schema. |
| TC-P09-S01-08 | contract | GraphQL adapter passes the protocol contract suite. |
| TC-P09-S01-09 | compat | GraphQL corpus scripts (pm.request GraphQL properties) match Postman. |

**Code structure:**

- `modules/protocols/graphql`: adapter (queries and mutations over the HTTP adapter; subscriptions with graphql-ws 6.4.3), SchemaService (introspection, file, specification).
- Renderer: GraphQL request editor with schema explorer.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P09-S01-T01 | Schema service. |  |
| P09-S01-T02 | Query editor with graphql-language features. |  |
| P09-S01-T03 | Schema explorer and query builder. |  |
| P09-S01-T04 | Operations selector and subscriptions. |  |
| P09-S01-T05 | Response and right sidebar wiring. |  |
| P09-S01-T06 | Tests. |  |

**Dependencies:** P05-S03

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P09-S02 — SOAP requests and WSDL

**Jira type:** Story (parent: Epic P09)

**BR features:** F-PROT-07 SOAP requests

**Functional requirements covered:**

- FR-PROT-07-1: SOAP is sent as HTTP POST with raw XML body; Content-Type `text/xml` (SOAP 1.1) or `application/soap+xml` (SOAP 1.2) and `SOAPAction` header set from the user's choice.
- FR-PROT-07-2: XML editor with formatting and validation; response viewer pretty-prints XML and filters with XPath (F-RES-02).
- FR-PROT-07-3: Import a WSDL to generate a collection with one request per operation and sample envelopes.

**User stories (from the BR):**

- US-PROT-07-1: As an integration engineer, I want to send a SOAP envelope with the right SOAPAction header.
- US-PROT-07-2: As a user, I want to generate requests from a WSDL.

**Use cases (from the BR):** UC-PROT-07

**Acceptance criteria:**

1. AC-P09-S02-01: Given SOAP 1.1 and 1.2 choices, then requests are POSTs with raw XML and the correct Content-Type and SOAPAction headers.
2. AC-P09-S02-02: [e2e] Given the XML editor and viewer, then formatting, validation and XPath filtering work.
3. AC-P09-S02-03: Given a WSDL import, then a collection with one request per operation and sample envelopes is created.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P09-S02-01 | integration | Verifies AC-P09-S02-01. Given SOAP 1.1 and 1.2 choices, then requests are POSTs with raw XML and the correct Content-Type and SOAPAction headers. |
| TC-P09-S02-02 | e2e | Verifies AC-P09-S02-02. [e2e] Given the XML editor and viewer, then formatting, validation and XPath filtering work. |
| TC-P09-S02-03 | integration | Verifies AC-P09-S02-03. Given a WSDL import, then a collection with one request per operation and sample envelopes is created. |
| TC-P09-S02-04 | unit | Envelope generation for sample WSDLs. |

**Code structure:**

- SOAP helper in `modules/requests` (headers by version); WSDL importer from P07-S02.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P09-S02-T01 | SOAP version helper. |  |
| P09-S02-T02 | WSDL generation integration. |  |
| P09-S02-T03 | Tests. |  |

**Dependencies:** P01-S06, P07-S02

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P09-S03 — Unix sockets and named pipes

**Jira type:** Story (parent: Epic P09)

**BR features:** F-PROT-08 Unix domain sockets and Windows named pipes

**Functional requirements covered:**

- FR-PROT-08-1: macOS/Linux URL format with the socket path and the HTTP path (for example `unix:/var/run/docker.sock:/v1.41/containers/json`).
- FR-PROT-08-2: Windows named pipe format (for example `npipe:////./pipe/docker_engine:/v1.41/containers/json`).
- FR-PROT-08-3: Every HTTP feature (headers, body, auth, scripts, tests) works over these transports.

**User stories (from the BR):**

- US-PROT-08-1: As a developer, I want to call the HTTP API of a local daemon over its Unix socket.

**Use cases (from the BR):** UC-PROT-08

**Acceptance criteria:**

1. AC-P09-S03-01: Given `unix:/var/run/docker.sock:/v1.41/containers/json` on macOS/Linux, then the request reaches the socket server and the JSON response appears.
2. AC-P09-S03-02: Given `npipe:////./pipe/docker_engine:/v1.41/containers/json` on Windows, then the named pipe server answers.
3. AC-P09-S03-03: Given headers, body, auth, scripts and tests, then they work over both transports.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P09-S03-01 | integration | Verifies AC-P09-S03-01. Given `unix:/var/run/docker.sock:/v1.41/containers/json` on macOS/Linux, then the request reaches the socket server and the JSON response appears. |
| TC-P09-S03-02 | integration | Verifies AC-P09-S03-02. Given `npipe:////./pipe/docker_engine:/v1.41/containers/json` on Windows, then the named pipe server answers. |
| TC-P09-S03-03 | integration | Verifies AC-P09-S03-03. Given headers, body, auth, scripts and tests, then they work over both transports. |
| TC-P09-S03-04 | unit | URL parsing of socket and pipe forms. |

**Code structure:**

- HTTP adapter transport selection for socket and pipe URLs.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P09-S03-T01 | URL parsing. |  |
| P09-S03-T02 | Transport selection in the HTTP adapter. |  |
| P09-S03-T03 | Tests on each OS in CI. |  |

**Dependencies:** P01-S06

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P09-S04 — Server-sent events

**Jira type:** Story (parent: Epic P09)

**BR features:** F-PROT-09 Server-sent events

**Functional requirements covered:**

- FR-PROT-09-1: A response with `Content-Type: text/event-stream` is shown as a live list of events (id, event, data, time), searchable and filterable, with the option to stop the stream.
- FR-PROT-09-2: Scripts can access the events after the stream ends; tests run once at the end.

**User stories (from the BR):**

- US-PROT-09-1: As a developer of a streaming endpoint, I want to see events as they arrive and stop the stream when I have seen enough.

**Use cases (from the BR):** UC-PROT-09

**Acceptance criteria:**

1. AC-P09-S04-01: [e2e] Given a `text/event-stream` response, then events appear live with id, event, data and time, searchable and filterable, and the user can stop the stream.
2. AC-P09-S04-02: Given scripts, then they access collected events after the stream ends; tests run once at the end.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P09-S04-01 | e2e | Verifies AC-P09-S04-01. [e2e] Given a `text/event-stream` response, then events appear live with id, event, data and time, searchable and filterable, and the user can stop the stream. |
| TC-P09-S04-02 | integration | Verifies AC-P09-S04-02. Given scripts, then they access collected events after the stream ends; tests run once at the end. |
| TC-P09-S04-03 | unit | SSE parser with multi-line data and reconnection fields (postman-runtime SSE processor mapping). |

**Code structure:**

- Execution events for SSE chunks; renderer event list.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P09-S04-T01 | SSE event mapping. |  |
| P09-S04-T02 | Live event list UI. |  |
| P09-S04-T03 | Script access after end. |  |
| P09-S04-T04 | Tests. |  |

**Dependencies:** P01-S07

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.

