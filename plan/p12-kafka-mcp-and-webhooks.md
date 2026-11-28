# P12 — Kafka, MCP and webhooks

| Item | Value |
|---|---|
| Jira type | Epic |
| Goal | Users test event streaming with Kafka (schemas, bounded consumption, mixed runs), MCP servers (tools, prompts, resources, OAuth 2.1), and incoming webhooks with replay and triggered runs. |
| Visible and usable at the end | Kafka producer and consumer requests with schema validation and scripts; mixed HTTP+Kafka runs; MCP request type with capabilities, scripts and OAuth 2.1 debugger; `apiclient mcp` commands; webhook listener with forwarding, responses, scripts and replay; webhook-triggered collection runs. |
| Real test that closes the phase | The owner posts an order over HTTP and consumes the resulting Kafka event in one run, calls a tool on a local MCP server and debugs its OAuth flow, and captures and replays a webhook that starts a collection run. |
| Depends on | P11 |
| Stories and tasks | 5 |

Read the plan rules in `README.md` first. The Definition of Done of `README.md` Section 4 applies to every item below in addition to its own criteria.

## Contents

- Story P12-S01 — Kafka client
- Story P12-S02 — Mixed-protocol runs
- Story P12-S03 — MCP client
- Story P12-S04 — MCP in the CLI
- Story P12-S05 — Webhook listener and triggered runs

---

## Story P12-S01 — Kafka client

**Jira type:** Story (parent: Epic P12)

**BR features:** F-PROT-06 Kafka client

**Functional requirements covered:**

- FR-PROT-06-1: Broker connection: Bootstrap URLs, Secure connection (TLS, auto), compression and strict SSL options.
- FR-PROT-06-2: Authentication: No Auth; SASL with mechanisms PLAIN, SCRAM-SHA-256, SCRAM-SHA-512 (and GSSAPI where supported); AWS Signature (MSK IAM); OAuth 2.0.
- FR-PROT-06-3: Producer: message value (with content type), key, headers, partition, Ack option.
- FR-PROT-06-4: Consumer: topics table, Start From, Stop After, consumer group option.
- FR-PROT-06-5: Schema validation: link a topic or message to an AsyncAPI schema; produce validates before sending; consume shows validation status per message; schema-based produce examples.
- FR-PROT-06-6: Scripts: producer hooks Before produce, After produce; consumer hooks Before consume, On message, After consume; `pm.request`, `pm.message`, `pm.response`; variables pass across protocols.
- FR-PROT-06-7: Kafka requests run in the Collection Runner and CLI, mixed with HTTP (F-RUN-07).
- FR-PROT-06-8: Generate a Kafka collection from an AsyncAPI specification, mapping security schemes to auth types (F-DES-04).

**User stories (from the BR):**

- US-PROT-06-1: As a developer, I want to produce a message with key, headers and partition to a topic and get the broker acknowledgement.
- US-PROT-06-2: As a tester, I want to consume from topics until a stop condition and assert on messages.
- US-PROT-06-3: As a developer, I want messages validated against an AsyncAPI schema.

**Use cases (from the BR):** UC-PROT-06

**Acceptance criteria:**

