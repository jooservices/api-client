epic('P09', 'GraphQL, SOAP, sockets and event streams',
     goal='Users call GraphQL APIs with schema help, SOAP services from WSDL, local daemons over Unix sockets and named pipes, and read server-sent event streams.',
     visible='GraphQL request type with schema explorer, query builder, variables, operations and subscriptions; SOAP requests generated from WSDL; `unix:` and `npipe:` URLs; live event list for event streams.',
     real_test='The owner explores a public GraphQL API by clicking fields, runs a subscription, imports a WSDL and calls an operation, queries the Docker daemon over its socket, and watches a server-sent event stream.',
     deps='P08')

item('P09-S01', 'GraphQL client', deps='P05-S03',
     covers='F-PROT-01',
     ac=['[e2e] Given New > GraphQL and an endpoint URL, then the schema is introspected and the schema explorer shows types and fields; ticking fields and arguments builds the query.',
         '[e2e] Given introspection disabled, then the Schema tab lets the user link a schema file or specification, or work without schema.',
         '[e2e] Given the query editor, then schema-aware autocomplete, validation, prettify and field documentation on hover work; the Variables editor accepts JSON.',
         '[e2e] Given several operations, then the Query button lets the user choose one; mutations run.',
         '[integration] Given a subscription, then it runs over WebSocket with graphql-ws and subscriptions-transport-ws protocols and shows a message stream.',
         '[e2e] Given the response, then Body (Pretty/Raw), Headers and Test Results (Passed, Skipped, Failed) are shown; the right sidebar offers variables, code snippet, info and documentation; the Docs tab shows editable generated documentation.',
         '[integration] Given GraphQL through an HTTP request (GraphQL body mode, JSON body or application/graphql), then it works and body-mode autocomplete uses the linked schema.'],
     tests=['[contract] GraphQL adapter passes the protocol contract suite.', '[compat] GraphQL corpus scripts (pm.request GraphQL properties) match Postman.'],
     code=['`modules/protocols/graphql`: adapter (queries and mutations over the HTTP adapter; subscriptions with graphql-ws 6.4.3), SchemaService (introspection, file, specification).', 'Renderer: GraphQL request editor with schema explorer.'],
     tasks=['Schema service.', 'Query editor with graphql-language features.', 'Schema explorer and query builder.', 'Operations selector and subscriptions.', 'Response and right sidebar wiring.', 'Tests.'])

item('P09-S02', 'SOAP requests and WSDL', deps='P01-S06 P07-S02',
     covers='F-PROT-07',
     ac=['[integration] Given SOAP 1.1 and 1.2 choices, then requests are POSTs with raw XML and the correct Content-Type and SOAPAction headers.',
         '[e2e] Given the XML editor and viewer, then formatting, validation and XPath filtering work.',
         '[integration] Given a WSDL import, then a collection with one request per operation and sample envelopes is created.'],
     tests=['[unit] Envelope generation for sample WSDLs.'],
     code=['SOAP helper in `modules/requests` (headers by version); WSDL importer from P07-S02.'],
     tasks=['SOAP version helper.', 'WSDL generation integration.', 'Tests.'])

item('P09-S03', 'Unix sockets and named pipes', deps='P01-S06',
     covers='F-PROT-08',
     ac=['[integration] Given `unix:/var/run/docker.sock:/v1.41/containers/json` on macOS/Linux, then the request reaches the socket server and the JSON response appears.',
         '[integration] Given `npipe:////./pipe/docker_engine:/v1.41/containers/json` on Windows, then the named pipe server answers.',
         '[integration] Given headers, body, auth, scripts and tests, then they work over both transports.'],
     tests=['[unit] URL parsing of socket and pipe forms.'],
     code=['HTTP adapter transport selection for socket and pipe URLs.'],
     tasks=['URL parsing.', 'Transport selection in the HTTP adapter.', 'Tests on each OS in CI.'])

item('P09-S04', 'Server-sent events', deps='P01-S07',
     covers='F-PROT-09',
     ac=['[e2e] Given a `text/event-stream` response, then events appear live with id, event, data and time, searchable and filterable, and the user can stop the stream.',
         '[integration] Given scripts, then they access collected events after the stream ends; tests run once at the end.'],
     tests=['[unit] SSE parser with multi-line data and reconnection fields (postman-runtime SSE processor mapping).'],
     code=['Execution events for SSE chunks; renderer event list.'],
     tasks=['SSE event mapping.', 'Live event list UI.', 'Script access after end.', 'Tests.'])

