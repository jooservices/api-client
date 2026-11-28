epic('P13', 'Mocks and simulation',
     goal='Teams work without the real back end: example-based mock servers, stateful code mocks, failure scenarios, multi-service simulations, gRPC mocks, and collection runs against mocks.',
     visible='Create mock server from a collection; call log; code mocks with logs, state and history; scenarios with delay, error, rate limit and chaos; simulations; gRPC mocks; runner "run with mock"; `apiclient mock` and simulation commands.',
     real_test='The owner builds a mock from a collection with examples, points a front-end at it, forces a 404 example with a header, adds a stateful code mock, applies a chaos scenario, groups two mocks in a simulation, and runs a collection against the mock from the CLI.',
     deps='P12')

item('P13-S01', 'Collection-based mock server', deps='P02-S07',
     covers='F-MOCK-01 FR-MOCK-01-8',
     ac=['[e2e] Given Create mock server with name, collection (existing or a new one from a method/path/status/body table), environment, fixed delay (none, 2G, 3G, custom), port and "save URL as environment variable", then a local server starts and its URL is shown.',
         '[e2e] Given request history entries, when "Create mock from history" is chosen, then requests and examples are created first.',
         '[integration] Given example bodies with variables and dynamic variables, then each call resolves them; contextual templates reference the incoming path variables, query, headers and body.',
         '[integration] Given wildcard path variables in examples, then any value matches and can be echoed.',
         '[e2e] Given the call log, then every call shows request, matched example, response and time with filters and troubleshooting tips.',
         '[integration] Given match request body and headers options and required custom headers, then matching follows them; CORS and allowed origins can be configured; an optional local access token protects the mock (hosted private mocks deferred).',
         '[integration] Given GraphQL examples keyed by operation, then the mock answers GraphQL queries.',
         '[e2e] Given start, stop, delete and "start on launch", then they work.'],
     tests=['[contract] Mock server passes the listener contract.'],
     code=['`modules/mocks/domain`: MockServer definition; `application`: Create/Start/Stop/Delete, CallLog; mock host process runs HTTP servers.', 'Renderer: mock server views.'],
     tasks=['Mock server definition and storage.', 'Mock host process and lifecycle.', 'Dynamic and contextual responses.', 'Call log.', 'Options: matching, CORS, access token.', 'GraphQL examples.', 'Tests.'])

item('P13-S02', 'Example matching algorithm', deps='P13-S01',
     covers='F-MOCK-02',
     ac=['[unit] Given examples and incoming requests, then matching follows the steps of BR FR-MOCK-02-1: method filter, custom header filter, URL scoring with the documented reductions, parameter scoring, header and body matching when enabled, highest score wins.',
         '[integration] Given control headers x-mock-response-code, x-mock-response-name, x-mock-response-id, x-mock-match-request-body, x-mock-match-request-headers, x-mock-response-delay, then each changes selection or timing.',
         '[e2e] Given ambiguous matches, then the call log explains the scores and shows the troubleshooting tips of BR FR-MOCK-02-3.'],
     tests=['[unit] Table-driven tests replicating each scoring rule.', '[compat] Mock corpus responses match Postman mock selection for the same examples.'],
     code=['`modules/mocks/domain`: ExampleMatcher (pure) with ScoreExplanation.'],
     tasks=['Matcher implementation.', 'Control headers.', 'Score explanations in the call log.', 'Tests.'])