1. AC-P12-S01-01: Given bootstrap URLs, secure connection and authentication (No Auth, SASL PLAIN, SCRAM-SHA-256, SCRAM-SHA-512, GSSAPI where supported, AWS IAM, OAuth 2.0), then the client connects to an Apache Kafka 4.4.0 test broker.
2. AC-P12-S01-02: Given a producer with value, content type, key, headers, partition and Ack, then the message is produced and acknowledged.
3. AC-P12-S01-03: Given a consumer with topics (partitions, start/end offsets, enabled, description), Start From and Stop After (Records default 1000, Duration, Idle, Timestamp), then it consumes until the condition.
4. AC-P12-S01-04: Given a topic linked to an AsyncAPI schema, then produce validates before sending and consume shows validation status per message; schema-based produce examples are offered.
5. AC-P12-S01-05: Given scripts with Before produce, After produce, Before consume, On message, After consume, then `pm.request`, `pm.message`, `pm.response` work and variables pass across protocols.
6. AC-P12-S01-06: Given an AsyncAPI specification, then a Kafka collection is generated with security schemes mapped (plain/scram to SASL, oauth2/openIdConnect to OAuth 2.0, X509 to TLS; unmapped reported).

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P12-S01-01 | integration | Verifies AC-P12-S01-01. Given bootstrap URLs, secure connection and authentication (No Auth, SASL PLAIN, SCRAM-SHA-256, SCRAM-SHA-512, GSSAPI where supported, AWS IAM, OAuth 2.0), then the client connects to an Apache Kafka 4.4.0 test broker. |
| TC-P12-S01-02 | integration | Verifies AC-P12-S01-02. Given a producer with value, content type, key, headers, partition and Ack, then the message is produced and acknowledged. |
| TC-P12-S01-03 | integration | Verifies AC-P12-S01-03. Given a consumer with topics (partitions, start/end offsets, enabled, description), Start From and Stop After (Records default 1000, Duration, Idle, Timestamp), then it consumes until the condition. |
| TC-P12-S01-04 | integration | Verifies AC-P12-S01-04. Given a topic linked to an AsyncAPI schema, then produce validates before sending and consume shows validation status per message; schema-based produce examples are offered. |
| TC-P12-S01-05 | integration | Verifies AC-P12-S01-05. Given scripts with Before produce, After produce, Before consume, On message, After consume, then `pm.request`, `pm.message`, `pm.response` work and variables pass across protocols. |
| TC-P12-S01-06 | integration | Verifies AC-P12-S01-06. Given an AsyncAPI specification, then a Kafka collection is generated with security schemes mapped (plain/scram to SASL, oauth2/openIdConnect to OAuth 2.0, X509 to TLS; unmapped reported). |
| TC-P12-S01-07 | contract | Kafka adapter passes the protocol contract suite. |
| TC-P12-S01-08 | compat | Kafka script corpus. |

**Code structure:**

- `modules/protocols/kafka`: adapter on @confluentinc/kafka-javascript 1.11.0; SchemaValidator using @asyncapi/parser; Kafka script hooks; generator from AsyncAPI in `modules/design`.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P12-S01-T01 | Connection and authentication. |  |
| P12-S01-T02 | Producer. |  |
| P12-S01-T03 | Bounded consumer. |  |
| P12-S01-T04 | Schema validation. |  |
| P12-S01-T05 | Script hooks. |  |
| P12-S01-T06 | AsyncAPI to collection. |  |
| P12-S01-T07 | Tests with a broker container. |  |

**Dependencies:** P11-S01

**Risks and spikes:** S-07 (native builds and SASL variants).

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P12-S02 — Mixed-protocol runs

**Jira type:** Story (parent: Epic P12)

**BR features:** F-RUN-07 Mixed-protocol runs

**Functional requirements covered:**

- FR-RUN-07-1: A collection mixing HTTP and Kafka (and MCP) requests runs in order; producer and consumer steps follow the documented step order; variables set in one protocol are available in the next; the same works in the CLI for CI

**User stories (from the BR):**

- US-RUN-07-1: As a tester, I want to call an HTTP endpoint and then consume the Kafka event it produced, in one run.

**Use cases (from the BR):** UC-RUN-07

**Acceptance criteria:**

1. AC-P12-S02-01: Given a collection with an HTTP request that sets a variable and a Kafka consumer that asserts it, then the run executes in order and passes in the app and the CLI; reports include the Kafka-specific content.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P12-S02-01 | integration | Verifies AC-P12-S02-01. Given a collection with an HTTP request that sets a variable and a Kafka consumer that asserts it, then the run executes in order and passes in the app and the CLI; reports include the Kafka-specific content. |
| TC-P12-S02-02 | parity | Mixed run in app and CLI. |

**Code structure:**

- Runner support for session-based protocols with bounded execution.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P12-S02-T01 | Runner support for Kafka steps. |  |
| P12-S02-T02 | Kafka report content. |  |
| P12-S02-T03 | Tests. |  |

**Dependencies:** P12-S01, P06-S01

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P12-S03 — MCP client