epic('P10', 'gRPC',
     goal='Users call gRPC services with reflection or .proto files, compose messages in JSON, use every streaming pattern, test with scripts and keep examples.',
     visible='gRPC request type with server URL, TLS toggle, method selector, message editor with example generation, metadata, service definition, scripts, settings, stream view, examples, grpcurl snippet.',
     real_test='The owner invokes a unary and a bidirectional streaming method on a test gRPC server, first with reflection then with an imported .proto, asserts metadata and trailers in a script, saves an example and copies the grpcurl command.',
     deps='P09')

item('P10-S01', 'gRPC connection, service definitions and unary calls', deps='P05-S03',
     covers='FR-PROT-02-1 FR-PROT-02-2 FR-PROT-02-3 FR-PROT-02-4 FR-PROT-02-7',
     ac=['[e2e] Given New > gRPC, then the user enters `grpc://` or `grpcs://` URL, toggles TLS, and selects a method from the service/method dropdown loaded by server reflection.',
         '[e2e] Given a .proto file with import paths, or a specification, then methods load from it.',
         '[e2e] Given "Use example message", then JSON is generated from the message type; Beautify works; the type inspector shows fields and types; protobuf types map to JSON per the canonical mapping.',
         '[e2e] Given Authorization and Metadata tabs, then credentials and key/value metadata are sent.',
         '[integration] Given settings (server certificate verification, server name override, include default values, maximum response message size, connection timeout), then each applies.',
         '[e2e] Given the Code panel, then a grpcurl command is shown.'],
     tests=['[contract] gRPC adapter passes the protocol contract suite.', '[unit] JSON mapping for every protobuf scalar and well-known type.'],
     code=['`modules/protocols/grpc`: adapter on @grpc/grpc-js with reflection client and proto-loader/protobufjs; DescriptorService; JSON mapper.', 'Renderer: gRPC request editor.'],
     tasks=['Descriptor loading by reflection, .proto and specification.', 'JSON mapper and example generator.', 'Unary invoke with metadata and auth.', 'Settings mapping.', 'grpcurl snippet generator.', 'Tests with a local gRPC test server.'])

item('P10-S02', 'gRPC streaming, response, scripts, tests and examples', deps='P10-S01',
     covers='FR-PROT-02-5 FR-PROT-02-6 FR-PROT-02-8 FR-PROT-02-9',
     ac=['[e2e] Given client, server and bidirectional streaming methods, then after Invoke the stream view shows connection status and a message stream with sent, received and info entries; Send and End Streaming work for client streams; search, type filter and Clear work.',
         '[e2e] Given the response, then Response (wrap, search), Metadata, Trailers, Test results, status code and time are shown; Save Response creates an example after the stream ends.',
         '[integration] Given scripts with hooks Before invoke, On message and After response, then `pm.request` and `pm.response` expose metadata, messages, trailers, status code and response time; the BR test patterns (status, time, metadata, trailers, message existence, property, common property, JSON Schema) work.',
         '[e2e] Given examples, then save, edit, create from scratch, example documentation and reuse of a saved message work.'],
     tests=['[compat] gRPC corpus scripts.'],
     code=['Streaming sessions in the gRPC adapter (`open`); ScriptHooks for gRPC; renderer stream view shared with other message protocols (DRY).'],
     tasks=['Streaming sessions.', 'Shared message-stream view component.', 'gRPC script hooks and context.', 'Examples for gRPC.', 'Tests.'])

epic('P11', 'Real-time messaging',
     goal='Users test WebSocket, Socket.IO and MQTT APIs with connections, message composers, saved messages and timelines.',
     visible='WebSocket, Socket.IO and MQTT request types with connect/disconnect, composers, saved messages, events, topics and message timelines; MQTT visualization.',
     real_test='The owner chats with a WebSocket echo server, emits a Socket.IO event with acknowledgement, and publishes and subscribes on an MQTT broker with QoS 1 and a retained message.',
     deps='P10')

item('P11-S01', 'WebSocket client', deps='P10-S02',
     covers='F-PROT-03',
     ac=['[e2e] Given New > WebSocket with `ws://` or `wss://`, params, headers and settings (certificate verification, handshake timeout, reconnection attempts and interval, maximum message size), then Connect opens the connection.',
         '[e2e] Given the composer, then Text, JSON, XML, HTML and Binary (Base64 or Hex) messages are sent; saved messages can be named, loaded and deleted.',
         '[e2e] Given the messages pane, then sent and received messages and connection events appear with timestamps; search, All/Sent/Received filter, clear, expand and copy work.',
         '[integration] Given a failed handshake or a server close, then status code, close code and reason are shown with troubleshooting tips.',
         '[e2e] Given variables, then they resolve in URL, headers and messages at send time; the request saves with its saved messages and is marked as not runnable in the runner.'],
     tests=['[contract] WebSocket adapter passes the protocol contract suite (session variant).'],
     code=['`modules/protocols/websocket`: adapter on ws 8.23.1 with sessions; saved messages stored with the request; shared message-stream view.'],
     tasks=['Adapter and sessions.', 'Composer and saved messages.', 'Messages pane.', 'Error handling.', 'Tests.'])