item('P13-S03', 'Code-based mocks', deps='P13-S01 P05-S01',
     covers='F-MOCK-03',
     ac=['[e2e] Given New > Mock, then handler code and configuration files are created; settings Name, Port (fallback to a free port), Origin, Auto-restart on change (default on) and Enable CORS work.',
         '[integration] Given handlers using pm.mock.matchRequest, pm.mock.sendExample, pm.state (all methods), pm.datasets (P15), pm.test/expect, pm.environment, pm.globals, then a stateful CRUD mock works.',
         '[e2e] Given Logs, then filters by path, type (Request, State, System), method, status class, time window and header work; the State tab shows state; History lists runs with start time, source (App, CLI), started by, duration, calls, status.',
         '[integration] Given forward-to-origin, then unmatched calls are forwarded; a maximum request body size applies.',
         '[integration] Given state sessions enabled, then each x-mock-session has isolated state.',
         '[integration] Given `mock generate --from <collection|spec>`, then a code mock is generated; mock files sync with folder sync.'],
     tests=['[security] Handler code runs in the sandbox with the same restrictions as scripts.', '[unit] pm.state semantics.'],
     code=['`modules/mocks/application`: CodeMockRunner in the mock host using the script sandbox; StateStore per session; MockLogStore with retention.'],
     tasks=['Code mock definition and files.', 'Runner with sandbox and state.', 'Logs, state and history views.', 'Forwarding and limits.', 'Sessions.', 'Generator.', 'Tests.'])

item('P13-S04', 'Scenarios and behaviors', deps='P13-S03',
     covers='F-MOCK-04',
     ac=['[e2e] Given scenarios, then create, rename, delete and a default scenario exist; the active scenario per call is chosen with x-mock-scenario or the default.',
         '[integration] Given behaviors Simulate error response, Add response delay, Simulate rate limiting (over-limit calls get 429) and Chaos mode (random percentage fails with 5xx), then calls behave accordingly.'],
     tests=['[unit] Behavior decorators composed in order; chaos uses a seedable random source for tests.'],
     code=['`modules/mocks/domain`: Scenario with Behavior decorator chain.'],
     tasks=['Scenario model and selection.', 'Four behaviors.', 'UI.', 'Tests.'])

item('P13-S05', 'Simulator', deps='P13-S04',
     covers='F-MOCK-05',
     ac=['[e2e] Given a simulation with member mocks, then it runs locally and routes calls by URL path routing ID or by header.',
         '[e2e] Given edit, the simulation file, scenarios and behaviors per member, then they apply.',
         '[e2e] Given logs and history, then duration, calls and status per run are shown.',
         '[integration] Given the CLI, then calls through the simulation work.'],
     tests=['[unit] Routing resolution.'],
     code=['`modules/mocks/domain`: Simulation, RoutingRule; mock host runs the router.'],
     tasks=['Simulation model and router.', 'UI.', 'Logs and history.', 'Tests.'])

item('P13-S06', 'gRPC mock server', deps='P13-S01 P10-S02',
     covers='F-MOCK-06 FR-PROT-02-10',
     ac=['[integration] Given a gRPC request with examples, when a mock is created from it, then a gRPC server in the mock host answers the methods with example messages; mock responses can be reused.'],
     tests=['[contract] gRPC mock passes the listener contract.'],
     code=['`modules/mocks/adapters`: GrpcMockServer on @grpc/grpc-js using descriptors from the request.'],
     tasks=['gRPC mock server.', 'Create-from-request flow.', 'Tests.'])

item('P13-S07', 'Run collections and performance tests with a mock', deps='P13-S03 P06-S02',
     covers='F-RUN-06 FR-RUN-02-2',
     ac=['[e2e] Given the Runner, when a mock is selected, then it starts locally and intercepts its origins; mock events appear in a Mock events tab of the run results.',
         '[integration] Given a performance test (P15) with a mock, then the same selection works.'],
     tests=['[integration] Origin interception routes only the configured hosts.'],
     code=['Runner integration with the mock host (origin interception through the executor network policy).'],
     tasks=['Mock selection in runs.', 'Origin interception.', 'Mock events tab.', 'Tests.'])

item('P13-S08', 'Mocks and simulations in the CLI', deps='P13-S05 P06-S05',
     covers='F-CLI-08',
     ac=['[integration] Given `mock run <mock|collection> [--port] [--forward-to-origin] [--max-body-size]`, `mock stop`, `mock list`, `mock get`, `mock delete`, `mock log [--follow]`, `mock generate --from`, then they work.',
         '[integration] Given `simulation run|stop|list|log`, then they work.',
         '[integration] Given `collection run --mock <mock>`, then the run uses the mock.'],
     tests=['[parity] Mock behaviour identical from app and CLI.'],
     code=['`apps/cli` mock and simulation commands over `modules/mocks`.'],
     tasks=['mock commands.', 'simulation commands.', 'run --mock.', 'Tests.'])

