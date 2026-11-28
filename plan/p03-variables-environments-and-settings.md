# P03 — Variables, environments and settings

| Item | Value |
|---|---|
| Jira type | Epic |
| Goal | Requests become reusable across stages: variables at every scope, environments, globals, dynamic data; the user tunes behaviour through request settings, application settings, themes and shortcuts, and finds anything through search and the command palette. |
| Visible and usable at the end | Environment selector with colours and quick look; environment, globals and collection variable editors; highlighted variables with hover cards and autocomplete; 100+ dynamic variables; request Settings tab; Settings window; themes; shortcut editor; global search, command palette, find and replace. |
| Real test that closes the phase | The owner creates Local and Production environments (Production red), switches between them for the same request, uses `{{$randomEmail}}`, changes the request timeout and HTTP version, switches to dark theme, remaps the Send shortcut, finds a request by search and replaces a host name across the workspace with undo. |
| Depends on | P02 |
| Stories and tasks | 12 |

Read the plan rules in `README.md` first. The Definition of Done of `README.md` Section 4 applies to every item below in addition to its own criteria.

## Contents

- Story P03-S01 — Variable scopes and resolution engine
- Story P03-S02 — Environments, globals and collection variables
- Story P03-S03 — Variable editing experience
- Story P03-S04 — Dynamic variables
- Story P03-S05 — Request settings
- Story P03-S06 — Application settings
- Story P03-S07 — Themes and appearance
- Story P03-S08 — Keyboard shortcuts
- Story P03-S09 — Search, command palette, find and replace
- Story P03-S10 — Warning line for undefined variables
- Story P03-S11 — Settings search and shortcut hints
- Story P03-S12 — Production protection

---

## Story P03-S01 — Variable scopes and resolution engine

**Jira type:** Story (parent: Epic P03)

**BR features:** F-VAR-01 Variable scopes and resolution

**Functional requirements covered:**

- FR-VAR-01-1: Scopes: Global (whole workspace), Collection (one collection), Environment (active environment), Data (current iteration of a run), Local (current request or run, set by scripts).
- FR-VAR-01-2: Precedence: Local > Data > Environment > Collection > Global.
- FR-VAR-01-3: Each variable has a name, an initial value (saved and exported), a current value (local to the user, used for sending, not exported by default), an enabled flag, an optional description, and a type (default or secret).
- FR-VAR-01-4: Syntax `{{name}}` in every text field: URL, params, headers, body, auth fields, settings, scripts' `replaceIn`, file paths, messages of other protocols.
- FR-VAR-01-5: Nested references (a variable whose value contains `{{other}}`) are resolved recursively with a depth limit and cycle detection.
- FR-VAR-01-6: "Set values for variables without a scope": typing `{{newName}}` offers to create it in a chosen scope.
- FR-VAR-01-7: "Set response body values as variables": select text in a response and choose "Set as variable".
- FR-VAR-01-8: Variables are typed as strings when sent; scripts may store any JSON-serialisable value.

**Non-functional requirements:** NFR-PERF-03 The overhead added by API Client to a request (building, scripts excluded) is under 10 ms.

**User stories (from the BR):**

- US-VAR-01-1: As a developer, I want `{{baseUrl}}` to resolve to a different host per environment.
- US-VAR-01-2: As a tester, I want a value from a response stored in a variable and used by the next request.
- US-VAR-01-3: As a user, I want to know which scope a variable comes from when the same name exists in several scopes.

**Use cases (from the BR):** UC-VAR-01

**Acceptance criteria:**

1. AC-P03-S01-01: Given the same name in local, data, environment, collection and global scopes, when resolved, then precedence is Local > Data > Environment > Collection > Global.
2. AC-P03-S01-02: Given `{{name}}` in URL, params, headers, body (every mode, including file paths), auth fields and settings, when sent, then each is substituted from the active scopes.
3. AC-P03-S01-03: Given a variable whose value contains `{{other}}`, then it resolves recursively with a depth limit and reports a cycle instead of looping.
4. AC-P03-S01-04: [e2e] Given an unresolved variable, then it is sent literally and flagged as undefined in the UI and the Console.
5. AC-P03-S01-05: [e2e] Given `{{newName}}` typed for a name that does not exist, then the UI offers to create it in a chosen scope.
6. AC-P03-S01-06: [e2e] Given text selected in a response, when "Set as variable" is chosen, then a variable is created in the chosen scope.
7. AC-P03-S01-07: Given variables with initial value, current value, enabled flag, description and type, then sending uses the current value and exports use the initial value.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P03-S01-01 | unit | Verifies AC-P03-S01-01. Given the same name in local, data, environment, collection and global scopes, when resolved, then precedence is Local > Data > Environment > Collection > Global. |
| TC-P03-S01-02 | integration | Verifies AC-P03-S01-02. Given `{{name}}` in URL, params, headers, body (every mode, including file paths), auth fields and settings, when sent, then each is substituted from the active scopes. |
| TC-P03-S01-03 | unit | Verifies AC-P03-S01-03. Given a variable whose value contains `{{other}}`, then it resolves recursively with a depth limit and reports a cycle instead of looping. |
| TC-P03-S01-04 | e2e | Verifies AC-P03-S01-04. [e2e] Given an unresolved variable, then it is sent literally and flagged as undefined in the UI and the Console. |
| TC-P03-S01-05 | e2e | Verifies AC-P03-S01-05. [e2e] Given `{{newName}}` typed for a name that does not exist, then the UI offers to create it in a chosen scope. |
| TC-P03-S01-06 | e2e | Verifies AC-P03-S01-06. [e2e] Given text selected in a response, when "Set as variable" is chosen, then a variable is created in the chosen scope. |
| TC-P03-S01-07 | unit | Verifies AC-P03-S01-07. Given variables with initial value, current value, enabled flag, description and type, then sending uses the current value and exports use the initial value. |
| TC-P03-S01-08 | compat | Corpus collections that rely on scope precedence produce the same resolved requests as Postman. |
| TC-P03-S01-09 | perf | Resolving 1,000 variables in a request stays within the 10 ms overhead budget. |

**Code structure:**

