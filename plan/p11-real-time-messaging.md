# P11 — Real-time messaging

| Item | Value |
|---|---|
| Jira type | Epic |
| Goal | Users test WebSocket, Socket.IO and MQTT APIs with connections, message composers, saved messages and timelines. |
| Visible and usable at the end | WebSocket, Socket.IO and MQTT request types with connect/disconnect, composers, saved messages, events, topics and message timelines; MQTT visualization. |
| Real test that closes the phase | The owner chats with a WebSocket echo server, emits a Socket.IO event with acknowledgement, and publishes and subscribes on an MQTT broker with QoS 1 and a retained message. |
| Depends on | P10 |
| Stories and tasks | 3 |

Read the plan rules in `README.md` first. The Definition of Done of `README.md` Section 4 applies to every item below in addition to its own criteria.

## Contents

- Story P11-S01 — WebSocket client
- Story P11-S02 — Socket.IO client
- Story P11-S03 — MQTT client

---

## Story P11-S01 — WebSocket client

**Jira type:** Story (parent: Epic P11)

**BR features:** F-PROT-03 WebSocket client

**Functional requirements covered:**

- FR-PROT-03-1: Request: Message (composer with format selector), Params, Headers, Settings (server certificate verification, handshake timeout, reconnection attempts, reconnection interval, maximum message size).
- FR-PROT-03-2: Saved messages: save, name, load, delete.
- FR-PROT-03-3: Messages pane: search, filter (All, Sent, Received), clear, expand, copy, connection events (connected, disconnected, errors) with timestamps.
- FR-PROT-03-4: Variables resolved in URL, headers and messages at send time.
- FR-PROT-03-5: Save the request into a collection with its saved messages; run in the Collection Runner is not available for WebSocket (as in Postman).

**User stories (from the BR):**

- US-PROT-03-1: As a developer, I want to connect to `wss://` with headers and parameters, send text or JSON messages, and see every message in a timeline.
- US-PROT-03-2: As a developer, I want to save frequently sent messages and reuse them.

**Use cases (from the BR):** UC-PROT-03

**Acceptance criteria:**

1. AC-P11-S01-01: [e2e] Given New > WebSocket with `ws://` or `wss://`, params, headers and settings (certificate verification, handshake timeout, reconnection attempts and interval, maximum message size), then Connect opens the connection.
2. AC-P11-S01-02: [e2e] Given the composer, then Text, JSON, XML, HTML and Binary (Base64 or Hex) messages are sent; saved messages can be named, loaded and deleted.
3. AC-P11-S01-03: [e2e] Given the messages pane, then sent and received messages and connection events appear with timestamps; search, All/Sent/Received filter, clear, expand and copy work.
4. AC-P11-S01-04: Given a failed handshake or a server close, then status code, close code and reason are shown with troubleshooting tips.
5. AC-P11-S01-05: [e2e] Given variables, then they resolve in URL, headers and messages at send time; the request saves with its saved messages and is marked as not runnable in the runner.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P11-S01-01 | e2e | Verifies AC-P11-S01-01. [e2e] Given New > WebSocket with `ws://` or `wss://`, params, headers and settings (certificate verification, handshake timeout, reconnection attempts and interval, maximum message size), then Connect opens the connection. |
| TC-P11-S01-02 | e2e | Verifies AC-P11-S01-02. [e2e] Given the composer, then Text, JSON, XML, HTML and Binary (Base64 or Hex) messages are sent; saved messages can be named, loaded and deleted. |
| TC-P11-S01-03 | e2e | Verifies AC-P11-S01-03. [e2e] Given the messages pane, then sent and received messages and connection events appear with timestamps; search, All/Sent/Received filter, clear, expand and copy work. |
| TC-P11-S01-04 | integration | Verifies AC-P11-S01-04. Given a failed handshake or a server close, then status code, close code and reason are shown with troubleshooting tips. |
| TC-P11-S01-05 | e2e | Verifies AC-P11-S01-05. [e2e] Given variables, then they resolve in URL, headers and messages at send time; the request saves with its saved messages and is marked as not runnable in the runner. |
| TC-P11-S01-06 | contract | WebSocket adapter passes the protocol contract suite (session variant). |

**Code structure:**

- `modules/protocols/websocket`: adapter on ws 8.23.1 with sessions; saved messages stored with the request; shared message-stream view.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P11-S01-T01 | Adapter and sessions. |  |
| P11-S01-T02 | Composer and saved messages. |  |
| P11-S01-T03 | Messages pane. |  |
| P11-S01-T04 | Error handling. |  |
| P11-S01-T05 | Tests. |  |

**Dependencies:** P10-S02

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P11-S02 — Socket.IO client

**Jira type:** Story (parent: Epic P11)

**BR features:** F-PROT-04 Socket.IO client

**Functional requirements covered:**

- FR-PROT-04-1: Settings: Client version (selectable Socket.IO client version), Handshake path (default `/socket.io`), Handshake request timeout, Reconnection attempts, Reconnection intervals, Maximum message size, server certificate ve
- FR-PROT-04-2: Events tab: list of event names to listen to, each toggled on/off.
- FR-PROT-04-3: Emit: event name, one or more arguments (each Text or JSON or binary), "Acknowledgement" option to receive the server's ack.
- FR-PROT-04-4: Messages pane as in FR-PROT-03-3, showing event names.