item('P11-S02', 'Socket.IO client', deps='P11-S01',
     covers='F-PROT-04',
     ac=['[e2e] Given New > Socket.IO with client version, handshake path, handshake timeout, reconnection attempts and intervals, maximum message size and certificate verification, then it connects.',
         '[e2e] Given the Events tab, then events to listen to are added and toggled; incoming events appear with names.',
         '[integration] Given emit with event name, several arguments (Text, JSON, binary) and Acknowledgement, then the server receives them and the ack is shown.'],
     tests=['[contract] Socket.IO adapter passes the protocol contract suite.'],
     code=['`modules/protocols/socketio`: adapter on socket.io-client 4.8.4.'],
     tasks=['Adapter.', 'Events tab and emit composer.', 'Tests.'])

item('P11-S03', 'MQTT client', deps='P11-S01',
     covers='F-PROT-05',
     ac=['[e2e] Given New > MQTT, broker URL (`mqtt://`, `mqtts://`, `ws://`, `wss://`), version 3.1.1 or 5, client ID (generated, editable), Basic authorization, MQTT 5 properties, Last Will and settings (clean session, keep alive, connect timeout, auto-reconnect, certificates), then it connects to the test broker.',
         '[e2e] Given the Message tab, then payload with type Text, JSON, Base64 or Hexadecimal, Retain, QoS 0/1/2 and topic are published; Saved messages work.',
         '[e2e] Given the Topics tab, then topics are listed, described and subscribed/unsubscribed with QoS.',
         '[e2e] Given the response, then the Messages timeline (expandable, search, filter by topic) and the Visualization tab show the stream over time.'],
     tests=['[contract] MQTT adapter passes the protocol contract suite against an aedes 1.2.0 test broker.'],
     code=['`modules/protocols/mqtt`: adapter on mqtt 5.16.1 with sessions; visualization component.'],
     tasks=['Adapter and connection options.', 'Message composer and saved messages.', 'Topics.', 'Timeline and visualization.', 'Tests.'])

epic('P12', 'Kafka, MCP and webhooks',
     goal='Users test event streaming with Kafka (schemas, bounded consumption, mixed runs), MCP servers (tools, prompts, resources, OAuth 2.1), and incoming webhooks with replay and triggered runs.',
     visible='Kafka producer and consumer requests with schema validation and scripts; mixed HTTP+Kafka runs; MCP request type with capabilities, scripts and OAuth 2.1 debugger; `apiclient mcp` commands; webhook listener with forwarding, responses, scripts and replay; webhook-triggered collection runs.',
     real_test='The owner posts an order over HTTP and consumes the resulting Kafka event in one run, calls a tool on a local MCP server and debugs its OAuth flow, and captures and replays a webhook that starts a collection run.',
     deps='P11')

item('P12-S01', 'Kafka client', deps='P11-S01',
     covers='F-PROT-06',
     ac=['[integration] Given bootstrap URLs, secure connection and authentication (No Auth, SASL PLAIN, SCRAM-SHA-256, SCRAM-SHA-512, GSSAPI where supported, AWS IAM, OAuth 2.0), then the client connects to an Apache Kafka 4.4.0 test broker.',
         '[integration] Given a producer with value, content type, key, headers, partition and Ack, then the message is produced and acknowledged.',
         '[integration] Given a consumer with topics (partitions, start/end offsets, enabled, description), Start From and Stop After (Records default 1000, Duration, Idle, Timestamp), then it consumes until the condition.',
         '[integration] Given a topic linked to an AsyncAPI schema, then produce validates before sending and consume shows validation status per message; schema-based produce examples are offered.',
         '[integration] Given scripts with Before produce, After produce, Before consume, On message, After consume, then `pm.request`, `pm.message`, `pm.response` work and variables pass across protocols.',
         '[integration] Given an AsyncAPI specification, then a Kafka collection is generated with security schemes mapped (plain/scram to SASL, oauth2/openIdConnect to OAuth 2.0, X509 to TLS; unmapped reported).'],
     tests=['[contract] Kafka adapter passes the protocol contract suite.', '[compat] Kafka script corpus.'],
     code=['`modules/protocols/kafka`: adapter on @confluentinc/kafka-javascript 1.11.0; SchemaValidator using @asyncapi/parser; Kafka script hooks; generator from AsyncAPI in `modules/design`.'],
     tasks=['Connection and authentication.', 'Producer.', 'Bounded consumer.', 'Schema validation.', 'Script hooks.', 'AsyncAPI to collection.', 'Tests with a broker container.'],
     risk='S-07 (native builds and SASL variants).')