epic('P14', 'API design and documentation',
     goal='Teams design APIs as specifications with validation and rules, generate and sync collections and specifications both ways, type their collections, and write, view and export documentation.',
     visible='Specification editor (OpenAPI, AsyncAPI, protobuf, GraphQL, RAML, Smithy) with multi-file, outline and snippets; visual OpenAPI editor; validation and Spectral rules; generation and sync; typed parameters and bodies; component library; live documentation; documentation view and static-site export; `apiclient spec` commands.',
     real_test='The owner writes an OpenAPI 3.1 file with the visual editor, sees a custom kebab-case rule fail, generates a collection by tags, changes the specification and syncs without losing scripts, types a parameter, and exports the documentation as a static site opened in a browser.',
     deps='P13')

item('P14-S01', 'Specification editor', deps='P07-S02',
     covers='F-DES-01 FR-DES-01-6',
     ac=['[e2e] Given New > Specification, then format and version (OpenAPI 2.0/3.0/3.1/3.2, AsyncAPI 2.0/3.0, protobuf 2/3, GraphQL SDL, RAML 1.0, Smithy 2.0) and a template are chosen; YAML or JSON for OpenAPI and AsyncAPI with conversion.',
         '[e2e] Given multi-file specifications (OpenAPI 2.0/3.0/3.1, protobuf 2/3, RAML 1.0), then files and folders are added, the root file changed and references resolved.',
         '[e2e] Given the editor, then outline navigation, go to definition, snippets, generate schema from a JSON body, duplicate, move, rename and delete work.',
         '[e2e] Given import from file, folder, URL, raw text or repository, then the specification is created; legacy API definitions migrate on import.',
         '[e2e] Given a changelog and tags, then they work as for collections.'],
     tests=['[contract] Each specification parser passes the parser contract (positions for errors, reference resolution).'],
     code=['`modules/design/domain`: Specification, SpecFile, ReferenceGraph; `application`: SpecParser registry (@apidevtools/swagger-parser 13.1.0, @asyncapi/parser 3.6.6, protobufjs 8.8.1, graphql 17.1.0, RAML and Smithy per S-11).', 'Renderer: specification editor with CodeMirror YAML/JSON/proto/GraphQL modes.'],
     tasks=['Specification model and storage.', 'Parser registry and adapters.', 'Multi-file and references.', 'Editor features.', 'Import paths.', 'Tests.'],
     risk='S-11.')

item('P14-S02', 'Visual OpenAPI editor', deps='P14-S01',
     covers='F-DES-02',
     ac=['[e2e] Given the visual editor, then metadata, endpoints (operations with parameters, bodies, responses, security), components and tags are edited with forms and the code view stays in sync.'],
     tests=['[unit] Form edits produce minimal YAML changes (preserve comments and order where possible).'],
     code=['OpenAPI document model operations in `modules/design/domain`; renderer form components.'],
     tasks=['Document operations.', 'Forms for metadata, endpoints, components, tags.', 'Two-way sync with code view.', 'Tests.'])

item('P14-S03', 'Validation and rules', deps='P14-S01',
     covers='F-DES-03',
     ac=['[e2e] Given syntax errors, then they appear with line and column.',
         '[e2e] Given the built-in OpenAPI 2 and 3 rule sets, then warnings of the documented categories appear.',
         '[e2e] Given a custom Spectral rule (given, then, function, severity) and a custom JavaScript function, then violations appear; rules can be turned on/off and their severity changed per workspace.',
         '[e2e] Given the violations panel, then filtering by severity and jumping to location work.'],
     tests=['[unit] Rule set loading and function sandboxing (custom functions run in the sandbox).'],
     code=['`modules/design/application`: SpecLinter on @stoplight/spectral-core 1.24.1 with rulesets 1.23.1; RuleConfiguration per workspace.'],
     tasks=['Linter integration.', 'Built-in rule sets.', 'Custom rules and functions.', 'Violations panel.', 'Tests.'])

