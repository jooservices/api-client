# P14 — API design and documentation

| Item | Value |
|---|---|
| Jira type | Epic |
| Goal | Teams design APIs as specifications with validation and rules, generate and sync collections and specifications both ways, type their collections, and write, view and export documentation. |
| Visible and usable at the end | Specification editor (OpenAPI, AsyncAPI, protobuf, GraphQL, RAML, Smithy) with multi-file, outline and snippets; visual OpenAPI editor; validation and Spectral rules; generation and sync; typed parameters and bodies; component library; live documentation; documentation view and static-site export; `apiclient spec` commands. |
| Real test that closes the phase | The owner writes an OpenAPI 3.1 file with the visual editor, sees a custom kebab-case rule fail, generates a collection by tags, changes the specification and syncs without losing scripts, types a parameter, and exports the documentation as a static site opened in a browser. |
| Depends on | P13 |
| Stories and tasks | 9 |

Read the plan rules in `README.md` first. The Definition of Done of `README.md` Section 4 applies to every item below in addition to its own criteria.

## Contents

- Story P14-S01 — Specification editor
- Story P14-S02 — Visual OpenAPI editor
- Story P14-S03 — Validation and rules
- Story P14-S04 — Generate and sync collections from specifications
- Story P14-S05 — Generate specifications from collections
- Story P14-S06 — Typed collections
- Story P14-S07 — Component library and live documentation
- Story P14-S08 — Documentation: author, view and export
- Story P14-S09 — Specifications in the CLI

---

## Story P14-S01 — Specification editor

**Jira type:** Story (parent: Epic P14)

**BR features:** F-DES-01 Specification editor

**Functional requirements covered:**

- FR-DES-01-1: Formats: OpenAPI 2.0, 3.0, 3.1, 3.2; AsyncAPI 2.0, 3.0; protobuf 2 and 3; GraphQL SDL; RAML 1.0 (not 0.8); Smithy 2.0.
- FR-DES-01-2: YAML and JSON for OpenAPI and AsyncAPI, with conversion between them.
- FR-DES-01-3: Multi-file specifications for OpenAPI 2.0/3.0/3.1, protobuf 2/3, RAML 1.0: add files and folders, change the root file, resolve references.
- FR-DES-01-4: Editor: outline navigation, go to definition of references, snippets for new sections, generate schema from a JSON body, duplicate and move specifications, rename and delete.
- FR-DES-01-5: Import a specification from a file, folder, URL, raw text, or repository (F-IO-01).
- FR-DES-01-7: Migration of older API definitions (Postman "API Builder") into specifications on import.
- FR-DES-01-6: Specification changelog (F-COL-04 style); tags; comments (Deferred (cloud)); share (Deferred (cloud)).

**User stories (from the BR):**

- US-DES-01-1: As an API designer, I want to write an OpenAPI 3.1 specification with navigation, snippets and validation.
- US-DES-01-2: As a designer, I want a specification split into several files with references.
- US-DES-01-3: As a designer, I want to generate a JSON Schema from a sample JSON body.

**Use cases (from the BR):** UC-DES-01

**Acceptance criteria:**

1. AC-P14-S01-01: [e2e] Given New > Specification, then format and version (OpenAPI 2.0/3.0/3.1/3.2, AsyncAPI 2.0/3.0, protobuf 2/3, GraphQL SDL, RAML 1.0, Smithy 2.0) and a template are chosen; YAML or JSON for OpenAPI and AsyncAPI with conversion.
2. AC-P14-S01-02: [e2e] Given multi-file specifications (OpenAPI 2.0/3.0/3.1, protobuf 2/3, RAML 1.0), then files and folders are added, the root file changed and references resolved.
3. AC-P14-S01-03: [e2e] Given the editor, then outline navigation, go to definition, snippets, generate schema from a JSON body, duplicate, move, rename and delete work.
4. AC-P14-S01-04: [e2e] Given import from file, folder, URL, raw text or repository, then the specification is created; legacy API definitions migrate on import.
5. AC-P14-S01-05: [e2e] Given a changelog and tags, then they work as for collections.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P14-S01-01 | e2e | Verifies AC-P14-S01-01. [e2e] Given New > Specification, then format and version (OpenAPI 2.0/3.0/3.1/3.2, AsyncAPI 2.0/3.0, protobuf 2/3, GraphQL SDL, RAML 1.0, Smithy 2.0) and a template are chosen; YAML or JSON for OpenAPI and AsyncAPI with conversion. |
| TC-P14-S01-02 | e2e | Verifies AC-P14-S01-02. [e2e] Given multi-file specifications (OpenAPI 2.0/3.0/3.1, protobuf 2/3, RAML 1.0), then files and folders are added, the root file changed and references resolved. |
| TC-P14-S01-03 | e2e | Verifies AC-P14-S01-03. [e2e] Given the editor, then outline navigation, go to definition, snippets, generate schema from a JSON body, duplicate, move, rename and delete work. |
| TC-P14-S01-04 | e2e | Verifies AC-P14-S01-04. [e2e] Given import from file, folder, URL, raw text or repository, then the specification is created; legacy API definitions migrate on import. |
| TC-P14-S01-05 | e2e | Verifies AC-P14-S01-05. [e2e] Given a changelog and tags, then they work as for collections. |
| TC-P14-S01-06 | contract | Each specification parser passes the parser contract (positions for errors, reference resolution). |