item('P12-S02', 'Mixed-protocol runs', deps='P12-S01 P06-S01',
     covers='F-RUN-07',
     ac=['[integration] Given a collection with an HTTP request that sets a variable and a Kafka consumer that asserts it, then the run executes in order and passes in the app and the CLI; reports include the Kafka-specific content.'],
     tests=['[parity] Mixed run in app and CLI.'],
     code=['Runner support for session-based protocols with bounded execution.'],
     tasks=['Runner support for Kafka steps.', 'Kafka report content.', 'Tests.'])

item('P12-S03', 'MCP client', deps='P05-S03',
     covers='F-PROT-11 FR-PROT-11-3',
     ac=['[e2e] Given New > MCP with STDIO (command, arguments, environment) or HTTP (URL, headers), then Connect lists tools, prompts, resources and resource templates with descriptions.',
         '[e2e] Given a tool, then a form generated from its input schema calls it and shows the result content; prompts/get and resources/read work; elicitation and sampling requests from the server are answered manually in the UI; MCP Apps render in an untrusted view.',
         '[integration] Given settings (protocol version Auto, strict SSL off, request timeout 0, session timeout 3,600,000 ms), then they apply.',
         '[e2e] Given a 401/403, then the OAuth 2.1 debugger runs and shows each phase (protected resource metadata, authorization server metadata, dynamic client registration, PKCE, authorization request in the browser, token exchange, authenticated request) and the server configuration review.',
         '[integration] Given scripts with Before connect, After connect, After response, After disconnect, then `pm.request` and `pm.response` expose the documented connection, server and call properties; tests are grouped by connection, call and disconnection; collection and folder scripts apply; the runner and CLI run them.',
         '[e2e] Given Export configuration, then a JSON snippet for MCP hosts is produced.'],
     tests=['[contract] MCP adapter passes the protocol contract suite with STDIO and HTTP test servers.'],
     code=['`modules/protocols/mcp`: adapter on @modelcontextprotocol/sdk 1.32.2; OAuth21Debugger state machine; MCP script hooks.', 'Renderer: MCP request editor, capability forms from JSON Schema.'],
     tasks=['Transports and connection.', 'Capabilities UI with schema forms.', 'Elicitation, sampling (manual), MCP Apps.', 'OAuth 2.1 debugger.', 'Script hooks and runner support.', 'Config export.', 'Tests.'],
     out='Routing sampling to an AI model (P99).')

item('P12-S04', 'MCP in the CLI', deps='P12-S03 P06-S05',
     covers='F-CLI-10',
     ac=['[integration] Given a saved MCP request or --url/--header or --command/--args/--env targets, then `mcp inspect`, `tools list`, `tools call --args`, `resources list`, `resources templates list`, `resources read`, `prompts list`, `prompts get` work with JSON output.',
         '[integration] Given a 401/403 server, then `mcp login`, `logout` and `credentials` manage OAuth 2.1 credentials stored as profile secrets; scripts of a saved MCP request run.'],
     tests=['[parity] Same results as the app for the test servers.'],
     code=['`apps/cli` mcp commands over `modules/protocols/mcp`.'],
     tasks=['mcp commands.', 'Credential storage.', 'Tests.'])

item('P12-S05', 'Webhook listener and triggered runs', deps='P06-S01 P05-S03',
     covers='FR-PROT-10-1 FR-PROT-10-2 FR-PROT-10-3 FR-PROT-10-4 FR-PROT-10-5 F-RUN-08',
     ac=['[e2e] Given New > Webhook listener, then a local listener starts on a port (bound to localhost unless the user opts in), and each incoming event shows method, path, headers, body and time.',
         '[integration] Given routing Forwarding or Responding (status, headers, body referencing the incoming request), then events are forwarded or answered accordingly.',
         '[integration] Given On event and After response scripts, then validation, HMAC verification with crypto, dynamic responses, modification before forwarding, and `pm.execution.runRequest` work.',
         '[integration] Given protection by API key header or Basic Auth and a linked environment, then unauthenticated calls are rejected.',
         '[e2e] Given an event, then Replay resends it to a target.',
         '[integration] Given a webhook trigger bound to a collection, then a call starts a run whose scripts read the body and can send output to another API.'],
     tests=['[contract] Listener passes the listener contract (bind address, limits, shutdown).'],
     code=['`modules/capture` (listeners live in the capture process): WebhookListener, routing rules, event store with retention; runner trigger binding.'],
     tasks=['Listener and event store.', 'Routing and responses.', 'Scripts.', 'Protection.', 'Replay.', 'Triggered runs.', 'Tests.'],
     out='Public internet URLs (P99).')