item('P14-S04', 'Generate and sync collections from specifications', deps='P14-S01 P07-S02',
     covers='F-DES-04',
     ac=['[e2e] Given Generate collection with the options of BR FR-DES-04-1, then a collection is created accordingly.',
         '[e2e] Given a changed specification, then Sync shows a preview and applies changes while preserving user scripts, tests and descriptions; settings Sync example values and Remove orphan requests apply.',
         '[integration] Given RAML and AsyncAPI, then RAML sync and AsyncAPI-to-Kafka generation (P12-S01) work.',
         '[e2e] Given a specification, then a mock (P13) and documentation (P14-S08) can be generated from it.'],
     tests=['[unit] Diff-and-apply is pure and idempotent.'],
     code=['`modules/design/application`: GenerateCollection (openapi-to-postmanv2 6.4.5), SyncSpecToCollection with a diff/apply preview.'],
     tasks=['Generation with options.', 'Sync with preview and preservation.', 'RAML sync.', 'Tests.'])

item('P14-S05', 'Generate specifications from collections', deps='P14-S04',
     covers='F-DES-05',
     ac=['[e2e] Given a collection, then Generate specification produces OpenAPI 3 with paths from requests and schemas inferred from examples and types; sync with "sync example values" and "remove orphan endpoints" options works.'],
     tests=['[unit] Schema inference from examples.'],
     code=['`modules/design/application`: GenerateSpecFromCollection, SyncCollectionToSpec.'],
     tasks=['Generation.', 'Sync.', 'Tests.'])

item('P14-S06', 'Typed collections', deps='P02-S06',
     covers='F-DES-06 FR-REQ-03-6 FR-REQ-05-9',
     ac=['[e2e] Given a parameter or header, then type, required, deprecated, default, enum, format, pattern, min/max length and min/max value can be set.',
         '[e2e] Given a JSON body, then the same properties can be set per property and the body validated.',
         '[e2e] Given typed elements, then the types are shown and included in the documentation.',
         '[e2e] Given a request violating its types, then a warning (not blocking) is shown before sending.'],
     tests=['[unit] Type validation rules.'],
     code=['`modules/requests/domain`: TypeAnnotations; validator; renderer type editors.'],
     tasks=['Type model and validator.', 'Editors for parameters, headers and body.', 'Warnings before send.', 'Tests.'])

item('P14-S07', 'Component library and live documentation', deps='P14-S01',
     covers='F-DES-07 F-DES-08',
     ac=['[e2e] Given a component file, then create, edit, version, publish, reference from specifications and sync on new versions work.',
         '[e2e] Given a specification, then a live documentation preview updates while editing.'],
     tests=['[unit] Component version resolution.'],
     code=['`modules/design/domain`: ComponentFile with versions; documentation renderer reused from P14-S08.'],
     tasks=['Component files and versions.', 'References and sync.', 'Live documentation preview.', 'Tests.'])

item('P14-S08', 'Documentation: author, view and export', deps='P02-S07',
     covers='F-DOC-01 F-DOC-02 F-DOC-03',
     nfr='NFR-SEC-02',
     ac=['[e2e] Given Markdown (or rich text per setting) descriptions on collections, folders, requests, parameters, headers, body fields, examples and variables, then they are edited and previewed; auth details, selected examples, links, images and embedded videos appear.',
         '[e2e] Given an environment associated with documentation, then initial values are shown resolved and secrets never.',
         '[e2e] Given View documentation, then a table of contents and per-request sections with code snippets in a chosen language are shown; links to sections and "open request" work.',
         '[integration] Given Export documentation as HTML (single file or folder, light/dark, environment, languages) or Markdown, then self-contained output without scripts from untrusted content is produced.',
         '[security] Given Markdown with script content, then rendering sanitises it.'],
     tests=['[unit] Markdown sanitisation.', '[unit] Static site snapshot.'],
     code=['`modules/docs`: DocumentationModel builder, MarkdownRenderer (sanitised), StaticSiteExporter.'],
     tasks=['Documentation model.', 'Editors and preview.', 'Documentation view.', 'Exporters.', 'Tests.'])