**Code structure:**

- `modules/design/domain`: Specification, SpecFile, ReferenceGraph; `application`: SpecParser registry (@apidevtools/swagger-parser 13.1.0, @asyncapi/parser 3.6.6, protobufjs 8.8.1, graphql 17.1.0, RAML and Smithy per S-11).
- Renderer: specification editor with CodeMirror YAML/JSON/proto/GraphQL modes.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P14-S01-T01 | Specification model and storage. |  |
| P14-S01-T02 | Parser registry and adapters. |  |
| P14-S01-T03 | Multi-file and references. |  |
| P14-S01-T04 | Editor features. |  |
| P14-S01-T05 | Import paths. |  |
| P14-S01-T06 | Tests. |  |

**Dependencies:** P07-S02

**Risks and spikes:** S-11.

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P14-S02 — Visual OpenAPI editor

**Jira type:** Story (parent: Epic P14)

**BR features:** F-DES-02 Visual editor for OpenAPI

**Functional requirements covered:**

- FR-DES-02-1: Edit specification metadata (title, version, description, servers, contact, licence).
- FR-DES-02-2: Endpoints: add, edit, delete operations with parameters, request bodies, responses, security.
- FR-DES-02-3: Components: schemas, parameters, responses, security schemes: add and edit.
- FR-DES-02-4: Tags: manage specification tags.
- FR-DES-02-5: Code view and visual view stay in sync.

**User stories (from the BR):**

- US-DES-02-1: As a product owner, I want to add an endpoint with a form instead of writing YAML.

**Use cases (from the BR):** UC-DES-02

**Acceptance criteria:**

1. AC-P14-S02-01: [e2e] Given the visual editor, then metadata, endpoints (operations with parameters, bodies, responses, security), components and tags are edited with forms and the code view stays in sync.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P14-S02-01 | e2e | Verifies AC-P14-S02-01. [e2e] Given the visual editor, then metadata, endpoints (operations with parameters, bodies, responses, security), components and tags are edited with forms and the code view stays in sync. |
| TC-P14-S02-02 | unit | Form edits produce minimal YAML changes (preserve comments and order where possible). |

**Code structure:**

- OpenAPI document model operations in `modules/design/domain`; renderer form components.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P14-S02-T01 | Document operations. |  |
| P14-S02-T02 | Forms for metadata, endpoints, components, tags. |  |
| P14-S02-T03 | Two-way sync with code view. |  |
| P14-S02-T04 | Tests. |  |

**Dependencies:** P14-S01

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P14-S03 — Validation and rules

**Jira type:** Story (parent: Epic P14)

**BR features:** F-DES-03 Validation and governance rules

**Functional requirements covered:**

- FR-DES-03-1: Syntax validation per format with line, column and message.
- FR-DES-03-2: Built-in rule sets for OpenAPI 2 and OpenAPI 3 with the warning categories Postman documents: broken object level authorization, broken user authentication, excessive data exposure, injection (OpenAPI 2), improper assets
- FR-DES-03-3: Custom rules in Spectral format (given, then, functions, severity, JSONPath), extending other rule sets; custom JavaScript functions.
- FR-DES-03-4: Turn rules on/off; severity; per workspace rule configuration.
- FR-DES-03-5: Violations panel with filter by severity and jump to location; CLI `spec lint` with the same results and exit codes.

**User stories (from the BR):**

- US-DES-03-1: As a designer, I want syntax errors and rule violations listed with their line.
- US-DES-03-2: As an architect, I want custom rules written in Spectral format applied to all specifications.
- US-DES-03-3: As a DevOps engineer, I want the same rules checked by the CLI in CI.