**Jira type:** Story (parent: Epic P12)

**BR features:** F-PROT-11 MCP requests

**Functional requirements covered:**

- FR-PROT-11-1: Settings: Protocol version (Auto default), Strict SSL (off by default), Request timeout (ms, default 0), Session timeout (ms, default 3,600,000).
- FR-PROT-11-2: Authorization for STDIO (environment variables) and streamable HTTP (auth types of F-AUTH-01, OAuth 2.1 with debugger).
- FR-PROT-11-4: Scripts with hooks Before connect, After connect, After response, After disconnect; `pm.request` connection properties (transport, url, headers, command, args, env, settings) and `pm.response` server properties (server, 
- FR-PROT-11-5: Test results grouped by Connection, each call, and Disconnection; collection and folder level MCP scripts; Collection Runner and CLI support.
- FR-PROT-11-6: Export the MCP server configuration for MCP hosts (JSON config snippet).
- FR-PROT-11-7: OAuth server configuration review: endpoints, capabilities (PKCE S256, dynamic client registration), supported values.
- FR-PROT-11-3: Interact with capabilities: tools/call, prompts/get, resources/read; elicitation; sampling (answer manually, Deferred (AI) to route to a model); MCP Apps rendering.

**User stories (from the BR):**

- US-PROT-11-1: As an MCP server developer, I want to connect over STDIO or streamable HTTP and list tools, prompts, resources and resource templates.
- US-PROT-11-2: As a developer, I want to call a tool with arguments built from its JSON schema and see the result.
- US-PROT-11-3: As a developer, I want to debug the OAuth 2.1 flow of my MCP server step by step.
- US-PROT-11-4: As a tester, I want scripts and tests on MCP connections and calls, runnable in the Collection Runner and CLI.

**Use cases (from the BR):** UC-PROT-11

**Acceptance criteria:**

1. AC-P12-S03-01: [e2e] Given New > MCP with STDIO (command, arguments, environment) or HTTP (URL, headers), then Connect lists tools, prompts, resources and resource templates with descriptions.
2. AC-P12-S03-02: [e2e] Given a tool, then a form generated from its input schema calls it and shows the result content; prompts/get and resources/read work; elicitation and sampling requests from the server are answered manually in the UI; MCP Apps render in an untrusted view.
3. AC-P12-S03-03: Given settings (protocol version Auto, strict SSL off, request timeout 0, session timeout 3,600,000 ms), then they apply.
4. AC-P12-S03-04: [e2e] Given a 401/403, then the OAuth 2.1 debugger runs and shows each phase (protected resource metadata, authorization server metadata, dynamic client registration, PKCE, authorization request in the browser, token exchange, authenticated request) and the server configuration review.
5. AC-P12-S03-05: Given scripts with Before connect, After connect, After response, After disconnect, then `pm.request` and `pm.response` expose the documented connection, server and call properties; tests are grouped by connection, call and disconnection; collection and folder scripts apply; the runner and CLI run them.
6. AC-P12-S03-06: [e2e] Given Export configuration, then a JSON snippet for MCP hosts is produced.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P12-S03-01 | e2e | Verifies AC-P12-S03-01. [e2e] Given New > MCP with STDIO (command, arguments, environment) or HTTP (URL, headers), then Connect lists tools, prompts, resources and resource templates with descriptions. |
| TC-P12-S03-02 | e2e | Verifies AC-P12-S03-02. [e2e] Given a tool, then a form generated from its input schema calls it and shows the result content; prompts/get and resources/read work; elicitation and sampling requests from the server are answered manually in the UI; MCP Apps render in an untrusted view. |
| TC-P12-S03-03 | integration | Verifies AC-P12-S03-03. Given settings (protocol version Auto, strict SSL off, request timeout 0, session timeout 3,600,000 ms), then they apply. |
| TC-P12-S03-04 | e2e | Verifies AC-P12-S03-04. [e2e] Given a 401/403, then the OAuth 2.1 debugger runs and shows each phase (protected resource metadata, authorization server metadata, dynamic client registration, PKCE, authorization request in the browser, token exchange, authenticated request) and the server configuration review. |
| TC-P12-S03-05 | integration | Verifies AC-P12-S03-05. Given scripts with Before connect, After connect, After response, After disconnect, then `pm.request` and `pm.response` expose the documented connection, server and call properties; tests are grouped by connection, call and disconnection; collection and folder scripts apply; the runner and CLI run them. |
| TC-P12-S03-06 | e2e | Verifies AC-P12-S03-06. [e2e] Given Export configuration, then a JSON snippet for MCP hosts is produced. |
| TC-P12-S03-07 | contract | MCP adapter passes the protocol contract suite with STDIO and HTTP test servers. |

**Code structure:**

- `modules/protocols/mcp`: adapter on @modelcontextprotocol/sdk 1.32.2; OAuth21Debugger state machine; MCP script hooks.
- Renderer: MCP request editor, capability forms from JSON Schema.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P12-S03-T01 | Transports and connection. |  |
| P12-S03-T02 | Capabilities UI with schema forms. |  |
| P12-S03-T03 | Elicitation, sampling (manual), MCP Apps. |  |
| P12-S03-T04 | OAuth 2.1 debugger. |  |
| P12-S03-T05 | Script hooks and runner support. |  |
| P12-S03-T06 | Config export. |  |
| P12-S03-T07 | Tests. |  |

**Dependencies:** P05-S03

**Out of scope:** Routing sampling to an AI model (P99).

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P12-S04 — MCP in the CLI

**Jira type:** Story (parent: Epic P12)

**BR features:** F-CLI-10 MCP in the CLI

**Functional requirements covered:**

- FR-CLI-10-1: Target options: a saved MCP request, or `--url`/`--header` (HTTP) or `--command`/`--args`/`--env` (STDIO).
- FR-CLI-10-2: Commands: `mcp inspect`, `mcp tools list`, `mcp tools call <name> --args <json>`, `mcp resources list`, `mcp resources templates list`, `mcp resources read <uri>`, `mcp prompts list`, `mcp prompts get <name>`, `mcp login
- FR-CLI-10-3: OAuth 2.1 login for MCP servers answering 401/403, with credentials stored as profile secrets.
- FR-CLI-10-4: Scripts and tests of a saved MCP request run in the CLI.

**User stories (from the BR):**

- US-CLI-10-1: As an MCP server developer, I want CI to list my tools and call one with arguments.

**Use cases (from the BR):** UC-CLI-10

**Acceptance criteria:**

1. AC-P12-S04-01: Given a saved MCP request or --url/--header or --command/--args/--env targets, then `mcp inspect`, `tools list`, `tools call --args`, `resources list`, `resources templates list`, `resources read`, `prompts list`, `prompts get` work with JSON output.
2. AC-P12-S04-02: Given a 401/403 server, then `mcp login`, `logout` and `credentials` manage OAuth 2.1 credentials stored as profile secrets; scripts of a saved MCP request run.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P12-S04-01 | integration | Verifies AC-P12-S04-01. Given a saved MCP request or --url/--header or --command/--args/--env targets, then `mcp inspect`, `tools list`, `tools call --args`, `resources list`, `resources templates list`, `resources read`, `prompts list`, `prompts get` work with JSON output. |
| TC-P12-S04-02 | integration | Verifies AC-P12-S04-02. Given a 401/403 server, then `mcp login`, `logout` and `credentials` manage OAuth 2.1 credentials stored as profile secrets; scripts of a saved MCP request run. |
| TC-P12-S04-03 | parity | Same results as the app for the test servers. |

**Code structure:**

- `apps/cli` mcp commands over `modules/protocols/mcp`.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P12-S04-T01 | mcp commands. |  |
| P12-S04-T02 | Credential storage. |  |
| P12-S04-T03 | Tests. |  |

**Dependencies:** P12-S03, P06-S05

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P12-S05 — Webhook listener and triggered runs

**Jira type:** Story (parent: Epic P12)

**BR features:** F-PROT-10 Webhook listener, F-RUN-08 Webhook-triggered runs

**Functional requirements covered:**

- FR-PROT-10-1: Listener with routing: Forwarding (to a target URL) or Responding (a configured status, headers and body that may reference values from the incoming request).
- FR-PROT-10-2: Scripts: On event (validate, verify, modify) and After response; `pm.test` assertions; signature verification with crypto libraries; dynamic responses; `pm.execution.runRequest` to trigger collection requests.
- FR-PROT-10-3: Protect the endpoint: link an environment; auth verification by API Key header or Basic Auth.
- FR-PROT-10-4: Event list with inspect and replay.
- FR-PROT-10-5: A webhook that triggers a collection run with the event body available to scripts (Postman "collection webhooks") — local listener in scope; hosted URL Deferred (cloud).
- FR-RUN-08-1: A webhook definition runs a collection when called, exposes the incoming body to scripts (`globals.previousRequest` equivalent and `pm.request`), and can send output to another API from scripts.

**User stories (from the BR):**

- US-PROT-10-1: As a developer, I want a listener URL that records every incoming event with headers and body.
- US-PROT-10-2: As a developer, I want to forward events to my local service and replay an event later.
- US-PROT-10-3: As a developer, I want to verify an HMAC signature on incoming events with a script.
- US-RUN-08-1: As a DevOps engineer, I want my deployment tool to call a URL that starts the smoke collection.

**Use cases (from the BR):** UC-PROT-10, UC-RUN-08

**Acceptance criteria:**

1. AC-P12-S05-01: [e2e] Given New > Webhook listener, then a local listener starts on a port (bound to localhost unless the user opts in), and each incoming event shows method, path, headers, body and time.
2. AC-P12-S05-02: Given routing Forwarding or Responding (status, headers, body referencing the incoming request), then events are forwarded or answered accordingly.
3. AC-P12-S05-03: Given On event and After response scripts, then validation, HMAC verification with crypto, dynamic responses, modification before forwarding, and `pm.execution.runRequest` work.
4. AC-P12-S05-04: Given protection by API key header or Basic Auth and a linked environment, then unauthenticated calls are rejected.
5. AC-P12-S05-05: [e2e] Given an event, then Replay resends it to a target.
6. AC-P12-S05-06: Given a webhook trigger bound to a collection, then a call starts a run whose scripts read the body and can send output to another API.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P12-S05-01 | e2e | Verifies AC-P12-S05-01. [e2e] Given New > Webhook listener, then a local listener starts on a port (bound to localhost unless the user opts in), and each incoming event shows method, path, headers, body and time. |
| TC-P12-S05-02 | integration | Verifies AC-P12-S05-02. Given routing Forwarding or Responding (status, headers, body referencing the incoming request), then events are forwarded or answered accordingly. |
| TC-P12-S05-03 | integration | Verifies AC-P12-S05-03. Given On event and After response scripts, then validation, HMAC verification with crypto, dynamic responses, modification before forwarding, and `pm.execution.runRequest` work. |
| TC-P12-S05-04 | integration | Verifies AC-P12-S05-04. Given protection by API key header or Basic Auth and a linked environment, then unauthenticated calls are rejected. |
| TC-P12-S05-05 | e2e | Verifies AC-P12-S05-05. [e2e] Given an event, then Replay resends it to a target. |
| TC-P12-S05-06 | integration | Verifies AC-P12-S05-06. Given a webhook trigger bound to a collection, then a call starts a run whose scripts read the body and can send output to another API. |
| TC-P12-S05-07 | contract | Listener passes the listener contract (bind address, limits, shutdown). |

**Code structure:**

- `modules/capture` (listeners live in the capture process): WebhookListener, routing rules, event store with retention; runner trigger binding.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P12-S05-T01 | Listener and event store. |  |
| P12-S05-T02 | Routing and responses. |  |
| P12-S05-T03 | Scripts. |  |
| P12-S05-T04 | Protection. |  |
| P12-S05-T05 | Replay. |  |
| P12-S05-T06 | Triggered runs. |  |
| P12-S05-T07 | Tests. |  |

**Dependencies:** P06-S01, P05-S03

**Out of scope:** Public internet URLs (P99).

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.