item('P14-S09', 'Specifications in the CLI', deps='P14-S03 P06-S05',
     covers='F-CLI-07',
     ac=['[integration] Given `spec lint <file|id> [--rules]`, then violations print and errors give a non-zero exit.',
         '[integration] Given `spec list|get|create|delete` and `spec file add|update|rm|get`, then they work.',
         '[integration] Given `spec generate collection` and `spec sync collection`, then they work.'],
     tests=['[parity] Lint results identical between app and CLI.'],
     code=['`apps/cli` spec commands over `modules/design`.'],
     tasks=['spec commands.', 'Tests.'])

epic('P15', 'Performance, datasets and schedules',
     goal='Teams test APIs under load locally, use large and live test data through datasets and data requests, and run collections on schedules even when the window is closed.',
     visible='Performance tab in the Runner with load profiles, live metrics, errors, timeline and comparisons; datasets with file and database sources and SQL views; data requests; scheduled runs with a background daemon; `apiclient performance`, `dataset` and schedule commands.',
     real_test='The owner runs 50 virtual users with a ramp-up and a p95 threshold, compares two runs, creates a dataset joining a CSV and a Postgres table, uses it as iteration data with round robin, schedules a smoke run every hour, closes the app and finds the results the next morning.',
     deps='P14')

item('P15-S01', 'Performance tests', deps='P06-S01',
     covers='F-PERF-01 FR-PERF-01-1',
     nfr='NFR-PERF-07',
     ac=['[e2e] Given Runner > Performance, then virtual users, duration, load profile (Fixed, Ramp up, Spike, Peak with draggable handles), data per virtual user, pass/fail conditions (Average, p90, p95, p99, Error %, Requests per second with condition and value) and setup/teardown collections are configured; location App or CLI (cloud deferred).',
         '[e2e] Given a run, then a live dashboard shows virtual users, requests per second, response times, error rate and the generating machine\'s CPU and memory, and warns before saturation.',
         '[e2e] Given results, then metrics (percentiles per request), errors (top errors, trends, drill-down), assertion failures (over time, by load), timeline (stages, activity log) are shown; two runs can be compared; runs can be renamed and listed.',
         '[integration] Given packages and local vault secrets, then they work in performance scripts.',
         '[e2e] Given a JMeter plan imported (P07), then it runs as a performance test.'],
     tests=['[unit] Load profile functions of time.', '[unit] Fixed-memory histogram percentile accuracy within documented error.', '[perf] Generator throughput per core measured and recorded (spike S-12).'],
     code=['`modules/performance`: LoadProfile (pure), VirtualUserScheduler over worker threads in the perf process, lightweight pipeline mode, MetricsAggregator (histograms), ResourceSampler.'],
     tasks=['Load profiles and scheduler.', 'Lightweight pipeline mode.', 'Metrics aggregation and storage.', 'Live dashboard.', 'Results views and comparison.', 'Setup/teardown phases.', 'Tests and benchmarks.'],
     risk='S-12.')