**Use cases (from the BR):** UC-DES-03

**Acceptance criteria:**

1. AC-P14-S03-01: [e2e] Given syntax errors, then they appear with line and column.
2. AC-P14-S03-02: [e2e] Given the built-in OpenAPI 2 and 3 rule sets, then warnings of the documented categories appear.
3. AC-P14-S03-03: [e2e] Given a custom Spectral rule (given, then, function, severity) and a custom JavaScript function, then violations appear; rules can be turned on/off and their severity changed per workspace.
4. AC-P14-S03-04: [e2e] Given the violations panel, then filtering by severity and jumping to location work.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P14-S03-01 | e2e | Verifies AC-P14-S03-01. [e2e] Given syntax errors, then they appear with line and column. |
| TC-P14-S03-02 | e2e | Verifies AC-P14-S03-02. [e2e] Given the built-in OpenAPI 2 and 3 rule sets, then warnings of the documented categories appear. |
| TC-P14-S03-03 | e2e | Verifies AC-P14-S03-03. [e2e] Given a custom Spectral rule (given, then, function, severity) and a custom JavaScript function, then violations appear; rules can be turned on/off and their severity changed per workspace. |
| TC-P14-S03-04 | e2e | Verifies AC-P14-S03-04. [e2e] Given the violations panel, then filtering by severity and jumping to location work. |
| TC-P14-S03-05 | unit | Rule set loading and function sandboxing (custom functions run in the sandbox). |

**Code structure:**

- `modules/design/application`: SpecLinter on @stoplight/spectral-core 1.24.1 with rulesets 1.23.1; RuleConfiguration per workspace.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P14-S03-T01 | Linter integration. |  |
| P14-S03-T02 | Built-in rule sets. |  |
| P14-S03-T03 | Custom rules and functions. |  |
| P14-S03-T04 | Violations panel. |  |
| P14-S03-T05 | Tests. |  |

**Dependencies:** P14-S01

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P14-S04 — Generate and sync collections from specifications

**Jira type:** Story (parent: Epic P14)

**BR features:** F-DES-04 Generate collections from a specification and keep them in sync

**Functional requirements covered:**

- FR-DES-04-1: Generation options (as in Postman): Naming requests (Fallback by default: summary, operationId, description or URL), Folder organization (Paths by default, or Tags), Nested folder organization using tags, Set indent char
- FR-DES-04-2: Sync specification to collection: preview changes, apply; user-added scripts, tests and descriptions are preserved; settings: Sync example values between Spec and Collection, Remove orphan requests.
- FR-DES-04-3: RAML sync; AsyncAPI to Kafka collection with mapping of security schemes (plain/scram to SASL, oauth2/openIdConnect to OAuth 2.0, X509 to TLS; unmapped schemes reported).
- FR-DES-04-4: Generate a mock from the specification (F-MOCK-03) and documentation (F-DOC-01).

**User stories (from the BR):**

- US-DES-04-1: As a designer, I want a collection generated from my OpenAPI with requests grouped by tag or path.
- US-DES-04-2: As a designer, I want the collection updated when the specification changes, without losing my scripts.

**Use cases (from the BR):** UC-DES-04

**Acceptance criteria:**

1. AC-P14-S04-01: [e2e] Given Generate collection with the options of BR FR-DES-04-1, then a collection is created accordingly.
2. AC-P14-S04-02: [e2e] Given a changed specification, then Sync shows a preview and applies changes while preserving user scripts, tests and descriptions; settings Sync example values and Remove orphan requests apply.
3. AC-P14-S04-03: Given RAML and AsyncAPI, then RAML sync and AsyncAPI-to-Kafka generation (P12-S01) work.
4. AC-P14-S04-04: [e2e] Given a specification, then a mock (P13) and documentation (P14-S08) can be generated from it.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P14-S04-01 | e2e | Verifies AC-P14-S04-01. [e2e] Given Generate collection with the options of BR FR-DES-04-1, then a collection is created accordingly. |
| TC-P14-S04-02 | e2e | Verifies AC-P14-S04-02. [e2e] Given a changed specification, then Sync shows a preview and applies changes while preserving user scripts, tests and descriptions; settings Sync example values and Remove orphan requests apply. |
| TC-P14-S04-03 | integration | Verifies AC-P14-S04-03. Given RAML and AsyncAPI, then RAML sync and AsyncAPI-to-Kafka generation (P12-S01) work. |
| TC-P14-S04-04 | e2e | Verifies AC-P14-S04-04. [e2e] Given a specification, then a mock (P13) and documentation (P14-S08) can be generated from it. |
| TC-P14-S04-05 | unit | Diff-and-apply is pure and idempotent. |

