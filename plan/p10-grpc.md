# P10 — gRPC

| Item | Value |
|---|---|
| Jira type | Epic |
| Goal | Users call gRPC services with reflection or .proto files, compose messages in JSON, use every streaming pattern, test with scripts and keep examples. |
| Visible and usable at the end | gRPC request type with server URL, TLS toggle, method selector, message editor with example generation, metadata, service definition, scripts, settings, stream view, examples, grpcurl snippet. |
| Real test that closes the phase | The owner invokes a unary and a bidirectional streaming method on a test gRPC server, first with reflection then with an imported .proto, asserts metadata and trailers in a script, saves an example and copies the grpcurl command. |
| Depends on | P09 |
| Stories and tasks | 2 |

Read the plan rules in `README.md` first. The Definition of Done of `README.md` Section 4 applies to every item below in addition to its own criteria.

## Contents

- Story P10-S01 — gRPC connection, service definitions and unary calls
- Story P10-S02 — gRPC streaming, response, scripts, tests and examples

---

## Story P10-S01 — gRPC connection, service definitions and unary calls

**Jira type:** Story (parent: Epic P10)

**BR features:** F-PROT-02 gRPC client

**Functional requirements covered:**

- FR-PROT-02-1: Request tabs: Message, Authorization, Metadata (key/value), Service definition, Scripts (Before invoke, On message, After response), Settings.
- FR-PROT-02-2: Settings: Enable server certificate verification; Overwrite server name for certificate verification; Include fields with default values in the response; Maximum response message size (MB); Connection timeout (ms).
- FR-PROT-02-3: Message actions: Beautify, Use example message, Variables, insert from saved examples.
- FR-PROT-02-4: JSON mapping of protobuf types per the canonical JSON mapping (message, enum, repeated, map, bool, string, bytes as base64, 32-bit ints as numbers, 64-bit ints as numbers or strings, float/double with NaN and Infinity, A
- FR-PROT-02-7: Code snippet: grpcurl command.

**User stories (from the BR):**

- US-PROT-02-1: As a back-end developer, I want to load methods by server reflection or from my `.proto` files.
- US-PROT-02-2: As a developer, I want to compose the request message in JSON with an example generated from the message type.
- US-PROT-02-3: As a developer, I want to work with client, server and bidirectional streams, sending messages and ending the stream.
- US-PROT-02-4: As a tester, I want to assert on status code, metadata, trailers and messages.

**Use cases (from the BR):** UC-PROT-02

**Acceptance criteria:**

1. AC-P10-S01-01: [e2e] Given New > gRPC, then the user enters `grpc://` or `grpcs://` URL, toggles TLS, and selects a method from the service/method dropdown loaded by server reflection.
2. AC-P10-S01-02: [e2e] Given a .proto file with import paths, or a specification, then methods load from it.
3. AC-P10-S01-03: [e2e] Given "Use example message", then JSON is generated from the message type; Beautify works; the type inspector shows fields and types; protobuf types map to JSON per the canonical mapping.
4. AC-P10-S01-04: [e2e] Given Authorization and Metadata tabs, then credentials and key/value metadata are sent.
5. AC-P10-S01-05: Given settings (server certificate verification, server name override, include default values, maximum response message size, connection timeout), then each applies.
6. AC-P10-S01-06: [e2e] Given the Code panel, then a grpcurl command is shown.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P10-S01-01 | e2e | Verifies AC-P10-S01-01. [e2e] Given New > gRPC, then the user enters `grpc://` or `grpcs://` URL, toggles TLS, and selects a method from the service/method dropdown loaded by server reflection. |
| TC-P10-S01-02 | e2e | Verifies AC-P10-S01-02. [e2e] Given a .proto file with import paths, or a specification, then methods load from it. |
| TC-P10-S01-03 | e2e | Verifies AC-P10-S01-03. [e2e] Given "Use example message", then JSON is generated from the message type; Beautify works; the type inspector shows fields and types; protobuf types map to JSON per the canonical mapping. |
| TC-P10-S01-04 | e2e | Verifies AC-P10-S01-04. [e2e] Given Authorization and Metadata tabs, then credentials and key/value metadata are sent. |
| TC-P10-S01-05 | integration | Verifies AC-P10-S01-05. Given settings (server certificate verification, server name override, include default values, maximum response message size, connection timeout), then each applies. |
| TC-P10-S01-06 | e2e | Verifies AC-P10-S01-06. [e2e] Given the Code panel, then a grpcurl command is shown. |
| TC-P10-S01-07 | contract | gRPC adapter passes the protocol contract suite. |
| TC-P10-S01-08 | unit | JSON mapping for every protobuf scalar and well-known type. |

**Code structure:**

- `modules/protocols/grpc`: adapter on @grpc/grpc-js with reflection client and proto-loader/protobufjs; DescriptorService; JSON mapper.
- Renderer: gRPC request editor.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P10-S01-T01 | Descriptor loading by reflection, .proto and specification. |  |
| P10-S01-T02 | JSON mapper and example generator. |  |
| P10-S01-T03 | Unary invoke with metadata and auth. |  |
| P10-S01-T04 | Settings mapping. |  |
| P10-S01-T05 | grpcurl snippet generator. |  |
| P10-S01-T06 | Tests with a local gRPC test server. |  |

**Dependencies:** P05-S03

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P10-S02 — gRPC streaming, response, scripts, tests and examples

**Jira type:** Story (parent: Epic P10)

**BR features:** F-PROT-02 gRPC client

**Functional requirements covered:**

- FR-PROT-02-5: Response: Response tab (wrap lines, search), Metadata, Trailers, Test results, status code and time, Save Response as example (after ending a stream).
- FR-PROT-02-6: Stream view: connection status, message stream with sent/received/info entries, expand/collapse, search, filter by type, Clear Messages, End Streaming, Send.
- FR-PROT-02-8: Examples for gRPC requests: save, edit, create from scratch, example-specific documentation, reuse a saved example's message.
- FR-PROT-02-9: Scripts get `pm.request` and `pm.response` with gRPC properties (metadata, messages, trailers, status code, response time); test patterns: status code, response time, metadata, trailers, existence of a message, message p

**User stories (from the BR):**

- US-PROT-02-1: As a back-end developer, I want to load methods by server reflection or from my `.proto` files.
- US-PROT-02-2: As a developer, I want to compose the request message in JSON with an example generated from the message type.
- US-PROT-02-3: As a developer, I want to work with client, server and bidirectional streams, sending messages and ending the stream.
- US-PROT-02-4: As a tester, I want to assert on status code, metadata, trailers and messages.

**Use cases (from the BR):** UC-PROT-02

**Acceptance criteria:**

1. AC-P10-S02-01: [e2e] Given client, server and bidirectional streaming methods, then after Invoke the stream view shows connection status and a message stream with sent, received and info entries; Send and End Streaming work for client streams; search, type filter and Clear work.
2. AC-P10-S02-02: [e2e] Given the response, then Response (wrap, search), Metadata, Trailers, Test results, status code and time are shown; Save Response creates an example after the stream ends.
3. AC-P10-S02-03: Given scripts with hooks Before invoke, On message and After response, then `pm.request` and `pm.response` expose metadata, messages, trailers, status code and response time; the BR test patterns (status, time, metadata, trailers, message existence, property, common property, JSON Schema) work.
4. AC-P10-S02-04: [e2e] Given examples, then save, edit, create from scratch, example documentation and reuse of a saved message work.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P10-S02-01 | e2e | Verifies AC-P10-S02-01. [e2e] Given client, server and bidirectional streaming methods, then after Invoke the stream view shows connection status and a message stream with sent, received and info entries; Send and End Streaming work for client streams; search, type filter and Clear work. |
| TC-P10-S02-02 | e2e | Verifies AC-P10-S02-02. [e2e] Given the response, then Response (wrap, search), Metadata, Trailers, Test results, status code and time are shown; Save Response creates an example after the stream ends. |
| TC-P10-S02-03 | integration | Verifies AC-P10-S02-03. Given scripts with hooks Before invoke, On message and After response, then `pm.request` and `pm.response` expose metadata, messages, trailers, status code and response time; the BR test patterns (status, time, metadata, trailers, message existence, property, common property, JSON Schema) work. |
| TC-P10-S02-04 | e2e | Verifies AC-P10-S02-04. [e2e] Given examples, then save, edit, create from scratch, example documentation and reuse of a saved message work. |
| TC-P10-S02-05 | compat | gRPC corpus scripts. |

**Code structure:**

- Streaming sessions in the gRPC adapter (`open`); ScriptHooks for gRPC; renderer stream view shared with other message protocols (DRY).

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P10-S02-T01 | Streaming sessions. |  |
| P10-S02-T02 | Shared message-stream view component. |  |
| P10-S02-T03 | gRPC script hooks and context. |  |
| P10-S02-T04 | Examples for gRPC. |  |
| P10-S02-T05 | Tests. |  |

**Dependencies:** P10-S01

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.