item('P15-S02', 'Datasets and data requests', deps='P06-S03',
     covers='F-DATA-01 F-PROT-13',
     ac=['[e2e] Given New > Dataset, then sources local file (CSV, JSON, NDJSON, spreadsheet), MySQL, Postgres, SQL Server (host, port, database, user, password, table, schema, SSH tunnel) and custom JDBC (driver JAR, Java 25 bridge, URL templates) can be added and tested.',
         '[e2e] Given views, then SQL with select, filter, computed columns, joins across sources and parameters is validated, previewed and saved; manage datasets, sources and views (rename, edit YAML in local files view, delete) works.',
         '[integration] Given a dataset in a run, a mock, a performance test or `pm.datasets` in scripts (executeView, executeQuery), then rows are returned; writing to a database source and validating a response against a dataset work.',
         '[e2e] Given New > Data request, then the address bar selects source type and connection, the Query tab has a schema explorer and SQL editor with autocomplete, errors and formatting, and the View tab shows a sortable, searchable, paginated results table; a query can be saved as a dataset view.',
         '[e2e] Given out-of-sync or invalid dataset files, then troubleshooting explains them.'],
     tests=['[contract] Each data source adapter passes the data source contract.', '[integration] DuckDB file queries, database drivers and JDBC bridge against containers.'],
     code=['`modules/datasets`: Dataset, DataSource registry (DuckDB 1.4.5-r.1 LTS for files, pg 8.23.1, mysql2 3.24.6, mssql 12.8.3, Java 25 JDBC bridge process), ViewService, SqlValidator; credentials in the vault.', 'Renderer: dataset editor and data request editor.'],
     tasks=['Dataset model and storage.', 'File sources on DuckDB.', 'Database sources.', 'JDBC bridge process.', 'Views and SQL validation.', 'Runtime access from runs, mocks, performance, scripts.', 'Data request editor.', 'Tests.'],
     risk='S-14.')

item('P15-S03', 'Iteration strategies', deps='P15-S02',
     covers='F-DATA-02 FR-RUN-01-4',
     ac=['[integration] Given more iterations than rows, then Round robin, Repeat last and Stop at end behave as described; performance tests distribute rows across virtual users with the same strategies.',
         '[e2e] Given a data file, then "Create dataset from file" works in one step.'],
     tests=['[unit] Strategy functions.'],
     code=['IterationDataSource adapter for datasets with strategies in `modules/runner`.'],
     tasks=['Strategies.', 'Dataset iteration source.', 'One-step dataset from file.', 'Tests.'])

item('P15-S04', 'Scheduled runs and background daemon', deps='P06-S02',
     covers='F-RUN-05 FR-RUN-05-4',
     ac=['[e2e] Given Runner > Schedule runs, then name, frequency (every N minutes, hourly, daily at time, weekly on days), environment, iterations (max 50), data file, desktop notification on failure, stop notifying after N failures, retry count, request timeout, delay, follow redirects and SSL validation are configured.',
         '[e2e] Given scheduled runs, then view, run now, pause, resume, edit, change order and delete work; results show summary, filters by type and result (Successful, Failure, Error, Abort), time traverse, tests, errors and console log.',
         '[integration] Given the app closed and the daemon installed (launchd, systemd user unit, Task Scheduler), then schedules still run; only one scheduler runs per database (lease); missed runs are recorded and can be run at startup.',
         '[integration] Given a failure, then a local notification and the optional outgoing webhook notification are sent (email deferred).'],
     tests=['[unit] Schedule expression evaluation and missed-run detection.', '[integration] Lease takeover when the holder dies.'],
     code=['`modules/runner/application`: Scheduler with lease, ScheduleRepository, Notification port (desktop, webhook); `apps/cli` daemon mode and service installers.'],
     tasks=['Schedule model and evaluation.', 'Scheduler with lease in app and daemon.', 'OS service installers.', 'Notifications.', 'Scheduled run UI and results.', 'Tests.'])

item('P15-S05', 'Datasets and performance in the CLI', deps='P15-S01 P15-S02 P06-S05',
     covers='F-CLI-09 F-CLI-11',
     ac=['[integration] Given dataset commands (create, list, get, query, jdbc inspect, source list/add/update/remove/test, view list/create/update/delete/run, delete), then they work.',
         '[integration] Given `performance run <collection>` with users, duration, profile, data and `--assert`, then a summary and JSON output are printed and the exit code reflects pass/fail.',
         '[integration] Given `collection run` dataset options, then they work.'],
     tests=['[parity] Performance and dataset results consistent between app and CLI.'],
     code=['`apps/cli` dataset and performance commands.'],
     tasks=['dataset commands.', 'performance command.', 'run dataset options.', 'Tests.'])