**Code structure:**

- `modules/design/application`: GenerateCollection (openapi-to-postmanv2 6.4.5), SyncSpecToCollection with a diff/apply preview.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P14-S04-T01 | Generation with options. |  |
| P14-S04-T02 | Sync with preview and preservation. |  |
| P14-S04-T03 | RAML sync. |  |
| P14-S04-T04 | Tests. |  |

**Dependencies:** P14-S01, P07-S02

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P14-S05 — Generate specifications from collections

**Jira type:** Story (parent: Epic P14)

**BR features:** F-DES-05 Generate a specification from a collection

**Functional requirements covered:**

- FR-DES-05-1: Generate OpenAPI 3 from a collection (paths from requests, schemas inferred from examples and types).
- FR-DES-05-2: Keep in sync collection-to-specification: sync example values option, remove orphan endpoints option.

**User stories (from the BR):**

- US-DES-05-1: As a code-first developer, I want an OpenAPI file generated from my working collection.

**Use cases (from the BR):** UC-DES-05

**Acceptance criteria:**

1. AC-P14-S05-01: [e2e] Given a collection, then Generate specification produces OpenAPI 3 with paths from requests and schemas inferred from examples and types; sync with "sync example values" and "remove orphan endpoints" options works.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P14-S05-01 | e2e | Verifies AC-P14-S05-01. [e2e] Given a collection, then Generate specification produces OpenAPI 3 with paths from requests and schemas inferred from examples and types; sync with "sync example values" and "remove orphan endpoints" options works. |
| TC-P14-S05-02 | unit | Schema inference from examples. |

**Code structure:**

- `modules/design/application`: GenerateSpecFromCollection, SyncCollectionToSpec.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P14-S05-T01 | Generation. |  |
| P14-S05-T02 | Sync. |  |
| P14-S05-T03 | Tests. |  |

**Dependencies:** P14-S04

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P14-S06 — Typed collections

**Jira type:** Story (parent: Epic P14)

**BR features:** F-DES-06 Typed collections, F-REQ-03 Query and path parameters, F-REQ-05 Request body

**Functional requirements covered:**

- FR-DES-06-1: Parameters and headers: type (string, integer, number, boolean), required, deprecated, default value, possible enum values, format (date, time, date-time, email, uuid, uri, and others), pattern (regex), min/max length, m
- FR-DES-06-2: Body data: the same properties per JSON property, edit and validate body data, add data types, formats, descriptions, required, deprecated, default, enum, pattern, length and value limits.
- FR-DES-06-3: View types for parameters, headers and body; documentation of the collection shows the types.
- FR-DES-06-4: Requests are validated against their types before sending (warnings, not blocking).
- FR-REQ-03-6: Typed parameters (type, required, enum, format, pattern, min/max) when the collection is typed (F-DES-06).
- FR-REQ-05-9: Typed body properties (type, format, required, deprecated, default, enum, pattern, min/max length or value, description) when the collection is typed (F-DES-06).

**User stories (from the BR):**

- US-DES-06-1: As a designer, I want to declare that `page` is an integer between 1 and 100 and see it in documentation.
- US-REQ-03-1: As a tester, I want to switch a query parameter off without deleting it.
- US-REQ-03-2: As a user with many parameters, I want to edit them as plain text.
- US-REQ-05-1: As a developer, I want to send JSON with syntax highlighting and validation.
- US-REQ-05-2: As a developer, I want to upload a file as multipart form data.
- US-REQ-05-3: As a developer, I want to send a raw binary file.
- US-REQ-05-4: As a developer, I want to send a GraphQL query and variables over HTTP.

**Use cases (from the BR):** UC-DES-06, UC-REQ-03, UC-REQ-05

**Acceptance criteria:**