**User stories (from the BR):**

- US-PROT-04-1: As a developer, I want to listen to named events and emit events with several arguments and an acknowledgement.

**Use cases (from the BR):** UC-PROT-04

**Acceptance criteria:**

1. AC-P11-S02-01: [e2e] Given New > Socket.IO with client version, handshake path, handshake timeout, reconnection attempts and intervals, maximum message size and certificate verification, then it connects.
2. AC-P11-S02-02: [e2e] Given the Events tab, then events to listen to are added and toggled; incoming events appear with names.
3. AC-P11-S02-03: Given emit with event name, several arguments (Text, JSON, binary) and Acknowledgement, then the server receives them and the ack is shown.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P11-S02-01 | e2e | Verifies AC-P11-S02-01. [e2e] Given New > Socket.IO with client version, handshake path, handshake timeout, reconnection attempts and intervals, maximum message size and certificate verification, then it connects. |
| TC-P11-S02-02 | e2e | Verifies AC-P11-S02-02. [e2e] Given the Events tab, then events to listen to are added and toggled; incoming events appear with names. |
| TC-P11-S02-03 | integration | Verifies AC-P11-S02-03. Given emit with event name, several arguments (Text, JSON, binary) and Acknowledgement, then the server receives them and the ack is shown. |
| TC-P11-S02-04 | contract | Socket.IO adapter passes the protocol contract suite. |

**Code structure:**

- `modules/protocols/socketio`: adapter on socket.io-client 4.8.4.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P11-S02-T01 | Adapter. |  |
| P11-S02-T02 | Events tab and emit composer. |  |
| P11-S02-T03 | Tests. |  |

**Dependencies:** P11-S01

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P11-S03 — MQTT client

**Jira type:** Story (parent: Epic P11)

**BR features:** F-PROT-05 MQTT client

**Functional requirements covered:**

- FR-PROT-05-1: Connection: broker URL (`mqtt://`, `mqtts://`, `ws://`, `wss://`), MQTT version (the two major versions Postman supports, 3.1.1 and 5), Client ID (auto-generated, editable), Authorization (Basic: username/password), Prop
- FR-PROT-05-2: Message tab: payload editor, message type (Text, JSON, Base64, Hexadecimal), Retain flag, QoS (0, 1, 2), topic, Send.
- FR-PROT-05-3: Saved messages tab: create, save, reuse messages.
- FR-PROT-05-4: Topics tab: list and describe topics, subscribe/unsubscribe each with QoS.
- FR-PROT-05-5: Response: Messages timeline (published and received, expandable, search, filter by topic) and Visualization tab showing the message stream graphically over time.

**User stories (from the BR):**

- US-PROT-05-1: As an IoT developer, I want to connect to a broker, subscribe to topics and publish messages with QoS and retain.
- US-PROT-05-2: As a developer, I want to see the message flow visualised.

**Use cases (from the BR):** UC-PROT-05

**Acceptance criteria:**

1. AC-P11-S03-01: [e2e] Given New > MQTT, broker URL (`mqtt://`, `mqtts://`, `ws://`, `wss://`), version 3.1.1 or 5, client ID (generated, editable), Basic authorization, MQTT 5 properties, Last Will and settings (clean session, keep alive, connect timeout, auto-reconnect, certificates), then it connects to the test broker.
2. AC-P11-S03-02: [e2e] Given the Message tab, then payload with type Text, JSON, Base64 or Hexadecimal, Retain, QoS 0/1/2 and topic are published; Saved messages work.
3. AC-P11-S03-03: [e2e] Given the Topics tab, then topics are listed, described and subscribed/unsubscribed with QoS.
4. AC-P11-S03-04: [e2e] Given the response, then the Messages timeline (expandable, search, filter by topic) and the Visualization tab show the stream over time.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P11-S03-01 | e2e | Verifies AC-P11-S03-01. [e2e] Given New > MQTT, broker URL (`mqtt://`, `mqtts://`, `ws://`, `wss://`), version 3.1.1 or 5, client ID (generated, editable), Basic authorization, MQTT 5 properties, Last Will and settings (clean session, keep alive, connect timeout, auto-reconnect, certificates), then it connects to the test broker. |
| TC-P11-S03-02 | e2e | Verifies AC-P11-S03-02. [e2e] Given the Message tab, then payload with type Text, JSON, Base64 or Hexadecimal, Retain, QoS 0/1/2 and topic are published; Saved messages work. |
| TC-P11-S03-03 | e2e | Verifies AC-P11-S03-03. [e2e] Given the Topics tab, then topics are listed, described and subscribed/unsubscribed with QoS. |
| TC-P11-S03-04 | e2e | Verifies AC-P11-S03-04. [e2e] Given the response, then the Messages timeline (expandable, search, filter by topic) and the Visualization tab show the stream over time. |
| TC-P11-S03-05 | contract | MQTT adapter passes the protocol contract suite against an aedes 1.2.0 test broker. |

**Code structure:**

- `modules/protocols/mqtt`: adapter on mqtt 5.16.1 with sessions; visualization component.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P11-S03-T01 | Adapter and connection options. |  |
| P11-S03-T02 | Message composer and saved messages. |  |
| P11-S03-T03 | Topics. |  |
| P11-S03-T04 | Timeline and visualization. |  |
| P11-S03-T05 | Tests. |  |

**Dependencies:** P11-S01

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.