- `modules/variables/domain`: Variable (name, initialValue, currentValue, enabled, description, type), Scope, ScopeChain, Resolver (pure; recursion limit, cycle detection).
- `modules/variables/application`: ResolveRequest used by the pipeline stage "resolve values"; CreateVariable.
- Pipeline integration in `modules/execution` (stages 2 and 4).

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P03-S01-T01 | Domain model and resolver with tests. |  |
| P03-S01-T02 | Pipeline stages 2 and 4 integration. |  |
| P03-S01-T03 | Create-variable-from-reference and set-from-response actions. |  |
| P03-S01-T04 | Compatibility corpus cases. |  |
| P03-S01-T05 | Tests. |  |

**Dependencies:** P01-S06

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P03-S02 — Environments, globals and collection variables

**Jira type:** Story (parent: Epic P03)

**BR features:** F-APP-02 Main window layout, F-VAR-02 Environments, F-VAR-03 Globals, F-VAR-04 Collection variables

**Functional requirements covered:**

- FR-VAR-02-1: Create, rename, duplicate, delete, export, import environments.
- FR-VAR-02-2: Environment editor: table of variable, type (default/secret), initial value, current value, enabled, description; bulk edit; filter; "Persist all" (copy current values to initial) and "Reset all" (copy initial to current
- FR-VAR-02-3: Environment colour: assign one of a palette of colours; the active environment's colour is shown in the selector and workbench border.
- FR-VAR-02-4: Pin an environment to a collection; set a default pinned environment.
- FR-VAR-02-5: Quick look (eye icon) shows active environment and globals with inline edit.
- FR-VAR-02-6: Search in the environment selector.
- FR-VAR-03-1: One globals set per workspace, edited like an environment, opened from the footer "Globals".
- FR-VAR-03-2: Export and import globals.
- FR-VAR-04-1: Variables tab on the collection with the same table as environments.
- FR-VAR-04-2: Exported with the collection (initial values).
- FR-APP-02-5: Environment selector and variables quick-look in the top right of the workbench (F-VAR-05).

**Non-functional requirements:** NFR-PERF-02 Opening a request tab, switching tabs and switching environments respond in under 100 ms.

**User stories (from the BR):**

- US-APP-02-1: As a developer, I want my collections, environments and history in a sidebar, so that I can open any element in one click.
- US-APP-02-2: As a user on a small screen, I want to hide the sidebars, so that the request and response get the space.
- US-APP-02-3: As a user, I want context tools (code snippet, variables, info) next to the request, so that I do not leave the request to use them.
- US-VAR-02-1: As a developer, I want to create Local, Staging and Production environments and switch with one click.
- US-VAR-02-2: As a developer, I want production coloured red so that I notice I am using it.
- US-VAR-02-3: As a developer, I want a collection to always use a specific environment.
- US-VAR-03-1: As a user, I want a value available to every collection of a workspace regardless of the environment.
- US-VAR-04-1: As an API owner, I want the API's base path and version stored with the collection so that anyone importing it gets them.

**Use cases (from the BR):** UC-APP-02, UC-VAR-02, UC-VAR-03, UC-VAR-04

**Acceptance criteria:**

1. AC-P03-S02-01: [e2e] Given the Environments sidebar, then create, rename, duplicate, delete, export and import environments work (export/import files completed in P07).
2. AC-P03-S02-02: [e2e] Given the environment editor, then the table has variable, type, initial value, current value, enabled and description, with bulk edit, filter, "Persist all" and "Reset all".
3. AC-P03-S02-03: [e2e] Given an environment colour, then the selector and workbench border show it when active.
4. AC-P03-S02-04: [e2e] Given a collection, when an environment is pinned (and optionally set as default pinned), then its requests use it regardless of the selector, which shows the pin.
5. AC-P03-S02-05: [e2e] Given the quick look (eye icon), then the active environment and globals are shown with inline edit; the selector has search.
6. AC-P03-S02-06: [e2e] Given Globals in the footer, then one globals set per workspace is edited like an environment.
7. AC-P03-S02-07: [e2e] Given a collection Variables tab, then collection variables are edited with the same table.
8. AC-P03-S02-08: Given 100 environments, then switching environment takes under 100 ms.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P03-S02-01 | e2e | Verifies AC-P03-S02-01. [e2e] Given the Environments sidebar, then create, rename, duplicate, delete, export and import environments work (export/import files completed in P07). |
| TC-P03-S02-02 | e2e | Verifies AC-P03-S02-02. [e2e] Given the environment editor, then the table has variable, type, initial value, current value, enabled and description, with bulk edit, filter, "Persist all" and "Reset all". |
| TC-P03-S02-03 | e2e | Verifies AC-P03-S02-03. [e2e] Given an environment colour, then the selector and workbench border show it when active. |
| TC-P03-S02-04 | e2e | Verifies AC-P03-S02-04. [e2e] Given a collection, when an environment is pinned (and optionally set as default pinned), then its requests use it regardless of the selector, which shows the pin. |
| TC-P03-S02-05 | e2e | Verifies AC-P03-S02-05. [e2e] Given the quick look (eye icon), then the active environment and globals are shown with inline edit; the selector has search. |
| TC-P03-S02-06 | e2e | Verifies AC-P03-S02-06. [e2e] Given Globals in the footer, then one globals set per workspace is edited like an environment. |
| TC-P03-S02-07 | e2e | Verifies AC-P03-S02-07. [e2e] Given a collection Variables tab, then collection variables are edited with the same table. |
| TC-P03-S02-08 | perf | Verifies AC-P03-S02-08. Given 100 environments, then switching environment takes under 100 ms. |
| TC-P03-S02-09 | unit | Persist all / reset all semantics. |
| TC-P03-S02-10 | unit | Pinned environment overrides selector for that collection only. |

**Code structure:**

- `modules/variables/domain`: Environment (colour), Globals; `application`: CRUD use cases, PinEnvironment, PersistAll, ResetAll.
- Renderer: environment selector, quick look, shared variables table component used by environments, globals and collection variables (DRY).

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P03-S02-T01 | Domain and storage for environments, globals, collection variables. |  |
| P03-S02-T02 | Selector with colours, search and quick look. |  |
| P03-S02-T03 | Shared variables table with bulk edit, filter, persist/reset. |  |
| P03-S02-T04 | Pinning to collections. |  |
| P03-S02-T05 | Tests. |  |

**Dependencies:** P03-S01, P02-S06

**Out of scope:** Secret type and vault moves (P08); sharing and forking (P99).

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P03-S03 — Variable editing experience

**Jira type:** Story (parent: Epic P03)

**BR features:** F-REQ-02 URL and method, F-VAR-05 Variable editing experience

**Functional requirements covered:**

- FR-VAR-05-1: Right sidebar "Variables in request": list of names, resolved value, scope, edit current value inline.
- FR-VAR-05-2: Variables pane "All variables": every variable available, grouped by scope.
- FR-VAR-05-3: Inline highlighting: resolved, empty (defined with empty current value), undefined; hover card with value, scope, edit.
- FR-VAR-05-4: Autocomplete after `{{` listing variables with scope and value preview; dynamic variables included (`{{$...`).
- FR-VAR-05-5: "Fix empty variables" guidance: a warning before send lists empty variables with a link to set them.
- FR-REQ-02-7: Variable hover card: value, scope, edit in place, link to the variable's scope.
- FR-REQ-02-8: Right-click on selected text: "Set as variable" (choose scope, name) and "Set as vault secret".

**User stories (from the BR):**

- US-REQ-02-1: As a developer, I want to type a URL with variables like `{{baseUrl}}/users/:id` and see variables highlighted.
- US-REQ-02-2: As a developer, I want to paste a cURL command into the URL box and get a complete request.
- US-REQ-02-3: As a developer of a non-standard API, I want to type a custom HTTP method.
- US-VAR-05-1: As a user, I want to see every variable a request uses, with its value and scope, in one pane.
- US-VAR-05-2: As a user, I want empty and undefined variables highlighted before I send.

**Use cases (from the BR):** UC-REQ-02, UC-VAR-05

**Acceptance criteria:**

1. AC-P03-S03-01: [e2e] Given variables in any field, then resolved, empty and undefined variables are highlighted differently (colour plus icon); hovering shows value, scope and an inline editor for the current value.
2. AC-P03-S03-02: [e2e] Given `{{` typed, then autocomplete lists variables with scope and value preview, including dynamic variables after `{{$`.
3. AC-P03-S03-03: [e2e] Given the right sidebar "Variables in request", then all names used by the request are listed with resolved value and scope and editable current value; "All variables" lists every variable by scope.
4. AC-P03-S03-04: [e2e] Given empty variables, when Send is clicked, then a warning lists them with links to set them, and the user can send anyway.
5. AC-P03-S03-05: [e2e] Given selected text in a request, then right-click "Set as variable" creates a variable in the chosen scope ("Set as vault secret" is added in P08).

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P03-S03-01 | e2e | Verifies AC-P03-S03-01. [e2e] Given variables in any field, then resolved, empty and undefined variables are highlighted differently (colour plus icon); hovering shows value, scope and an inline editor for the current value. |
| TC-P03-S03-02 | e2e | Verifies AC-P03-S03-02. [e2e] Given `{{` typed, then autocomplete lists variables with scope and value preview, including dynamic variables after `{{$`. |
| TC-P03-S03-03 | e2e | Verifies AC-P03-S03-03. [e2e] Given the right sidebar "Variables in request", then all names used by the request are listed with resolved value and scope and editable current value; "All variables" lists every variable by scope. |
| TC-P03-S03-04 | e2e | Verifies AC-P03-S03-04. [e2e] Given empty variables, when Send is clicked, then a warning lists them with links to set them, and the user can send anyway. |
| TC-P03-S03-05 | e2e | Verifies AC-P03-S03-05. [e2e] Given selected text in a request, then right-click "Set as variable" creates a variable in the chosen scope ("Set as vault secret" is added in P08). |
| TC-P03-S03-06 | unit | [a11y] Variable states are distinguishable without colour. |
| TC-P03-S03-07 | unit | Autocomplete ranking. |

**Code structure:**

- CodeMirror extension for variable decoration, hover cards and autocomplete (shared by every editor and single-line input).
- `modules/variables/application`: VariablesInRequestQuery.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P03-S03-T01 | Editor extension | decorations, hover card, autocomplete. |
| P03-S03-T02 | Variables in request and All variables panels. |  |
| P03-S03-T03 | Empty-variable warning before send. |  |
| P03-S03-T04 | Set as variable action. |  |
| P03-S03-T05 | Tests. |  |

**Dependencies:** P03-S02

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P03-S04 — Dynamic variables

**Jira type:** Story (parent: Epic P03)

**BR features:** F-VAR-06 Dynamic variables

**Functional requirements covered:**

- FR-VAR-06-1: Every dynamic variable listed below is available in requests and through `pm.variables.replaceIn()` in scripts; each call generates a new value.
- FR-VAR-06-2: Common: `$guid`, `$timestamp`, `$isoTimestamp`, `$randomUUID`.
- FR-VAR-06-3: Text, numbers and colors: `$randomAlphaNumeric`, `$randomBoolean`, `$randomInt` (0–1000), `$randomColor`, `$randomHexColor`, `$randomAbbreviation`.
- FR-VAR-06-4: Internet and IP: `$randomIP`, `$randomIPV6`, `$randomMACAddress`, `$randomPassword`, `$randomLocale`, `$randomUserAgent`, `$randomProtocol`, `$randomSemver`.
- FR-VAR-06-5: Names: `$randomFirstName`, `$randomLastName`, `$randomFullName`, `$randomNamePrefix`, `$randomNameSuffix`.
- FR-VAR-06-6: Profession: `$randomJobArea`, `$randomJobDescriptor`, `$randomJobTitle`, `$randomJobType`.
- FR-VAR-06-7: Phone, address and location: `$randomPhoneNumber`, `$randomPhoneNumberExt`, `$randomCity`, `$randomStreetName`, `$randomStreetAddress`, `$randomCountry`, `$randomCountryCode`, `$randomLatitude`, `$randomLongitude`.
- FR-VAR-06-8: Images: `$randomAvatarImage`, `$randomImageUrl`, `$randomAbstractImage`, `$randomAnimalsImage`, `$randomBusinessImage`, `$randomCatsImage`, `$randomCityImage`, `$randomFoodImage`, `$randomNightlifeImage`, `$randomFashion
- FR-VAR-06-9: Finance: `$randomBankAccount`, `$randomBankAccountName`, `$randomCreditCardMask`, `$randomBankAccountBic`, `$randomBankAccountIban`, `$randomTransactionType`, `$randomCurrencyCode`, `$randomCurrencyName`, `$randomCurrenc
- FR-VAR-06-10: Business: `$randomCompanyName`, `$randomCompanySuffix`, `$randomBs`, `$randomBsAdjective`, `$randomBsBuzz`, `$randomBsNoun`.
- FR-VAR-06-11: Catchphrases: `$randomCatchPhrase`, `$randomCatchPhraseAdjective`, `$randomCatchPhraseDescriptor`, `$randomCatchPhraseNoun`.
- FR-VAR-06-12: Databases: `$randomDatabaseColumn`, `$randomDatabaseType`, `$randomDatabaseCollation`, `$randomDatabaseEngine`.
- FR-VAR-06-13: Dates: `$randomDateFuture`, `$randomDatePast`, `$randomDateRecent`, `$randomWeekday`, `$randomMonth`.
- FR-VAR-06-14: Domains, emails and usernames: `$randomDomainName`, `$randomDomainSuffix`, `$randomDomainWord`, `$randomEmail`, `$randomExampleEmail`, `$randomUserName`, `$randomUrl`.
- FR-VAR-06-15: Files and directories: `$randomFileName`, `$randomFileType`, `$randomFileExt`, `$randomCommonFileName`, `$randomCommonFileType`, `$randomCommonFileExt`, `$randomFilePath`, `$randomDirectoryPath`, `$randomMimeType`.
- FR-VAR-06-16: Stores: `$randomPrice` (0.00–1000.00), `$randomProduct`, `$randomProductAdjective`, `$randomProductMaterial`, `$randomProductName`, `$randomDepartment`.
- FR-VAR-06-17: Grammar: `$randomNoun`, `$randomVerb`, `$randomIngverb`, `$randomAdjective`, `$randomWord`, `$randomWords`, `$randomPhrase`.
- FR-VAR-06-18: Lorem ipsum: `$randomLoremWord`, `$randomLoremWords`, `$randomLoremSentence`, `$randomLoremSentences`, `$randomLoremParagraph`, `$randomLoremParagraphs`, `$randomLoremText`, `$randomLoremSlug`, `$randomLoremLines`.
- FR-VAR-06-19: Image URLs generated by image variables must point to a service that is reachable or be replaced by data URIs; the choice is a design decision (Section 32).

**User stories (from the BR):**

- US-VAR-06-1: As a tester, I want `{{$randomEmail}}` to produce a new valid email at each send.

**Use cases (from the BR):** UC-VAR-06

**Acceptance criteria:**

1. AC-P03-S04-01: Given each of the dynamic variables listed in BR FR-VAR-06-2 to FR-VAR-06-18, when resolved, then it returns a value of the documented kind, and a new value on every resolution.
2. AC-P03-S04-02: Given the corpus, then dynamic variable output formats match Postman (generated through postman-collection, which pins @faker-js/faker 5.5.3).
3. AC-P03-S04-03: [e2e] Given `{{$randomEmail}}` in a body, when sent twice, then two different valid emails reach the echo server.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P03-S04-01 | unit | Verifies AC-P03-S04-01. Given each of the dynamic variables listed in BR FR-VAR-06-2 to FR-VAR-06-18, when resolved, then it returns a value of the documented kind, and a new value on every resolution. |
| TC-P03-S04-02 | compat | Verifies AC-P03-S04-02. Given the corpus, then dynamic variable output formats match Postman (generated through postman-collection, which pins @faker-js/faker 5.5.3). |
| TC-P03-S04-03 | e2e | Verifies AC-P03-S04-03. [e2e] Given `{{$randomEmail}}` in a body, when sent twice, then two different valid emails reach the echo server. |
| TC-P03-S04-04 | unit | `pm.variables.replaceIn` resolves dynamic variables (completed with P05). |
| TC-P03-S04-05 | unit | Image variables follow decision OD-07. |

**Code structure:**

- `modules/variables/adapters`: DynamicVariableProvider wrapping postman-collection dynamic variables behind a registry (one entry per variable).

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P03-S04-T01 | Registry and provider adapter. |  |
| P03-S04-T02 | Format tests per variable group. |  |
| P03-S04-T03 | Compatibility cases. |  |
| P03-S04-T04 | Decision OD-07 applied for image variables. |  |

**Dependencies:** P03-S01

**Risks and spikes:** OD-07 image variables.

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P03-S05 — Request settings

**Jira type:** Story (parent: Epic P03)

**BR features:** F-REQ-06 Request settings

**Functional requirements covered:**

- FR-REQ-06-1: HTTP version: Auto, HTTP/1.x, HTTP/2.
- FR-REQ-06-2: Enable SSL certificate verification (on/off).
- FR-REQ-06-3: Automatically follow redirects (on/off).
- FR-REQ-06-4: Follow original HTTP method (redirect with the original method instead of GET).
- FR-REQ-06-5: Follow Authorization header (keep it when redirected to another host).
- FR-REQ-06-6: Remove referer header on redirect.
- FR-REQ-06-7: Enable strict HTTP parser (reject invalid response headers).
- FR-REQ-06-8: Encode URL automatically.
- FR-REQ-06-9: Disable cookie jar (do not store cookies from this request, do not send stored cookies).
- FR-REQ-06-10: Use server cipher suite order during handshake.
- FR-REQ-06-11: Maximum number of redirects.
- FR-REQ-06-12: TLS/SSL protocols disabled during handshake (multi-select of protocol versions).
- FR-REQ-06-13: Cipher suite selection (ordered list).
- FR-REQ-06-14: Request timeout override.

**Non-functional requirements:** NFR-SEC-06 TLS verification is on by default; turning it off is visible on the request.

**User stories (from the BR):**

- US-REQ-06-1: As a security tester, I want to disable certain TLS versions for one request.
- US-REQ-06-2: As a developer, I want one request not to follow redirects, so that I can inspect the 302.

**Use cases (from the BR):** UC-REQ-06

**Acceptance criteria:**

1. AC-P03-S05-01: [e2e] Given the request Settings tab, then the 14 settings of BR FR-REQ-06-1 to FR-REQ-06-14 are shown with descriptions and "Default: Settings" links where a global default exists.
2. AC-P03-S05-02: Given each setting changed, when the request is sent to a local test server, then the behaviour changes accordingly (HTTP version, SSL verification, redirects and redirect method/authorization/referer rules, strict parser, URL encoding, cookie jar, cipher order, max redirects, disabled TLS protocols, cipher suites, timeout).

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P03-S05-01 | e2e | Verifies AC-P03-S05-01. [e2e] Given the request Settings tab, then the 14 settings of BR FR-REQ-06-1 to FR-REQ-06-14 are shown with descriptions and "Default: Settings" links where a global default exists. |
| TC-P03-S05-02 | integration | Verifies AC-P03-S05-02. Given each setting changed, when the request is sent to a local test server, then the behaviour changes accordingly (HTTP version, SSL verification, redirects and redirect method/authorization/referer rules, strict parser, URL encoding, cookie jar, cipher order, max redirects, disabled TLS protocols, cipher suites, timeout). |
| TC-P03-S05-03 | unit | Settings merge: request overrides global defaults. |

**Code structure:**

- `modules/requests/domain`: RequestSettings; mapping to postman-runtime options in the HTTP adapter.
- Renderer: settings tab.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P03-S05-T01 | RequestSettings model and merge. |  |
| P03-S05-T02 | Adapter mapping and integration tests per setting. |  |
| P03-S05-T03 | Settings tab UI. |  |

**Dependencies:** P01-S06

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P03-S06 — Application settings

**Jira type:** Story (parent: Epic P03)

**BR features:** F-APP-07 Application settings

**Functional requirements covered:**

- FR-APP-07-1: General > Request: HTTP version (Auto, HTTP/1.x, HTTP/2); Request timeout in ms (0 = never time out); Max response size in MB (0 = no limit); SSL certificate verification (on/off); SSL/TLS key log (write an SSLKEYLOGFILE
- FR-APP-07-2: General > Working directory: path, "Read files outside working directory" toggle (F-REQ-09).
- FR-APP-07-3: General > Headers: Send no-cache header (Cache-Control: no-cache); Send client token header (a random unique token per request, the equivalent of Postman-Token); Retain headers when clicking on links in a response; Autom
- FR-APP-07-4: General > User interface: Always open sidebar item in new tab; Always ask when closing unsaved tabs; Show icons with tab names; Two-pane view (response beside request instead of below); Variable autocomplete; Default doc
- FR-APP-07-5: General > Editor: Font family (comma-separated list, first available used); Font size in px; Indentation count; Indentation type (Space or Tab); Auto close brackets; Auto close quotes; Line wrap default; Show line number
- FR-APP-07-6: General > Application: Language of the interface; Autosave; Send anonymous usage data (off by default, GR-27); Show notification badge on app icon; Check for updates automatically; Hardware acceleration.
- FR-APP-07-10: Update: current version, check now, release notes, automatic download toggle.
- FR-APP-07-11: About: version, build, licence notices of third-party components, link to logs folder.
- FR-APP-07-12: Add-ons: install or locate the CLI (F-CLI-01), the browser capture extension (F-CAP-02), the editor extension (F-INT-02).
- FR-APP-07-13: Settings belong to the profile (or guest session, GR-09); "Reset to defaults" per tab.

**Global rules applied:** GR-27 Anonymous usage statistics are off unless the user turns them on (Settings > Application).; GR-09 Settings changed by a guest apply to the guest session and are offered to be kept when the guest signs in.

**Non-functional requirements:** NFR-SEC-05 No telemetry without opt-in (GR-27); no network calls other than those caused by user actions and the optional update check (GR-26).; NFR-L10N-01 The interface language is selectable (FR-APP-07-6); English is the source language; the text is externalised for translation.

**User stories (from the BR):**

- US-APP-07-1: As a developer calling slow APIs, I want to change the request timeout.
- US-APP-07-2: As a developer on a corporate network, I want to configure proxies and certificates once.
- US-APP-07-3: As a user, I want my editor font and indentation in scripts and bodies.

**Use cases (from the BR):** UC-APP-07

**Acceptance criteria:**

1. AC-P03-S06-01: [e2e] Given Settings (Ctrl/Cmd+,), then tabs General, Themes, Shortcuts, Data, Add-ons, Certificates, Proxy, Update, About exist (Certificates and Proxy content in P04, Data import/export in P07).
2. AC-P03-S06-02: [e2e] Given General, then every option of BR FR-APP-07-1 to FR-APP-07-6 is present with its default, applies immediately, and "Reset to defaults" restores the tab.
3. AC-P03-S06-03: [e2e] Given Application > Send anonymous usage data, then it is off by default and no telemetry is sent while off.
4. AC-P03-S06-04: [e2e] Given Update and About, then version, check now, release notes, automatic download toggle, build, licence notices and the logs folder link are shown.
5. AC-P03-S06-05: [e2e] Given Add-ons, then the CLI location/installation, the browser capture extension and the editor extension are listed with how to install.
6. AC-P03-S06-06: Given settings belong to the profile, then two profiles keep separate settings; a guest's settings live in the session (GR-09 handled in P02-S03).

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P03-S06-01 | e2e | Verifies AC-P03-S06-01. [e2e] Given Settings (Ctrl/Cmd+,), then tabs General, Themes, Shortcuts, Data, Add-ons, Certificates, Proxy, Update, About exist (Certificates and Proxy content in P04, Data import/export in P07). |
| TC-P03-S06-02 | e2e | Verifies AC-P03-S06-02. [e2e] Given General, then every option of BR FR-APP-07-1 to FR-APP-07-6 is present with its default, applies immediately, and "Reset to defaults" restores the tab. |
| TC-P03-S06-03 | e2e | Verifies AC-P03-S06-03. [e2e] Given Application > Send anonymous usage data, then it is off by default and no telemetry is sent while off. |
| TC-P03-S06-04 | e2e | Verifies AC-P03-S06-04. [e2e] Given Update and About, then version, check now, release notes, automatic download toggle, build, licence notices and the logs folder link are shown. |
| TC-P03-S06-05 | e2e | Verifies AC-P03-S06-05. [e2e] Given Add-ons, then the CLI location/installation, the browser capture extension and the editor extension are listed with how to install. |
| TC-P03-S06-06 | integration | Verifies AC-P03-S06-06. Given settings belong to the profile, then two profiles keep separate settings; a guest's settings live in the session (GR-09 handled in P02-S03). |
| TC-P03-S06-07 | unit | Typed settings schema with defaults and validation. |
| TC-P03-S06-08 | unit | Settings change events reach subscribers (editor, network, UI). |

**Code structure:**

- `modules/settings/domain`: typed SettingsSchema with defaults; `application`: GetSettings, UpdateSetting, ResetSection; change events.
- Renderer: settings window with tabs.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P03-S06-T01 | Settings schema and storage. |  |
| P03-S06-T02 | Settings window and General tab. |  |
| P03-S06-T03 | Update, About, Add-ons tabs. |  |
| P03-S06-T04 | Telemetry off by default (no sender implemented). |  |
| P03-S06-T05 | Tests. |  |

**Dependencies:** P01-S02

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P03-S07 — Themes and appearance

**Jira type:** Story (parent: Epic P03)

**BR features:** F-APP-06 Themes and appearance

**Functional requirements covered:**

- FR-APP-06-1: At least a light theme and a dark theme; additional themes may exist, not all with a light/dark counterpart.
- FR-APP-06-2: Theme sync with the operating system appearance is on by default.
- FR-APP-06-3: Interface zoom (zoom in, zoom out, reset).
- FR-APP-06-4: Workspace-level theme colours (Postman: set by a workspace admin) apply when entering a workspace and are restored when leaving it; in API Client the workspace owner (the profile) can set them.

**Non-functional requirements:** NFR-UX-03 Light and dark themes meet WCAG 2.2 AA contrast for text and controls.; NFR-UX-04 Interface zoom from 50 to 200 percent without loss of function.

**User stories (from the BR):**

- US-APP-06-1: As a user, I want the theme to follow my system light or dark mode.
- US-APP-06-2: As a user, I want to pick a specific theme for day and another for night.

**Use cases (from the BR):** UC-APP-06

**Acceptance criteria:**

1. AC-P03-S07-01: [e2e] Given Settings > Themes, then "Sync with system" is on by default with a light and a dark choice; turning it off allows one fixed theme; changes apply immediately.
2. AC-P03-S07-02: [e2e] Given zoom in, zoom out and reset, then the interface scales from 50 to 200 percent.
3. AC-P03-S07-03: [e2e] Given a workspace with theme colours, then they apply inside the workspace and are restored when leaving it.
4. AC-P03-S07-04: [a11y] Given every theme, then contrast meets WCAG 2.2 AA.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P03-S07-01 | e2e | Verifies AC-P03-S07-01. [e2e] Given Settings > Themes, then "Sync with system" is on by default with a light and a dark choice; turning it off allows one fixed theme; changes apply immediately. |
| TC-P03-S07-02 | e2e | Verifies AC-P03-S07-02. [e2e] Given zoom in, zoom out and reset, then the interface scales from 50 to 200 percent. |
| TC-P03-S07-03 | e2e | Verifies AC-P03-S07-03. [e2e] Given a workspace with theme colours, then they apply inside the workspace and are restored when leaving it. |
| TC-P03-S07-04 | e2e | Verifies AC-P03-S07-04. [a11y] Given every theme, then contrast meets WCAG 2.2 AA. |
| TC-P03-S07-05 | unit | Theme token sets complete (every token defined in each theme). |

**Code structure:**

- `ui/` token sets per theme; ThemeProvider following the OS appearance through IPC; workspace overrides.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P03-S07-T01 | Token sets and theme provider. |  |
| P03-S07-T02 | OS appearance sync. |  |
| P03-S07-T03 | Zoom controls. |  |
| P03-S07-T04 | Workspace theme colours. |  |
| P03-S07-T05 | Tests. |  |

**Dependencies:** P03-S06

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P03-S08 — Keyboard shortcuts

**Jira type:** Story (parent: Epic P03)

**BR features:** F-APP-05 Keyboard shortcuts

**Functional requirements covered:**

- FR-APP-05-1: A full list of shortcuts, searchable, in Settings > Shortcuts.
- FR-APP-05-2: Every shortcut is customisable; "Restore Defaults" resets all.
- FR-APP-05-3: A toggle turns keyboard shortcuts off entirely.
- FR-APP-05-4: Modifier keys follow the operating system (Cmd on macOS, Ctrl elsewhere).
- FR-APP-05-5: Default shortcuts include at least: new tab (Ctrl/Cmd+T), close tab (Ctrl/Cmd+W), force close tab (Ctrl/Cmd+Alt+W), send (Ctrl/Cmd+Enter), save (Ctrl/Cmd+S), save as (Ctrl/Cmd+Shift+S), search (Ctrl/Cmd+K), command palet

**Non-functional requirements:** NFR-UX-01 Every action reachable by keyboard; full shortcut list (F-APP-05); command palette (F-APP-04).

**User stories (from the BR):**

- US-APP-05-1: As a power user, I want to send and save with the keyboard.
- US-APP-05-2: As a user with different habits, I want to remap shortcuts.

**Use cases (from the BR):** UC-APP-05

**Acceptance criteria:**

1. AC-P03-S08-01: [e2e] Given Settings > Shortcuts, then every command with its shortcut is listed and searchable.
2. AC-P03-S08-02: [e2e] Given a new combination, then it is accepted unless it overlaps a system or existing shortcut or lacks a modifier (macOS: Control, Option, Shift or Command; Windows/Linux: Ctrl, Alt or Shift), in which case the reason is shown.
3. AC-P03-S08-03: [e2e] Given Restore Defaults and the global toggle, then they work.
4. AC-P03-S08-04: [e2e] Given the defaults, then at least the shortcuts of BR FR-APP-05-5 work with OS-specific modifiers.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P03-S08-01 | e2e | Verifies AC-P03-S08-01. [e2e] Given Settings > Shortcuts, then every command with its shortcut is listed and searchable. |
| TC-P03-S08-02 | e2e | Verifies AC-P03-S08-02. [e2e] Given a new combination, then it is accepted unless it overlaps a system or existing shortcut or lacks a modifier (macOS: Control, Option, Shift or Command; Windows/Linux: Ctrl, Alt or Shift), in which case the reason is shown. |
| TC-P03-S08-03 | e2e | Verifies AC-P03-S08-03. [e2e] Given Restore Defaults and the global toggle, then they work. |
| TC-P03-S08-04 | e2e | Verifies AC-P03-S08-04. [e2e] Given the defaults, then at least the shortcuts of BR FR-APP-05-5 work with OS-specific modifiers. |
| TC-P03-S08-05 | unit | Conflict detection. |
| TC-P03-S08-06 | unit | Every command in the registry has a label, an id and an optional default shortcut per OS. |

**Code structure:**

- Command registry (architecture 11.3) with shortcut bindings stored in settings; shortcut editor UI.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P03-S08-T01 | Command registry completion and binding store. |  |
| P03-S08-T02 | Shortcut editor with validation. |  |
| P03-S08-T03 | Default bindings per OS. |  |
| P03-S08-T04 | Tests. |  |

**Dependencies:** P03-S06

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P03-S09 — Search, command palette, find and replace

**Jira type:** Story (parent: Epic P03)

**BR features:** F-APP-04 Search, command palette, find and replace

**Functional requirements covered:**

- FR-APP-04-1: Global search box in the header, shortcut Ctrl/Cmd+K, with results grouped by element type and keyboard navigation.
- FR-APP-04-2: Search matches names, URLs, descriptions and, optionally, bodies, headers, scripts.
- FR-APP-04-3: Command palette opened by Ctrl/Cmd+Shift+P or by typing ">" in the search box, listing every action with its shortcut.
- FR-APP-04-4: Find and replace with: text or regex, case-sensitive, whole word, scope filter, preview of every match, replace selected, replace all, undo.
- FR-APP-04-5: Search within the current editor (request body, script, response) with Ctrl/Cmd+F, including regex and next/previous.

**Non-functional requirements:** NFR-PERF-05 Search returns first results within 200 ms for 10,000 elements.; NFR-UX-01 Every action reachable by keyboard; full shortcut list (F-APP-05); command palette (F-APP-04).

**User stories (from the BR):**

- US-APP-04-1: As a user, I want to search all my elements by name and content, so that I can open the right one quickly.
- US-APP-04-2: As a keyboard user, I want a command palette, so that I can run any action without the mouse.
- US-APP-04-3: As a developer, I want to replace an old host name in every request of a workspace at once.

**Use cases (from the BR):** UC-APP-04

**Acceptance criteria:**

1. AC-P03-S09-01: [e2e] Given Ctrl/Cmd+K, then search results are grouped by element type with keyboard navigation and match names, URLs and descriptions, and optionally bodies, headers and scripts.
2. AC-P03-S09-02: [e2e] Given Ctrl/Cmd+Shift+P or ">" in the search box, then the command palette lists every command with its shortcut and runs the chosen one.
3. AC-P03-S09-03: [e2e] Given Find and replace (Ctrl/Cmd+Shift+F), then text or regex, case-sensitive and whole-word options, a scope filter, a preview of matches grouped by element and field, replace selected and replace all work; the whole replace is one undoable operation; elements with unsaved edits are listed and skipped unless saved first.
4. AC-P03-S09-04: [e2e] Given an editor, then Ctrl/Cmd+F searches inside it with regex and next/previous.
5. AC-P03-S09-05: Given 10,000 elements, then first search results appear within 200 ms.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P03-S09-01 | e2e | Verifies AC-P03-S09-01. [e2e] Given Ctrl/Cmd+K, then search results are grouped by element type with keyboard navigation and match names, URLs and descriptions, and optionally bodies, headers and scripts. |
| TC-P03-S09-02 | e2e | Verifies AC-P03-S09-02. [e2e] Given Ctrl/Cmd+Shift+P or ">" in the search box, then the command palette lists every command with its shortcut and runs the chosen one. |
| TC-P03-S09-03 | e2e | Verifies AC-P03-S09-03. [e2e] Given Find and replace (Ctrl/Cmd+Shift+F), then text or regex, case-sensitive and whole-word options, a scope filter, a preview of matches grouped by element and field, replace selected and replace all work; the whole replace is one undoable operation; elements with unsaved edits are listed and skipped unless saved first. |
| TC-P03-S09-04 | e2e | Verifies AC-P03-S09-04. [e2e] Given an editor, then Ctrl/Cmd+F searches inside it with regex and next/previous. |
| TC-P03-S09-05 | perf | Verifies AC-P03-S09-05. Given 10,000 elements, then first search results appear within 200 ms. |
| TC-P03-S09-06 | unit | Query parser for search options. |
| TC-P03-S09-07 | integration | FTS5 index stays consistent after create, rename, delete and revert. |

**Code structure:**

- `modules/search`: SearchIndex port with SQLite FTS5 adapter maintained by the indexer process from domain events; SearchQuery.
- `modules/workspaces/application`: FindAndReplace command producing one changelog entry and undo record.
- Renderer: search popover, command palette, find-and-replace panel.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P03-S09-T01 | FTS5 index and indexer subscription. |  |
| P03-S09-T02 | Search UI. |  |
| P03-S09-T03 | Command palette over the registry. |  |
| P03-S09-T04 | Find and replace with preview and undo. |  |
| P03-S09-T05 | Tests and benchmark. |  |

**Dependencies:** P02-S06

**Out of scope:** Public API Network search (P99).

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P03-S10 — Warning line for undefined variables

**Jira type:** Story (parent: Epic P03)

**BR features:** F-UX-01 End-user refinements

**Functional requirements covered:**

- FR-UX-01-2: Variables used by a request that are undefined or empty are listed in a warning line under the URL bar with the actions Create variable and Remove from URL; sending stays possible.

**User stories (from the BR):**

- US-UX-01-1: As a new user, I want a ready first collection, so that I know what to do on the first minute.
- US-UX-01-2: As a developer, I want undefined variables flagged under the URL, so that I do not send a broken request.
- US-UX-01-3: As a user, I want to see which authorization a request really uses, so that I do not guess.
- US-UX-01-4: As a user, I want to undo a delete at once, so that a slip costs nothing.
- US-UX-01-5: As a tester, I want to see how far a run has gone and how long it will take.

**Use cases (from the BR):** UC-UX-01

**Acceptance criteria:**

1. AC-P03-S10-01: [e2e] Given a request using undefined or empty variables, then a warning line under the URL bar lists them with Create variable and Remove from URL actions.
2. AC-P03-S10-02: [e2e] Given the warning, then sending is still possible and the Console records the literal text sent.
3. AC-P03-S10-03: [a11y] Given the warning line, then it is announced to assistive technology and has no colour-only meaning.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P03-S10-01 | e2e | Verifies AC-P03-S10-01. [e2e] Given a request using undefined or empty variables, then a warning line under the URL bar lists them with Create variable and Remove from URL actions. |
| TC-P03-S10-02 | e2e | Verifies AC-P03-S10-02. [e2e] Given the warning, then sending is still possible and the Console records the literal text sent. |
| TC-P03-S10-03 | e2e | Verifies AC-P03-S10-03. [a11y] Given the warning line, then it is announced to assistive technology and has no colour-only meaning. |
| TC-P03-S10-04 | unit | Variable usage scan of a request covers URL, params, headers, body, auth and settings. |

**Code structure:**

- `modules/variables/application`: UndefinedVariablesQuery; renderer warning component.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P03-S10-T01 | Usage scan. |  |
| P03-S10-T02 | Warning line and actions. |  |
| P03-S10-T03 | Tests. |  |

**Dependencies:** P03-S03

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P03-S11 — Settings search and shortcut hints

**Jira type:** Story (parent: Epic P03)

**BR features:** F-UX-01 End-user refinements

**Functional requirements covered:**

- FR-UX-01-8: Settings has a search box that filters tabs and options.
- FR-UX-01-10: Every button tooltip shows its shortcut; at the first start a coach mark points to Ctrl/Cmd+K.

**User stories (from the BR):**

- US-UX-01-1: As a new user, I want a ready first collection, so that I know what to do on the first minute.
- US-UX-01-2: As a developer, I want undefined variables flagged under the URL, so that I do not send a broken request.
- US-UX-01-3: As a user, I want to see which authorization a request really uses, so that I do not guess.
- US-UX-01-4: As a user, I want to undo a delete at once, so that a slip costs nothing.
- US-UX-01-5: As a tester, I want to see how far a run has gone and how long it will take.

**Use cases (from the BR):** UC-UX-01

**Acceptance criteria:**

1. AC-P03-S11-01: [e2e] Given the Settings search box, then typing filters tabs and options and jumps to the match.
2. AC-P03-S11-02: [e2e] Given any button, then its tooltip shows its shortcut from the command registry.
3. AC-P03-S11-03: [e2e] Given the first start, then a coach mark points to Ctrl/Cmd+K and does not return after it is dismissed.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P03-S11-01 | e2e | Verifies AC-P03-S11-01. [e2e] Given the Settings search box, then typing filters tabs and options and jumps to the match. |
| TC-P03-S11-02 | e2e | Verifies AC-P03-S11-02. [e2e] Given any button, then its tooltip shows its shortcut from the command registry. |
| TC-P03-S11-03 | e2e | Verifies AC-P03-S11-03. [e2e] Given the first start, then a coach mark points to Ctrl/Cmd+K and does not return after it is dismissed. |
| TC-P03-S11-04 | unit | Settings index covers every option label and description. |

**Code structure:**

- `modules/settings`: SettingsIndex built from the typed schema; coach mark state in profile settings.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P03-S11-T01 | Settings index and search UI. |  |
| P03-S11-T02 | Tooltip shortcuts from the registry. |  |
| P03-S11-T03 | First-run coach mark. |  |
| P03-S11-T04 | Tests. |  |

**Dependencies:** P03-S06, P03-S08

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P03-S12 — Production protection

**Jira type:** Story (parent: Epic P03)

**BR features:** F-SAFE-01 Production protection

**Functional requirements covered:**

- FR-SAFE-01-1: An environment can be marked protected (set in the environment editor); a protected environment is shown with a red colour accent.
- FR-SAFE-01-2: While a protected environment is active, the window has a red frame and a bar saying so.
- FR-SAFE-01-3: A request with method POST, PUT, PATCH or DELETE, or any request labelled "writes data", asks for confirmation naming the method, URL and environment; the user may skip the question for that request for the rest of the d
- FR-SAFE-01-5: Requests sent from scripts (`pm.sendRequest`, `pm.execution.runRequest`) follow the same rule.

**User stories (from the BR):**

- US-SAFE-01-1: As a developer, I want Production to look different and ask before I send a write, so that I never change production by accident.
- US-SAFE-01-2: As a DevOps engineer, I want runs against a protected environment to refuse writes unless I allow them explicitly, so that a pipeline cannot change production by accident.

**Use cases (from the BR):** UC-SAFE-01

**Acceptance criteria:**

1. AC-P03-S12-01: [e2e] Given an environment marked protected, then it shows a red accent and, while active, the window has a red frame and a bar saying so.
2. AC-P03-S12-02: [e2e] Given a protected environment active, when a POST, PUT, PATCH or DELETE request (or one labelled "writes data") is sent, then a dialog names the method, URL and environment and asks for confirmation; cancelling sends nothing.
3. AC-P03-S12-03: [e2e] Given "do not ask again for this request today", then the question is skipped for that request until midnight.
4. AC-P03-S12-04: Given `pm.sendRequest` or `pm.execution.runRequest` from a script, then the same rule applies and a refusal is reported in the Console.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P03-S12-01 | e2e | Verifies AC-P03-S12-01. [e2e] Given an environment marked protected, then it shows a red accent and, while active, the window has a red frame and a bar saying so. |
| TC-P03-S12-02 | e2e | Verifies AC-P03-S12-02. [e2e] Given a protected environment active, when a POST, PUT, PATCH or DELETE request (or one labelled "writes data") is sent, then a dialog names the method, URL and environment and asks for confirmation; cancelling sends nothing. |
| TC-P03-S12-03 | e2e | Verifies AC-P03-S12-03. [e2e] Given "do not ask again for this request today", then the question is skipped for that request until midnight. |
| TC-P03-S12-04 | integration | Verifies AC-P03-S12-04. Given `pm.sendRequest` or `pm.execution.runRequest` from a script, then the same rule applies and a refusal is reported in the Console. |
| TC-P03-S12-05 | unit | Guard decision table: method, label, environment protection, skip-today flag. |

**Code structure:**

- `modules/execution`: ProtectionGuard stage in the pipeline (before network policy); `modules/variables`: Environment.protected; renderer confirmation dialog.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P03-S12-T01 | Protected flag in the environment model and editor. |  |
| P03-S12-T02 | ProtectionGuard stage. |  |
| P03-S12-T03 | Frame, bar and dialog. |  |
| P03-S12-T04 | Script-originated requests. |  |
| P03-S12-T05 | Tests. |  |

**Dependencies:** P03-S02, P01-S06

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.