1. AC-P14-S06-01: [e2e] Given a parameter or header, then type, required, deprecated, default, enum, format, pattern, min/max length and min/max value can be set.
2. AC-P14-S06-02: [e2e] Given a JSON body, then the same properties can be set per property and the body validated.
3. AC-P14-S06-03: [e2e] Given typed elements, then the types are shown and included in the documentation.
4. AC-P14-S06-04: [e2e] Given a request violating its types, then a warning (not blocking) is shown before sending.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P14-S06-01 | e2e | Verifies AC-P14-S06-01. [e2e] Given a parameter or header, then type, required, deprecated, default, enum, format, pattern, min/max length and min/max value can be set. |
| TC-P14-S06-02 | e2e | Verifies AC-P14-S06-02. [e2e] Given a JSON body, then the same properties can be set per property and the body validated. |
| TC-P14-S06-03 | e2e | Verifies AC-P14-S06-03. [e2e] Given typed elements, then the types are shown and included in the documentation. |
| TC-P14-S06-04 | e2e | Verifies AC-P14-S06-04. [e2e] Given a request violating its types, then a warning (not blocking) is shown before sending. |
| TC-P14-S06-05 | unit | Type validation rules. |

**Code structure:**

- `modules/requests/domain`: TypeAnnotations; validator; renderer type editors.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P14-S06-T01 | Type model and validator. |  |
| P14-S06-T02 | Editors for parameters, headers and body. |  |
| P14-S06-T03 | Warnings before send. |  |
| P14-S06-T04 | Tests. |  |

**Dependencies:** P02-S06

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P14-S07 — Component library and live documentation

**Jira type:** Story (parent: Epic P14)

**BR features:** F-DES-07 Component library, F-DES-08 Live documentation of a specification

**Functional requirements covered:**

- FR-DES-07-1: Create and edit a component file; version and publish a component file; reference a component from a specification; sync components into specifications when a new version is published.
- FR-DES-08-1: A rendered documentation preview of the specification updates as the user edits it.

**User stories (from the BR):**

- US-DES-07-1: As an architect, I want one shared Error schema referenced by every specification.
- US-DES-08-1: As a designer, I want a live preview of the documentation as I edit.

**Use cases (from the BR):** UC-DES-07, UC-DES-08

**Acceptance criteria:**

1. AC-P14-S07-01: [e2e] Given a component file, then create, edit, version, publish, reference from specifications and sync on new versions work.
2. AC-P14-S07-02: [e2e] Given a specification, then a live documentation preview updates while editing.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P14-S07-01 | e2e | Verifies AC-P14-S07-01. [e2e] Given a component file, then create, edit, version, publish, reference from specifications and sync on new versions work. |
| TC-P14-S07-02 | e2e | Verifies AC-P14-S07-02. [e2e] Given a specification, then a live documentation preview updates while editing. |
| TC-P14-S07-03 | unit | Component version resolution. |

**Code structure:**

- `modules/design/domain`: ComponentFile with versions; documentation renderer reused from P14-S08.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P14-S07-T01 | Component files and versions. |  |
| P14-S07-T02 | References and sync. |  |
| P14-S07-T03 | Live documentation preview. |  |
| P14-S07-T04 | Tests. |  |

**Dependencies:** P14-S01

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P14-S08 — Documentation: author, view and export

**Jira type:** Story (parent: Epic P14)

**BR features:** F-DOC-01 Author documentation, F-DOC-02 View documentation, F-DOC-03 Export documentation as a static site

**Functional requirements covered:**

- FR-DOC-01-1: Descriptions in Markdown (or a rich text editor, per the default editor setting) on collections, folders, requests, parameters, headers, body fields, examples, variables.
- FR-DOC-01-2: Include authorization details; include examples (choose which); add links (to other requests and external), images (embedded or by URL), and embedded videos (by URL).
- FR-DOC-01-3: Associate an environment with documentation so that variables are shown resolved (initial values only, never secrets).
- FR-DOC-02-1: Documentation view of a collection: table of contents, each request with method, URL, description, parameters, headers, body, auth, examples, and code snippets in a chosen language.
- FR-DOC-02-2: Link to a request's section; open the request from the documentation.
- FR-DOC-03-1: Export documentation of a collection or specification as a static HTML site (single file or folder), with a style choice (light/dark), the chosen environment, and code snippet languages.
- FR-DOC-03-2: Export as Markdown.
- FR-DOC-03-3: CLI command to export documentation (F-CLI-06).

**Non-functional requirements:** NFR-SEC-02 Scripts, visualizers, HTML previews and documentation previews run sandboxed with no access to the database, file system or processes (GR-29

**User stories (from the BR):**

- US-DOC-01-1: As a technical writer, I want to write Markdown descriptions for the collection, folders and requests, with images and links.
- US-DOC-01-2: As a writer, I want auth details and examples included in the documentation automatically.
- US-DOC-02-1: As an API consumer, I want to browse all endpoints with examples and code snippets in my language.
- US-DOC-03-1: As a writer, I want a static HTML site of my collection's documentation to host on our intranet.

**Use cases (from the BR):** UC-DOC-01, UC-DOC-02, UC-DOC-03

**Acceptance criteria:**

1. AC-P14-S08-01: [e2e] Given Markdown (or rich text per setting) descriptions on collections, folders, requests, parameters, headers, body fields, examples and variables, then they are edited and previewed; auth details, selected examples, links, images and embedded videos appear.
2. AC-P14-S08-02: [e2e] Given an environment associated with documentation, then initial values are shown resolved and secrets never.
3. AC-P14-S08-03: [e2e] Given View documentation, then a table of contents and per-request sections with code snippets in a chosen language are shown; links to sections and "open request" work.
4. AC-P14-S08-04: Given Export documentation as HTML (single file or folder, light/dark, environment, languages) or Markdown, then self-contained output without scripts from untrusted content is produced.
5. AC-P14-S08-05: Given Markdown with script content, then rendering sanitises it.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P14-S08-01 | e2e | Verifies AC-P14-S08-01. [e2e] Given Markdown (or rich text per setting) descriptions on collections, folders, requests, parameters, headers, body fields, examples and variables, then they are edited and previewed; auth details, selected examples, links, images and embedded videos appear. |
| TC-P14-S08-02 | e2e | Verifies AC-P14-S08-02. [e2e] Given an environment associated with documentation, then initial values are shown resolved and secrets never. |
| TC-P14-S08-03 | e2e | Verifies AC-P14-S08-03. [e2e] Given View documentation, then a table of contents and per-request sections with code snippets in a chosen language are shown; links to sections and "open request" work. |
| TC-P14-S08-04 | integration | Verifies AC-P14-S08-04. Given Export documentation as HTML (single file or folder, light/dark, environment, languages) or Markdown, then self-contained output without scripts from untrusted content is produced. |
| TC-P14-S08-05 | security | Verifies AC-P14-S08-05. Given Markdown with script content, then rendering sanitises it. |
| TC-P14-S08-06 | unit | Markdown sanitisation. |
| TC-P14-S08-07 | unit | Static site snapshot. |

**Code structure:**

- `modules/docs`: DocumentationModel builder, MarkdownRenderer (sanitised), StaticSiteExporter.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P14-S08-T01 | Documentation model. |  |
| P14-S08-T02 | Editors and preview. |  |
| P14-S08-T03 | Documentation view. |  |
| P14-S08-T04 | Exporters. |  |
| P14-S08-T05 | Tests. |  |

**Dependencies:** P02-S07

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P14-S09 — Specifications in the CLI

**Jira type:** Story (parent: Epic P14)

**BR features:** F-CLI-07 Specifications in the CLI

**Functional requirements covered:**

- FR-CLI-07-1: `spec lint <file|id>` with rule sets and custom Spectral rules, output and exit codes for CI.
- FR-CLI-07-2: `spec list|get|create|delete`; `spec file add|update|rm|get`.
- FR-CLI-07-3: `spec generate collection`, `spec sync collection`.

**User stories (from the BR):**

- US-CLI-07-1: As an architect, I want every specification change linted in CI with our rules.

**Use cases (from the BR):** UC-CLI-07

**Acceptance criteria:**

1. AC-P14-S09-01: Given `spec lint <file|id> [--rules]`, then violations print and errors give a non-zero exit.
2. AC-P14-S09-02: Given `spec list|get|create|delete` and `spec file add|update|rm|get`, then they work.
3. AC-P14-S09-03: Given `spec generate collection` and `spec sync collection`, then they work.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P14-S09-01 | integration | Verifies AC-P14-S09-01. Given `spec lint <file\|id> [--rules]`, then violations print and errors give a non-zero exit. |
| TC-P14-S09-02 | integration | Verifies AC-P14-S09-02. Given `spec list\|get\|create\|delete` and `spec file add\|update\|rm\|get`, then they work. |
| TC-P14-S09-03 | integration | Verifies AC-P14-S09-03. Given `spec generate collection` and `spec sync collection`, then they work. |
| TC-P14-S09-04 | parity | Lint results identical between app and CLI. |

**Code structure:**

- `apps/cli` spec commands over `modules/design`.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P14-S09-T01 | spec commands. |  |
| P14-S09-T02 | Tests. |  |

**Dependencies:** P14-S03, P06-S05

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.

