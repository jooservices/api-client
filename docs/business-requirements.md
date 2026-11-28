# API Client — Business Requirements

| Item | Value |
|---|---|
| Project | API Client (working name; the final product name is not decided) |
| Document | Business requirements: business goals, features, user stories, use cases |
| Version | 1.0 (draft for owner review) |
| Date | 2026-11-28 |
| Reference product | Postman desktop app 12.37.3 and the Postman Learning Center, version Latest (v12) |
| Language | English |

---

## 0. How to read this document

### 0.1 Purpose of the document

This document states what API Client must do and why. It is the business anchor for every later design, plan and test. It does not prescribe a technology, a code structure or a release schedule.

### 0.2 How completeness was established

API Client must offer every feature of Postman. To make that checkable rather than claimed, the reference was taken from Postman's own documentation and its real application:

1. The sitemap of the Postman Learning Center (`https://learning.postman.com/sitemap.xml`) lists 1,182 pages: 678 product documentation pages, 117 Postman Flows pages, 283 pages of the Postman REST API reference, and 103 pages of the older v11 documentation.
2. All 795 product and Flows pages of the current version were fetched as Markdown on 2026-11-28 (0 failures). Their headings, option lists and tables were read area by area.
3. The Postman desktop app 12.37.3 was installed and used without an account (the lightweight API Client) to observe the real user interface and behaviour.
4. Every one of the 795 pages is mapped, in Appendix A, to the feature of this document that covers it, or to an explicit reason why it needs no feature (for example, a page about Postman's billing). The 283 Postman REST API reference pages are covered as one feature group (Section 27) because they describe a cloud service API, and the 103 v11 pages duplicate the current pages.

### 0.3 Structure of a feature

Every feature in Sections 6 to 30 uses the same structure:

- **ID and name.** The ID is stable and is used for traceability.
- **Status.** One of:
  - `In scope` — part of API Client.
  - `Deferred (cloud)` — the feature depends on a Postman-style cloud service (hosted servers, team accounts, public internet endpoints). It is described in full so nothing is lost, but it is not built until the owner decides otherwise.
  - `Deferred (AI)` — the feature depends on an AI model. Described in full, not built until the owner decides otherwise.
- **Postman reference.** The Postman documentation pages (paths under `https://learning.postman.com/`) the feature was compared against.
- **Business purpose.** Why the feature exists: the problem it solves and the value it gives.
- **Users.** The personas of Section 3 who need it.
- **User stories.** In the form "As a ..., I want ..., so that ...".
- **Use cases.** Actor, preconditions, main flow, alternative flows, result.
- **Functional requirements.** Numbered requirements, including the small details (options, defaults, labels, edge behaviour). A requirement uses "must" for mandatory behaviour.

### 0.4 Conventions

- "The user" means any person using API Client, signed in or not.
- "Guest" means a user who is not signed in to a profile (Section 4.1).
- "Profile" means a local user account stored in the API Client database (Section 4.2).
- "Element" means a saved object a user works with: workspace, collection, folder, request, example, environment, globals, specification, mock, simulation, dataset, flow, package, vault secret, run result.
- IDs: `BR-` business requirement, `GR-` global rule, `F-` feature, `US-` user story, `UC-` use case, `FR-` functional requirement, `NFR-` non-functional requirement.

---

## 1. Understanding Postman: the business it serves

### 1.1 What Postman is

Postman describes itself as an API platform that supports each step of the API lifecycle: designing, developing, testing, documenting, deploying, observing and distributing APIs. Its core is an API client: a desktop and web application in which a person composes a request to an API (HTTP and many other protocols), sends it, and inspects the response. Around that core, Postman has grown a set of tools that each address one stage of the API lifecycle.

### 1.2 The problem Postman solves

Before tools of this kind, a developer calling an API wrote ad-hoc commands (for example `curl`) or throw-away code. That approach has recurring costs:

| Problem | Consequence |
|---|---|
| Requests are typed by hand each time | Slow, error-prone, nothing is reused |
| Headers, tokens and signatures (OAuth, AWS, HMAC) are hard to build manually | Authentication becomes the main obstacle to calling an API |
| Values differ per stage (local, staging, production) | Copies of the same request multiply, and the wrong stage gets called |
| Responses are raw text | Large JSON or XML is hard to read and compare |
| Verifying an API means reading responses by eye | No repeatable tests, regressions go unnoticed |
| Knowledge of "how to call this API" stays in one person's head | New team members and consumers cannot start quickly |
| Front-end and back-end teams wait for each other | Work cannot proceed in parallel without a fake server |
| API behaviour in CI is checked by separate scripts | The tests a developer runs by hand are not the tests CI runs |

### 1.3 How Postman's features answer those problems

| Need | Postman answer | API Client sections |
|---|---|---|
| Compose and send any request quickly | Request builder for HTTP, GraphQL, gRPC, WebSocket, Socket.IO, MQTT, Kafka, SOAP, MCP, AI and data requests | 8, 10 |
| Authenticate without manual cryptography | Authorization helpers (API key, Basic, Bearer, JWT, Digest, OAuth 1.0 and 2.0, Hawk, AWS Signature, NTLM, Akamai EdgeGrid, ASAP), certificates | 9 |
| Read and understand responses | Response viewer with pretty print, preview, search, filter, visualizer, cookies, headers, timing | 11 |
| Reuse work | Collections, folders, examples, history | 15, 16 |
| Switch stages safely | Variables at several scopes, environments, globals, secrets in a vault | 13, 14 |
| Add logic and verify behaviour | JavaScript pre-request and post-response scripts, test assertions, packages | 17 |
| Repeat and automate | Collection Runner, data-driven runs, scheduled runs, CLI for CI, performance tests | 18, 19, 26 |
| Decouple teams | Mock servers, code-based mocks, simulations | 20 |
| Design before coding | Specification editor, validation, generation of collections from specifications and back | 21 |
| Explain the API to others | Documentation, examples | 22 |
| Bring in existing work | Import from files, cURL, specifications, other API clients, Git repositories; capture of live traffic | 23, 24 |
| Work as a team | Workspaces, sharing, roles, comments, forks, pull requests | 7, 28 |
| Low-code automation | Flows | 25 |
| AI help | Agent Mode, AI requests, MCP | 29 |
| Govern and observe many APIs | API Catalog, governance rules, Insights, reports | 30 |

### 1.4 Who uses Postman and for what purpose

| Purpose of use | Typical user | What they do in Postman |
|---|---|---|
| Explore an unknown API | Any developer, student | Import a specification or cURL, send requests, read responses |
| Develop a back-end API | Back-end developer | Call endpoints during development, keep a collection per service |
| Integrate with a third-party API | Integration or front-end developer | Set up authentication, try endpoints, generate client code |
| Test an API | QA engineer | Write tests, run collections with data files, check regressions |
| Automate checks in CI/CD | DevOps engineer | Run collections from the CLI, produce JUnit or HTML reports |
| Work without the real back end | Front-end or mobile developer | Use mock servers built from examples |
| Design an API first | API designer, architect | Write an OpenAPI specification, validate it, generate collections and mocks |
| Document an API | Technical writer, product owner | Write descriptions and examples, publish documentation |
| Debug traffic of an existing application | Developer, security tester | Capture traffic with the proxy or Interceptor, replay it |
| Check performance | QA, SRE | Run a collection with many virtual users and read latency percentiles |
| Learn APIs | Student, educator | Use a free client with examples and visual feedback |

### 1.5 Postman's business model, and how API Client differs

Postman is a commercial cloud product. Its plans since March 2026 are Free, Solo, Team and Enterprise; the Free plan is limited to one user and cannot create a team (Postman Learning Center, "About plans"). Many features require an account and the Postman cloud: workspaces, collections and environments are stored in Postman's cloud; the lightweight API Client used without an account cannot save collections or environments and cannot import files (observed in the app 12.37.3).

API Client takes the opposite position:

| Topic | Postman | API Client |
|---|---|---|
| Price | Free plan with limits; paid plans per seat | 100 percent free, no paid tier, no feature locked behind payment |
| Account | Cloud account; without it only the lightweight client | Optional local profile; without it, every feature is still usable for the session |
| Storage | Postman cloud, plus Git files in v12 | One local SQLite database file, plus export, import and folder sync for Git |
| Network dependence | Many features need Postman servers | Works offline; no API Client server exists |
| Collaboration | Real-time cloud collaboration | Through files and Git; cloud collaboration is described and deferred |
| AI | Agent Mode with Postman AI credits | Described and deferred |

---

## 2. Business goals and principles of API Client

### 2.1 Business goals

| ID | Goal |
|---|---|
| BR-01 | Give every user, free of charge, the full capability of a professional API client: compose, send, inspect, test, automate, mock, design and document APIs. |
| BR-02 | Match Postman feature for feature, so that a Postman user finds every capability they rely on, and so that work can move between the two products. |
| BR-03 | Let anyone start working at once, without creating an account, and lose nothing they decide to keep: signing in saves the current session into the user's profile. |
| BR-04 | Keep the user's data on the user's machine, in one SQLite database file that the user controls, backs up and moves. |
| BR-05 | Run on Windows, macOS and Linux desktops with the same features and behaviour. |
| BR-06 | Offer a command-line interface that runs the same collections, with the same results, as the desktop app, so that the tests a person runs by hand are the tests CI runs. |
| BR-07 | Interoperate: import from and export to Postman, Insomnia, Hoppscotch, Thunder Client, SoapUI, ReadyAPI, JMeter, cURL and the standard specification formats; sync with a folder of files for Git. |
| BR-08 | Keep secrets safe: secrets are stored encrypted, are never shown or exported in clear text by accident, and are only sent to the domains the user allows. |
| BR-09 | Describe cloud and AI capabilities completely now, so that they can be added later without re-analysis. |

### 2.2 Product principles

| ID | Principle |
|---|---|
| PR-01 | Local first: every in-scope feature works without an internet connection, except where the feature's purpose is to reach a remote system (sending a request, importing from a URL). |
| PR-02 | Free: no feature is limited by quota, plan, seat or time. |
| PR-03 | Same core for app and CLI: request execution, scripting, variable resolution, runner and reporting behave the same in both. |
| PR-04 | Compatibility: Postman collections, environments, globals and scripts written against the Postman `pm` API run in API Client without changes, within the limits stated per feature. |
| PR-05 | No surprise data loss: unsaved work is flagged; destructive actions ask for confirmation or can be undone; guest users are warned before their session is discarded. |
| PR-06 | Transparency: what is sent is what the user can see (including generated headers), and every request can be inspected in the Console. |

---

## 3. Users (personas)

| ID | Persona | Goals | Typical features |
|---|---|---|---|
| P1 | Back-end developer | Build and debug the API they own; keep a collection per service | Requests, auth, variables, scripts, runner, CLI |
| P2 | Front-end or mobile developer | Call APIs owned by others; work before the back end is ready | Requests, mocks, code snippets, cookies, capture |
| P3 | QA / test engineer | Prove the API works and keeps working | Tests, data-driven runs, datasets, reports, performance tests |
| P4 | DevOps / SRE engineer | Run API checks in pipelines and on a schedule | CLI, reporters, scheduled runs, exit codes |
| P5 | API designer / architect | Design the contract first and keep implementation aligned | Specifications, validation, generation, typed collections, mocks |
| P6 | Technical writer / API product owner | Explain the API to consumers | Documentation, examples, export of documentation |
| P7 | Integration engineer | Connect two systems through their APIs | Auth helpers, protocols, scripts, flows |
| P8 | Security tester | Inspect and replay traffic, test auth and TLS | Capture proxy, certificates, request settings, Console |
| P9 | Student / learner | Learn how APIs work | Guest session, examples, visual feedback, dynamic variables |
| P10 | Data or platform engineer | Exercise event-driven and data APIs | Kafka, MQTT, WebSocket, data requests, datasets |

---

## 4. Global rules

These rules apply to every feature. A feature only repeats a rule when it adds something specific.

### 4.1 Guest session

| ID | Rule |
|---|---|
| GR-01 | When API Client starts and no profile is signed in, it opens a guest session. The start screen offers: continue as guest, sign in to a profile, create a profile. |
| GR-02 | In a guest session the user can use every in-scope feature: create workspaces, collections, folders, requests, environments, globals, vault secrets, specifications, mocks, datasets, flows, packages; send requests; run collections; import and export files. |
| GR-03 | Everything created in a guest session belongs to that session only. It is kept while the session exists. |
| GR-04 | The guest session ends when the user closes the application, explicitly discards the session, or quits the CLI command that created it. When the session ends without the user signing in, all of its content is deleted and cannot be recovered. |
| GR-05 | Before a guest session that contains unsaved work ends by user action (closing the app, discarding the session), API Client must warn the user that the work will be lost and offer: sign in or create a profile (which saves the work), export to files, or discard. |
| GR-06 | A persistent banner tells a guest that their work is temporary, with actions to sign in or create a profile. The banner can be collapsed but returns after the app restarts. |
| GR-07 | When a guest signs in or creates a profile, the whole guest session (every element, history, open tabs, settings changed in the session) is saved into that profile. If an element of the session conflicts with an element of the profile (same element identifier or same name in the same parent), the user chooses for each conflict: keep both (rename the incoming element), replace, or skip. |
| GR-08 | Import and export work in a guest session. Exporting writes files outside API Client; it does not save anything into a profile. |
| GR-09 | Settings changed by a guest apply to the guest session and are offered to be kept when the guest signs in. |

### 4.2 Local profiles and sign-in

| ID | Rule |
|---|---|
| GR-10 | A profile is a local user account stored in the API Client database. No server is involved; profiles never leave the machine unless the user exports them. |
| GR-11 | All profiles live in the same SQLite database file. The data of each profile is separated: a signed-in user sees and changes only their own profile's data. |
| GR-12 | Each profile has a display name, a unique username within the database, an optional avatar image, and a password. The password is stored only as a salted, slow password hash. |
| GR-13 | Sensitive data of a profile (vault secrets, secure variable values, stored OAuth tokens, client certificate passphrases) is encrypted at rest with a key derived from the profile password, so another profile on the same machine cannot read it even with direct access to the file. |
| GR-14 | Only one profile is signed in per running app window. Switching profile signs out the current one; unsaved changes are handled as in PR-05. |
| GR-15 | The CLI uses the same database file and the same profiles (Section 26). |

### 4.3 Storage

| ID | Rule |
|---|---|
| GR-16 | The primary store is one SQLite database file. Its location has an operating-system default and can be changed in Settings and by a CLI option or environment variable. |
| GR-17 | Element changes are written transactionally: a crash never leaves a half-written element. |
| GR-18 | The database carries a schema version; a newer app version migrates an older file automatically after making a backup copy next to it. An older app version refuses to open a newer file and says why. |
| GR-19 | Files that requests attach (form-data files, binary bodies) are referenced by path relative to a working directory (F-REQ-09); optionally the user can embed a file into the database. |
| GR-20 | The user can back up the database (copy of the file while the app keeps it consistent) and restore from a backup, from Settings and from the CLI. |
| GR-21 | Besides the database, the user can sync a workspace with a folder of plain files for Git (F-IO-04). The database remains the source of truth while the app runs; the folder is updated on save and read on explicit pull or on change detection. |

### 4.4 Workspaces and elements

| ID | Rule |
|---|---|
| GR-22 | Work is organised in workspaces. A profile or a guest session has at least one workspace ("My Workspace") that cannot be deleted while it is the only one. |
| GR-23 | Every element has a unique identifier, a name, an optional Markdown description, a creation time and a last-modified time. |
| GR-24 | Elements can be renamed, duplicated, moved and deleted; deleted collections go to a Trash from which they can be recovered or permanently deleted (F-COL-04). |
| GR-25 | Unsaved changes in an open tab are shown with a marker; autosave (Settings) saves them automatically. |

### 4.5 Security and privacy

| ID | Rule |
|---|---|
| GR-26 | API Client sends no data anywhere except where the user's action requires it (sending a request, importing from a URL, checking for updates if the user allows it). |
| GR-27 | Anonymous usage statistics are off unless the user turns them on (Settings > Application). |
| GR-28 | Secrets are masked in the UI by default, excluded from exports unless the user explicitly includes them, and masked in the Console and in reports. |
| GR-29 | Scripts run in a sandbox with no access to the file system, processes or the API Client database, except through the documented `pm` API and the documented libraries (F-SCR-08). Reading files outside the working directory requires the user's permission (F-REQ-09). |

### 4.6 Deferred features

| ID | Rule |
|---|---|
| GR-30 | Features marked `Deferred (cloud)` or `Deferred (AI)` are not built and not shown in the UI until the owner decides to build them. Where an in-scope local equivalent exists, the feature text names it. |

---

## 5. Element model (business view)

| Element | Contains | Belongs to |
|---|---|---|
| Profile | Workspaces, settings, history, vault, packages, certificates, cookies, header presets | Database |
| Guest session | Same as a profile, temporary | Running app or CLI process |
| Workspace | Collections, environments, globals, specifications, mocks, simulations, datasets, flows, documents, run results | Profile or guest session |
| Collection | Folders, requests, collection variables, collection auth, collection scripts, description, tags, status, changelog | Workspace |
| Folder | Folders, requests, folder auth, folder scripts, description | Collection or folder |
| Request | Protocol, URL or address, method, params, headers, body, auth, scripts, settings, examples, description | Collection, folder, or an unsaved tab |
| Example | A saved request and response pair | Request |
| Environment | Variables (initial and current values, secure flag), color | Workspace |
| Globals | Variables | Workspace |
| Vault secret | Key, encrypted value, allowed domains, enabled flag, optional external link | Profile or guest session |
| Specification | One or more files (OpenAPI, AsyncAPI, protobuf, GraphQL, Smithy, RAML), linked collections | Workspace |
| Mock | Code-based handlers, configuration, scenarios, state | Workspace |
| Mock server | Collection-based example server, configuration, call log | Workspace |
| Simulation | Group of mocks with routing | Workspace |
| Dataset | Data sources, views (SQL) | Workspace |
| Flow | Blocks, connections, snapshots, scenarios | Workspace |
| Package | Reusable script code | Profile (package library) |
| Run result | Results of a collection run, performance run, scheduled run | Workspace |
| History entry | A sent request with its response metadata | Profile or guest session |

---

## 6. Application shell and user experience

### F-APP-01 Start screen and entry modes

- **Status:** In scope
- **Postman reference:** `docs/getting-started/installation/account/sign-up-for-postman`, `docs/getting-started/basics/using-api-client`, `docs/getting-started/basics/using-scratch-pad`; app 12.37.3 start screen.
- **Business purpose:** Let a new user reach a working API client in one click, while making the choice between temporary and saved work explicit.
- **Users:** All, especially P9.
- **User stories:**
  - US-APP-01-1: As a first-time user, I want to start sending requests without creating anything, so that I can evaluate the tool immediately.
  - US-APP-01-2: As a returning user, I want to sign in to my profile, so that my saved work is available.
  - US-APP-01-3: As a new user who wants to keep my work, I want to create a profile from the start screen.
- **Use case UC-APP-01: Start the application**
  - Actor: any user. Precondition: the app is installed.
  - Main flow: 1) The user opens API Client. 2) If a profile was signed in when the app last closed and "stay signed in" was chosen, the app opens that profile (step 5). 3) Otherwise the start screen shows: Continue as guest, Sign in, Create profile, and the list of local profiles. 4) The user chooses Continue as guest; a guest session starts (GR-01). 5) The main window opens with the last workspace and tabs of the profile, or an empty workspace with one new request tab for a guest.
  - Alternative: 3a) The user picks a profile and enters its password (F-ACC-03). 3b) The user creates a profile (F-ACC-02).
  - Result: the main window is open in a guest session or a profile.
- **Functional requirements:**
  - FR-APP-01-1: The start screen must list existing local profiles with avatar and display name.
  - FR-APP-01-2: "Continue as guest" must be available on the start screen and after signing out.
  - FR-APP-01-3: The start screen must state in one sentence what a guest session keeps and loses.
  - FR-APP-01-4: The option "Stay signed in on this computer" must exist at sign-in; when off, the app returns to the start screen at next launch.

### F-APP-02 Main window layout

- **Status:** In scope
- **Postman reference:** `docs/getting-started/basics/navigating-postman`, `docs/getting-started/basics/postman-basics`, `docs/getting-started/basics/postman-elements`; app 12.37.3 main window.
- **Business purpose:** One stable layout where the user always knows where to find elements (left), work (center), context tools (right) and status (bottom). It reduces the time to locate anything and supports small and large screens.
- **Users:** All.
- **User stories:**
  - US-APP-02-1: As a developer, I want my collections, environments and history in a sidebar, so that I can open any element in one click.
  - US-APP-02-2: As a user on a small screen, I want to hide the sidebars, so that the request and response get the space.
  - US-APP-02-3: As a user, I want context tools (code snippet, variables, info) next to the request, so that I do not leave the request to use them.
- **Use case UC-APP-02: Work in the main window**
  - Main flow: 1) The user selects an element type in the left sidebar. 2) The list shows elements of that type in the current workspace. 3) A click opens the element in the workbench. 4) The user opens a right-sidebar tool for the active element. 5) The footer shows status and tools.
  - Alternative: the user collapses either sidebar from the footer layout toggle or by shortcut.
- **Functional requirements:**
  - FR-APP-02-1: Header: navigation back and forward; Home; workspace switcher; global search box (F-APP-04); profile menu (avatar, profile settings, sign out, switch profile); settings menu (Settings, release notes, help, about).
  - FR-APP-02-2: Left sidebar with element-type tabs: Collections, Environments, Specifications, Mocks, Flows, Datasets, History, Local Files (folder sync, F-IO-04). The list of shown tabs is configurable; hidden types are reachable from a "more" control.
  - FR-APP-02-3: Each sidebar list has: New (+) button, filter box, sort and view options ("..." menu), and per-element context menu.
  - FR-APP-02-4: Workbench with tabs (F-APP-03); an empty workbench shows quick actions: new request, import, recent elements.
  - FR-APP-02-5: Environment selector and variables quick-look in the top right of the workbench (F-VAR-05).
  - FR-APP-02-6: Right sidebar tools for the active element: Variables in request, Code snippet, Info (ID, created, modified), Documentation, Changelog, and, for deferred features, AI and Comments.
  - FR-APP-02-7: Footer: toggle left sidebar, Console (F-SCR-09), Terminal for folder sync (F-IO-04), current folder branch indicator when synced to Git, Globals, Vault, Runner, Proxy/Capture, Cookies, Find and replace (F-APP-04), Trash (F-COL-04), layout controls (toggle right sidebar, one-pane or two-pane), help.
  - FR-APP-02-8: Sidebar widths and the request/response split are resizable by dragging and are remembered per profile.
  - FR-APP-02-9: When a panel is too narrow, request tabs and response tabs collapse into a dropdown instead of wrapping (observed behaviour in Postman 12.37.3).
  - FR-APP-02-10: A guest session shows the guest banner (GR-06) under the header.

### F-APP-03 Tabs

- **Status:** In scope
- **Postman reference:** `docs/getting-started/basics/navigating-postman` (Tabs); `docs/getting-started/installation/settings/general-settings` (User interface); app 12.37.3 tab menu.
- **Business purpose:** Developers work on several requests at once and switch between them constantly. Tabs keep that context without losing unsaved work.
- **Users:** All.
- **User stories:**
  - US-APP-03-1: As a developer, I want to keep many requests open in tabs, so that I can switch between them.
  - US-APP-03-2: As a user browsing elements, I want a preview tab that is replaced when I open the next element, so that I do not accumulate tabs I never edited.
  - US-APP-03-3: As a user, I want to see which tabs have unsaved changes, so that I do not lose work.
  - US-APP-03-4: As a user, I want to reopen a tab I closed by mistake.
- **Use case UC-APP-03: Manage tabs**
  - Main flow: 1) The user clicks an element in the sidebar; it opens in the preview tab (italic title). 2) The user edits it; the tab becomes permanent and shows the unsaved marker. 3) The user saves; the marker disappears. 4) The user closes the tab.
  - Alternative: 4a) The tab has unsaved changes: a dialog offers Save, Don't save, Cancel (unless "always ask" is off, in which case changes are discarded, per setting). 4b) The user uses Force Close: closes without asking.
- **Functional requirements:**
  - FR-APP-03-1: New tab with the + button and with a shortcut; a new tab defaults to an HTTP request (configurable).
  - FR-APP-03-2: Preview tab behaviour; setting "Always open sidebar item in new tab" disables it.
  - FR-APP-03-3: Tab title shows protocol or method badge (colour-coded per method), name, and an unsaved marker.
  - FR-APP-03-4: Setting "Show icons with tab names".
  - FR-APP-03-5: Drag and drop to reorder tabs.
  - FR-APP-03-6: Tab overflow menu ("..."): Recently Closed Tabs, Duplicate Selected Tab, Close Selected Tab, Force Close Selected Tab, Close All but Selected Tab, Close All Tabs, Force Close All Tabs.
  - FR-APP-03-7: Tab context menu (right click): Duplicate, Close, Close others, Close tabs to the right, Close all, Copy link to element, Reveal in sidebar.
  - FR-APP-03-8: Tab search: a shortcut opens a search over open tabs.
  - FR-APP-03-9: Setting "Always ask when closing unsaved tabs".
  - FR-APP-03-10: Open tabs and their order are restored at next start for a profile; for a guest, only within the session.
  - FR-APP-03-11: A conflict marker is shown when the element in a tab was changed elsewhere (another window, CLI, folder pull) while the tab has unsaved edits; the user chooses keep mine, take theirs, or compare.

### F-APP-04 Search, command palette, find and replace

- **Status:** In scope (search of public API Network: Deferred (cloud), F-COLLAB-10)
- **Postman reference:** `docs/getting-started/basics/navigating-postman` (Search Postman, command palette shortcuts); `docs/getting-started/installation/install-app` (Find and replace, desktop only); app 12.37.3 search.
- **Business purpose:** As the number of elements grows, finding them by browsing becomes slow. Search and a command palette make every element and action reachable from the keyboard. Find and replace lets the user change a value (a host name, a header) across a whole workspace safely.
- **Users:** All; power users P1, P3.
- **User stories:**
  - US-APP-04-1: As a user, I want to search all my elements by name and content, so that I can open the right one quickly.
  - US-APP-04-2: As a keyboard user, I want a command palette, so that I can run any action without the mouse.
  - US-APP-04-3: As a developer, I want to replace an old host name in every request of a workspace at once.
- **Use case UC-APP-04: Find and replace across a workspace**
  - Main flow: 1) The user opens Find and replace. 2) Enters the search text, optionally regex, case sensitivity, whole word. 3) Chooses scope (element types, specific collections). 4) Sees the list of matches grouped by element, with field (URL, header, body, script, variable, description). 5) Enters replacement, selects matches, and confirms. 6) API Client applies the changes as one undoable operation.
  - Alternative: 5a) Some matching elements are open with unsaved edits; API Client lists them and skips them unless the user saves first.
- **Functional requirements:**
  - FR-APP-04-1: Global search box in the header, shortcut Ctrl/Cmd+K, with results grouped by element type and keyboard navigation.
  - FR-APP-04-2: Search matches names, URLs, descriptions and, optionally, bodies, headers, scripts.
  - FR-APP-04-3: Command palette opened by Ctrl/Cmd+Shift+P or by typing ">" in the search box, listing every action with its shortcut.
  - FR-APP-04-4: Find and replace with: text or regex, case-sensitive, whole word, scope filter, preview of every match, replace selected, replace all, undo.
  - FR-APP-04-5: Search within the current editor (request body, script, response) with Ctrl/Cmd+F, including regex and next/previous.

### F-APP-05 Keyboard shortcuts

- **Status:** In scope
- **Postman reference:** `docs/getting-started/installation/settings/shortcut-settings`; `docs/tests-and-scripts/running-collections/intro-to-collection-runs/debug-run-results` (navigation keys); app 12.37.3 (Ctrl+W, Ctrl+Alt+W).
- **Business purpose:** Frequent actions (send, save, new tab, switch tab) are performed hundreds of times a day; shortcuts save time and support accessibility.
- **Users:** All, especially P1, P3.
- **User stories:**
  - US-APP-05-1: As a power user, I want to send and save with the keyboard.
  - US-APP-05-2: As a user with different habits, I want to remap shortcuts.
- **Use case UC-APP-05: Customise a shortcut**
  - Main flow: 1) Settings > Shortcuts lists every action and its shortcut. 2) The user clicks an action and presses a new combination. 3) API Client validates it. 4) Saved.
  - Alternative: 3a) The combination overlaps a system shortcut or another API Client shortcut, or (macOS) has no Control, Option, Shift or Command, or (Windows/Linux) has no Ctrl, Alt or Shift: rejected with the reason.
- **Functional requirements:**
  - FR-APP-05-1: A full list of shortcuts, searchable, in Settings > Shortcuts.
  - FR-APP-05-2: Every shortcut is customisable; "Restore Defaults" resets all.
  - FR-APP-05-3: A toggle turns keyboard shortcuts off entirely.
  - FR-APP-05-4: Modifier keys follow the operating system (Cmd on macOS, Ctrl elsewhere).
  - FR-APP-05-5: Default shortcuts include at least: new tab (Ctrl/Cmd+T), close tab (Ctrl/Cmd+W), force close tab (Ctrl/Cmd+Alt+W), send (Ctrl/Cmd+Enter), save (Ctrl/Cmd+S), save as (Ctrl/Cmd+Shift+S), search (Ctrl/Cmd+K), command palette (Ctrl/Cmd+Shift+P), tab search (Ctrl/Cmd+Shift+A), find and replace (Ctrl/Cmd+Shift+F), settings (Ctrl/Cmd+,), toggle sidebar, toggle console, next/previous tab, zoom in/out/reset, import (Ctrl/Cmd+O), new collection.

### F-APP-06 Themes and appearance

- **Status:** In scope
- **Postman reference:** `docs/getting-started/installation/settings/theme-settings`.
- **Business purpose:** Comfort during long sessions and consistency with the operating system.
- **Users:** All.
- **User stories:**
  - US-APP-06-1: As a user, I want the theme to follow my system light or dark mode.
  - US-APP-06-2: As a user, I want to pick a specific theme for day and another for night.
- **Use case UC-APP-06: Choose a theme**
  - Main flow: 1) Settings > Themes. 2) The user selects "Sync with system" (default) and chooses a light theme and a dark theme, or turns sync off and picks one theme. 3) Applied immediately.
- **Functional requirements:**
  - FR-APP-06-1: At least a light theme and a dark theme; additional themes may exist, not all with a light/dark counterpart.
  - FR-APP-06-2: Theme sync with the operating system appearance is on by default.
  - FR-APP-06-3: Interface zoom (zoom in, zoom out, reset).
  - FR-APP-06-4: Workspace-level theme colours (Postman: set by a workspace admin) apply when entering a workspace and are restored when leaving it; in API Client the workspace owner (the profile) can set them.

### F-APP-07 Application settings

- **Status:** In scope (Connected accounts, AI settings: Deferred)
- **Postman reference:** `docs/getting-started/installation/settings/settings-overview`, `general-settings`, `working-directory`, `data-settings`, `certificates`, `proxy-settings`, `connected-accounts`, `ai-settings`, `add-ons`.
- **Business purpose:** Different networks, APIs and habits need different defaults (timeouts, SSL, proxies, editor style). Central settings let the user set them once.
- **Users:** All.
- **User stories:**
  - US-APP-07-1: As a developer calling slow APIs, I want to change the request timeout.
  - US-APP-07-2: As a developer on a corporate network, I want to configure proxies and certificates once.
  - US-APP-07-3: As a user, I want my editor font and indentation in scripts and bodies.
- **Use case UC-APP-07: Change a default**
  - Main flow: 1) Settings (Ctrl/Cmd+,). 2) Tabs: General, Themes, Shortcuts, Data, Add-ons, Certificates, Proxy, Update, About. 3) The user changes a value; it is saved immediately and applies to new requests. 4) A request's own Settings tab shows "Default: Settings" next to options it overrides.
- **Functional requirements:**
  - FR-APP-07-1 General > Request: HTTP version (Auto, HTTP/1.x, HTTP/2); Request timeout in ms (0 = never time out); Max response size in MB (0 = no limit); SSL certificate verification (on/off); SSL/TLS key log (write an SSLKEYLOGFILE for decrypting traffic in tools such as Wireshark); Use cookies (cookie jar on/off); Response format detection (Auto or force JSON); Language detection for raw bodies.
  - FR-APP-07-2 General > Working directory: path, "Read files outside working directory" toggle (F-REQ-09).
  - FR-APP-07-3 General > Headers: Send no-cache header (Cache-Control: no-cache); Send client token header (a random unique token per request, the equivalent of Postman-Token); Retain headers when clicking on links in a response; Automatically follow redirects.
  - FR-APP-07-4 General > User interface: Always open sidebar item in new tab; Always ask when closing unsaved tabs; Show icons with tab names; Two-pane view (response beside request instead of below); Variable autocomplete; Default documentation editor (Markdown or rich text).
  - FR-APP-07-5 General > Editor: Font family (comma-separated list, first available used); Font size in px; Indentation count; Indentation type (Space or Tab); Auto close brackets; Auto close quotes; Line wrap default; Show line numbers.
  - FR-APP-07-6 General > Application: Language of the interface; Autosave; Send anonymous usage data (off by default, GR-27); Show notification badge on app icon; Check for updates automatically; Hardware acceleration.
  - FR-APP-07-7 Data: import a full data dump (ZIP), export a full data dump, back up and restore the database (GR-20), show the database location, change the database location.
  - FR-APP-07-8 Certificates: CA certificates toggle and PEM file; client certificates list (F-NET-03).
  - FR-APP-07-9 Proxy: use system proxy; respect HTTP_PROXY, HTTPS_PROXY and NO_PROXY environment variables (both on by default); custom proxy (F-NET-02).
  - FR-APP-07-10 Update: current version, check now, release notes, automatic download toggle.
  - FR-APP-07-11 About: version, build, licence notices of third-party components, link to logs folder.
  - FR-APP-07-12 Add-ons: install or locate the CLI (F-CLI-01), the browser capture extension (F-CAP-02), the editor extension (F-INT-02).
  - FR-APP-07-13 Settings belong to the profile (or guest session, GR-09); "Reset to defaults" per tab.

### F-APP-08 Installation, update and system requirements

- **Status:** In scope
- **Postman reference:** `docs/getting-started/installation/install-app`, `update`, `system-requirements`, `troubleshoot`, `firewall`, `overview`.
- **Business purpose:** The product must be easy to install and keep current on every supported operating system, including restricted corporate machines.
- **Users:** All.
- **User stories:**
  - US-APP-08-1: As a user, I want to install API Client with the normal installer of my operating system.
  - US-APP-08-2: As a user, I want to be told about updates and install them without losing data.
  - US-APP-08-3: As an administrator, I want to know which network hosts the app contacts, so that I can allow them in a firewall.
- **Use case UC-APP-08: Update the app**
  - Main flow: 1) The app checks for a new version (if allowed). 2) It notifies the user with release notes. 3) The user accepts; the update downloads and installs at next restart. 4) On first start of the new version, the database migrates (GR-18).
  - Alternative: 2a) Automatic check is off: the user checks manually in Settings > Update. 3a) Update fails: the app shows the error and keeps the current version.
- **Functional requirements:**
  - FR-APP-08-1: Installers for Windows (x64, arm64), macOS (Apple silicon and Intel) and Linux (x64, arm64) in the platform-native formats; a portable archive.
  - FR-APP-08-2: The app must not require administrator rights for a per-user install.
  - FR-APP-08-3: Linux: no root needed to run; read/write access to the config folder; clear error if a required system library is missing.
  - FR-APP-08-4: Published minimum system requirements per operating system.
  - FR-APP-08-5: Documented list of hosts the app may contact (update server only) for firewall configuration; the app works fully when they are blocked.
  - FR-APP-08-6: Update troubleshooting messages: "Update failed", "Update not available", with next steps.

### F-APP-09 Troubleshooting and diagnostics

- **Status:** In scope
- **Postman reference:** `docs/getting-started/troubleshooting-inapp`, `docs/getting-started/installation/troubleshoot`.
- **Business purpose:** When something goes wrong, the user must be able to find out why without contacting support.
- **Users:** All, P8.
- **User stories:**
  - US-APP-09-1: As a user with a crash or a rendering problem, I want to find the logs and turn off hardware acceleration.
  - US-APP-09-2: As an advanced user, I want developer tools for the app window.
- **Use case:** UC-APP-09: Recover from a rendering problem. Actor: any user. Main flow: 1) The window renders incorrectly. 2) The user opens Help > Troubleshooting and turns hardware acceleration off. 3) The app asks to restart and restarts. 4) The window renders correctly. Alternative: 2a) The problem persists: the user opens the logs folder and exports diagnostics (FR-APP-09-3) for a bug report. Result: the app is usable or the problem is documented.
- **Functional requirements:**
  - FR-APP-09-1: Menu entries: open logs folder, show developer tools, toggle hardware acceleration (applies after restart), reset app window layout.
  - FR-APP-09-2: Logs rotate and never contain secrets (GR-28).
  - FR-APP-09-3: A diagnostics export (version, OS, settings without secrets, recent errors) the user can attach to a bug report.

### F-APP-10 Home and recent work

- **Status:** In scope (team widgets: Deferred (cloud))
- **Postman reference:** `docs/getting-started/basics/navigating-postman` (Home: Pick up where you left off, Needs your attention, Add Widgets).
- **Business purpose:** A landing page that brings the user back to what they were doing.
- **Users:** All.
- **User stories:**
  - US-APP-10-1: As a returning user, I want to see my recent elements and continue where I left off.
- **Use case:** UC-APP-10: Continue recent work. Actor: returning user. Main flow: 1) The user clicks Home. 2) Home lists recent elements, recent runs and items needing attention. 3) The user clicks a failed scheduled run. 4) Its results open. Result: the user resumes work in one click.
- **Functional requirements:**
  - FR-APP-10-1: Home shows recent elements, recent runs with their result, workspaces, and quick actions (new request, import, new collection).
  - FR-APP-10-2: "Needs your attention": failed scheduled runs, mocks that stopped with errors, folder-sync conflicts.

### F-APP-11 Multiple windows

- **Status:** In scope
- **Postman reference:** `docs/getting-started/basics/navigating-postman` (back/forward, desktop app).
- **Business purpose:** Users with several monitors compare two workspaces or a request and its documentation side by side.
- **Users:** P1, P3, P5, P6.
- **User stories:**
  - US-APP-11-1: As a user with two monitors, I want a second window showing another workspace, so that I can compare them side by side.
- **Use case:** UC-APP-11: Open a second window. Main flow: 1) File > New Window. 2) The new window opens on the same profile. 3) The user selects another workspace in it. 4) Saving a change in one window updates the other. Result: two independent views of the same data.
- **Functional requirements:**
  - FR-APP-11-1: New window from the menu; each window has its own workspace and tabs; the same profile can be open in several windows.
  - FR-APP-11-2: Changes saved in one window appear in the others without restart.

---

## 7. Profiles and workspaces

### F-ACC-01 Guest session

- **Status:** In scope
- **Postman reference:** `docs/getting-started/basics/using-api-client`, `docs/getting-started/basics/using-scratch-pad`, `docs/postman-cli/postman-cli-auth` ("Keep your work when you sign in"), `docs/postman-cli/postman-cli-authenticate-and-configure` (temporary sessions).
- **Business purpose:** Remove every barrier to the first use (BR-03) while being honest that the work is temporary. Postman's lightweight client restricts features without an account; API Client keeps every feature available and only restricts persistence.
- **Users:** P9 and anyone evaluating the tool; any user on a shared or temporary machine.
- **User stories:**
  - US-ACC-01-1: As a guest, I want to use every feature, so that I can evaluate the product completely.
  - US-ACC-01-2: As a guest, I want to be warned before my work disappears, so that I can keep it.
  - US-ACC-01-3: As a guest, I want to export my collections to files, so that I can keep them without a profile.
- **Use case UC-ACC-01: Close the app as a guest with work in the session**
  - Main flow: 1) The guest closes the app. 2) API Client shows: "Your guest session will be deleted. Sign in or create a profile to keep it." with Sign in, Create profile, Export, Discard, Cancel. 3) The guest chooses Discard. 4) The session is deleted and the app closes.
  - Alternative: 3a) Sign in or Create profile: F-ACC-04 runs, then the app closes. 3b) Export: the export dialog (F-IO-03) opens with every element selected; after export the dialog returns to step 2. 3c) Cancel: the app stays open.
  - Alternative: the app crashes or the computer shuts down during a guest session: on next start, API Client offers to recover the last guest session once; if declined, it is deleted.
- **Functional requirements:**
  - FR-ACC-01-1: A guest session is a temporary profile stored in the same SQLite database file as the real profiles (owner decision 2026-11-28). Its data is deleted when the session ends (GR-04); deleted content is overwritten on disk (SQLite secure delete), because a guest may store secrets. Leftover temporary profiles from a crash are detected at startup and handled as in FR-ACC-01-3.
  - FR-ACC-01-2: The guest banner (GR-06) is shown at all times.
  - FR-ACC-01-3: Crash recovery as described in the alternative flow.
  - FR-ACC-01-4: The CLI can run in a guest session (F-CLI-02); such a session ends when the command ends.

### F-ACC-02 Create a profile

- **Status:** In scope
- **Postman reference:** `docs/getting-started/installation/account/sign-up-for-postman`, `docs/postman-cli/postman-cli-auth` (`postman signup`).
- **Business purpose:** A profile is how a user keeps work between sessions.
- **Users:** All.
- **User stories:**
  - US-ACC-02-1: As a user, I want to create a profile with a name and password, so that my work is saved and private on this computer.
- **Use case UC-ACC-02: Create a profile**
  - Main flow: 1) The user chooses Create profile. 2) Enters display name, username, password and password confirmation; optionally an avatar. 3) API Client validates (username unique, password rules). 4) The profile is created and signed in. 5) If a guest session is active, F-ACC-04 runs.
  - Alternative: 3a) Validation fails: the field shows the reason.
- **Functional requirements:**
  - FR-ACC-02-1: Username unique (case-insensitive) within the database.
  - FR-ACC-02-2: Password minimum length 8 and a strength indicator; no maximum below 128 characters.
  - FR-ACC-02-3: A recovery key is generated and shown once at creation; it can reset the password (because the password protects encrypted data, GR-13, there is no other recovery).
  - FR-ACC-02-4: The first profile created becomes the default selection on the start screen.

### F-ACC-03 Sign in, sign out, switch profile

- **Status:** In scope
- **Postman reference:** `docs/getting-started/installation/account/manage` (switch between accounts), `docs/postman-cli/postman-cli-auth` (`login`, `logout`, `whoami`).
- **Business purpose:** Several people (or one person with separate personal and work contexts) can share one installation while keeping data separate.
- **Users:** All.
- **User stories:**
  - US-ACC-03-1: As a user, I want to sign in to my profile with my password.
  - US-ACC-03-2: As a user sharing a computer, I want to sign out so that others cannot see my work.
  - US-ACC-03-3: As a user with two profiles, I want to switch between them quickly.
- **Use case UC-ACC-03: Sign in**
  - Main flow: 1) The user selects a profile on the start screen or from Switch profile. 2) Enters the password. 3) API Client verifies it and unlocks the profile's encrypted data. 4) The main window opens with that profile's workspace and tabs.
  - Alternative: 3a) Wrong password: error; after 5 failures in a row, a delay increases between attempts. 3b) Forgotten password: "Use recovery key" resets the password (FR-ACC-02-3).
- **Functional requirements:**
  - FR-ACC-03-1: Sign out returns to the start screen; unsaved tabs are handled as in PR-05.
  - FR-ACC-03-2: Switch profile = sign out + sign in, from the profile menu.
  - FR-ACC-03-3: Optional automatic lock after N minutes of inactivity (off by default); unlocking needs the password.
  - FR-ACC-03-4: Option to use the operating system keychain to remember the profile key for "Stay signed in".

### F-ACC-04 Save the guest session into a profile

- **Status:** In scope
- **Postman reference:** `docs/getting-started/basics/using-api-client` (Moving from the lightweight API Client to a workspace; "Move Data"), `docs/getting-started/basics/using-scratch-pad` (Migrating data from the Scratch Pad), `docs/postman-cli/postman-cli-auth` (Keep your work when you sign in).
- **Business purpose:** Fulfils BR-03: the user decides late whether to keep work, and loses nothing by deciding late.
- **Users:** All guests.
- **User stories:**
  - US-ACC-04-1: As a guest who decides to keep my work, I want everything in my session saved into my profile when I sign in.
  - US-ACC-04-2: As a user signing into an existing profile, I want to choose what happens when my session has an element with the same name as one in my profile.
- **Use case UC-ACC-04: Sign in with a non-empty guest session**
  - Main flow: 1) The guest signs in or creates a profile. 2) API Client lists what the session contains (counts per element type). 3) The user chooses the target: an existing workspace or a new workspace named after the session date. 4) API Client copies every element, history, open tabs, and offers to keep session settings (GR-09). 5) Conflicts are presented one list, each with keep both / replace / skip, and an "apply to all" option. 6) The copy is written in one transaction. 7) The guest session is deleted.
  - Alternative: 6a) The copy fails: nothing is written, the guest session is kept, the error is shown.
- **Functional requirements:**
  - FR-ACC-04-1: Saving into a new profile re-assigns the temporary profile's data to the new profile in one transaction; saving into an existing profile moves the data into it with the conflict handling of GR-07. Vault secrets and other encrypted values are re-encrypted with the target profile's key.
  - FR-ACC-04-2: Conflict detection by element identifier, then by name within the same parent.
  - FR-ACC-04-3: A summary is shown after the copy (counts, conflicts resolved).

### F-ACC-05 Manage a profile

- **Status:** In scope
- **Postman reference:** `docs/getting-started/installation/account/manage`, `account/settings`, `postman-profile`.
- **Business purpose:** Keep a profile accurate and secure over time, and allow it to be removed.
- **Users:** All signed-in users.
- **User stories:**
  - US-ACC-05-1: As a user, I want to change my display name, avatar and password.
  - US-ACC-05-2: As a user leaving a shared computer, I want to delete my profile and all its data.
  - US-ACC-05-3: As a user moving to another computer, I want to export my whole profile and import it there.
- **Use case:** UC-ACC-05: Change the password. Main flow: 1) Profile menu > Profile settings > Security. 2) The user enters the current password and the new one twice. 3) API Client verifies the current password, re-encrypts the profile key and saves. Alternative: 3a) The current password is wrong: error, nothing changes. Result: the profile opens with the new password.
- **Functional requirements:**
  - FR-ACC-05-1: Edit display name, username (unique), avatar, "about me" text.
  - FR-ACC-05-2: Change password (requires the current password; re-encrypts the profile key).
  - FR-ACC-05-3: Regenerate the recovery key.
  - FR-ACC-05-4: Delete profile after typing the username to confirm; all of its data is removed from the database.
  - FR-ACC-05-5: Export profile to an encrypted archive file and import it on another installation (requires the profile password).
  - FR-ACC-05-6: List of active app sessions of the profile (windows, CLI sessions) with the ability to end them.

### F-ACC-06 Cloud accounts, sync across devices, two-factor authentication

- **Status:** Deferred (cloud)
- **Postman reference:** `docs/getting-started/basics/syncing`, `docs/getting-started/installation/account/settings` (two-factor authentication, notification preferences, active sessions, email change, password reset), `docs/getting-started/installation/account/sign-up-for-postman` (Google, GitHub, SSO sign-up), `docs/getting-started/postman-trials/*`.
- **Business purpose:** In Postman, an online account syncs the same work across devices and secures it with two-factor authentication and SSO.
- **Users:** All (future cloud users).
- **User stories:**
  - US-ACC-06-1: As a user with two computers, I want my work synced between them automatically.
  - US-ACC-06-2: As a security-conscious user, I want two-factor authentication on my account.
  - US-ACC-06-3: As a user, I want to sign up with Google, GitHub or my company SSO.
- **Use case:** UC-ACC-06 (future): Sync between two computers. Main flow: 1) The user signs in with the same cloud account on two computers. 2) A change saved on the first is uploaded. 3) The second shows the element as syncing, then synced. Alternative: 3a) Both changed the same element offline: conflict state and resolution. Result: both computers show the same data.
- **Functional requirements (for a future cloud service):**
  - FR-ACC-06-1: Account with email, password, email verification, password reset by email, change email.
  - FR-ACC-06-2: Sign up and sign in with Google, GitHub, SAML SSO.
  - FR-ACC-06-3: Two-factor authentication (authenticator app), turn on/off, recovery codes.
  - FR-ACC-06-4: Sync states per element: synced, syncing, offline, conflict; ability to turn sync off.
  - FR-ACC-06-5: Notification preferences (email, in-app).
  - FR-ACC-06-6: Active sessions list with remote sign-out.
- **Local equivalent in scope:** profile export/import (FR-ACC-05-5) and folder sync with Git (F-IO-04).

### F-WS-01 Local workspaces

- **Status:** In scope
- **Postman reference:** `docs/collaborating-in-postman/using-workspaces/overview`, `create-workspaces`, `internal-workspaces/manage-workspaces`, `internal-workspaces/use-workspaces`, `workspace-documents`.
- **Business purpose:** Separate unrelated work (projects, clients, products) so that each context shows only its own collections, environments and variables.
- **Users:** All.
- **User stories:**
  - US-WS-01-1: As a consultant with several clients, I want one workspace per client, so that I never call the wrong client's API.
  - US-WS-01-2: As a user, I want a workspace overview with a readme, so that I remember what the workspace is for.
- **Use case UC-WS-01: Create and switch workspaces**
  - Main flow: 1) Workspaces menu > Create workspace. 2) Name, optional description, optional template (blank, API testing, API design, mock-first). 3) Created and opened. 4) The user switches with the Workspaces menu, which lists recent and all workspaces with a filter.
- **Functional requirements:**
  - FR-WS-01-1: Create, rename, edit description, duplicate, delete (with confirmation and typed name), favourite, tag a workspace.
  - FR-WS-01-2: Workspace overview page: name, description, readme document (Markdown), pinned document, element counts, recent activity in the workspace.
  - FR-WS-01-3: Workspace documents: Markdown documents stored in the workspace, one can be pinned as the overview (Postman "workspace documents").
  - FR-WS-01-4: Workspace settings: default environment, theme colours (FR-APP-06-4), folder sync connection (F-IO-04).
  - FR-WS-01-5: Move or copy elements between workspaces.
  - FR-WS-01-6: Workspace templates as starting points.

### F-WS-02 Team, partner and public workspaces

- **Status:** Deferred (cloud)
- **Postman reference:** `docs/collaborating-in-postman/using-workspaces/internal-workspaces/overview`, `workspace-updates`, `partner-workspaces/*` (overview, setup, collaborate, manage, multipartner-workspaces, faq), `public-workspaces`, `docs/collaborating-in-postman/use-teams`, `docs/administration/roles-and-permissions`.
- **Business purpose:** In Postman, a team shares a workspace with roles (Admin, Editor, Viewer); partner workspaces include external companies; public workspaces publish APIs to the world.
- **Users:** P1, P3, P5, P6, team leads (future cloud users).
- **User stories:**
  - US-WS-02-1: As a team lead, I want a shared workspace where my team edits the same collections.
  - US-WS-02-2: As an API provider, I want a partner workspace where a customer's developers can try our API.
  - US-WS-02-3: As an API provider, I want a public workspace that anyone can fork.
- **Use case:** UC-WS-02 (future): Invite a teammate to a team workspace. Main flow: 1) The workspace admin clicks Invite. 2) Enters an email and a role (Editor). 3) The teammate accepts. 4) The teammate sees and edits the workspace's elements. Result: both work on the same collections.
- **Functional requirements (for a future cloud service):**
  - FR-WS-02-1: Workspace visibility: personal, private, team, partner, public; change visibility.
  - FR-WS-02-2: Workspace roles: Admin, Editor, Viewer; element roles (collection, environment, mock, monitor, flow).
  - FR-WS-02-3: Invite by email or link; request access; approve or deny.
  - FR-WS-02-4: Workspace updates (announcements) with replies.
  - FR-WS-02-5: Partner workspaces: invite partners, multi-partner mode, partner roles, partner notifications.
  - FR-WS-02-6: Public workspaces: public team profile, convert workspace to public, fork from public.
  - FR-WS-02-7: Teams: find, join, switch, leave teams.
- **Local equivalent in scope:** sharing through export files and folder sync with Git (F-IO-03, F-IO-04).

---

## 8. HTTP requests

### F-REQ-01 Create a request and choose its protocol

- **Status:** In scope (AI request: Deferred (AI), F-PROT-12)
- **Postman reference:** `docs/use/send-requests/create-requests/create-requests`, `request-basics`, `docs/use/send-requests/requests`, `docs/use/send-requests/protocols/protocols`; app 12.37.3 "New" dialog.
- **Business purpose:** The request is the unit of all work. Creating one must be immediate, and the same place must offer every protocol the user's APIs speak.
- **Users:** All.
- **User stories:**
  - US-REQ-01-1: As a developer, I want to open a new HTTP request in one click.
  - US-REQ-01-2: As a developer of event-driven systems, I want to create WebSocket, Socket.IO, MQTT, Kafka or gRPC requests from the same dialog.
  - US-REQ-01-3: As a user, I want to change the type of a request I have not saved yet.
- **Use case UC-REQ-01: Create a request**
  - Main flow: 1) The user clicks New (sidebar) or + (tab bar), or presses the shortcut. 2) The New dialog shows a grid: HTTP, GraphQL, gRPC, WebSocket, Socket.IO, MQTT, Kafka, MCP, Data, AI (deferred), and other element types: Collection, Environment, Specification, Mock, Simulation, Flow, Dataset, Workspace; a footer explains the highlighted type. 3) The user picks HTTP. 4) A new unsaved tab "Untitled Request" opens with GET and an empty URL.
  - Alternative: 2a) The user clicks + in the tab bar: a new tab of the default type (HTTP) opens directly. 4a) Before saving, the user uses "Switch request type" next to the name to change protocol; after saving, the protocol cannot change (Postman rule).
- **Functional requirements:**
  - FR-REQ-01-1: New dialog with the protocols and element types listed above, keyboard navigable, with a description of the selected item.
  - FR-REQ-01-2: "Add request" inside a collection or folder (context menu and hover +).
  - FR-REQ-01-3: Request header line: protocol icon, editable name (breadcrumb collection / folder / request when saved), Save button with dropdown (Save, Save As), Share/Export menu.
  - FR-REQ-01-4: Switch request type before first save.
  - FR-REQ-01-5: A request created from history, from a captured request, from an example or from a code import opens prefilled.

### F-REQ-02 URL and method

- **Status:** In scope
- **Postman reference:** `docs/use/send-requests/create-requests/request-basics` (Specify request URLs, Select request methods), `request-settings` (Encode your request URLs); app 12.37.3 method menu.
- **Business purpose:** The URL and method define the call. Editing them must be fast and forgiving: variables, path parameters and pasted commands must just work.
- **Users:** All.
- **User stories:**
  - US-REQ-02-1: As a developer, I want to type a URL with variables like `{{baseUrl}}/users/:id` and see variables highlighted.
  - US-REQ-02-2: As a developer, I want to paste a cURL command into the URL box and get a complete request.
  - US-REQ-02-3: As a developer of a non-standard API, I want to type a custom HTTP method.
- **Use case UC-REQ-02: Enter a URL**
  - Main flow: 1) The user types into the URL box. 2) Query parameters typed in the URL appear in the Params table, and vice versa. 3) Path parameters (`:name`) appear in a Path Variables table. 4) Variables (`{{name}}`) are highlighted: one colour if defined, another if undefined or empty; hovering shows value and scope.
  - Alternative: 1a) The user pastes a cURL command: API Client converts it into method, URL, headers, body and auth (F-REQ-11).
- **Functional requirements:**
  - FR-REQ-02-1: Method dropdown with GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS, each in its own colour; "Type a new method" for custom methods (any token), remembered in the list.
  - FR-REQ-02-2: URL box with autocomplete of previously used URLs and of variable names after `{{`.
  - FR-REQ-02-3: Two-way sync between URL query string and Params table.
  - FR-REQ-02-4: Path variables `:name` with a value and description table.
  - FR-REQ-02-5: Automatic URL encoding per component (path, query, userinfo) with a per-request switch "Encode URL automatically"; right-click "EncodeURIComponent" and "DecodeURIComponent" on selected text.
  - FR-REQ-02-6: Missing scheme defaults to `http://` and is shown.
  - FR-REQ-02-7: Variable hover card: value, scope, edit in place, link to the variable's scope.
  - FR-REQ-02-8: Right-click on selected text: "Set as variable" (choose scope, name) and "Set as vault secret".

### F-REQ-03 Query and path parameters

- **Status:** In scope
- **Postman reference:** `docs/use/send-requests/create-requests/parameters` (Send request parameters).
- **Business purpose:** Parameters are the most frequently changed part of a request; a table with enable switches lets the user try variations without retyping.
- **Users:** All.
- **User stories:**
  - US-REQ-03-1: As a tester, I want to switch a query parameter off without deleting it.
  - US-REQ-03-2: As a user with many parameters, I want to edit them as plain text.
- **Use case:** UC-REQ-03: Toggle a parameter. Main flow: 1) Params tab. 2) The user clears the checkbox of `page`. 3) The URL updates without `page`. 4) Sends. Alternative: 2a) The user switches to Bulk Edit, comments a line with `//`, and switches back. Result: the request is sent without the disabled parameter, which is kept for later.
- **Functional requirements:**
  - FR-REQ-03-1: Query Params table: enable checkbox, Key, Value, Description, row actions (delete, duplicate, move); a new empty row is always present.
  - FR-REQ-03-2: Bulk Edit toggle: edit as `key:value` lines, with `//` to disable a line; switch back to table view.
  - FR-REQ-03-3: Column visibility and width controls ("..." menu): show/hide Description.
  - FR-REQ-03-4: Parameters are not auto-encoded beyond FR-REQ-02-5; the user encodes manually with the right-click action.
  - FR-REQ-03-5: The Params tab title shows an indicator when any parameter is set.
  - FR-REQ-03-6: Typed parameters (type, required, enum, format, pattern, min/max) when the collection is typed (F-DES-06).

### F-REQ-04 Headers

- **Status:** In scope
- **Postman reference:** `docs/use/send-requests/create-requests/headers` (Configure request headers, Header presets, Autogenerated headers).
- **Business purpose:** Many APIs require specific headers. Presets save typing; showing generated headers removes the mystery of what is actually sent.
- **Users:** All.
- **User stories:**
  - US-REQ-04-1: As a developer, I want header names and common values to autocomplete.
  - US-REQ-04-2: As a developer, I want to save a group of headers as a preset and apply it to any request.
  - US-REQ-04-3: As a developer, I want to see the headers API Client adds automatically and override or disable them.
- **Use case UC-REQ-04: Override an autogenerated header**
  - Main flow: 1) Headers tab > show hidden headers. 2) The user sees autogenerated headers (e.g. User-Agent, Accept, Accept-Encoding, Connection, Host, Content-Type, Content-Length, Cache-Control, client token, Cookie, Authorization) with a reason on hover. 3) The user clears the checkbox of `User-Agent` and adds a header `User-Agent` with a new value. 4) The request is sent with the user's value.
  - Alternative: 3a) The header comes from Authorization, Body, Cookies or Settings: the hover card links to that place.
- **Functional requirements:**
  - FR-REQ-04-1: Headers table with enable checkbox, Key, Value, Description, Bulk Edit, count in the tab title.
  - FR-REQ-04-2: Autocomplete of standard header names and common values (for example `Content-Type` values).
  - FR-REQ-04-3: Presets dropdown: apply a preset; Manage Presets: add, edit, delete presets (name + key/value list). Presets belong to the profile.
  - FR-REQ-04-4: Hidden (autogenerated) headers view, each with its origin and how to change it.
  - FR-REQ-04-5: Duplicate header entries: an indicator shows which one wins (user-added headers take priority).
  - FR-REQ-04-6: Content-Length and Content-Type are calculated from the body at send time unless overridden.

### F-REQ-05 Request body

- **Status:** In scope
- **Postman reference:** `docs/use/send-requests/create-requests/parameters` (Form data, URL-encoded, Raw data, Binary data, GraphQL); app 12.37.3 Body tab.
- **Business purpose:** Write operations need a body in the format the API expects; the client must build each format correctly, including files and multipart.
- **Users:** All; P1, P2, P7 most.
- **User stories:**
  - US-REQ-05-1: As a developer, I want to send JSON with syntax highlighting and validation.
  - US-REQ-05-2: As a developer, I want to upload a file as multipart form data.
  - US-REQ-05-3: As a developer, I want to send a raw binary file.
  - US-REQ-05-4: As a developer, I want to send a GraphQL query and variables over HTTP.
- **Use case UC-REQ-05: Send multipart form data with a file**
  - Main flow: 1) Body > form-data. 2) The user adds key `avatar`, switches its type from Text to File, and selects a file. 3) Adds key `name` (Text). 4) Sends. API Client sets `Content-Type: multipart/form-data; boundary=...` automatically.
  - Alternative: 2a) The file is outside the working directory and reading outside is off: API Client warns and offers to copy the file into the working directory (F-REQ-09).
- **Functional requirements:**
  - FR-REQ-05-1: Body modes: none (default), form-data, x-www-form-urlencoded, raw, binary, GraphQL.
  - FR-REQ-05-2: form-data rows: enable, key, type (Text or File), value or file(s) (multiple files per key allowed), content type per row (optional), description; bulk edit.
  - FR-REQ-05-3: x-www-form-urlencoded rows: enable, key, value, description; bulk edit; values encoded at send.
  - FR-REQ-05-4: raw with a language selector: Text, JavaScript, JSON, HTML, XML; the selection sets Content-Type unless overridden; editor with syntax highlighting, folding, bracket matching, Beautify, and JSON validation with comments-allowed mode.
  - FR-REQ-05-5: binary: select one file; no Content-Type is set automatically.
  - FR-REQ-05-6: GraphQL body: Query editor and Variables (JSON) editor, schema-based autocomplete when a schema is fetched by introspection or linked.
  - FR-REQ-05-7: "This request does not have a body" hint for mode none.
  - FR-REQ-05-8: Variables are resolved inside every body mode, including file paths.
  - FR-REQ-05-9: Typed body properties (type, format, required, deprecated, default, enum, pattern, min/max length or value, description) when the collection is typed (F-DES-06).

### F-REQ-06 Request settings

- **Status:** In scope
- **Postman reference:** `docs/use/send-requests/create-requests/request-settings`, `docs/use/send-requests/response-data/troubleshooting-api-requests` (Debugging by HTTP version); app 12.37.3 Settings tab (13 options).
- **Business purpose:** Some APIs and test cases need behaviour different from the defaults: a specific HTTP version, no redirect, a legacy cipher. Per-request settings make those cases possible without changing global settings.
- **Users:** P1, P8.
- **User stories:**
  - US-REQ-06-1: As a security tester, I want to disable certain TLS versions for one request.
  - US-REQ-06-2: As a developer, I want one request not to follow redirects, so that I can inspect the 302.
- **Use case:** UC-REQ-06: Inspect a redirect. Main flow: 1) Request > Settings. 2) The user turns off Automatically follow redirects. 3) Sends. 4) The response shows the 302 and its Location header. Result: the redirect itself can be tested; the global default is unchanged.
- **Functional requirements:** Each setting shows its description and, where it has a global default, "Default: Settings" with a link.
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

### F-REQ-07 Send, cancel and download

- **Status:** In scope
- **Postman reference:** `docs/use/send-requests/create-requests/request-basics` (Send a request); app 12.37.3 Send menu.
- **Business purpose:** The core action. It must be cancellable, and large responses must be savable directly to disk.
- **Users:** All.
- **User stories:**
  - US-REQ-07-1: As a user, I want to cancel a request that is taking too long.
  - US-REQ-07-2: As a user downloading a large file, I want to send and save the response directly to a file.
- **Use case UC-REQ-07: Send a request**
  - Main flow: 1) The user clicks Send. 2) API Client resolves variables, runs pre-request scripts (collection, folder, request), builds auth, applies settings, and sends. 3) The button becomes Cancel while waiting. 4) The response arrives; post-response scripts run; the response pane shows the result (F-RES-01); a history entry is added (F-HIS-01); the Console logs the request (F-SCR-09).
  - Alternative: 2a) A pre-request script throws: the request is not sent; the error appears in the response pane and Console. 3a) The user clicks Cancel: the request is aborted, the pane says "Request cancelled". 4a) Network error (DNS, refused, TLS, timeout): the pane explains the error with suggestions (F-RES-01).
- **Functional requirements:**
  - FR-REQ-07-1: Send button with split menu: Send, Send and Download.
  - FR-REQ-07-2: Cancel while in flight.
  - FR-REQ-07-3: Send shortcut (Ctrl/Cmd+Enter).
  - FR-REQ-07-4: Requests can be sent while other requests are in flight in other tabs.

### F-REQ-08 Save, organise and reuse requests

- **Status:** In scope
- **Postman reference:** `docs/use/send-requests/create-requests/request-basics` (Reuse your requests: Copy, Paste, Ctrl+Drag), `docs/use/use-collections/add-requests-to-collections`.
- **Business purpose:** A request becomes valuable when saved where the team (or the user later) finds it.
- **Users:** All.
- **User stories:**
  - US-REQ-08-1: As a user, I want to save a request with a name and description into a collection or folder.
  - US-REQ-08-2: As a user, I want to copy a request to another collection and paste it.
  - US-REQ-08-3: As a user, I want changes saved automatically.
- **Use case UC-REQ-08: Save a new request**
  - Main flow: 1) Ctrl/Cmd+S on an unsaved request. 2) Dialog: request name, description, target collection/folder tree with search and "New collection" / "New folder". 3) Save. 4) The tab title and sidebar update.
- **Functional requirements:**
  - FR-REQ-08-1: Save, Save As (copy to another location with a new name).
  - FR-REQ-08-2: Autosave setting (FR-APP-07-6).
  - FR-REQ-08-3: Copy, Paste, Paste as copy; Ctrl/Cmd+Drag to copy instead of move; Duplicate.
  - FR-REQ-08-4: Rename inline (double-click), delete (with undo), move by drag and drop.
  - FR-REQ-08-5: Request documentation pane (Markdown description) accessible from the request.
  - FR-REQ-08-6: Request info: ID, created, last modified, created by (profile).

### F-REQ-09 Working directory and file references

- **Status:** In scope
- **Postman reference:** `docs/getting-started/installation/settings/working-directory`, `docs/use/send-requests/create-requests/test-data`.
- **Business purpose:** Requests that upload files must keep working when the collection moves to another machine or to CI. A working directory with relative paths makes that possible; a permission switch protects the user from collections that read arbitrary files.
- **Users:** P1, P3, P4, P8.
- **User stories:**
  - US-REQ-09-1: As a user sharing a collection through Git, I want file paths stored relative to a working directory, so that the request works on my colleague's machine.
  - US-REQ-09-2: As a security-conscious user, I want imported collections to be unable to read files outside my working directory unless I allow it.
- **Use case:** UC-REQ-09: Attach a file that travels with the collection. Main flow: 1) In a form-data row the user selects a file inside the working directory. 2) API Client stores the relative path. 3) The collection is committed to Git and a colleague with the same working directory layout sends it successfully. Alternative: 1a) The file is outside the working directory: warning, offer to copy it in or embed it (FR-REQ-09-4). Result: the request is portable.
- **Functional requirements:**
  - FR-REQ-09-1: Default working directory per OS (for example `~/ApiClient/files`), changeable in Settings.
  - FR-REQ-09-2: Selecting a file inside the working directory stores a relative path; outside it stores an absolute path and shows a warning.
  - FR-REQ-09-3: "Read files outside working directory" toggle, off by default; when off, requests referencing outside files fail with a clear message.
  - FR-REQ-09-4: Option to embed a file in the database (GR-19) so the request carries its file; embedded files are listed and manageable in Settings > Data ("test data files"), replacing Postman's "upload test data to your team".
  - FR-REQ-09-5: The CLI accepts `--working-dir` and `--no-insecure-file-read` (F-CLI-03).

### F-REQ-10 Code snippets

- **Status:** In scope
- **Postman reference:** `docs/use/send-requests/create-requests/generate-code-snippets`; app 12.37.3 Code snippet panel.
- **Business purpose:** After a request works in the client, the developer needs the same call in their application code. Generating it removes translation errors.
- **Users:** P1, P2, P7.
- **User stories:**
  - US-REQ-10-1: As a developer, I want the current request as Python Requests code, with variables resolved, so that I can paste it into my program.
- **Use case UC-REQ-10: Generate a snippet**
  - Main flow: 1) Right sidebar > Code. 2) Choose language/library. 3) The snippet updates live as the request changes. 4) Copy.
  - Alternative: 2a) The user opens snippet settings (indentation, trim body, follow redirects, timeout, include cookies) for the chosen language.
- **Functional requirements:**
  - FR-REQ-10-1: Targets (language — library): C — libcurl; C# — HttpClient, RestSharp; cURL; Dart — dio, http; Go — net/http; HTTP raw; Java — OkHttp, Unirest; JavaScript — Fetch, jQuery, XHR; Kotlin — OkHttp; Node.js — Axios, Native, Request, Unirest; Objective-C — NSURLSession; OCaml — Cohttp; PHP — cURL, Guzzle, HTTP_Request2, pecl_http; API Client CLI; PowerShell — Invoke-RestMethod; Python — http.client, Requests; R — httr, RCurl; Ruby — Net::HTTP; Rust — reqwest; Shell — HTTPie, wget; Swift — URLSession.
  - FR-REQ-10-2: Variables resolved with current values; secrets masked unless the user reveals them.
  - FR-REQ-10-3: Stored cookies for the domain included (observed behaviour).
  - FR-REQ-10-4: Per-language settings; last language remembered.
  - FR-REQ-10-5: gRPC requests generate a grpcurl command; other protocols show the closest equivalent or "not available".

### F-REQ-11 cURL import and export

- **Status:** In scope
- **Postman reference:** `docs/getting-started/importing-and-exporting/importing-data` (Import and convert cURL commands; Convert a Postman request to a cURL command).
- **Business purpose:** cURL is the lingua franca of API examples in documentation and browser developer tools; moving in and out of it must be one action.
- **Users:** P1, P2, P7, P9.
- **User stories:**
  - US-REQ-11-1: As a developer, I want to paste "Copy as cURL" from my browser and get the request.
  - US-REQ-11-2: As a developer, I want to copy any request as a cURL command.
- **Use case:** UC-REQ-11: Import a cURL command. Main flow: 1) The user copies a request as cURL from the browser developer tools. 2) Pastes it into the URL box. 3) API Client fills method, URL, headers, body and auth. 4) Sends. Alternative: 3a) Some options are not supported: a warning lists them. Result: the browser's request is reproducible in API Client.
- **Functional requirements:**
  - FR-REQ-11-1: Import cURL from the Import dialog (raw text), from paste into the URL box, and from the CLI.
  - FR-REQ-11-2: Supported cURL options include method, headers, data variants (`-d`, `--data-raw`, `--data-binary`, `--data-urlencode`), form (`-F`), user (`-u`), cookies (`-b`), compressed, insecure (`-k`), location (`-L`), and both Bash and Windows CMD quoting.
  - FR-REQ-11-3: Unsupported options are listed in a warning after import.
  - FR-REQ-11-4: Export to cURL through Code snippets and a "Copy as cURL" context-menu action.

---

## 9. Authorization and certificates

### F-AUTH-01 Authorization framework

- **Status:** In scope
- **Postman reference:** `docs/use/send-requests/authorization/authorization`, `authorization-types`, `specifying-authorization-details`.
- **Business purpose:** Authentication is the hardest part of calling most APIs. Defining it once on a collection or folder and letting requests inherit it removes repetition and mistakes.
- **Users:** All.
- **User stories:**
  - US-AUTH-01-1: As a developer, I want to set the auth once on the collection and have every request inherit it.
  - US-AUTH-01-2: As a developer, I want one request to override the inherited auth with No Auth to test the 401.
  - US-AUTH-01-3: As a developer, I want to see the exact headers or parameters the auth will add.
- **Use case UC-AUTH-01: Inherit auth**
  - Main flow: 1) The user sets Bearer Token on the collection. 2) A request's Authorization tab shows "Inherit auth from parent" by default and names the parent that provides it. 3) Sending adds `Authorization: Bearer ...`.
  - Alternative: 2a) The user selects another type on the request: it overrides the parent. 2b) "Edit in parent" opens the parent's auth.
- **Functional requirements:**
  - FR-AUTH-01-1: Auth type dropdown on requests, folders and collections: Inherit auth from parent (requests and folders), No Auth, API Key, Bearer Token, JWT Bearer, Basic Auth, Digest Auth, OAuth 1.0, OAuth 2.0, Hawk Authentication, AWS Signature, NTLM Authentication, Akamai EdgeGrid, ASAP (Atlassian).
  - FR-AUTH-01-2: Every field accepts variables and vault secrets.
  - FR-AUTH-01-3: Generated headers or parameters appear in the hidden headers view (FR-REQ-04-4) with origin "Authorization".
  - FR-AUTH-01-4: A help text and link per auth type.
  - FR-AUTH-01-5: Auth helper fields that hold secrets are masked with a reveal toggle.
  - FR-AUTH-01-6: Auth is available for every protocol that supports it (HTTP, GraphQL, gRPC, WebSocket, Socket.IO, MQTT, Kafka, SOAP, MCP).

### F-AUTH-02 API Key

- **Status:** In scope
- **Postman reference:** `authorization-types` (API key).
- **Business purpose:** The simplest and most common API auth.
- **Users:** All.
- **User story:** US-AUTH-02-1: As a developer, I want to send my key in a header or the query string by choosing where.
- **Use case:** UC-AUTH-02: Send an API key in a header. Main flow: 1) Authorization > API Key. 2) Key `X-API-Key`, Value `{{apiKey}}`, Add to Header. 3) Send; the header is added. Alternative: 2a) Add to Query Params: the key is appended to the URL. Result: authenticated call without typing headers.
- **Functional requirements:** FR-AUTH-02-1: Fields Key, Value, Add to (Header or Query Params).

### F-AUTH-03 Basic Auth

- **Status:** In scope
- **Postman reference:** `authorization-types` (Basic auth).
- **Business purpose:** Basic authentication is still common for internal and legacy APIs; encoding credentials correctly by hand is error-prone.
- **Users:** All.
- **User story:** US-AUTH-03-1: As a developer, I want username and password encoded into the Authorization header automatically.
- **Use case:** UC-AUTH-03: Use Basic Auth. Main flow: 1) Authorization > Basic Auth. 2) Username and Password (or variables). 3) Send; the Authorization header carries the Base64-encoded credentials. Result: authenticated call.
- **Functional requirements:** FR-AUTH-03-1: Username, Password; header `Authorization: Basic base64(username:password)`.

### F-AUTH-04 Bearer Token

- **Status:** In scope
- **Postman reference:** `authorization-types` (Bearer token).
- **Business purpose:** Token-based APIs (OAuth access tokens, JWTs, personal access tokens) expect a Bearer header; storing the token in one field (or a variable) avoids pasting headers into every request.
- **Users:** All.
- **User story:** US-AUTH-04-1: As a developer, I want to paste a token and have it sent as a Bearer header.
- **Use case:** UC-AUTH-04: Use a Bearer token. Main flow: 1) Authorization > Bearer Token. 2) Token `{{accessToken}}`. 3) Send; `Authorization: Bearer <token>` is added. Result: authenticated call; the token changes in one place.
- **Functional requirements:** FR-AUTH-04-1: Token field; header `Authorization: Bearer <token>`.

### F-AUTH-05 JWT Bearer

- **Status:** In scope
- **Postman reference:** `authorization-types` (JWT bearer).
- **Business purpose:** APIs that require a self-signed JWT force developers to write signing code; generating it in the client removes that step.
- **Users:** P1, P7.
- **User story:** US-AUTH-05-1: As a developer, I want API Client to sign a JWT from a JSON payload with my secret or private key on every send.
- **Use case:** UC-AUTH-05: Sign a JWT per request. Main flow: 1) Authorization > JWT Bearer. 2) Algorithm RS256, private key file, payload JSON with `{{$timestamp}}`. 3) Send; a fresh signed token is added to the header. Alternative: 2a) HS256 with a secret, Base64 option. Result: the API accepts the self-signed token.
- **Functional requirements:**
  - FR-AUTH-05-1: Add JWT token to: Request Header or Query Param.
  - FR-AUTH-05-2: Algorithm: HS256, HS384, HS512, RS256, RS384, RS512, ES256, ES384, ES512, PS256, PS384, PS512.
  - FR-AUTH-05-3: Secret (HS) with "Secret Base64 encoded" option; Private key (RS, ES, PS) from file or text in PKCS #8 format.
  - FR-AUTH-05-4: Payload editor (JSON) with variables.
  - FR-AUTH-05-5: Advanced: request header prefix (default `Bearer`), query parameter name, JWT headers (JSON) merged with algorithm headers.

### F-AUTH-06 Digest Auth

- **Status:** In scope
- **Postman reference:** `docs/use/send-requests/authorization/digest-auth`.
- **Business purpose:** Legacy and embedded-device APIs use Digest; computing it by hand is impractical.
- **Users:** P1, P7, P8.
- **User story:** US-AUTH-06-1: As a developer, I want API Client to complete the Digest challenge automatically.
- **Use case:** UC-AUTH-06: Complete a Digest challenge. Main flow: 1) Authorization > Digest Auth with username and password. 2) Send. 3) The server returns 401 with `WWW-Authenticate`. 4) API Client computes the digest and retries automatically. 5) 200 is shown. Alternative: 4a) Retrying is disabled: the user fills the advanced fields and sends manually. Result: authenticated call.
- **Functional requirements:**
  - FR-AUTH-06-1: Username, Password; advanced: Realm, Nonce, Algorithm (MD5 and SHA family, as documented by Postman; the session variants of RFC 7616 are included), qop, Nonce Count, Client Nonce, Opaque.
  - FR-AUTH-06-2: Option "Disable retrying the request": by default API Client sends, reads the `WWW-Authenticate` challenge, and retries with the computed digest.

### F-AUTH-07 OAuth 1.0

- **Status:** In scope
- **Postman reference:** `docs/use/send-requests/authorization/oauth-10`.
- **Business purpose:** Some established APIs still require OAuth 1.0 signatures, which involve nonces, timestamps and HMAC or RSA signing that cannot reasonably be computed by hand.
- **Users:** P1, P7.
- **User story:** US-AUTH-07-1: As a developer integrating an OAuth 1.0 API (e.g. a legacy social API), I want signatures computed for me.
- **Use case:** UC-AUTH-07: Sign with OAuth 1.0. Main flow: 1) Authorization > OAuth 1.0, HMAC-SHA1. 2) Consumer key and secret, access token and secret. 3) Send; the Authorization header carries the signature. Result: the provider accepts the call.
- **Functional requirements:**
  - FR-AUTH-07-1: Add authorization data to: Request Headers, Request Body / URL.
  - FR-AUTH-07-2: Signature method: HMAC-SHA1, HMAC-SHA256, HMAC-SHA512, RSA-SHA1, RSA-SHA256, RSA-SHA512, PLAINTEXT.
  - FR-AUTH-07-3: Consumer Key, Consumer Secret, Access Token, Token Secret (HMAC/PLAINTEXT); Private Key (RSA).
  - FR-AUTH-07-4: Advanced: Callback URL, Verifier, Timestamp, Nonce, Version (1.0), Realm, Include body hash, Add empty parameters to signature, Encode the parameters in the Authorization header.

### F-AUTH-08 OAuth 2.0

- **Status:** In scope (sharing tokens with a team: Deferred (cloud))
- **Postman reference:** `docs/use/send-requests/authorization/oauth-20`.
- **Business purpose:** OAuth 2.0 is the dominant API authorization standard; obtaining and refreshing tokens is a multi-step browser flow the client must automate.
- **Users:** P1, P2, P7, P8.
- **User stories:**
  - US-AUTH-08-1: As a developer, I want to get a token with the authorization code flow and PKCE by logging in through my browser.
  - US-AUTH-08-2: As a developer, I want the token refreshed automatically when it expires.
  - US-AUTH-08-3: As a developer, I want to manage the tokens I obtained (use, delete, see expiry).
- **Use case UC-AUTH-08: Get a token with authorization code + PKCE**
  - Main flow: 1) Auth type OAuth 2.0, grant type Authorization Code (With PKCE). 2) The user fills Auth URL, Access Token URL, Client ID, Client Secret (optional), Scope, State, Code challenge method. 3) Clicks Get New Access Token. 4) API Client opens the authorization page in the system browser (or an embedded window, per option) and listens on the callback URL. 5) After the user logs in and consents, API Client exchanges the code for tokens. 6) The token manager shows the new token; the user clicks Use Token. 7) Requests send it as configured.
  - Alternative: 5a) The provider returns an error: shown with the provider's error description. 6a) Auto-refresh is on: when the token expires, API Client uses the refresh token before the next send.
- **Functional requirements:**
  - FR-AUTH-08-1: Add auth data to: Request Headers or Request URL; Header prefix (default `Bearer`).
  - FR-AUTH-08-2: Current token selector, token value field, token type (Access token, ID token).
  - FR-AUTH-08-3: Configure New Token: Token Name; Grant type: Authorization Code, Authorization Code (With PKCE), Implicit, Password Credentials, Client Credentials; Callback URL with "Authorize using browser"; Auth URL; Access Token URL; Client ID; Client Secret; Code Challenge Method (SHA-256, Plain) and Code Verifier; Username and Password (password grant); Scope; State; Client Authentication (Send as Basic Auth header, Send client credentials in body).
  - FR-AUTH-08-4: Advanced: Refresh Token URL; custom parameters for Auth Request, Token Request and Refresh Request (key, value, send in URL / body / header); audience and resource.
  - FR-AUTH-08-5: Get New Access Token; token manager (list, details, expiry countdown, use, delete, delete expired).
  - FR-AUTH-08-6: Auto-refresh token toggle; Share token (Deferred (cloud)).
  - FR-AUTH-08-7: Tokens are stored as secrets (GR-13) and excluded from exports by default.

### F-AUTH-09 Hawk Authentication

- **Status:** In scope
- **Postman reference:** `docs/use/send-requests/authorization/hawk-authentication`.
- **Business purpose:** Hawk is a MAC-based HTTP authentication scheme used by some APIs; it requires a per-request MAC that the client must compute.
- **Users:** P1, P7.
- **User stories:**
  - US-AUTH-09-1: As a developer, I want Hawk headers computed from my ID and key on every request.
- **Use case:** UC-AUTH-09: Use Hawk. Main flow: 1) Authorization > Hawk Authentication. 2) Hawk Auth ID, Key, Algorithm. 3) Send; the Hawk Authorization header is generated. Result: authenticated call.
- **Functional requirements:** FR-AUTH-09-1: Hawk Auth ID, Hawk Auth Key, Algorithm (the hash used for the MAC, at least sha256 and sha1); advanced: User, Nonce, ext, app, dlg, Timestamp, Include payload hash.

### F-AUTH-10 AWS Signature

- **Status:** In scope
- **Postman reference:** `docs/use/send-requests/authorization/aws-signature`.
- **Business purpose:** Calling AWS APIs (and AWS-signed gateways) needs Signature Version 4 on every request.
- **Users:** P1, P4, P7.
- **User stories:**
  - US-AUTH-10-1: As a developer, I want AWS SigV4 signing done for me so that I can call AWS services and IAM-protected gateways.
- **Use case:** UC-AUTH-10: Call an AWS API. Main flow: 1) Authorization > AWS Signature. 2) Access key, secret key, region, service, optional session token (as secrets). 3) Send; signed headers are added. Result: AWS accepts the request.
- **Functional requirements:** FR-AUTH-10-1: Add authorization data to: Request Headers or Request URL; AccessKey, SecretKey; advanced: AWS Region (default `us-east-1`), Service Name, Session Token.

### F-AUTH-11 NTLM Authentication

- **Status:** In scope
- **Postman reference:** `docs/use/send-requests/authorization/ntlm-authentication`.
- **Business purpose:** Windows-integrated enterprise services authenticate with NTLM; the handshake needs several round trips the client must handle.
- **Users:** P1, P7 (enterprise environments).
- **User stories:**
  - US-AUTH-11-1: As an enterprise developer, I want to call an NTLM-protected service with my domain credentials.
- **Use case:** UC-AUTH-11: Use NTLM. Main flow: 1) Authorization > NTLM with username, password, domain, workstation. 2) Send; API Client performs the NTLM handshake and retries. Alternative: retrying disabled: the user completes the exchange manually. Result: authenticated call.
- **Functional requirements:** FR-AUTH-11-1: Username, Password; advanced: Domain, Workstation; option to disable retrying the request; marked Beta in Postman 12.37.3.

### F-AUTH-12 Akamai EdgeGrid

- **Status:** In scope
- **Postman reference:** `docs/use/send-requests/authorization/akamai-edgegrid`.
- **Business purpose:** APIs behind Akamai require EdgeGrid request signing; doing it by hand is impractical.
- **Users:** P1, P7, P4.
- **User stories:**
  - US-AUTH-12-1: As a developer, I want EdgeGrid signing from my Akamai client credentials.
- **Use case:** UC-AUTH-12: Call an Akamai API. Main flow: 1) Authorization > Akamai EdgeGrid. 2) Access token, client token, client secret (as secrets). 3) Send; the EdgeGrid Authorization header is generated. Result: authenticated call.
- **Functional requirements:** FR-AUTH-12-1: Access Token, Client Token, Client Secret (from the Akamai client registration); the optional fields defined by the EdgeGrid signing specification are available under Advanced and generated automatically when empty.

### F-AUTH-13 ASAP (Atlassian)

- **Status:** In scope
- **Postman reference:** `docs/use/send-requests/authorization/atlassian`.
- **Business purpose:** Services that use Atlassian's ASAP protocol authenticate service-to-service with short-lived signed JWTs.
- **Users:** P1, P7.
- **User stories:**
  - US-AUTH-13-1: As a developer of a service integrated with ASAP, I want the ASAP token generated from my issuer, key ID and private key.
- **Use case:** UC-AUTH-13: Use ASAP. Main flow: 1) Authorization > ASAP. 2) Algorithm, issuer, audience, key ID, private key. 3) Send; a signed token is added. Result: authenticated call.
- **Functional requirements:** FR-AUTH-13-1: Algorithm (RS256/384/512, PS256/384/512, ES256/384/512), Issuer, Audience, Key ID, Private key (file or text); advanced: Subject, Additional claims (JSON), Expiry in seconds (default one hour).

### F-AUTH-14 Guided Auth for public APIs

- **Status:** Deferred (cloud)
- **Postman reference:** `docs/use/send-requests/authorization/authentication-for-public-apis`, `docs/publishing-your-api/setting-up-authentication-for-public-apis`.
- **Business purpose:** In Postman, API publishers configure a guided authentication flow so consumers of their public API get a working token in a few clicks.
- **Users:** API publishers (P6) and API consumers (P2, P7) — future.
- **User stories:**
  - US-AUTH-14-1: As an API consumer, I want a guided flow that gets me a working token for a public API without reading its auth documentation.
- **Use case:** UC-AUTH-14 (future): A consumer opens a public API in a public workspace, follows the guided auth steps (sign in to the provider, consent), and the token is stored in their environment.
- **Functional requirements (future):** FR-AUTH-14-1: Publisher defines auth setup (API key or OAuth 2.0) for a public workspace with domain verification. FR-AUTH-14-2: Consumer follows a step-by-step wizard and the token is stored in their environment.

### F-NET-03 Certificates (CA and client)

- **Status:** In scope
- **Postman reference:** `docs/use/send-requests/authorization/certificates`, `docs/getting-started/installation/settings/certificates`.
- **Business purpose:** Internal APIs often use a private certificate authority, and mutual TLS requires a client certificate per host.
- **Users:** P1, P8, enterprise developers.
- **User stories:**
  - US-NET-03-1: As a developer, I want to add my company CA so that HTTPS to internal hosts verifies.
  - US-NET-03-2: As a developer, I want a client certificate used automatically for one host and port.
- **Use case UC-NET-03: Add a client certificate**
  - Main flow: 1) Settings > Certificates > Add Certificate. 2) Host (with optional port; wildcard subdomains allowed), CRT file, KEY file or PFX file, passphrase. 3) Saved. 4) Requests to that host present the certificate; the Console shows which certificate was used.
- **Functional requirements:**
  - FR-NET-03-1: CA certificates toggle and a PEM file (may contain several certificates).
  - FR-NET-03-2: Client certificates list: host, port, CRT, KEY or PFX, passphrase (secret); edit, remove.
  - FR-NET-03-3: Certificate details viewable from the response network information.
  - FR-NET-03-4: Troubleshooting messages for common certificate errors (unknown CA, hostname mismatch, expired).

---

## 10. Other protocols

### F-PROT-01 GraphQL client

- **Status:** In scope
- **Postman reference:** `docs/use/send-requests/protocols/graphql/graphql-overview`, `graphql-client-first-request`, `graphql-client-interface`, `graphql-http`.
- **Business purpose:** GraphQL APIs are explored through their schema; a client that loads the schema and lets the user build queries by clicking removes the need to read the schema by hand.
- **Users:** P1, P2.
- **User stories:**
  - US-PROT-01-1: As a front-end developer, I want the schema loaded automatically by introspection so that I can browse types and fields.
  - US-PROT-01-2: As a developer, I want to build a query by ticking fields in a schema explorer.
  - US-PROT-01-3: As a developer, I want several operations in one request and choose which to run.
- **Use case UC-PROT-01: Run a GraphQL query**
  - Main flow: 1) New > GraphQL. 2) Enter the endpoint URL. 3) API Client introspects the schema and shows the schema explorer. 4) The user ticks fields and arguments; the query editor updates. 5) Optionally fills the Variables editor. 6) Clicks Query. 7) Response shows data, errors, headers, tests.
  - Alternative: 3a) Introspection is disabled on the server: the user links a schema file or specification (Schema tab), or works without a schema. 6a) Several operations exist: a dropdown selects the operation; a subscription operation opens a live stream of messages.
- **Functional requirements:**
  - FR-PROT-01-1: Request tabs: Query (schema explorer, query editor, variables editor), Authorization, Headers, Scripts, Settings, Schema (introspection, select a specification, import a schema file), Docs (generated from the schema, editable descriptions).
  - FR-PROT-01-2: Query editor with schema-aware autocomplete, validation, formatting (prettify), and a field-level documentation hover.
  - FR-PROT-01-3: Operation types: query, mutation, subscription (over WebSocket, graphql-ws and subscriptions-transport-ws protocols).
  - FR-PROT-01-4: Multiple operations in one document with an operation selector on the Query button.
  - FR-PROT-01-5: Response: Body (Pretty, Raw), Headers, Test Results (Passed, Skipped, Failed); multiple responses for subscriptions as a message stream.
  - FR-PROT-01-6: Right sidebar: Variables in request, Code snippet, Info, Documentation.
  - FR-PROT-01-7: GraphQL over a plain HTTP request is also possible (body mode GraphQL, F-REQ-05; or JSON body with `query` and `variables`; or `Content-Type: application/graphql`).

### F-PROT-02 gRPC client

- **Status:** In scope
- **Postman reference:** `docs/use/send-requests/protocols/grpc/grpc-client-overview`, `first-grpc-request`, `grpc-request-interface`, `using-service-definition`, `understanding-grpc-types`, `scripting-in-grpc-request`, `test-examples`, `using-grpc-examples`, `using-grpc-mock`.
- **Business purpose:** gRPC services are binary and contract-driven; a client must load the contract (reflection or `.proto`), let the user compose messages in JSON, and handle the four call patterns including streams.
- **Users:** P1, P10.
- **User stories:**
  - US-PROT-02-1: As a back-end developer, I want to load methods by server reflection or from my `.proto` files.
  - US-PROT-02-2: As a developer, I want to compose the request message in JSON with an example generated from the message type.
  - US-PROT-02-3: As a developer, I want to work with client, server and bidirectional streams, sending messages and ending the stream.
  - US-PROT-02-4: As a tester, I want to assert on status code, metadata, trailers and messages.
- **Use case UC-PROT-02: Invoke a server-streaming method**
  - Main flow: 1) New > gRPC. 2) Server URL (`grpc://` or `grpcs://`, TLS toggle). 3) Service definition: Use server reflection (default) or import `.proto` (with import paths) or select a specification. 4) Select a method from the dropdown (service/method). 5) Message tab: "Use example message" generates JSON; the user edits it. 6) Invoke. 7) The response pane shows connection status and a message stream; each message expandable. 8) The stream ends; status code and time are shown.
  - Alternative: 6a) Client streaming or bidirectional: after Invoke, the user edits and clicks Send for each message and End Streaming when done. 7a) Error status: status code (for example `UNAVAILABLE`) and details are shown with troubleshooting hints (service unavailable, could not load reflection).
- **Functional requirements:**
  - FR-PROT-02-1: Request tabs: Message, Authorization, Metadata (key/value), Service definition, Scripts (Before invoke, On message, After response), Settings.
  - FR-PROT-02-2: Settings: Enable server certificate verification; Overwrite server name for certificate verification; Include fields with default values in the response; Maximum response message size (MB); Connection timeout (ms).
  - FR-PROT-02-3: Message actions: Beautify, Use example message, Variables, insert from saved examples.
  - FR-PROT-02-4: JSON mapping of protobuf types per the canonical JSON mapping (message, enum, repeated, map, bool, string, bytes as base64, 32-bit ints as numbers, 64-bit ints as numbers or strings, float/double with NaN and Infinity, Any, Timestamp, Duration, wrappers); a type inspector shows fields and types.
  - FR-PROT-02-5: Response: Response tab (wrap lines, search), Metadata, Trailers, Test results, status code and time, Save Response as example (after ending a stream).
  - FR-PROT-02-6: Stream view: connection status, message stream with sent/received/info entries, expand/collapse, search, filter by type, Clear Messages, End Streaming, Send.
  - FR-PROT-02-7: Code snippet: grpcurl command.
  - FR-PROT-02-8: Examples for gRPC requests: save, edit, create from scratch, example-specific documentation, reuse a saved example's message.
  - FR-PROT-02-9: Scripts get `pm.request` and `pm.response` with gRPC properties (metadata, messages, trailers, status code, response time); test patterns: status code, response time, metadata, trailers, existence of a message, message property, common property across messages, JSON Schema validation of messages.
  - FR-PROT-02-10: gRPC mock server (F-MOCK-08).

### F-PROT-03 WebSocket client

- **Status:** In scope
- **Postman reference:** `docs/use/send-requests/protocols/websocket/websocket-overview`, `create-a-websocket-request`, `add-details-websocket`, `work-with-websocket-messages`, `save-websocket-requests`, `use-variables-with-websocket`, `troubleshoot-websocket-requests`.
- **Business purpose:** Real-time APIs (chat, prices, notifications) use long-lived WebSocket connections; testing them needs a client that connects, sends, and displays a timeline of messages.
- **Users:** P1, P2, P10.
- **User stories:**
  - US-PROT-03-1: As a developer, I want to connect to `wss://` with headers and parameters, send text or JSON messages, and see every message in a timeline.
  - US-PROT-03-2: As a developer, I want to save frequently sent messages and reuse them.
- **Use case UC-PROT-03: Exchange WebSocket messages**
  - Main flow: 1) New > WebSocket. 2) URL `ws://` or `wss://`; Params, Headers, Settings. 3) Connect. 4) Compose a message (Text, JSON, XML, HTML, Binary as Base64 or Hex) and Send. 5) The Messages pane lists sent and received messages with time; each expandable. 6) Disconnect.
  - Alternative: 3a) Handshake fails: status code and reason shown, with troubleshooting tips. 5a) The server closes the connection: close code and reason shown.
- **Functional requirements:**
  - FR-PROT-03-1: Request: Message (composer with format selector), Params, Headers, Settings (server certificate verification, handshake timeout, reconnection attempts, reconnection interval, maximum message size).
  - FR-PROT-03-2: Saved messages: save, name, load, delete.
  - FR-PROT-03-3: Messages pane: search, filter (All, Sent, Received), clear, expand, copy, connection events (connected, disconnected, errors) with timestamps.
  - FR-PROT-03-4: Variables resolved in URL, headers and messages at send time.
  - FR-PROT-03-5: Save the request into a collection with its saved messages; run in the Collection Runner is not available for WebSocket (as in Postman).

### F-PROT-04 Socket.IO client

- **Status:** In scope
- **Postman reference:** `docs/use/send-requests/protocols/websocket/create-a-socketio-request`, `listen-to-socketio-events`, `add-details-websocket` (Socket.IO settings), `work-with-websocket-messages` (Socket.IO event names and arguments).
- **Business purpose:** Socket.IO adds events and acknowledgements on top of WebSocket; testing needs event-level send and listen.
- **Users:** P1, P2, P10.
- **User stories:**
  - US-PROT-04-1: As a developer, I want to listen to named events and emit events with several arguments and an acknowledgement.
- **Use case:** UC-PROT-04: Emit and listen. Main flow: 1) New > Socket.IO. 2) URL, client version, handshake path. 3) Events tab: add `message` and `status` to listen to. 4) Connect. 5) Emit event `join` with argument `{"room":"a"}` and acknowledgement. 6) The messages pane shows the ack and incoming `status` events. Result: the event contract is verified.
- **Functional requirements:**
  - FR-PROT-04-1: Settings: Client version (selectable Socket.IO client version), Handshake path (default `/socket.io`), Handshake request timeout, Reconnection attempts, Reconnection intervals, Maximum message size, server certificate verification.
  - FR-PROT-04-2: Events tab: list of event names to listen to, each toggled on/off.
  - FR-PROT-04-3: Emit: event name, one or more arguments (each Text or JSON or binary), "Acknowledgement" option to receive the server's ack.
  - FR-PROT-04-4: Messages pane as in FR-PROT-03-3, showing event names.

### F-PROT-05 MQTT client

- **Status:** In scope
- **Postman reference:** `docs/use/send-requests/protocols/mqtt-client/mqtt-client-overview`, `first-mqtt-request`, `mqtt-request-interface`.
- **Business purpose:** IoT and messaging systems use MQTT brokers; developers need to publish and subscribe to topics to test devices and services.
- **Users:** P10, P7.
- **User stories:**
  - US-PROT-05-1: As an IoT developer, I want to connect to a broker, subscribe to topics and publish messages with QoS and retain.
  - US-PROT-05-2: As a developer, I want to see the message flow visualised.
- **Use case:** UC-PROT-05: Publish and subscribe. Main flow: 1) New > MQTT. 2) Broker URL, version 5, client ID. 3) Connect. 4) Topics: subscribe to `sensors/#` with QoS 1. 5) Message: topic `sensors/t1`, JSON payload, QoS 1, Send. 6) The timeline shows the published message and the echo from the subscription. Alternative: 3a) Connection refused: the reason code is shown. Result: broker behaviour verified.
- **Functional requirements:**
  - FR-PROT-05-1: Connection: broker URL (`mqtt://`, `mqtts://`, `ws://`, `wss://`), MQTT version (the two major versions Postman supports, 3.1.1 and 5), Client ID (auto-generated, editable), Authorization (Basic: username/password), Properties (MQTT 5 user properties and connect properties), Last Will (topic, message, QoS, retain, properties), Settings (clean session, keep alive, connect timeout, auto-reconnect, certificate verification, client certificates).
  - FR-PROT-05-2: Message tab: payload editor, message type (Text, JSON, Base64, Hexadecimal), Retain flag, QoS (0, 1, 2), topic, Send.
  - FR-PROT-05-3: Saved messages tab: create, save, reuse messages.
  - FR-PROT-05-4: Topics tab: list and describe topics, subscribe/unsubscribe each with QoS.
  - FR-PROT-05-5: Response: Messages timeline (published and received, expandable, search, filter by topic) and Visualization tab showing the message stream graphically over time.

### F-PROT-06 Kafka client

- **Status:** In scope
- **Postman reference:** `docs/use/send-requests/protocols/kafka/kafka-client-overview`, `kafka-request-interface`, `kafka-schema-registry`, `scripting-in-kafka-request`; `docs/design-apis/specifications/generate-kafka-collection-from-asyncapi`; `docs/tests-and-scripts/running-collections/multi-protocol-runs`.
- **Business purpose:** Event streaming platforms are central to modern back ends; producing and consuming test messages, validated against schemas, lets teams test event-driven flows like they test HTTP.
- **Users:** P10, P1, P3.
- **User stories:**
  - US-PROT-06-1: As a developer, I want to produce a message with key, headers and partition to a topic and get the broker acknowledgement.
  - US-PROT-06-2: As a tester, I want to consume from topics until a stop condition and assert on messages.
  - US-PROT-06-3: As a developer, I want messages validated against an AsyncAPI schema.
- **Use case UC-PROT-06: Bounded consume**
  - Main flow: 1) New > Kafka, mode Consumer. 2) Bootstrap URLs, secure connection, authentication. 3) Topics to stream (one or more, each with optional partitions and start/end offsets, enabled flag, description, schema). 4) Start From (Earliest, Latest, timestamp, offset); Stop After (Records, default 1000; Duration; Idle; Timestamp). 5) Run. 6) Messages arrive with validation status. 7) Stops at the condition; On message scripts ran per message; After consume script runs.
- **Functional requirements:**
  - FR-PROT-06-1: Broker connection: Bootstrap URLs, Secure connection (TLS, auto), compression and strict SSL options.
  - FR-PROT-06-2: Authentication: No Auth; SASL with mechanisms PLAIN, SCRAM-SHA-256, SCRAM-SHA-512 (and GSSAPI where supported); AWS Signature (MSK IAM); OAuth 2.0.
  - FR-PROT-06-3: Producer: message value (with content type), key, headers, partition, Ack option.
  - FR-PROT-06-4: Consumer: topics table, Start From, Stop After, consumer group option.
  - FR-PROT-06-5: Schema validation: link a topic or message to an AsyncAPI schema; produce validates before sending; consume shows validation status per message; schema-based produce examples.
  - FR-PROT-06-6: Scripts: producer hooks Before produce, After produce; consumer hooks Before consume, On message, After consume; `pm.request`, `pm.message`, `pm.response`; variables pass across protocols.
  - FR-PROT-06-7: Kafka requests run in the Collection Runner and CLI, mixed with HTTP (F-RUN-07).
  - FR-PROT-06-8: Generate a Kafka collection from an AsyncAPI specification, mapping security schemes to auth types (F-DES-04).

### F-PROT-07 SOAP requests

- **Status:** In scope
- **Postman reference:** `docs/use/send-requests/protocols/soap/making-soap-requests`; import from SoapUI and ReadyAPI (`docs/getting-started/importing-and-exporting/migrate-from-other-clients`).
- **Business purpose:** Many enterprise and government systems still expose SOAP; developers need to send envelopes and read XML.
- **Users:** P7, P1.
- **User stories:**
  - US-PROT-07-1: As an integration engineer, I want to send a SOAP envelope with the right SOAPAction header.
  - US-PROT-07-2: As a user, I want to generate requests from a WSDL.
- **Use case:** UC-PROT-07: Call a SOAP operation. Main flow: 1) New HTTP request, POST to the service URL. 2) Body raw XML with the envelope. 3) Header SOAPAction and Content-Type. 4) Send; the XML response is pretty-printed; the user filters with XPath. Alternative: 1a) The user imports the WSDL and picks the generated request. Result: the operation is exercised.
- **Functional requirements:**
  - FR-PROT-07-1: SOAP is sent as HTTP POST with raw XML body; Content-Type `text/xml` (SOAP 1.1) or `application/soap+xml` (SOAP 1.2) and `SOAPAction` header set from the user's choice.
  - FR-PROT-07-2: XML editor with formatting and validation; response viewer pretty-prints XML and filters with XPath (F-RES-02).
  - FR-PROT-07-3: Import a WSDL to generate a collection with one request per operation and sample envelopes.

### F-PROT-08 Unix domain sockets and Windows named pipes

- **Status:** In scope
- **Postman reference:** `docs/use/send-requests/protocols/uds-named-pipes/send-uds-named-pipes-requests`.
- **Business purpose:** Local daemons (for example container engines) expose HTTP APIs over sockets or pipes rather than TCP.
- **Users:** P1, P4.
- **User story:** US-PROT-08-1: As a developer, I want to call the HTTP API of a local daemon over its Unix socket.
- **Use case:** UC-PROT-08: Query a local daemon. Main flow: 1) New HTTP request. 2) URL with the `unix:` socket path and the API path. 3) Send; the daemon's JSON response appears. Result: local APIs without TCP are testable.
- **Functional requirements:**
  - FR-PROT-08-1: macOS/Linux URL format with the socket path and the HTTP path (for example `unix:/var/run/docker.sock:/v1.41/containers/json`).
  - FR-PROT-08-2: Windows named pipe format (for example `npipe:////./pipe/docker_engine:/v1.41/containers/json`).
  - FR-PROT-08-3: Every HTTP feature (headers, body, auth, scripts, tests) works over these transports.

### F-PROT-09 Server-sent events

- **Status:** In scope
- **Postman reference:** `docs/use/send-requests/response-data/responses` (Server-sent events).
- **Business purpose:** Streaming HTTP responses (event streams, AI token streams) must be displayed as events, not as one blob.
- **Users:** P1, P2, P7.
- **User stories:**
  - US-PROT-09-1: As a developer of a streaming endpoint, I want to see events as they arrive and stop the stream when I have seen enough.
- **Use case:** UC-PROT-09: Watch an event stream. Main flow: 1) Send a request whose response is `text/event-stream`. 2) Events appear live in a list. 3) The user stops the stream. 4) Tests run on the collected events. Result: streaming behaviour verified.
- **Functional requirements:**
  - FR-PROT-09-1: A response with `Content-Type: text/event-stream` is shown as a live list of events (id, event, data, time), searchable and filterable, with the option to stop the stream.
  - FR-PROT-09-2: Scripts can access the events after the stream ends; tests run once at the end.

### F-PROT-10 Webhook listener

- **Status:** In scope for a local listener; Deferred (cloud) for a public internet endpoint
- **Postman reference:** `docs/use/send-requests/protocols/webhooks`, `docs/tests-and-scripts/running-collections/collection-webhooks`.
- **Business purpose:** When integrating with a service that calls you back (payments, Git hosting), the developer needs an endpoint that receives, shows, answers and replays those callbacks.
- **Users:** P1, P7.
- **User stories:**
  - US-PROT-10-1: As a developer, I want a listener URL that records every incoming event with headers and body.
  - US-PROT-10-2: As a developer, I want to forward events to my local service and replay an event later.
  - US-PROT-10-3: As a developer, I want to verify an HMAC signature on incoming events with a script.
- **Use case UC-PROT-10: Capture and replay a webhook**
  - Main flow: 1) New > Webhook listener. 2) API Client starts a listener on a local port (and, when deferred cloud exists, a public URL). 3) The external service (or a tunnel the user runs) calls it. 4) Each event appears with method, path, headers, body, time. 5) The user selects an event and clicks Replay to resend it to a target.
- **Functional requirements:**
  - FR-PROT-10-1: Listener with routing: Forwarding (to a target URL) or Responding (a configured status, headers and body that may reference values from the incoming request).
  - FR-PROT-10-2: Scripts: On event (validate, verify, modify) and After response; `pm.test` assertions; signature verification with crypto libraries; dynamic responses; `pm.execution.runRequest` to trigger collection requests.
  - FR-PROT-10-3: Protect the endpoint: link an environment; auth verification by API Key header or Basic Auth.
  - FR-PROT-10-4: Event list with inspect and replay.
  - FR-PROT-10-5: A webhook that triggers a collection run with the event body available to scripts (Postman "collection webhooks") — local listener in scope; hosted URL Deferred (cloud).

### F-PROT-11 MCP requests

- **Status:** In scope (sending MCP results to an AI model and Agent Mode integration: Deferred (AI))
- **Postman reference:** `docs/use/send-requests/protocols/mcp-requests/overview`, `create`, `interact`, `manage`, `oauth-debugger`, `scripts-and-tests`, `export-mcp-server-config`; `docs/postman-cli/postman-cli-mcp`.
- **Business purpose:** Model Context Protocol servers are a new kind of API that AI agents call. Their developers need a client to connect, list capabilities, call tools and test them, like any other API.
- **Users:** P1, P7.
- **User stories:**
  - US-PROT-11-1: As an MCP server developer, I want to connect over STDIO or streamable HTTP and list tools, prompts, resources and resource templates.
  - US-PROT-11-2: As a developer, I want to call a tool with arguments built from its JSON schema and see the result.
  - US-PROT-11-3: As a developer, I want to debug the OAuth 2.1 flow of my MCP server step by step.
  - US-PROT-11-4: As a tester, I want scripts and tests on MCP connections and calls, runnable in the Collection Runner and CLI.
- **Use case UC-PROT-11: Call an MCP tool**
  - Main flow: 1) New > MCP. 2) Transport STDIO (command, arguments, environment variables) or HTTP (URL, headers). 3) Connect. 4) The server's tools, prompts, resources and templates are listed with descriptions. 5) The user selects a tool; a form is generated from its input schema. 6) Run; the result content is shown; elicitation and sampling requests from the server are answered in the UI.
  - Alternative: 3a) The server answers 401/403: the OAuth 2.1 debugger runs the phases (protected resource metadata, authorization server metadata, dynamic client registration, PKCE, authorization request in the browser, token exchange, authenticated MCP request) and shows each phase's result.
- **Functional requirements:**
  - FR-PROT-11-1: Settings: Protocol version (Auto default), Strict SSL (off by default), Request timeout (ms, default 0), Session timeout (ms, default 3,600,000).
  - FR-PROT-11-2: Authorization for STDIO (environment variables) and streamable HTTP (auth types of F-AUTH-01, OAuth 2.1 with debugger).
  - FR-PROT-11-3: Interact with capabilities: tools/call, prompts/get, resources/read; elicitation; sampling (answer manually, Deferred (AI) to route to a model); MCP Apps rendering.
  - FR-PROT-11-4: Scripts with hooks Before connect, After connect, After response, After disconnect; `pm.request` connection properties (transport, url, headers, command, args, env, settings) and `pm.response` server properties (server, protocolVersion, capabilities, instructions, tools, prompts, resources, failures, error, responseTime) and call properties (method, params, result, error, responseTime).
  - FR-PROT-11-5: Test results grouped by Connection, each call, and Disconnection; collection and folder level MCP scripts; Collection Runner and CLI support.
  - FR-PROT-11-6: Export the MCP server configuration for MCP hosts (JSON config snippet).
  - FR-PROT-11-7: OAuth server configuration review: endpoints, capabilities (PKCE S256, dynamic client registration), supported values.

### F-PROT-12 AI requests

- **Status:** Deferred (AI)
- **Postman reference:** `docs/use/send-requests/protocols/ai-requests/overview`, `create`, `interact`, `manage`, `add-mcp-servers`.
- **Business purpose:** Developers building on large language models need to send prompts to models, compare outputs and attach tools (MCP servers), as they do with any API.
- **Users:** P1, P7 (AI application developers) — future.
- **User stories:**
  - US-PROT-12-1: As an AI application developer, I want to send a prompt to a chosen model with parameters and see the answer.
  - US-PROT-12-2: As a developer, I want to attach an MCP server so that the model can call its tools during the conversation.
  - US-PROT-12-3: As a developer, I want to keep, rename, delete and start conversations.
- **Use case:** UC-PROT-12 (future): Prompt a model. Main flow: 1) New > AI request. 2) Choose provider and model, add the user's API key. 3) Write a prompt and send. 4) The answer streams in; the conversation is kept. Alternative: 3a) An MCP server is attached: tool calls appear in the conversation. Result: model behaviour explored and saved.
- **Functional requirements (future):**
  - FR-PROT-12-1: Choose provider and model; authorization with the user's own API key.
  - FR-PROT-12-2: Prompt composer, system prompt, conversation history, streaming answers.
  - FR-PROT-12-3: Settings: temperature, max tokens, top-p and model-specific parameters.
  - FR-PROT-12-4: Add MCP servers to the request.
  - FR-PROT-12-5: Manage conversations: new, rename, delete.
  - FR-PROT-12-6: Save AI requests in collections.

### F-PROT-13 Data requests

- **Status:** In scope (Postman Cloud Store source: Deferred (cloud); "Add with AI": Deferred (AI))
- **Postman reference:** `docs/use/send-requests/protocols/data/data-overview`, `create-data-request`; `docs/tests-and-scripts/datasets/*` (data source types).
- **Business purpose:** API tests often need to check or prepare data in a database. A data request lets the user query a data source from the same tool, and feed results into datasets.
- **Users:** P3, P10.
- **User stories:**
  - US-PROT-13-1: As a tester, I want to run a SQL query against my test database and see the rows.
  - US-PROT-13-2: As a tester, I want to query a CSV file as a table.
- **Use case:** UC-PROT-13: Check rows after an API call. Main flow: 1) New > Data request. 2) Choose Postgres and connection details. 3) Write `select * from orders where id = 42`. 4) Run; the View tab shows the row. Alternative: 2a) Connection fails: the error from the driver is shown. Result: the API's effect on data is verified.
- **Functional requirements:**
  - FR-PROT-13-1: Address bar to choose the source type and connection details (each part editable).
  - FR-PROT-13-2: Source types: local file (CSV, JSON, NDJSON, spreadsheet), MySQL, Postgres, SQL Server, and JDBC sources (F-DATA-01); SSH tunnel options.
  - FR-PROT-13-3: Query tab: schema explorer (tables, columns), SQL editor with autocomplete, error highlighting and formatting.
  - FR-PROT-13-4: View tab: results table with sorting, search and pagination.
  - FR-PROT-13-5: Save a query as a dataset view (F-DATA-01).

---

## 11. Responses and examples

### F-RES-01 Response pane and status

- **Status:** In scope (debugging with Agent Mode: Deferred (AI))
- **Postman reference:** `docs/use/send-requests/response-data/responses` (Network information, Response code, Response time, Response size, SSL verification errors), `response-data`, `troubleshooting-api-requests`; app 12.37.3.
- **Business purpose:** The user must understand at a glance whether a call succeeded, how fast and how large it was, and why it failed when it did.
- **Users:** All.
- **User stories:**
  - US-RES-01-1: As a developer, I want status code with its meaning, time and size visible at once.
  - US-RES-01-2: As a developer, I want a breakdown of the time (DNS, TCP, TLS, first byte, download).
  - US-RES-01-3: As a developer, I want clear explanations for network and certificate errors, with one-click fixes such as disabling SSL verification for this request.
- **Use case:** UC-RES-01: Diagnose a failed call. Main flow: 1) The user sends a request to a host with a self-signed certificate. 2) The response pane shows the TLS error, the certificate detail, and actions. 3) The user clicks Disable SSL verification for this request and sends again. 4) 200 OK with time and size. Result: the cause is understood and the call succeeds.
- **Functional requirements:**
  - FR-RES-01-1: Status code and reason phrase, colour by class; hover shows the standard meaning and any custom message from the server.
  - FR-RES-01-2: Response time in ms; hover shows a graph of how long each event of the request took (such as socket initialisation, DNS lookup, TCP handshake, TLS handshake, waiting for the first byte, download, processing).
  - FR-RES-01-3: Response size; hover shows headers and body sizes, compressed and uncompressed.
  - FR-RES-01-4: Network information: HTTP version, local and remote address, TLS protocol, cipher, certificate (subject, issuer, validity); for errors, the certificate error detail.
  - FR-RES-01-5: Errors explained (could not resolve host, connection refused, timeout, TLS error, self-signed certificate) with actions: Disable SSL verification for this request, open Settings, open Console, view troubleshooting help (connectivity, firewalls, proxy, SSL and client certificates, wrong URL, wrong protocol, short timeouts, invalid responses, TLS version, empty variables).
  - FR-RES-01-6: Response pane collapsible; position below or beside the request (two-pane view).
  - FR-RES-01-7: Empty state "Enter the URL and click Send to get a response".

### F-RES-02 Response body viewer

- **Status:** In scope (AI-powered visualization: Deferred (AI))
- **Postman reference:** `docs/use/send-requests/response-data/responses` (Data type selector, Preview, Search, Filter, Visualization); app 12.37.3 response toolbar.
- **Business purpose:** Responses can be large and nested; formatting, preview, search and filtering turn them into readable information.
- **Users:** All.
- **User stories:**
  - US-RES-02-1: As a developer, I want JSON pretty-printed with folding.
  - US-RES-02-2: As a developer, I want to filter a large JSON response with a JSONPath expression.
  - US-RES-02-3: As a developer, I want to preview HTML and images, and download binary responses.
- **Use case:** UC-RES-02: Filter a large JSON response. Main flow: 1) The response is a 5 MB JSON array. 2) Pretty view with folding. 3) The user opens Filter and enters `$.items[?(@.status=='failed')].id`. 4) Only matching IDs show. 5) Clear filter restores the view. Result: the needed data found quickly.
- **Functional requirements:**
  - FR-RES-02-1: Views: Pretty, Raw, Preview, Visualize.
  - FR-RES-02-2: Format selector: JSON, XML, HTML, JavaScript, Text, Base64 (and Auto); setting to force JSON (FR-APP-07-1).
  - FR-RES-02-3: Pretty view: syntax highlighting, line numbers, folding, bracket matching, clickable links (clicking a URL opens a new GET request; FR-APP-07-3 decides whether headers are retained).
  - FR-RES-02-4: Wrap lines toggle; copy body; search in body with regex and case options.
  - FR-RES-02-5: Filter: JSONPath for JSON; XPath for XML and HTML; the filtered result replaces the view until cleared.
  - FR-RES-02-6: Preview: render HTML in a sandboxed frame (no scripts), images (PNG, JPEG, GIF, SVG, WebP), PDF, audio and video; binary types offer Save to file.
  - FR-RES-02-7: Large responses beyond the max response size prompt: increase limit for this request, download to file, or cancel.
  - FR-RES-02-8: Character encoding detection from Content-Type and BOM, with manual override.

### F-RES-03 Response headers and cookies

- **Status:** In scope
- **Postman reference:** `docs/use/send-requests/response-data/responses` (Cookies, Headers).
- **Business purpose:** Headers and cookies carry caching, rate-limit, session and security information that is essential for debugging and testing.
- **Users:** All.
- **User stories:**
  - US-RES-03-1: As a developer, I want to see the rate-limit headers of a response.
  - US-RES-03-2: As a developer, I want to see which cookies the server set and with which attributes.
- **Use case:** UC-RES-03: Inspect headers. Main flow: 1) Response > Headers. 2) The user reads `X-RateLimit-Remaining`; hovers `Cache-Control` for its explanation. 3) Response > Cookies shows the session cookie with HttpOnly and Secure. Result: headers and cookies understood.
- **Functional requirements:**
  - FR-RES-03-1: Headers tab: key/value table with count in the tab title; hover info icon explains standard headers; copy all.
  - FR-RES-03-2: Cookies tab: name, value, domain, path, expires, HttpOnly, Secure, SameSite, count in the tab title.
  - FR-RES-03-3: "No Headers Available" and "No Cookies" empty states.

### F-RES-04 Test results tab

- **Status:** In scope
- **Postman reference:** `docs/use/send-requests/response-data/responses` (Test results); `docs/tests-and-scripts/write-scripts/test-scripts` (Rerun tests without resending the request).
- **Business purpose:** Shows whether the response meets the user's expectations, and lets them iterate on tests without hitting the API again.
- **Users:** P3, P1.
- **User stories:**
  - US-RES-04-1: As a tester, I want to see which tests passed or failed for the last response.
  - US-RES-04-2: As a tester, I want to rerun my tests after editing them without calling the API again.
- **Use case:** UC-RES-04: Iterate on tests. Main flow: 1) A test fails. 2) The user fixes the test script. 3) Clicks Refresh results. 4) Tests rerun on the same response and pass. Result: tests corrected without extra API calls.
- **Functional requirements:**
  - FR-RES-04-1: Tab title shows passed/total.
  - FR-RES-04-2: Filter: All, Passed, Skipped, Failed.
  - FR-RES-04-3: Each test shows name, result and failure message (expected vs actual).
  - FR-RES-04-4: Refresh results: rerun post-response tests against the current response without resending.

### F-RES-05 Save and clear responses

- **Status:** In scope
- **Postman reference:** `docs/use/send-requests/response-data/responses` (Saving responses); app 12.37.3 Save Response dropdown.
- **Business purpose:** A good response is worth keeping: as an example for documentation and mocks, or as a file for analysis or a bug report.
- **Users:** All.
- **User stories:**
  - US-RES-05-1: As a developer, I want to save a response as an example.
  - US-RES-05-2: As a developer, I want to save a binary response to a file.
- **Use case:** UC-RES-05: Save a response. Main flow: 1) Save Response > Save as example. 2) Name it. 3) The example appears under the request. Alternative: 1a) Save response to file: choose a location. Result: the response is kept.
- **Functional requirements:**
  - FR-RES-05-1: Save Response > Save as example (F-EX-01).
  - FR-RES-05-2: Save response to file (body as-is, with suggested extension).
  - FR-RES-05-3: Clear response.
  - FR-RES-05-4: Copy response (body, headers, or full raw HTTP message).
  - FR-RES-05-5: The last response of each request tab is kept while the tab is open; optionally persisted with the request (setting).

### F-RES-06 Visualizer

- **Status:** In scope (generate visualization with AI: Deferred (AI))
- **Postman reference:** `docs/use/send-requests/response-data/visualizer`, `docs/tests-and-scripts/write-scripts/postman-sandbox-reference/pm-visualizer`.
- **Business purpose:** Some responses are best understood as a table, chart or map; the visualizer renders them with a template the user writes once.
- **Users:** P1, P3, P6.
- **User stories:**
  - US-RES-06-1: As a developer, I want to render a JSON array as an HTML table in the Visualize tab.
  - US-RES-06-2: As a developer, I want to use a chart library to plot response data.
- **Use case:** UC-RES-06: Show a response as a table. Main flow: 1) The user writes a post-response script calling `pm.visualizer.set` with a Handlebars table template and the parsed response. 2) Sends. 3) The Visualize tab renders the table. Alternative: 3a) The template has an error: the error is shown with a link to debug the visualizer. Result: data readable at a glance.
- **Functional requirements:**
  - FR-RES-06-1: `pm.visualizer.set(template, data, options)` with a Handlebars template; `pm.visualizer.clear()`; `pm.getData(callback)` inside the template to read data.
  - FR-RES-06-2: The template may load external libraries by `<script src>` and styles; it runs in a sandboxed frame with no access to API Client.
  - FR-RES-06-3: Visualize tab shows the result; errors appear with a link to debugging instructions (open developer tools for the visualizer frame).

### F-EX-01 Examples

- **Status:** In scope (share and comment: Deferred (cloud))
- **Postman reference:** `docs/use/send-requests/response-data/examples`; `docs/design-apis/mock-apis/tutorials/mock-with-examples`.
- **Business purpose:** An example is a documented request/response pair. It explains the API to readers, feeds mock servers, and serves as a reference response for tests.
- **Users:** P1, P5, P6.
- **User stories:**
  - US-EX-01-1: As a developer, I want to save a real response as an example of the request.
  - US-EX-01-2: As a designer, I want to write an example by hand before the API exists, so that a mock can return it.
  - US-EX-01-3: As a writer, I want examples to appear in the documentation.
- **Use case UC-EX-01: Add a custom example**
  - Main flow: 1) Request "..." > Add example. 2) The example opens with the request's data; the user edits the example request (URL, params, headers, body) and the example response (status code, headers, body). 3) Names and saves it. 4) It appears under the request in the sidebar.
- **Functional requirements:**
  - FR-EX-01-1: Create from a response or from scratch; edit, rename, duplicate, delete.
  - FR-EX-01-2: "Try" an example: open its request in a new tab and send it.
  - FR-EX-01-3: Example response: status code, headers, body with format selector; example request: full request fields.
  - FR-EX-01-4: Examples are shown in documentation (F-DOC-01) and used by mock servers (F-MOCK-01, F-MOCK-02).
  - FR-EX-01-5: Example-specific documentation (description per example).
  - FR-EX-01-6: Share an example link and add comments: Deferred (cloud).

---

## 12. Cookies and network

### F-NET-01 Cookie manager

- **Status:** In scope
- **Postman reference:** `docs/use/send-requests/response-data/cookies`; app 12.37.3 Manage Cookies modal; `docs/tests-and-scripts/write-scripts/postman-sandbox-reference/pm-cookies`.
- **Business purpose:** Session-based APIs depend on cookies; the client must store them like a browser does and let the user inspect and edit them.
- **Users:** P1, P2, P8.
- **User stories:**
  - US-NET-01-1: As a developer, I want cookies set by the server stored and sent back automatically.
  - US-NET-01-2: As a developer, I want to add, edit and delete cookies per domain.
  - US-NET-01-3: As a developer, I want to allow scripts to access cookies only for domains I approve.
- **Use case UC-NET-01: Edit a cookie**
  - Main flow: 1) Click Cookies (under Send). 2) Manage Cookies lists domains with cookie counts and cookie chips. 3) The user clicks a cookie; its raw form (`name=value; Path=/; Expires=...; HttpOnly; Secure`) opens for editing. 4) Save.
- **Functional requirements:**
  - FR-NET-01-1: Add a domain; per domain: cookie list, + Add Cookie, delete cookie, delete all for domain.
  - FR-NET-01-2: Cookie attributes: name, value, Domain, Path, Expires/Max-Age, HttpOnly, Secure, SameSite.
  - FR-NET-01-3: Domain allowlist ("Whitelist Domains" in Postman) for programmatic access by scripts (`pm.cookies.jar()`).
  - FR-NET-01-4: Cookie jar on/off globally (FR-APP-07-1) and per request (FR-REQ-06-9).
  - FR-NET-01-5: Cookie sync from a browser via the capture extension (F-CAP-02).
  - FR-NET-01-6: The jar is per profile (or guest session) and per workspace (setting).

### F-NET-02 Proxy for outgoing requests

- **Status:** In scope
- **Postman reference:** `docs/getting-started/installation/proxy`, `docs/getting-started/installation/settings/proxy-settings`.
- **Business purpose:** Corporate networks require a proxy; debugging tools (Charles, mitmproxy) also act as proxies. The client must support both.
- **Users:** P1, P8, enterprise users.
- **User stories:**
  - US-NET-02-1: As a developer behind a corporate proxy, I want the system proxy used automatically.
  - US-NET-02-2: As a security tester, I want to route requests through my local intercepting proxy, except for some hosts.
- **Use case:** UC-NET-02: Route through a debugging proxy. Main flow: 1) Settings > Proxy > custom proxy HTTP 127.0.0.1:8080 for HTTP and HTTPS, bypass `localhost`. 2) Send a request; it appears in the external proxy tool. Alternative: 1a) The proxy requires auth: username and password. Result: traffic is observable in the external tool.
- **Functional requirements:**
  - FR-NET-02-1: Use system proxy (default on).
  - FR-NET-02-2: Respect HTTP_PROXY, HTTPS_PROXY, NO_PROXY environment variables (default on).
  - FR-NET-02-3: Custom proxy: Use proxy for HTTP and/or HTTPS; proxy type HTTP or SOCKS (SOCKS4, SOCKS5); server and port; Proxy auth (Basic: username, password); Proxy bypass list (comma-separated hosts, wildcards).
  - FR-NET-02-4: Troubleshooting guidance when requests fail because of proxy settings, including how to start the app without proxy variables.

---

## 13. Variables and environments

### F-VAR-01 Variable scopes and resolution

- **Status:** In scope
- **Postman reference:** `docs/use/send-requests/variables/variables`, `variables-intro`, `define-variables`, `use-variables`; `docs/tests-and-scripts/write-scripts/postman-sandbox-reference/pm-variables` (Variable scope precedence).
- **Business purpose:** The same request must work against local, staging and production, and values produced by one request (a token, an ID) must flow into the next. Variables with clear scopes make requests reusable and chainable.
- **Users:** All.
- **User stories:**
  - US-VAR-01-1: As a developer, I want `{{baseUrl}}` to resolve to a different host per environment.
  - US-VAR-01-2: As a tester, I want a value from a response stored in a variable and used by the next request.
  - US-VAR-01-3: As a user, I want to know which scope a variable comes from when the same name exists in several scopes.
- **Use case UC-VAR-01: Resolve a variable at send time**
  - Main flow: 1) The request contains `{{userId}}`. 2) API Client looks up the name from the narrowest to the broadest scope: local, data (iteration), environment, collection, global; vault secrets are referenced with the `vault:` prefix. 3) The first defined value is used. 4) An unresolved variable is sent as the literal text and flagged as undefined in the UI and Console.
- **Functional requirements:**
  - FR-VAR-01-1: Scopes: Global (whole workspace), Collection (one collection), Environment (active environment), Data (current iteration of a run), Local (current request or run, set by scripts).
  - FR-VAR-01-2: Precedence: Local > Data > Environment > Collection > Global.
  - FR-VAR-01-3: Each variable has a name, an initial value (saved and exported), a current value (local to the user, used for sending, not exported by default), an enabled flag, an optional description, and a type (default or secret).
  - FR-VAR-01-4: Syntax `{{name}}` in every text field: URL, params, headers, body, auth fields, settings, scripts' `replaceIn`, file paths, messages of other protocols.
  - FR-VAR-01-5: Nested references (a variable whose value contains `{{other}}`) are resolved recursively with a depth limit and cycle detection.
  - FR-VAR-01-6: "Set values for variables without a scope": typing `{{newName}}` offers to create it in a chosen scope.
  - FR-VAR-01-7: "Set response body values as variables": select text in a response and choose "Set as variable".
  - FR-VAR-01-8: Variables are typed as strings when sent; scripts may store any JSON-serialisable value.

### F-VAR-02 Environments

- **Status:** In scope (team sharing, fork, pull request of environments: Deferred (cloud))
- **Postman reference:** `docs/use/send-requests/variables/managing-environments`, `environment-variables`, `environment-colors`, `pinned-environments`, `team-environments`.
- **Business purpose:** An environment is a named set of values for one stage or context; switching environments switches the whole context safely.
- **Users:** All.
- **User stories:**
  - US-VAR-02-1: As a developer, I want to create Local, Staging and Production environments and switch with one click.
  - US-VAR-02-2: As a developer, I want production coloured red so that I notice I am using it.
  - US-VAR-02-3: As a developer, I want a collection to always use a specific environment.
- **Use case UC-VAR-02: Switch environment**
  - Main flow: 1) The environment selector (top right) lists environments with their colour and "No environment". 2) The user selects Staging. 3) The workbench shows the environment's colour accent; variables resolve against Staging.
  - Alternative: 2a) The collection has a pinned environment: requests of that collection use it regardless of the selector, and the selector shows the pin.
- **Functional requirements:**
  - FR-VAR-02-1: Create, rename, duplicate, delete, export, import environments.
  - FR-VAR-02-2: Environment editor: table of variable, type (default/secret), initial value, current value, enabled, description; bulk edit; filter; "Persist all" (copy current values to initial) and "Reset all" (copy initial to current).
  - FR-VAR-02-3: Environment colour: assign one of a palette of colours; the active environment's colour is shown in the selector and workbench border.
  - FR-VAR-02-4: Pin an environment to a collection; set a default pinned environment.
  - FR-VAR-02-5: Quick look (eye icon) shows active environment and globals with inline edit.
  - FR-VAR-02-6: Search in the environment selector.
  - FR-VAR-02-7: Share, fork, pull request, viewer/editor roles on environments: Deferred (cloud).

### F-VAR-03 Globals

- **Status:** In scope
- **Postman reference:** `docs/use/send-requests/variables/define-variables` (Define global variables); `docs/tests-and-scripts/write-scripts/postman-sandbox-reference/pm-variables` (pm.globals); `docs/postman-cli/postman-cli-globals`.
- **Business purpose:** Values used across all collections of a workspace (for example a personal user agent) without belonging to any stage.
- **Users:** All.
- **User stories:**
  - US-VAR-03-1: As a user, I want a value available to every collection of a workspace regardless of the environment.
- **Use case:** UC-VAR-03: Set a global. Main flow: 1) Footer > Globals. 2) Add `userAgent` with a value. 3) Use `{{userAgent}}` in requests of several collections. Result: one value shared workspace-wide.
- **Functional requirements:**
  - FR-VAR-03-1: One globals set per workspace, edited like an environment, opened from the footer "Globals".
  - FR-VAR-03-2: Export and import globals.

### F-VAR-04 Collection variables

- **Status:** In scope
- **Postman reference:** `docs/use/send-requests/variables/define-variables` (Define collection variables).
- **Business purpose:** Values that belong to the API itself (paths, API version) travel with the collection when it is shared.
- **Users:** All; P1, P5 most.
- **User stories:**
  - US-VAR-04-1: As an API owner, I want the API's base path and version stored with the collection so that anyone importing it gets them.
- **Use case:** UC-VAR-04: Define a collection variable. Main flow: 1) Collection > Variables. 2) Add `apiVersion` = `v2`. 3) Requests use `{{apiVersion}}`. 4) Export: the variable travels with the collection. Result: portable collection.
- **Functional requirements:**
  - FR-VAR-04-1: Variables tab on the collection with the same table as environments.
  - FR-VAR-04-2: Exported with the collection (initial values).

### F-VAR-05 Variable editing experience

- **Status:** In scope
- **Postman reference:** `docs/use/send-requests/variables/view-variables` (Variables in request, All variables, Fix empty variables), `environment-variables` (Edit variables from the variables pane); `docs/getting-started/installation/settings/general-settings` (Variable autocomplete).
- **Business purpose:** Users waste time when a variable is misspelled or empty; showing variables in context and flagging problems prevents failed calls.
- **Users:** All.
- **User stories:**
  - US-VAR-05-1: As a user, I want to see every variable a request uses, with its value and scope, in one pane.
  - US-VAR-05-2: As a user, I want empty and undefined variables highlighted before I send.
- **Use case:** UC-VAR-05: Fix an empty variable before sending. Main flow: 1) The URL shows `{{token}}` in the empty-variable colour. 2) The user hovers and enters a current value in the hover card. 3) Sends successfully. Alternative: the user sends anyway: a warning lists empty variables. Result: no failed call caused by an empty variable.
- **Functional requirements:**
  - FR-VAR-05-1: Right sidebar "Variables in request": list of names, resolved value, scope, edit current value inline.
  - FR-VAR-05-2: Variables pane "All variables": every variable available, grouped by scope.
  - FR-VAR-05-3: Inline highlighting: resolved, empty (defined with empty current value), undefined; hover card with value, scope, edit.
  - FR-VAR-05-4: Autocomplete after `{{` listing variables with scope and value preview; dynamic variables included (`{{$...`).
  - FR-VAR-05-5: "Fix empty variables" guidance: a warning before send lists empty variables with a link to set them.

### F-VAR-06 Dynamic variables

- **Status:** In scope
- **Postman reference:** `docs/tests-and-scripts/write-scripts/variables-list`.
- **Business purpose:** Tests need fresh, realistic data (unique emails, IDs, names) on each run without writing generator code.
- **Users:** P3, P9.
- **User stories:**
  - US-VAR-06-1: As a tester, I want `{{$randomEmail}}` to produce a new valid email at each send.
- **Use case:** UC-VAR-06: Create a unique user per run. Main flow: 1) Body `{"email":"{{$randomEmail}}","name":"{{$randomFullName}}"}`. 2) Send several times. 3) Each call uses new values. Result: tests do not collide on existing data.
- **Functional requirements:**
  - FR-VAR-06-1: Every dynamic variable listed below is available in requests and through `pm.variables.replaceIn()` in scripts; each call generates a new value.
  - FR-VAR-06-2: Common: `$guid`, `$timestamp`, `$isoTimestamp`, `$randomUUID`.
  - FR-VAR-06-3: Text, numbers and colors: `$randomAlphaNumeric`, `$randomBoolean`, `$randomInt` (0–1000), `$randomColor`, `$randomHexColor`, `$randomAbbreviation`.
  - FR-VAR-06-4: Internet and IP: `$randomIP`, `$randomIPV6`, `$randomMACAddress`, `$randomPassword`, `$randomLocale`, `$randomUserAgent`, `$randomProtocol`, `$randomSemver`.
  - FR-VAR-06-5: Names: `$randomFirstName`, `$randomLastName`, `$randomFullName`, `$randomNamePrefix`, `$randomNameSuffix`.
  - FR-VAR-06-6: Profession: `$randomJobArea`, `$randomJobDescriptor`, `$randomJobTitle`, `$randomJobType`.
  - FR-VAR-06-7: Phone, address and location: `$randomPhoneNumber`, `$randomPhoneNumberExt`, `$randomCity`, `$randomStreetName`, `$randomStreetAddress`, `$randomCountry`, `$randomCountryCode`, `$randomLatitude`, `$randomLongitude`.
  - FR-VAR-06-8: Images: `$randomAvatarImage`, `$randomImageUrl`, `$randomAbstractImage`, `$randomAnimalsImage`, `$randomBusinessImage`, `$randomCatsImage`, `$randomCityImage`, `$randomFoodImage`, `$randomNightlifeImage`, `$randomFashionImage`, `$randomPeopleImage`, `$randomNatureImage`, `$randomSportsImage`, `$randomTransportImage`, `$randomImageDataUri`.
  - FR-VAR-06-9: Finance: `$randomBankAccount`, `$randomBankAccountName`, `$randomCreditCardMask`, `$randomBankAccountBic`, `$randomBankAccountIban`, `$randomTransactionType`, `$randomCurrencyCode`, `$randomCurrencyName`, `$randomCurrencySymbol`, `$randomBitcoin`.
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

### F-VAR-07 Secure variables

- **Status:** In scope (move to Shared Vault and team policies: Deferred (cloud))
- **Postman reference:** `docs/use/send-requests/variables/define-variables` (Secure a variable value; Where secure values are stored), `environment-variables` (Secure).
- **Business purpose:** Tokens and passwords stored as variables must not be shown on screen or leaked in exports and screenshots.
- **Users:** All, P8.
- **User stories:**
  - US-VAR-07-1: As a user, I want to mark a variable as secret so that its value is masked and stored encrypted.
  - US-VAR-07-2: As a user, I want to move a secret variable's value into my vault.
- **Use case:** UC-VAR-07: Protect a token. Main flow: 1) Environment editor: mark `token` as secret. 2) The value is masked; reveal on demand. 3) Export the environment: the secret value is excluded unless the user opts in. Result: the token is not leaked.
- **Functional requirements:**
  - FR-VAR-07-1: A secret variable's value is masked with a reveal toggle and stored encrypted (GR-13).
  - FR-VAR-07-2: Secret initial values are not exported unless the user opts in per export.
  - FR-VAR-07-3: "Move to Local Vault": replaces the value with a vault reference (F-VLT-02).
  - FR-VAR-07-4: Policy options (move to local vault, prompt, no policy) per workspace.

### F-VAR-08 Data variables

- **Status:** In scope
- **Postman reference:** `docs/use/send-requests/variables/use-variables` (Use data variables); `docs/tests-and-scripts/running-collections/test-data/working-with-data-files`.
- **Business purpose:** Data-driven testing runs the same requests with many input rows.
- **Users:** P3.
- **User stories:**
  - US-VAR-08-1: As a tester, I want each row of my CSV available as variables during the run.
- **Use case:** UC-VAR-08: Use a data row. Main flow: 1) Runner with a CSV having columns `user,password`. 2) Requests use `{{user}}` and `{{password}}`. 3) Each iteration uses the next row. Result: data-driven run.
- **Functional requirements:**
  - FR-VAR-08-1: During a run with a data file or dataset, each column of the current row is available as `{{column}}` and through `pm.iterationData`.
  - FR-VAR-08-2: Data variables exist only during the run.

### F-VAR-09 Shared values

- **Status:** Deferred (cloud)
- **Postman reference:** `docs/use/send-requests/variables/share-variables`.
- **Business purpose:** In Postman, a user can share the current value of a variable with teammates without making it the initial value.
- **Users:** Team members (future).
- **User stories:**
  - US-VAR-09-1: As a teammate, I want to share my working token value with a colleague temporarily without changing the initial value.
- **Use case:** UC-VAR-09 (future): Share a value. Main flow: 1) The user marks a variable's current value as shared. 2) Teammates see it in the shared column. 3) The user stops sharing. Result: values shared without editing initial values.
- **Functional requirements (future):** FR-VAR-09-1: Create, update, stop sharing a shared value, including secure values; FR-VAR-09-2: show who shared and when.

---

## 14. Vault

### F-VLT-01 Local vault

- **Status:** In scope
- **Postman reference:** `docs/use/postman-vault/postman-vault-secrets`, `postman-vault-key`, `manage-vault-secrets` (Manage local vault secrets), `troubleshoot-vault-secrets`.
- **Business purpose:** Secrets must be kept out of collections and environments that get exported or committed to Git. A vault stores them encrypted, separately, and limits where they can be sent.
- **Users:** All, P8.
- **User stories:**
  - US-VLT-01-1: As a developer, I want to store API keys in a vault protected by a key, so that they never appear in exported collections.
  - US-VLT-01-2: As a developer, I want a secret usable only for `api.example.com`, so that a malicious request cannot send it elsewhere.
  - US-VLT-01-3: As a developer, I want to disable a secret temporarily without deleting it.
- **Use case UC-VLT-01: Create the vault and add a secret**
  - Main flow: 1) Footer > Vault. 2) First time: the user creates a vault key (or, in API Client, the vault is unlocked with the profile; a separate vault key is optional, Section 32). 3) The vault table opens. 4) Add new secret: Key, Value, Allowed domains. 5) Saved encrypted.
  - Alternative: 2a) The vault is locked: the user unlocks it with the vault key. 2b) Forgotten vault key: reset the vault key, which deletes all secrets after confirmation.
- **Functional requirements:**
  - FR-VLT-01-1: Vault table: enabled checkbox, Key, Value (masked, reveal), Allowed domains (comma-separated domains and subdomains), actions.
  - FR-VLT-01-2: Filter secrets by name; sort by any column; add, edit key/value/domains inline; delete with confirmation listing affected variables and requests.
  - FR-VLT-01-3: "Set as vault secret" from selected text in a request (FR-REQ-02-8).
  - FR-VLT-01-4: Create, unlock and reset the vault key; lock on sign-out and on inactivity (setting).
  - FR-VLT-01-5: Troubleshooting views: empty secrets and unresolved references, with fixes.

### F-VLT-02 Use vault secrets

- **Status:** In scope
- **Postman reference:** `docs/use/postman-vault/use-vault-secrets`, `docs/tests-and-scripts/write-scripts/postman-sandbox-reference/pm-vault`.
- **Business purpose:** Secrets must be usable wherever a value is needed, with explicit control over which scripts may read them.
- **Users:** All, P8.
- **User stories:**
  - US-VLT-02-1: As a developer, I want to reference a secret as `{{vault:stripe-key}}` in a header.
  - US-VLT-02-2: As a developer, I want to grant scripts of one collection access to my vault, and no others.
- **Use case:** UC-VLT-02: Use a secret in a header. Main flow: 1) Header `Authorization: Bearer {{vault:api-token}}`. 2) Send to an allowed domain: the secret is resolved. Alternative: 2a) The request goes to another domain: the reference resolves empty and a warning is shown. Result: the secret is used only where allowed.
- **Functional requirements:**
  - FR-VLT-02-1: Direct reference syntax `{{vault:key}}` in requests and auth fields; references through secure variables.
  - FR-VLT-02-2: A secret is sent only to its allowed domains; otherwise the reference resolves to empty and a warning is shown.
  - FR-VLT-02-3: Scripts: `await pm.vault.get(key)`, `await pm.vault.set(key, value)`, `await pm.vault.unset(key)`; script access is off until the user enables it and grants access for "Only this collection" or "Entire workspace"; Reset Access and Grant Access controls.
  - FR-VLT-02-4: Feature availability: local vault works for manual runs, performance tests, flows, and CLI runs on the same machine (in API Client the CLI shares the database, so local vault secrets are available to the CLI after unlocking, unlike Postman where only the Shared Vault is).

### F-VLT-03 Import and export vault secrets

- **Status:** In scope
- **Postman reference:** `docs/use/postman-vault/import-export-vault-secrets`.
- **Business purpose:** Moving to another computer or giving a colleague secrets needs a safe transfer that never writes secrets in clear text.
- **Users:** All.
- **User stories:**
  - US-VLT-03-1: As a developer, I want to export my vault secrets to an encrypted file and import them on my new laptop.
- **Use case:** UC-VLT-03: Move secrets. Main flow: 1) Vault > Export, select secrets, passphrase. 2) Copy the file. 3) On the new machine: Vault > Import, passphrase, resolve conflicts. Result: secrets transferred encrypted.
- **Functional requirements:**
  - FR-VLT-03-1: Export selected secrets to an encrypted file protected by a passphrase.
  - FR-VLT-03-2: Import from such a file, with conflict handling (keep both, replace, skip).

### F-VLT-04 External vault integrations (local vault)

- **Status:** In scope
- **Postman reference:** `docs/use/postman-vault/postman-vault-integrations`, `manage-postman-vault-integrations`, `1password`, `aws-secrets-manager`, `azure-key-vault`, `hashicorp-vault`.
- **Business purpose:** Organisations keep secrets in a central secret manager; linking local vault entries to it avoids copying secrets and keeps them rotated.
- **Users:** Enterprise developers, P4.
- **User stories:**
  - US-VLT-04-1: As a developer, I want a vault secret linked to a secret in AWS Secrets Manager, fetched when needed.
- **Use case:** UC-VLT-04: Link a secret to AWS Secrets Manager. Main flow: 1) Vault > Integrations > AWS Secrets Manager; authenticate. 2) For secret `db-password`, link the AWS secret. 3) Set cache expiration. 4) Requests resolve the value from AWS when the cache expires. Alternative: authentication expired: reauthenticate. Result: no copy of the secret is kept long-term.
- **Functional requirements:**
  - FR-VLT-04-1: Integrations: 1Password, AWS Secrets Manager, Azure Key Vault, HashiCorp Vault (including OIDC authentication setup).
  - FR-VLT-04-2: Link a vault secret to an external secret; set cache expiration for fetched values; link a different secret; reauthenticate; disconnect.
  - FR-VLT-04-3: Postman restricts these integrations to an Enterprise plan; API Client offers them to everyone (PR-02).

### F-VLT-05 Shared vault

- **Status:** Deferred (cloud)
- **Postman reference:** `docs/use/postman-vault/manage-vault-secrets` (Manage shared vault secrets), `postman-vault-key` (Postman Shared Vault), `shared-vault-integrations`, `shared-vault-manage-integrations`, `shared-vault-azure-key-vault`, `shared-vault-hashicorp-vault`.
- **Business purpose:** In Postman, a team stores secrets in a cloud vault per workspace, with scopes (workspace, selected people, entire team), access requests and approvals, and links to external vaults managed by admins.
- **Users:** Teams (future).
- **User stories:**
  - US-VLT-05-1: As a team admin, I want a shared secret available to all members of one workspace without anyone seeing its value.
- **Use case:** UC-VLT-05 (future): Create a shared secret scoped to a workspace; a member requests access to a restricted secret; the admin approves.
- **Functional requirements (future):**
  - FR-VLT-05-1: Shared vault secret: key, value, allowed domains, access scope (workspace, selected users + workspace, entire team).
  - FR-VLT-05-2: Share, request access, approve or deny, view value, edit, delete.
  - FR-VLT-05-3: Team-wide vault settings; external vault connections (Azure Key Vault, HashiCorp Vault) with authentication methods, linked keys, reachability check, sign in/out per device.

---

## 15. Collections

### F-COL-01 Create and configure a collection

- **Status:** In scope
- **Postman reference:** `docs/use/use-collections/overview`, `create-collections`, `docs/use/send-requests/create-requests/intro-to-collections`.
- **Business purpose:** A collection is the reusable, shareable package of an API's requests, with shared auth, scripts and variables. It is the unit that is run, mocked, documented and exported.
- **Users:** All.
- **User stories:**
  - US-COL-01-1: As a developer, I want one collection per API with its auth, variables and scripts defined once.
  - US-COL-01-2: As a tester, I want collection-level tests that run after every request.
- **Use case UC-COL-01: Create a collection**
  - Main flow: 1) New > Collection (or + in the Collections sidebar). 2) Name it (inline). 3) The collection opens with tabs: Overview, Authorization, Scripts (Pre-request, Post-response), Variables, Runs, Settings. 4) The user adds requests (F-REQ-08).
  - Alternative: 1a) Create from a template, from a specification (F-DES-04), from history, from a captured session, or by import.
- **Functional requirements:**
  - FR-COL-01-1: Collection tabs: Overview (description, details, tags, status), Authorization (F-AUTH-01), Scripts (F-SCR-01), Variables (F-VAR-04), Runs (F-RUN-03), Settings (default behaviours inherited by requests).
  - FR-COL-01-2: Empty collection hint with "Add a request".
  - FR-COL-01-3: Collection context menu: Run, Share/Export, Rename, Duplicate, Delete, Add request, Add folder, Generate specification, Create mock server, View documentation, Monitor (Deferred), Fork (Deferred), Pin environment.

### F-COL-02 Folders and organisation

- **Status:** In scope
- **Postman reference:** `docs/use/use-collections/manage-collections` (Collection basics, Add folders), `add-requests-to-collections`.
- **Business purpose:** Large APIs need grouping (by resource, by flow); folders also carry their own auth and scripts.
- **Users:** All.
- **User stories:**
  - US-COL-02-1: As a developer, I want folders per resource so that a large API stays navigable.
  - US-COL-02-2: As a developer, I want to drag requests between folders.
- **Use case:** UC-COL-02: Reorganise. Main flow: 1) Add folder `Users`. 2) Drag five requests into it. 3) Set folder auth to inherit. Result: a structured collection.
- **Functional requirements:**
  - FR-COL-02-1: Folders nested to any depth with Overview (description), Authorization, Scripts.
  - FR-COL-02-2: Drag and drop requests and folders within and across collections; keyboard move.
  - FR-COL-02-3: Sort children (manual order, name A–Z, method), collapse/expand all.
  - FR-COL-02-4: Move an existing request to a different collection; save a history entry into a folder.
  - FR-COL-02-5: Sidebar shows method badge per request and protocol icon for non-HTTP.

### F-COL-03 Collection overview

- **Status:** In scope (activity of teammates and forks: Deferred (cloud))
- **Postman reference:** `docs/use/use-collections/collection-overview-tab`.
- **Business purpose:** The overview tells anyone opening a collection what it is, its state and its recent activity, without opening each request.
- **Users:** All; P6, P5.
- **User stories:**
  - US-COL-03-1: As a new team member, I want the collection overview to explain the API and show its recent runs.
- **Use case:** UC-COL-03: Read the overview. Main flow: 1) Open the collection. 2) Overview shows description, details, tags, status, recent runs, linked specification. 3) The user clicks View complete documentation. Result: orientation in seconds.
- **Functional requirements:**
  - FR-COL-03-1: Overview tab: editable description (Markdown), "View complete documentation" link, details (created, last modified, number of requests, ID), tags and status, recent runs with result, linked specification and mocks.

### F-COL-04 Changelog, revert, trash and recovery

- **Status:** In scope
- **Postman reference:** `docs/use/use-collections/manage-collections` (Delete, View a deleted collection, Use the changelog, Hide diffs, Recover or permanently delete, Revert collection changes).
- **Business purpose:** Mistakes in a shared asset must be reversible: see who changed what, roll back, and recover deleted collections.
- **Users:** All.
- **User stories:**
  - US-COL-04-1: As a user, I want to see the history of changes to a collection with diffs.
  - US-COL-04-2: As a user, I want to restore the collection to an earlier state.
  - US-COL-04-3: As a user, I want to recover a collection I deleted last week.
- **Use case:** UC-COL-04: Revert a bad change. Main flow: 1) Collection > Changelog. 2) The user finds the change that broke a request, opens its diff. 3) Restores the collection to the point before it. Alternative: the user deleted the collection: Trash > Recover. Result: work restored.
- **Functional requirements:**
  - FR-COL-04-1: Changelog: each save recorded with time, profile, element changed, diff (hideable).
  - FR-COL-04-2: Revert collection to a changelog point (creates a new change).
  - FR-COL-04-3: Trash: deleted collections (and other elements) listed with deletion date; recover; permanently delete; retention period setting (default 30 days).

### F-COL-05 Tags and status

- **Status:** In scope (watch notifications: Deferred (cloud))
- **Postman reference:** `docs/use/use-collections/collaborate-with-collections` (Tag a collection, Set a collection's status, Watch a collection).
- **Business purpose:** Tags and status make large numbers of collections findable and show their maturity (draft, stable, deprecated).
- **Users:** All; P5, P6.
- **User stories:**
  - US-COL-05-1: As a user, I want to filter collections by tag.
  - US-COL-05-2: As an API owner, I want to mark a collection as deprecated.
- **Use case:** UC-COL-05: Tag and status. Main flow: 1) Overview > add tag `payments`. 2) Set status Stable. 3) Sidebar filter by `payments`. Result: collections classified.
- **Functional requirements:**
  - FR-COL-05-1: Tags (free text, colour) on collections; filter sidebar by tag.
  - FR-COL-05-2: Status (for example Draft, In review, Stable, Deprecated) on collections; shown in overview and sidebar.
  - FR-COL-05-3: Watch a collection with notifications: Deferred (cloud).

### F-COL-06 Collection format on disk

- **Status:** In scope
- **Postman reference:** `docs/use/use-collections/collections-schemas` (File and directory structure, Naming and path rules, Ordering and extensibility); `docs/use/native-git/setup` (FMT rules).
- **Business purpose:** A collection stored as a folder of readable files can be reviewed and merged in Git like code.
- **Users:** P1, P4, P5.
- **User stories:**
  - US-COL-06-1: As a developer, I want each request stored as a readable file so that a Git diff shows exactly what changed.
- **Use case:** UC-COL-06: Review a change. Main flow: 1) The user edits a request's header in the app. 2) The synced file changes by one line. 3) The pull request diff shows that line. Alternative: a malformed file is reported with an FMT code. Result: collections reviewed like code.
- **Functional requirements:**
  - FR-COL-06-1: Folder representation: one directory per collection and per folder, one YAML file per request, examples in an examples directory, scripts as separate `.js` files, collection and folder definition files, variables file.
  - FR-COL-06-2: Naming rules: file names derived from element names, case-insensitive collision handling, no backslashes, paths stay inside the collection root.
  - FR-COL-06-3: Ordering of children stored explicitly; unknown fields preserved (extensibility).
  - FR-COL-06-4: Validation with error and warning codes equivalent to Postman's FMT001–FMT019 (errors) and FMT201–FMT209 (warnings), shown in the Local Files view and by the CLI `lint` command.
  - FR-COL-06-5: Read and write compatibility with Postman's v12 collection format (v3, YAML) and the v2.1 JSON format.

### F-COL-07 Fork, pull request, merge, dependencies

- **Status:** Deferred (cloud)
- **Postman reference:** `docs/collaborating-in-postman/using-version-control/version-control-overview`, `forking-elements`, `creating-pull-requests`, `reviewing-pull-requests`, `watching-pull-requests`, `dependencies`; `docs/use/use-collections/collaborate-with-collections` (Fork a collection, View pull requests).
- **Business purpose:** In Postman, team members fork a collection, change it, and propose changes back through a pull request with review; collections can depend on collections from other workspaces.
- **Users:** Teams (future).
- **User stories:**
  - US-COL-07-1: As a contributor, I want to fork a collection, change it, and propose the change through a pull request.
- **Use case:** UC-COL-07 (future): Fork, edit, open a pull request with reviewers, review the diff, approve and merge into the parent.
- **Functional requirements (future):**
  - FR-COL-07-1: Fork with label, view fork information, pull updates from parent, merge.
  - FR-COL-07-2: Pull request: create with title, description, reviewers; settings; review with diff, comment, approve, decline, edit, merge; watch notifications.
  - FR-COL-07-3: Dependencies: add a collection from its source workspace, list, update, remove.
- **Local equivalent in scope:** Git branches and merges on a synced folder (F-IO-04).

---

## 16. History

### F-HIS-01 Request history

- **Status:** In scope
- **Postman reference:** `docs/getting-started/basics/navigating-postman` (History tab: requests, collection runs, mocks, simulations), `docs/use/send-requests/response-data/troubleshooting-api-requests` (Comparing your request's history), `docs/getting-started/basics/using-api-client`; app 12.37.3 History sidebar.
- **Business purpose:** Every request sent is evidence: the user can go back to exactly what was sent and received, compare it with now, and save it if it proved useful.
- **Users:** All.
- **User stories:**
  - US-HIS-01-1: As a user, I want every sent request recorded with its response status and time, grouped by day.
  - US-HIS-01-2: As a user, I want to save a history entry into a collection.
  - US-HIS-01-3: As a user, I want to compare the current request with a past one to see what changed.
- **Use case UC-HIS-01: Reopen a past request**
  - Main flow: 1) Sidebar > History. 2) Entries grouped by day (Today, Yesterday, dates), newest first, each with method, URL, status, time. 3) The user clicks an entry; it opens in a new tab with the request as sent and the stored response.
  - Alternative: 3a) The user hovers and clicks + to save it to a collection, or the trash icon to delete it.
- **Functional requirements:**
  - FR-HIS-01-1: History records requests of every protocol, collection runs, mock runs and simulation runs.
  - FR-HIS-01-2: Filter by text, method, status class, protocol, date range.
  - FR-HIS-01-3: Multi-select: save to collection, delete; Clear all history.
  - FR-HIS-01-4: Settings: save responses in history (on/off), maximum number of entries or age.
  - FR-HIS-01-5: Compare two history entries (request and response diff).
  - FR-HIS-01-6: History is per profile (guest: per session) and per workspace.

---

## 17. Scripts and tests

### F-SCR-01 Script editor

- **Status:** In scope (AI code autocomplete and "write tests with Agent Mode": Deferred (AI))
- **Postman reference:** `docs/tests-and-scripts/write-scripts/intro-to-scripts`, `pre-request-scripts`, `test-scripts`, `test-examples`; app 12.37.3 Pre-request Script and Tests tabs with snippets.
- **Business purpose:** Scripts turn the client from a manual tool into an automation tool: prepare data before a request, extract values after it, and assert that the API behaves.
- **Users:** P1, P3, P7.
- **User stories:**
  - US-SCR-01-1: As a tester, I want to write JavaScript after the response to assert status and body.
  - US-SCR-01-2: As a developer, I want to compute a signature in a pre-request script.
  - US-SCR-01-3: As a beginner, I want snippets I can click to insert common tests.
  - US-SCR-01-4: As a team, we want shared setup code on the collection that runs for every request.
- **Use case UC-SCR-01: Add a test with a snippet**
  - Main flow: 1) Request > Scripts > Post-response. 2) The snippet panel lists common snippets. 3) The user clicks "Status code: Code is 200". 4) The code is inserted at the cursor. 5) Send; the Test Results tab shows the result.
- **Functional requirements:**
  - FR-SCR-01-1: Scripts tab with two editors: Pre-request and Post-response, on requests, folders and collections (and protocol-specific hooks for gRPC, Kafka, MCP, webhooks, Socket.IO where applicable).
  - FR-SCR-01-2: Editor: JavaScript highlighting, autocomplete of the `pm` API and of variables, linting, formatting, find/replace, line numbers, folding, settings from FR-APP-07-5, "open in a larger editor" view.
  - FR-SCR-01-3: Snippets panel (collapsible) with at least: Get an environment variable, Get a global variable, Get a variable, Get a collection variable, Set an environment variable, Set a global variable, Set a collection variable, Clear an environment variable, Clear a global variable, Clear a collection variable, Send a request, Status code: Code is 200, Response body: Contains string, Response body: JSON value check, Response body: Is equal to a string, Response headers: Content-Type header check, Response time is less than 200ms, Status code: Successful POST request, Status code: Code name has string, Response body: Convert XML body to a JSON Object, Use Tiny Validator for JSON data (JSON Schema validation).
  - FR-SCR-01-4: Script documentation: comments rendered in documentation (Add documentation to pre-request/post-response scripts).
  - FR-SCR-01-5: Packages from the package library inserted with `pm.require` (F-SCR-07).

### F-SCR-02 Script execution model

- **Status:** In scope
- **Postman reference:** `docs/tests-and-scripts/write-scripts/intro-to-scripts` (Run order of scripts), `docs/tests-and-scripts/write-scripts/postman-sandbox-reference/overview`, `pm-require` (Use global objects).
- **Business purpose:** Predictable order and a safe sandbox let users rely on scripts and run third-party collections without risk.
- **Users:** P1, P3, P7.
- **User stories:**
  - US-SCR-02-1: As a tester, I want collection scripts to run before folder and request scripts, so that shared setup happens first.
  - US-SCR-02-2: As a user importing a third-party collection, I want its scripts unable to touch my files.
- **Use case:** UC-SCR-02: Layered setup. Main flow: 1) Collection pre-request sets a timestamp. 2) Folder pre-request computes a signature using it. 3) Request pre-request adds a header. 4) Send. Alternative: a script throws: the request is not sent and the error shows the script level and line. Result: predictable composition.
- **Functional requirements:**
  - FR-SCR-02-1: Order for each request: collection pre-request, folder pre-request (outer to inner), request pre-request, send, collection post-response, folder post-response (outer to inner), request post-response.
  - FR-SCR-02-2: Scripts may be asynchronous (promises, `await`, timers); the request waits for pre-request scripts to settle; a script timeout setting stops runaway scripts.
  - FR-SCR-02-3: Sandbox: no file system, process, or network access other than `pm.sendRequest`, `pm.execution.runRequest` and the documented objects (GR-29).
  - FR-SCR-02-4: Global objects available: standard JavaScript built-ins (Array, ArrayBuffer, Atomics, BigInt and typed arrays, Boolean, DataView, Date, Error types, Intl, JSON, Map, Math, Number, Object, Promise, Proxy, Reflect, RegExp, Set, SharedArrayBuffer, String, Symbol, WeakMap, WeakSet, and others); encoding objects (`atob`, `btoa`, `TextEncoder`, `TextDecoder` and their streams); `structuredClone`; streams objects; `URL` and `URLSearchParams`; Web Crypto (`crypto`); timers; `console`.
  - FR-SCR-02-5: Built-in libraries available through `require`: ajv, chai, cheerio, csv-parse/lib/sync, lodash, moment, postman-collection, uuid, xml2js, and the Node.js-compatible modules path, assert, buffer, util, url, punycode, querystring, string_decoder, stream, timers, events. Postman lists the atob, btoa, crypto-js and tv4 packages as deprecated (replaced by the global atob/btoa, Web Crypto and ajv); whether API Client still provides them for old collections is an open decision (Section 32).
  - FR-SCR-02-6: Errors in a script are reported with line and column in the Console and the response pane; an error in a pre-request script prevents sending.
  - FR-SCR-02-7: Compatibility: scripts written for Postman's `pm` API run unchanged. Support for the older pre-`pm` syntax (`postman.*`, `tests[]`) is an open decision (Section 32).

### F-SCR-03 The `pm` scripting API

- **Status:** In scope
- **Postman reference:** `docs/tests-and-scripts/write-scripts/postman-sandbox-reference/*` (overview, pm-request, pm-response, pm-info, pm-cookies, pm-variables, pm-execution, pm-send-request, pm-test-expect, pm-require, pm-vault, pm-visualizer, pm-datasets, pm-mock, pm-state, pm-message).
- **Business purpose:** A complete, documented API is what makes scripts powerful and portable between Postman and API Client.
- **Users:** P1, P3, P7.
- **User stories:**
  - US-SCR-03-1: As a tester, I want to read the response JSON and set an environment variable from it.
  - US-SCR-03-2: As a developer, I want my Postman scripts to run unchanged.
- **Use case:** UC-SCR-03: Chain requests. Main flow: 1) Login request post-response: `pm.environment.set('token', pm.response.json().token)`. 2) Next request uses `{{token}}`. Result: authenticated flow automated.
- **Functional requirements:**
  - FR-SCR-03-1 `pm.request`: url, headers (`add`, `remove`, `upsert`, `get`, `has`, `toObject`), method, body, auth, name, id; editable in pre-request scripts; protocol-specific properties for HTTP, gRPC (metadata, messages, method path) and GraphQL (query, variables, operation).
  - FR-SCR-03-2 `pm.response`: `code`, `status`, `headers`, `cookies`, `responseTime`, `responseSize`, `text()`, `json()`, `to.have.*` and `to.be.*` assertion helpers; protocol-specific properties for gRPC (statusCode, metadata, trailers, messages) and GraphQL; JSON Schema validation (`pm.response.to.have.jsonSchema(schema)`).
  - FR-SCR-03-3 `pm.info`: `eventName` (prerequest or test), `iteration`, `iterationCount`, `requestName`, `requestId`.
  - FR-SCR-03-4 `pm.cookies`: `has`, `get`, `toObject`; `pm.cookies.jar()`: `set(url, name, value, cb)`, `set(url, {name, value, httpOnly}, cb)`, `get`, `getAll(url, options, cb)`, `unset`, `clear`; restricted to allowlisted domains (FR-NET-01-3).
  - FR-SCR-03-5 Variables: `pm.globals`, `pm.collectionVariables`, `pm.environment` each with `has`, `get`, `set`, `replaceIn`, `toObject`, `unset`, `clear`; `pm.environment.name`; `pm.iterationData` with `has`, `get`, `toObject`, `toJSON`, `unset`; `pm.variables` with `has`, `get`, `set`, `replaceIn`, `toObject`.
  - FR-SCR-03-6 `pm.sendRequest(urlOrRequest, callback)` and promise form: send an arbitrary request from a script; response object as `pm.response`.
  - FR-SCR-03-7 `pm.execution`: `setNextRequest(nameOrId | null)`, `skipRequest()`, `runRequest(id, options)` with variable resolution rules, `location` (path of the current item) and `location.current`.
  - FR-SCR-03-8 `pm.test(name, fn)` (sync and async), `pm.test.skip`, `pm.expect` (Chai BDD), `pm.expect.fail`.
  - FR-SCR-03-9 `pm.require('@scope/package')`, `pm.require('npm:package@version')`, `pm.require('jsr:package')`.
  - FR-SCR-03-10 `pm.vault.get`, `set`, `unset` (F-VLT-02).
  - FR-SCR-03-11 `pm.visualizer.set`, `pm.visualizer.clear`, `pm.getData` (F-RES-06).
  - FR-SCR-03-12 `pm.datasets(id)`, `dataset.executeView(viewId, params)`, `dataset.executeQuery(sql, params, options)` (F-DATA-01).
  - FR-SCR-03-13 `pm.mock.matchRequest()`, `pm.mock.sendExample()` with path variable, query parameter and body matching rules (F-MOCK-03).
  - FR-SCR-03-14 `pm.state`: `get`, `set`, `delete`, `has`, `keys`, `size`, `clear`, `toObject`, `increment(key, delta)`, `push(key, items)`, `addToSet(key, item)` (mocks).
  - FR-SCR-03-15 `pm.message` for message-based protocols (Kafka On message, webhook events, Socket.IO and WebSocket where scripts apply).
  - FR-SCR-03-16 Legacy (pre-`pm`) globals such as `postman.setEnvironmentVariable`, `responseBody` and `tests[...]`: provided only if the owner decides so (Section 32).

### F-SCR-04 Test assertions

- **Status:** In scope
- **Postman reference:** `docs/tests-and-scripts/write-scripts/test-scripts`, `test-examples`, `postman-sandbox-reference/pm-test-expect`, `troubleshoot-tests`.
- **Business purpose:** Tests are the verifiable promise of an API; their results drive the runner, CLI exit codes and reports.
- **Users:** P3, P1.
- **User stories:**
  - US-SCR-04-1: As a tester, I want to assert status, headers, cookies, body values, types, array and object properties, and response time.
  - US-SCR-04-2: As a tester, I want collection- and folder-level tests that apply to every request.
- **Use case:** UC-SCR-04: Assert a contract. Main flow: 1) Post-response: tests for status 200, Content-Type JSON, body matches a JSON Schema, response time under 500 ms. 2) Send. 3) Test Results show 4/4 passed. Alternative: a field missing: the schema test fails with the path of the error. Result: the contract is checked on every call.
- **Functional requirements:**
  - FR-SCR-04-1: Assertion patterns supported: status code and status name, response time, headers existence and value, cookies, body contains, JSON value, deep equality, type checks, array includes/length, object properties, value in a set, object containment, current environment name, JSON Schema validation, XML converted to JSON.
  - FR-SCR-04-2: Multiple assertions per test; a test fails at the first failed assertion with a readable message ("expected X to equal Y").
  - FR-SCR-04-3: Custom failure messages through `pm.expect(value, message)`.
  - FR-SCR-04-4: Test results are reported per request in the response pane, the runner, the CLI reporters and the Console.
  - FR-SCR-04-5: Troubleshooting guidance for common errors: deep equality, variable not defined, assertion on undefined, test not failing (missing `pm.test` wrapper or async without await).

### F-SCR-05 Requests from scripts

- **Status:** In scope
- **Postman reference:** `docs/tests-and-scripts/write-scripts/postman-sandbox-reference/pm-send-request`, `pm-execution` (runRequest).
- **Business purpose:** Some flows need an extra call (fetch a token, clean up data) without adding a visible step.
- **Users:** P1, P3, P7.
- **User stories:**
  - US-SCR-05-1: As a developer, I want to fetch a token from a pre-request script before the main request is sent.
- **Use case:** UC-SCR-05: Fetch a token in a script. Main flow: 1) Pre-request: `pm.sendRequest` to the token endpoint; on success set `token`. 2) The main request uses it. 3) The Console shows both requests nested. Result: no separate token request needed in the run.
- **Functional requirements:**
  - FR-SCR-05-1: `pm.sendRequest` with a URL string or a request definition (method, url, header, body modes), callback and promise forms, honouring proxy, certificates and cookie settings.
  - FR-SCR-05-2: `pm.execution.runRequest(requestId, options)` runs a saved request of the collection with its own scripts and returns its response, with variable overrides.
  - FR-SCR-05-3: Requests sent from scripts appear in the Console, nested under the parent request.

### F-SCR-06 Execution control

- **Status:** In scope
- **Postman reference:** `docs/tests-and-scripts/running-collections/building-workflows`, `postman-sandbox-reference/pm-execution`.
- **Business purpose:** Real API workflows branch and loop (poll until ready, skip when not applicable); the runner must follow logic expressed in scripts.
- **Users:** P3, P7.
- **User stories:**
  - US-SCR-06-1: As a tester, I want to loop over a request until a condition is met.
  - US-SCR-06-2: As a tester, I want to skip a request based on a variable.
- **Use case:** UC-SCR-06: Poll until ready. Main flow: 1) Request `Get job` post-response: if status is `running`, `pm.execution.setNextRequest('Get job')`; else continue. 2) Run the collection. 3) The runner repeats `Get job` until done, then proceeds. Alternative: the safety limit stops an endless loop. Result: asynchronous APIs testable.
- **Functional requirements:**
  - FR-SCR-06-1: `setNextRequest(name or id)` in pre-request or post-response scripts sets the next request of a collection run; `setNextRequest(null)` stops the run; the call takes effect after the current request completes and only within the same collection.
  - FR-SCR-06-2: `skipRequest()` in a pre-request script skips sending the current request (and its post-response scripts).
  - FR-SCR-06-3: Guidance and warnings: setNextRequest only works when running the whole collection or a folder in the runner; infinite loops are stopped by a maximum-iterations safety setting.

### F-SCR-07 Packages

- **Status:** In scope
- **Postman reference:** `docs/tests-and-scripts/write-scripts/packages/overview`, `package-library`, `external-package-registries`; `postman-sandbox-reference/pm-require`.
- **Business purpose:** Code shared across many scripts (auth helpers, assertion helpers) should live in one place and be versioned, not copied.
- **Users:** P1, P3.
- **User stories:**
  - US-SCR-07-1: As a team lead, I want a package of shared test helpers that every collection imports.
  - US-SCR-07-2: As a developer, I want to import a public npm or JSR package into my script.
- **Use case:** UC-SCR-07: Share helpers. Main flow: 1) Package library > Add package `@team/assert-helpers` with exported functions. 2) In any script: `const h = pm.require('@team/assert-helpers')`. 3) Edit the package once; every script uses the new version. Result: no copied code.
- **Functional requirements:**
  - FR-SCR-07-1: Package library per profile: add a package (name, summary, code), add existing code to a package, write code with exports, documentation (Markdown), edit, delete, import into scripts.
  - FR-SCR-07-2: Packages may use the built-in libraries and other packages.
  - FR-SCR-07-3: External registries: `npm:` and `jsr:` prefixes, public packages, private packages with registry credentials, pinned version or latest, list of external packages used by a script.
  - FR-SCR-07-4: Constraints: packages over 50 MB, top-level `await`, and packages needing unsupported Node.js built-ins are rejected with an explanation; default and named exports accessible (`.default`).
  - FR-SCR-07-5: External packages are cached locally so runs work offline after the first download.

### F-SCR-08 Console

- **Status:** In scope
- **Postman reference:** `docs/use/send-requests/response-data/troubleshooting-api-requests` (Debugging in the Console: opening, request errors, navigating, log statements); `docs/tests-and-scripts/write-scripts/troubleshoot-tests`; app 12.37.3 Console drawer.
- **Business purpose:** The Console is the truth of what was sent and received, including requests made by scripts, redirects and timing; it is the first tool for debugging.
- **Users:** All, P8.
- **User stories:**
  - US-SCR-08-1: As a developer, I want to see the raw request and response of every call, including redirects and script requests.
  - US-SCR-08-2: As a developer, I want `console.log` output from my scripts.
- **Use case:** UC-SCR-08: Debug a script. Main flow: 1) The user adds `console.log(pm.response.json())`. 2) Sends. 3) The Console shows the request row and the logged object, expandable. Result: the data the script sees is visible.
- **Functional requirements:**
  - FR-SCR-08-1: Console as a bottom drawer (footer button) or separate window; rows per request with method, URL, status and time; expandable to network details, request headers and body, response headers and body, and the raw request.
  - FR-SCR-08-2: Log levels from scripts: `console.log`, `info`, `warn`, `error`; objects expandable.
  - FR-SCR-08-3: Filter "All Logs" by level and by type (requests, scripts, errors); search; Clear; copy; show timestamps; hide network.
  - FR-SCR-08-4: Secrets masked (GR-28); setting to show raw (unmasked) values with a warning.

---

## 18. Collection runs

### F-RUN-01 Collection Runner

- **Status:** In scope
- **Postman reference:** `docs/tests-and-scripts/running-collections/running-collections-overview`, `intro-to-collection-runs/intro-to-collection-runs-overview`, `configure-collection-run`, `run-collection-again`, `troubleshoot-large-runs`; `docs/tests-and-scripts/run-tests/*`; `docs/tests-and-scripts/test-apis/*` (end-to-end, integration, regression, performance testing approaches).
- **Business purpose:** Running a whole collection in order, repeatedly and with data, is how APIs are regression-tested, how end-to-end flows are checked and how integration scenarios are proven.
- **Users:** P3, P1, P4.
- **User stories:**
  - US-RUN-01-1: As a tester, I want to run all requests of a collection in order and see which tests pass.
  - US-RUN-01-2: As a tester, I want to choose and reorder the requests of a run.
  - US-RUN-01-3: As a tester, I want to run 10 iterations with a 500 ms delay.
- **Use case UC-RUN-01: Run a collection manually**
  - Main flow: 1) Collection > Run (or footer Runner and drag a collection or folder in). 2) The Runner tab lists requests with checkboxes in order; the user deselects some and drags to reorder. 3) Configures: Run manually (selected), Iterations, Delay, Iteration data (data file or dataset), Environment, Advanced settings. 4) Clicks Run. 5) Results stream in per iteration and request. 6) A summary shows totals and duration.
  - Alternative: 5a) A script error occurs and "Stop run if an error occurs" is on: the run stops and reports the error. 5b) The user clicks Stop.
- **Functional requirements:**
  - FR-RUN-01-1: Run a collection or a folder; select and reorder requests; "Select all / Deselect all / Reset order".
  - FR-RUN-01-2: Choice of run mode: Run manually, Schedule runs (F-RUN-05), Automate in CLI (shows the CLI command, F-CLI-03), Performance (F-PERF-01).
  - FR-RUN-01-3: Iterations; Delay between requests (ms); Environment for the run.
  - FR-RUN-01-4: Iteration data: data file (CSV, JSON) with preview and data type (text or JSON), or dataset and view with iteration strategy (F-DATA-02).
  - FR-RUN-01-5: Advanced settings: Persist responses for a session; Turn off logs during run; Stop run if an error occurs; Keep variable values (persist variable changes after the run); Run collection without using stored cookies; Save cookies after collection run.
  - FR-RUN-01-6: Requests of all runner-supported protocols run: HTTP, GraphQL, gRPC (unary), SOAP, Kafka, MCP; protocols not supported by the runner are marked and skipped.
  - FR-RUN-01-7: Run again with the same configuration; edit configuration and run again.
  - FR-RUN-01-8: Large runs: results are written incrementally so memory stays bounded; guidance for very large runs (turn off persisted responses, turn off logs).

### F-RUN-02 Run results and history

- **Status:** In scope (share run and comment: Deferred (cloud))
- **Postman reference:** `docs/tests-and-scripts/running-collections/intro-to-collection-runs/debug-run-results`, `export-collection-runs`, `view-run-history`.
- **Business purpose:** A run is only useful if its result can be inspected in detail, compared and kept as evidence.
- **Users:** P3, P4.
- **User stories:**
  - US-RUN-02-1: As a tester, I want to filter a run's results to failed tests and open the failing request.
  - US-RUN-02-2: As a tester, I want to export results for a report.
- **Use case:** UC-RUN-02: Analyse a run. Main flow: 1) The run finishes with 3 failures. 2) Filter Failed. 3) Open a failing request to see its response. 4) Export results as JUnit. Result: failures understood and reported.
- **Functional requirements:**
  - FR-RUN-02-1: Results view: summary (passed, failed, skipped, errors, duration, average response time), per iteration and per request rows with status, time, size and test results; filter All, Passed, Failed, Skipped, Errors; open a request's full request/response (when persisted).
  - FR-RUN-02-2: Errors tab listing script errors and network errors per request; mock events tab when run with a mock.
  - FR-RUN-02-3: Keyboard navigation in results (Home, End, Page Up, Page Down with the OS-specific keys).
  - FR-RUN-02-4: Export results to JSON; also JUnit XML and HTML (as CLI reporters).
  - FR-RUN-02-5: Run history per collection (Runs tab): past runs, scheduled runs, performance runs; open, rerun, delete.
  - FR-RUN-02-6: Share a run and comment: Deferred (cloud).

### F-RUN-03 Data files

- **Status:** In scope (uploaded team data files: replaced by embedded files, FR-REQ-09-4)
- **Postman reference:** `docs/tests-and-scripts/running-collections/test-data/overview`, `working-with-data-files`.
- **Business purpose:** Data-driven tests run the same steps with many inputs from a CSV or JSON file.
- **Users:** P3.
- **User stories:**
  - US-RUN-03-1: As a tester, I want to run my collection once per row of a CSV file.
- **Use case:** UC-RUN-03: Run with a CSV. Main flow: 1) Runner > Select file. 2) Preview shows 20 rows; iterations set to 20. 3) Run. 4) Results show 20 iterations. Alternative: malformed CSV: the error names the line. Result: data-driven test run.
- **Functional requirements:**
  - FR-RUN-03-1: CSV: first row is variable names; each subsequent row one iteration; quoted values and custom delimiter supported.
  - FR-RUN-03-2: JSON: an array of objects; each object one iteration.
  - FR-RUN-03-3: Preview of the file before the run; the iteration count defaults to the number of rows.
  - FR-RUN-03-4: Values available as data variables (F-VAR-08).
  - FR-RUN-03-5: Size guidance: data files are a static snapshot; for large or live data use datasets (F-DATA-01).

### F-RUN-04 Request workflows

- **Status:** In scope
- **Postman reference:** `docs/tests-and-scripts/running-collections/building-workflows`.
- **Business purpose:** Real workflows branch, loop and stop on conditions; letting scripts direct the runner models them without a separate tool.
- **Users:** P3, P7.
- **User stories:**
  - US-RUN-04-1: As a tester, I want the run to jump to a cleanup request when a step fails.
- **Use case:** UC-RUN-04: Branch in a run. Main flow: 1) A post-response script calls `setNextRequest('Cleanup')` on failure. 2) Run. 3) The results show the jump. Result: conditional workflow.
- **Functional requirements:** FR-RUN-04-1: The runner honours `setNextRequest`, `skipRequest` and `runRequest` (F-SCR-06), shows jumps in the results, and documents the tips (use with whole-collection runs, can be set in either script, accepts request ID, runs last, limited to the collection).

### F-RUN-05 Scheduled runs

- **Status:** In scope as local schedules; Deferred (cloud) for schedules executed on servers while the user's computer is off
- **Postman reference:** `docs/tests-and-scripts/running-collections/scheduling-collection-runs`, `viewing-scheduled-collection-runs`, `scheduling-collection-runs-monitors`, `docs/tests-and-scripts/run-tests/run-tests-on-schedule`.
- **Business purpose:** Regular automatic runs catch regressions and outages without anyone pressing Run.
- **Users:** P3, P4.
- **User stories:**
  - US-RUN-05-1: As a tester, I want my smoke collection to run every hour and tell me when it fails.
- **Use case UC-RUN-05: Schedule a run**
  - Main flow: 1) Runner > Schedule runs. 2) Schedule name, Run frequency (every N minutes, hourly, daily at time, weekly on days), Environment, Iterations (max 50), Data file. 3) Notifications: desktop notification on failure; stop notifying after N consecutive failures. 4) Advanced: Retry if run fails (count), Set request timeout, Set delay before requests, Follow redirects, Enable SSL validation. 5) Save. 6) API Client runs it at the times while the app (or the CLI background service) is running.
  - Alternative: 6a) The computer was off at a scheduled time: the run is marked Missed; option to run missed schedules at startup.
- **Functional requirements:**
  - FR-RUN-05-1: Scheduled run list: view, run now, pause, resume, edit, change run order, delete.
  - FR-RUN-05-2: Scheduled run results: summary, filters by type and result (Successful, Failure, Error, Abort), time traverse (navigate across past runs on a timeline), test results, errors, console log.
  - FR-RUN-05-3: A background scheduler process (installed optionally) runs schedules even when the app window is closed, using the same database.
  - FR-RUN-05-4: Email notifications to recipients: Deferred (cloud); local notifications and optional notification to a webhook URL are in scope.

### F-RUN-06 Run with a mock

- **Status:** In scope
- **Postman reference:** `docs/tests-and-scripts/running-collections/run-collection-with-mock`, `docs/tests-and-scripts/performance-testing/run-performance-test-with-mock`.
- **Business purpose:** Test a collection against simulated dependencies (slow, failing) to check client behaviour.
- **Users:** P2, P3.
- **User stories:**
  - US-RUN-06-1: As a tester, I want to check how my flow behaves when a dependency is slow, by running against a mock scenario.
- **Use case:** UC-RUN-06: Run against a mock. Main flow: 1) Runner > select mock `payments-slow`. 2) Run. 3) The mock adds delays; results and mock events show the effect. Result: resilience tested.
- **Functional requirements:**
  - FR-RUN-06-1: Select a mock (F-MOCK-03) for a run; the mock starts locally and intercepts the origins it stands in for.
  - FR-RUN-06-2: Mock events (calls received, scenario applied) shown in the run results.

### F-RUN-07 Mixed-protocol runs

- **Status:** In scope
- **Postman reference:** `docs/tests-and-scripts/running-collections/multi-protocol-runs`.
- **Business purpose:** Event-driven systems are tested end to end only when an HTTP call and the resulting event (or the reverse) are checked in one run.
- **Users:** P10, P3.
- **User stories:**
  - US-RUN-07-1: As a tester, I want to call an HTTP endpoint and then consume the Kafka event it produced, in one run.
- **Use case:** UC-RUN-07: HTTP then Kafka. Main flow: 1) Request 1 (HTTP POST /orders) sets `orderId`. 2) Request 2 (Kafka consumer, topic orders, stop after 1 record) asserts the event contains `orderId`. 3) Run in the app and in CI. Result: the integration is verified.
- **Functional requirements:**
  - FR-RUN-07-1: A collection mixing HTTP and Kafka (and MCP) requests runs in order; producer and consumer steps follow the documented step order; variables set in one protocol are available in the next; the same works in the CLI for CI.

### F-RUN-08 Webhook-triggered runs

- **Status:** In scope via the local webhook listener (F-PROT-10); Deferred (cloud) for hosted webhook URLs
- **Postman reference:** `docs/tests-and-scripts/running-collections/collection-webhooks`.
- **Business purpose:** Some runs should start when an external event happens (a deployment, a commit) rather than on a schedule.
- **Users:** P4.
- **User stories:**
  - US-RUN-08-1: As a DevOps engineer, I want my deployment tool to call a URL that starts the smoke collection.
- **Use case:** UC-RUN-08: Trigger a run. Main flow: 1) Create a webhook trigger for the collection on the local listener. 2) The deployment tool calls it with a JSON body. 3) The run starts; scripts read the body. Result: event-driven test run.
- **Functional requirements:** FR-RUN-08-1: A webhook definition runs a collection when called, exposes the incoming body to scripts (`globals.previousRequest` equivalent and `pm.request`), and can send output to another API from scripts.

---

## 19. Performance testing and datasets

### F-PERF-01 Performance tests

- **Status:** In scope for local runs (app and CLI); Deferred (cloud) for cloud runs and static IPs
- **Postman reference:** `docs/tests-and-scripts/performance-testing/*` (testing-api-performance, performance-test-configuration, performance-test-metrics, performance-test-errors, performance-test-timeline, test-assertions/*, test-data/*, run-performance-test-with-mock, troubleshoot-performance-tests); `docs/tests-and-scripts/test-apis/performance-testing`; `docs/getting-started/importing-and-exporting/migrate-from-load-testing-tools`; `docs/postman-cli/postman-cli-run-performance-test`.
- **Business purpose:** Teams must know how the API behaves under load (latency percentiles, error rate, throughput) before users find out. Reusing functional collections for load avoids a second tool.
- **Users:** P3, P4.
- **User stories:**
  - US-PERF-01-1: As a QA engineer, I want to run my collection with 100 virtual users for 10 minutes with a ramp-up and see p95 latency and error rate.
  - US-PERF-01-2: As a QA engineer, I want the test to pass or fail against thresholds, so that CI can gate on it.
  - US-PERF-01-3: As a QA engineer, I want to compare two runs.
  - US-PERF-01-4: As a QA engineer, I want to import my JMeter test plan.
- **Use case UC-PERF-01: Run a local performance test**
  - Main flow: 1) Runner > Performance. 2) Configure: Virtual users, Test duration, Load profile (Fixed, Ramp up with initial load and ramp period, Spike with base load and spike duration, Peak with base load and peak duration), data per virtual user (data file or dataset), Pass/fail conditions (metric: Average, p90, p95, p99, Error %, Requests per second; condition; value), setup and teardown collections. 3) Run. 4) A live dashboard shows virtual users, requests per second, response times, error rate, and system resource usage of the generating machine. 5) The run ends with pass/fail and metrics.
- **Functional requirements:**
  - FR-PERF-01-1: Where to run: App (local) and CLI (local or CI); Cloud: Deferred (cloud).
  - FR-PERF-01-2: Load profiles: Fixed, Ramp up, Spike, Peak, each with draggable handles on a load graph.
  - FR-PERF-01-3: Metrics view: average, p90, p95, p99 response times, error rate, throughput, per request breakdown; customise the view; compare two runs.
  - FR-PERF-01-4: Errors view: top errors, error trends over time, drill-down to failing requests.
  - FR-PERF-01-5: Test assertion failures: when failures occur over time, failures by virtual-user load, failure trends, patterns.
  - FR-PERF-01-6: Run timeline: stages (initialising, ramping, steady, ramping down, finishing), progress, activity log events.
  - FR-PERF-01-7: Test data: data file per virtual user (CSV, JSON) or dataset with iteration strategies; access in scripts.
  - FR-PERF-01-8: Setup and teardown collections run before and after the load phase, passing state between phases.
  - FR-PERF-01-9: Packages usable in performance scripts; local vault secrets usable.
  - FR-PERF-01-10: Rename runs; view past performance runs (F-RUN-02).
  - FR-PERF-01-11: Run with a mock (F-RUN-06).
  - FR-PERF-01-12: Machine resource limits: the app warns when the requested virtual users exceed what the machine can generate, showing CPU and memory use.
  - FR-PERF-01-13: Import load tests from JMeter test plans as collections (F-IO-01).
  - FR-PERF-01-14: Troubleshooting: initialisation errors explained.

### F-DATA-01 Datasets

- **Status:** In scope (Postman Cloud Store source, sharing: Deferred (cloud); Add with AI, Ask AI: Deferred (AI))
- **Postman reference:** `docs/tests-and-scripts/datasets/overview`, `create-datasets`, `manage-datasets`, `use-datasets`, `example-dataset-views`, `query-datasets-in-scripts`; `docs/postman-cli/postman-cli-datasets`.
- **Business purpose:** Test data is often large, changing, or spread over files and databases. A dataset gives one named, queryable source of test data usable by runs, mocks, performance tests and scripts, without file size limits.
- **Users:** P3, P10.
- **User stories:**
  - US-DATA-01-1: As a tester, I want to combine a CSV of users with a Postgres table of orders and query them with SQL as iteration data.
  - US-DATA-01-2: As a tester, I want a mock to answer with rows from a dataset.
  - US-DATA-01-3: As a tester, I want to validate a response against the expected rows in a dataset.
- **Use case UC-DATA-01: Create a dataset from a database**
  - Main flow: 1) New > Dataset. 2) Add source: type Postgres; Host, Port, Database, Username, Password, optional Table, Schema; optional SSH tunnel (host, port, username, private key, host key). 3) Test connection. 4) Create a view with a SQL query (select, filter, computed columns, joins across sources). 5) Preview. 6) Use the view in a collection run.
- **Functional requirements:**
  - FR-DATA-01-1: Data source types: local file (CSV, JSON, NDJSON, spreadsheet), MySQL, Postgres, SQL Server, and custom JDBC sources (driver JAR, Java runtime; templates for Postgres, MySQL, SQL Server, Oracle, MariaDB, Snowflake, Databricks, BigQuery, Redshift, ClickHouse, SQLite, DuckDB, DB2, generic).
  - FR-DATA-01-2: Start from a sample source; dataset definition stored as a file in folder sync (YAML).
  - FR-DATA-01-3: Manage datasets: rename, add source, edit definition (YAML), delete; manage sources: add, view, update, remove, test; manage views: rename, preview, delete.
  - FR-DATA-01-4: SQL views: select all, filter rows, create new columns, join multiple sources; parameters.
  - FR-DATA-01-5: Use in collection runs, performance tests, mocks, scripts (`pm.datasets`), including writing to a database source and validating a response against a dataset.
  - FR-DATA-01-6: Troubleshooting: dataset out of sync, invalid dataset files.

### F-DATA-02 Iteration strategies

- **Status:** In scope
- **Postman reference:** `docs/tests-and-scripts/running-collections/test-data/collection-run-datasets`, `docs/tests-and-scripts/performance-testing/test-data/performance-test-dataset`, `docs/monitoring-your-api/test-data/monitors-datasets`.
- **Business purpose:** The number of iterations or virtual users rarely equals the number of data rows; the user must decide what happens when rows run out.
- **Users:** P3.
- **User stories:**
  - US-DATA-02-1: As a tester, I want 100 iterations over 10 rows, cycling through the rows.
- **Use case:** UC-DATA-02: Choose a strategy. Main flow: 1) Runner with a dataset view of 10 rows. 2) Iterations 100, strategy Round robin. 3) Run: rows repeat in order. Alternative: Stop at end: the run stops after 10. Result: controlled data use.
- **Functional requirements:**
  - FR-DATA-02-1: Iterations count independent of row count; when rows run out: Round robin (start again from the first row), Repeat last (keep using the last row), Stop at end.
  - FR-DATA-02-2: For performance tests, rows are distributed across virtual users with the same strategies.
  - FR-DATA-02-3: Create a dataset from a data file in one step.

---

## 20. Mocks and simulation

### F-MOCK-01 Collection-based mock server

- **Status:** In scope as a local mock server; Deferred (cloud) for hosted public or private mock URLs
- **Postman reference:** `docs/design-apis/mock-apis/overview`, `mock-servers/overview`, `mock-servers/from-a-collection`, `mock-servers/generate-dynamic-responses`, `tutorials/mock-with-examples`, `tutorials/mock-with-api`, `tutorials/overview`.
- **Business purpose:** Front-end, mobile and partner teams can build against an API before it exists, or while it is unavailable, by having a server that answers with the saved examples.
- **Users:** P2, P5, P3.
- **User stories:**
  - US-MOCK-01-1: As a front-end developer, I want a local URL that returns the examples of a collection.
  - US-MOCK-01-2: As a designer, I want a fixed network delay on the mock to see how my UI handles slowness.
  - US-MOCK-01-3: As a developer, I want the mock URL saved as an environment variable automatically.
- **Use case UC-MOCK-01: Create a mock server from a collection**
  - Main flow: 1) Collection > Create mock server (or New > Mock server). 2) Name, Collection (existing or new from a table of method/path/status/body), Environment (optional), Simulate a fixed network delay (none, 2G, 3G, custom ms), Save the mock URL as a new environment variable. 3) Create. 4) API Client starts a local server and shows its URL (host and port). 5) Requests to the URL return the best-matching example (F-MOCK-02).
  - Alternative: 1a) Create from request history: selected history entries become requests and examples first.
- **Functional requirements:**
  - FR-MOCK-01-1: Configuration: name, collection, environment, delay, port, start on app launch.
  - FR-MOCK-01-2: Match request body and headers (options) and optional required custom headers.
  - FR-MOCK-01-3: Dynamic responses: variables and dynamic variables (`{{$randomFirstName}}`) in example bodies are resolved per call; contextual templates reference the incoming request (path variables, query, headers, body values).
  - FR-MOCK-01-4: Wildcard variables in example paths (`:id`, `{{var}}`) match any value and can be echoed in the response.
  - FR-MOCK-01-5: Call log: every call with request, matched example, response, time; filter; troubleshooting tips for unexpected matches.
  - FR-MOCK-01-6: Start, stop, delete a mock server; it runs while the app or the CLI (`mock run`) runs.
  - FR-MOCK-01-7: CORS headers optional; HTTP access control (allowed origins).
  - FR-MOCK-01-8: Private mocks requiring an API key header, and hosted public URLs: Deferred (cloud). Locally, an optional access token header protects the mock.
  - FR-MOCK-01-9: Mock servers for GraphQL queries (examples keyed by operation).

### F-MOCK-02 Example matching

- **Status:** In scope
- **Postman reference:** `docs/design-apis/mock-apis/mock-servers/matching-algorithm`; `tutorials/mock-with-api` (Match a specific response code, response name or ID, request body or header, custom response delay).
- **Business purpose:** Predictable selection of which example answers a call is essential for mocks to be trusted.
- **Users:** P2, P5, P3.
- **User stories:**
  - US-MOCK-02-1: As a front-end developer, I want to force the mock to return the 404 example by sending `x-mock-response-code: 404`.
- **Use case:** UC-MOCK-02: Force an example. Main flow: 1) The app sends a request to the mock with `x-mock-response-code: 404`. 2) The mock filters examples by that code and returns the 404 example. Result: error paths of the client testable.
- **Functional requirements:**
  - FR-MOCK-02-1: Matching steps: 1) fetch all examples; 2) filter by HTTP method; 3) filter by custom headers (`x-mock-response-code`, `x-mock-response-name`, `x-mock-response-id`); 4) score by URL (perfect match, then reductions for trailing slash, case-insensitive match, wildcard variables, alphanumeric IDs, document distance); 5) score by parameters (match, partial match, missing); 6) check header and body matching when enabled; 7) select the highest score.
  - FR-MOCK-02-2: Control headers on incoming calls: `x-mock-response-code`, `x-mock-response-name`, `x-mock-response-id`, `x-mock-match-request-body`, `x-mock-match-request-headers`, `x-mock-response-delay`.
  - FR-MOCK-02-3: Troubleshooting guidance: distinct path variables per example, body matching, optional headers, unique example names, filtering by status code.

### F-MOCK-03 Code-based mocks

- **Status:** In scope (create a mock with Agent Mode: Deferred (AI); deploy to cloud: Deferred (cloud))
- **Postman reference:** `docs/design-apis/mock-apis/mocks/overview`, `create-a-mock`, `customize-a-mock`, `run-a-mock`; `docs/tests-and-scripts/write-scripts/postman-sandbox-reference/pm-mock`, `pm-state`; `docs/postman-cli/postman-cli-mock`.
- **Business purpose:** Example-based mocks cannot keep state or apply logic. Code mocks let the user write JavaScript handlers that behave like a real service (create, read, update, delete with state) for richer testing.
- **Users:** P2, P3, P5.
- **User stories:**
  - US-MOCK-03-1: As a developer, I want a mock that stores items posted to it and returns them on GET.
  - US-MOCK-03-2: As a developer, I want the mock to stand in for a real origin and forward unmatched calls to it.
- **Use case UC-MOCK-03: Run a code mock**
  - Main flow: 1) New > Mock. 2) Files: handler code and configuration. 3) Edit settings: Name, Port (falls back to a free port if taken), Origin (hosts it stands in for), Auto-restart on change (default on), Enable CORS. 4) Start. 5) Send local requests; the Logs tab shows requests, state changes and system entries; the State tab shows `pm.state`.
- **Functional requirements:**
  - FR-MOCK-03-1: Handler code uses `pm.mock.matchRequest()`, `pm.mock.sendExample()`, `pm.state.*`, `pm.datasets`, `pm.test`/`pm.expect`, `pm.environment`, `pm.globals`.
  - FR-MOCK-03-2: Logs filters: path text, type (Request, State, System), method, status class (2xx, 3xx, 4xx, 5xx), time (last 1, 5, 15 minutes, last hour), header name and value.
  - FR-MOCK-03-3: History of mock runs: start time, source (App, CLI), started by, duration, calls, status.
  - FR-MOCK-03-4: Forward requests to the origin when no handler matches; maximum request body size setting.
  - FR-MOCK-03-5: State sessions: when enabled, each session (identified by a header such as `x-mock-session`) has isolated state.
  - FR-MOCK-03-6: Generate a mock from a collection or specification (CLI `mock generate`).
  - FR-MOCK-03-7: Push and pull mock files with folder sync (F-IO-04).

### F-MOCK-04 Scenarios and behaviors

- **Status:** In scope
- **Postman reference:** `docs/design-apis/mock-apis/mocks/scenarios-and-behaviors`, `docs/design-apis/simulate-conditions/apply-scenarios-to-a-simulation`.
- **Business purpose:** Resilience testing: how does the client behave when a dependency is slow, failing or rate-limited?
- **Users:** P3, P2.
- **User stories:**
  - US-MOCK-04-1: As a tester, I want a scenario where 20 percent of calls fail with 5xx.
- **Use case:** UC-MOCK-04: Chaos test. Main flow: 1) Mock > Scenarios > New `flaky`. 2) Behaviour Chaos mode 20 percent. 3) Send requests with header selecting `flaky`. 4) About one in five fails with 5xx. Result: client retry logic tested.
- **Functional requirements:**
  - FR-MOCK-04-1: Scenarios: create, rename, delete; one default scenario; select the active scenario per call with a header (`x-mock-scenario`) or as the default.
  - FR-MOCK-04-2: Behaviors per scenario: Simulate error response (status code), Add response delay (ms), Simulate rate limiting (requests per minute, over-limit calls get 429), Chaos mode (random percentage of calls fail with 5xx).

### F-MOCK-05 Simulator

- **Status:** In scope (deploying a simulation to the cloud: Deferred (cloud))
- **Postman reference:** `docs/design-apis/simulate-conditions/overview`, `create-a-simulation`, `make-calls-to-a-simulation`, `view-simulation-logs-and-history`, `apply-scenarios-to-a-simulation`; `docs/postman-cli/postman-cli-simulator`.
- **Business purpose:** A system usually depends on several services; a simulation groups several mocks behind one address so a whole environment of dependencies can be simulated.
- **Users:** P3, P2, P5.
- **User stories:**
  - US-MOCK-05-1: As a tester, I want one address that simulates the payments, shipping and user services together.
- **Use case:** UC-MOCK-05: Simulate dependencies. Main flow: 1) New > Simulation with three member mocks. 2) Run locally. 3) The app under test calls the simulation URL with routing IDs. 4) Logs show calls per member. Result: a whole dependency environment simulated.
- **Functional requirements:**
  - FR-MOCK-05-1: A simulation contains member mocks; routing to a member by URL path (routing ID as first path segment) or by header.
  - FR-MOCK-05-2: Run locally; edit; simulation file definition; scenarios and behaviors (error response, delay, rate limit) per member.
  - FR-MOCK-05-3: Logs and history of simulation runs (duration, calls, status).
  - FR-MOCK-05-4: Calls from the CLI.

### F-MOCK-06 gRPC mock server

- **Status:** In scope
- **Postman reference:** `docs/use/send-requests/protocols/grpc/using-grpc-mock`.
- **Business purpose:** gRPC clients need a server to test against before the real service exists.
- **Users:** P1, P2.
- **User stories:**
  - US-MOCK-06-1: As a developer, I want a gRPC mock answering my service methods from saved examples.
- **Use case:** UC-MOCK-06: Mock a gRPC service. Main flow: 1) From a gRPC request with examples, create a mock server. 2) Point the client at the mock URL. 3) Calls return the example messages. Result: client development unblocked.
- **Functional requirements:** FR-MOCK-06-1: Create a mock from a gRPC request's saved examples; the mock answers the service methods with the example messages; reuse mock responses.

### F-MOCK-07 Hosted mock servers

- **Status:** Deferred (cloud)
- **Postman reference:** `docs/design-apis/mock-apis/mock-servers/from-a-mock` (deploy, public access, sessions, redeploy, inspect), `mock-servers/from-a-collection` (private mocks with API key).
- **Business purpose:** In Postman, mocks run on Postman's cloud at a public URL so remote teams and partners can use them.
- **Users:** Teams and partners (future).
- **User stories:**
  - US-MOCK-07-1: As an API provider, I want a public mock URL my partner can call from their network.
- **Use case:** UC-MOCK-07 (future): Deploy a mock to a hosted URL, allow public access, enable sessions, share the URL.
- **Functional requirements (future):** FR-MOCK-07-1: Deploy a mock with a unique URL (3–32 lowercase characters); FR-MOCK-07-2: Allow public access; FR-MOCK-07-3: Enable sessions; FR-MOCK-07-4: Auto deploy when the mock changes; FR-MOCK-07-5: Redeploy; inspect logs; usage limits by plan.

---

## 21. API design

### F-DES-01 Specification editor

- **Status:** In scope (generate with AI: Deferred (AI); collaboration features: Deferred (cloud))
- **Postman reference:** `docs/design-apis/overview`, `specifications/overview`, `create-a-specification`, `import-a-specification`, `edit-a-specification`, `add-files-to-a-specification`, `collaborate-with-specifications`, `migrate-to-spec-hub`, `api-builder/overview`.
- **Business purpose:** Design-first teams agree on the API contract before writing code; an editor that understands the specification formats and links them to collections keeps contract and tests aligned.
- **Users:** P5, P1, P6.
- **User stories:**
  - US-DES-01-1: As an API designer, I want to write an OpenAPI 3.1 specification with navigation, snippets and validation.
  - US-DES-01-2: As a designer, I want a specification split into several files with references.
  - US-DES-01-3: As a designer, I want to generate a JSON Schema from a sample JSON body.
- **Use case UC-DES-01: Create a specification**
  - Main flow: 1) New > Specification. 2) Choose format and version and a template (blank or example). 3) The editor opens with the file tree (multi-file), a code editor, the outline navigation, and the validation panel. 4) The user adds paths using snippets; errors appear live. 5) Saves.
- **Functional requirements:**
  - FR-DES-01-1: Formats: OpenAPI 2.0, 3.0, 3.1, 3.2; AsyncAPI 2.0, 3.0; protobuf 2 and 3; GraphQL SDL; RAML 1.0 (not 0.8); Smithy 2.0.
  - FR-DES-01-2: YAML and JSON for OpenAPI and AsyncAPI, with conversion between them.
  - FR-DES-01-3: Multi-file specifications for OpenAPI 2.0/3.0/3.1, protobuf 2/3, RAML 1.0: add files and folders, change the root file, resolve references.
  - FR-DES-01-4: Editor: outline navigation, go to definition of references, snippets for new sections, generate schema from a JSON body, duplicate and move specifications, rename and delete.
  - FR-DES-01-5: Import a specification from a file, folder, URL, raw text, or repository (F-IO-01).
  - FR-DES-01-6: Specification changelog (F-COL-04 style); tags; comments (Deferred (cloud)); share (Deferred (cloud)).
  - FR-DES-01-7: Migration of older API definitions (Postman "API Builder") into specifications on import.

### F-DES-02 Visual editor for OpenAPI

- **Status:** In scope
- **Postman reference:** `docs/design-apis/specifications/spec-hub-visual-editor`.
- **Business purpose:** Not every stakeholder writes YAML; a form-based editor lets them edit endpoints and components safely.
- **Users:** P5, P6.
- **User stories:**
  - US-DES-02-1: As a product owner, I want to add an endpoint with a form instead of writing YAML.
- **Use case:** UC-DES-02: Add an endpoint visually. Main flow: 1) Specification > Visual editor > Endpoints > Add. 2) Method, path, parameters, request body schema, responses. 3) Save; the YAML updates. Result: correct specification without YAML skills.
- **Functional requirements:**
  - FR-DES-02-1: Edit specification metadata (title, version, description, servers, contact, licence).
  - FR-DES-02-2: Endpoints: add, edit, delete operations with parameters, request bodies, responses, security.
  - FR-DES-02-3: Components: schemas, parameters, responses, security schemes: add and edit.
  - FR-DES-02-4: Tags: manage specification tags.
  - FR-DES-02-5: Code view and visual view stay in sync.

### F-DES-03 Validation and governance rules

- **Status:** In scope (team-wide governance groups, reports and scorecards: Deferred (cloud), F-GOV-01)
- **Postman reference:** `docs/design-apis/specifications/validate-a-specification`; `docs/api-governance/api-governance-overview`, `api-definition/api-definition-warnings`, `api-definition/openapi2`, `api-definition/openapi3`, `configurable-rules/configurable-rules-overview`, `configuring-api-governance-rules`, `configuring-custom-governance-functions`, `spectral`; `docs/postman-cli/postman-cli-governance`.
- **Business purpose:** Consistent, secure APIs need style and security rules checked automatically while designing and in CI, not in review meetings.
- **Users:** P5, P4, P8.
- **User stories:**
  - US-DES-03-1: As a designer, I want syntax errors and rule violations listed with their line.
  - US-DES-03-2: As an architect, I want custom rules written in Spectral format applied to all specifications.
  - US-DES-03-3: As a DevOps engineer, I want the same rules checked by the CLI in CI.
- **Use case:** UC-DES-03: Enforce a naming rule. Main flow: 1) Rules > Add custom Spectral rule: paths must be kebab-case, severity error. 2) The editor flags `/userAccounts`. 3) CI runs `spec lint` and fails the build. Result: consistent APIs.
- **Functional requirements:**
  - FR-DES-03-1: Syntax validation per format with line, column and message.
  - FR-DES-03-2: Built-in rule sets for OpenAPI 2 and OpenAPI 3 with the warning categories Postman documents: broken object level authorization, broken user authentication, excessive data exposure, injection (OpenAPI 2), improper assets management, API information, operations, models.
  - FR-DES-03-3: Custom rules in Spectral format (given, then, functions, severity, JSONPath), extending other rule sets; custom JavaScript functions.
  - FR-DES-03-4: Turn rules on/off; severity; per workspace rule configuration.
  - FR-DES-03-5: Violations panel with filter by severity and jump to location; CLI `spec lint` with the same results and exit codes.

### F-DES-04 Generate collections from a specification and keep them in sync

- **Status:** In scope
- **Postman reference:** `docs/design-apis/specifications/generate-collections`, `generate-kafka-collection-from-asyncapi`, `docs/design-apis/sync-specifications-reference`.
- **Business purpose:** A specification becomes testable immediately when a collection with one request per operation, with examples, is generated; keeping them in sync avoids drift.
- **Users:** P5, P1, P3.
- **User stories:**
  - US-DES-04-1: As a designer, I want a collection generated from my OpenAPI with requests grouped by tag or path.
  - US-DES-04-2: As a designer, I want the collection updated when the specification changes, without losing my scripts.
- **Use case:** UC-DES-04: Generate and sync. Main flow: 1) Specification > Generate collection with folders by tags. 2) Later the specification adds an endpoint. 3) Sync shows the change preview. 4) Apply; the new request appears; existing scripts are kept. Result: tests follow the contract.
- **Functional requirements:**
  - FR-DES-04-1: Generation options (as in Postman): Naming requests (Fallback by default: summary, operationId, description or URL), Folder organization (Paths by default, or Tags), Nested folder organization using tags, Set indent character, Include auth info in example requests, Enable optional parameters, Keep implicit headers, Include deprecated properties, Always inherit authentication; parameters are generated from examples.
  - FR-DES-04-2: Sync specification to collection: preview changes, apply; user-added scripts, tests and descriptions are preserved; settings: Sync example values between Spec and Collection, Remove orphan requests.
  - FR-DES-04-3: RAML sync; AsyncAPI to Kafka collection with mapping of security schemes (plain/scram to SASL, oauth2/openIdConnect to OAuth 2.0, X509 to TLS; unmapped schemes reported).
  - FR-DES-04-4: Generate a mock from the specification (F-MOCK-03) and documentation (F-DOC-01).

### F-DES-05 Generate a specification from a collection

- **Status:** In scope
- **Postman reference:** `docs/design-apis/collections/generate-specifications`, `docs/design-apis/sync-specifications-reference`.
- **Business purpose:** Code-first teams already have a working collection; generating OpenAPI from it produces a contract without starting over.
- **Users:** P1, P5.
- **User stories:**
  - US-DES-05-1: As a code-first developer, I want an OpenAPI file generated from my working collection.
- **Use case:** UC-DES-05: Generate a specification. Main flow: 1) Collection > Generate specification. 2) Review the generated OpenAPI. 3) Turn on sync. Result: a contract derived from working requests.
- **Functional requirements:**
  - FR-DES-05-1: Generate OpenAPI 3 from a collection (paths from requests, schemas inferred from examples and types).
  - FR-DES-05-2: Keep in sync collection-to-specification: sync example values option, remove orphan endpoints option.

### F-DES-06 Typed collections

- **Status:** In scope
- **Postman reference:** `docs/design-apis/collections/overview`, `add-properties-to-parameters-and-headers`, `add-properties-to-body-data`, `view-properties-and-documentation`.
- **Business purpose:** Describe the API contract directly in the collection (types, required fields, formats) so documentation and validation come from the same source as the tests.
- **Users:** P5, P1, P6.
- **User stories:**
  - US-DES-06-1: As a designer, I want to declare that `page` is an integer between 1 and 100 and see it in documentation.
- **Use case:** UC-DES-06: Type a parameter. Main flow: 1) Params > `page` > type integer, min 1, max 100, required. 2) Documentation shows the constraints. 3) Sending `page=0` shows a warning. Result: contract captured in the collection.
- **Functional requirements:**
  - FR-DES-06-1: Parameters and headers: type (string, integer, number, boolean), required, deprecated, default value, possible enum values, format (date, time, date-time, email, uuid, uri, and others), pattern (regex), min/max length, min/max value, description.
  - FR-DES-06-2: Body data: the same properties per JSON property, edit and validate body data, add data types, formats, descriptions, required, deprecated, default, enum, pattern, length and value limits.
  - FR-DES-06-3: View types for parameters, headers and body; documentation of the collection shows the types.
  - FR-DES-06-4: Requests are validated against their types before sending (warnings, not blocking).

### F-DES-07 Component library

- **Status:** In scope (team sharing: Deferred (cloud))
- **Postman reference:** `docs/design-apis/specifications/component-library`.
- **Business purpose:** Common schemas (errors, pagination, money) should be defined once and reused by every specification.
- **Users:** P5.
- **User stories:**
  - US-DES-07-1: As an architect, I want one shared Error schema referenced by every specification.
- **Use case:** UC-DES-07: Reuse a component. Main flow: 1) Create component file `errors.yaml`, publish v1. 2) Reference it from two specifications. 3) Publish v2; sync updates the references. Result: one definition, many uses.
- **Functional requirements:**
  - FR-DES-07-1: Create and edit a component file; version and publish a component file; reference a component from a specification; sync components into specifications when a new version is published.

### F-DES-08 Live documentation of a specification

- **Status:** In scope
- **Postman reference:** `docs/design-apis/specifications/view-live-documentation`.
- **Business purpose:** Seeing the documentation while writing the specification shows readers' view immediately and catches unclear descriptions.
- **Users:** P5, P6.
- **User stories:**
  - US-DES-08-1: As a designer, I want a live preview of the documentation as I edit.
- **Use case:** UC-DES-08: Preview. Main flow: 1) Open the specification. 2) Open live documentation beside it. 3) Edits update the preview. Result: documentation quality checked while designing.
- **Functional requirements:** FR-DES-08-1: A rendered documentation preview of the specification updates as the user edits it.

### F-DES-09 MCP toolsets

- **Status:** Deferred (AI)
- **Postman reference:** `docs/design-apis/toolsets/overview`, `generate-toolsets`.
- **Business purpose:** Design the tools an AI agent will use (names, descriptions, input schemas) before implementing an MCP server, generate tool definitions, test them in a harness, and generate a server implementation.
- **Users:** P1, P5 (MCP server builders) — future.
- **User stories:**
  - US-DES-09-1: As an MCP server developer, I want to design and test tool definitions before writing the server.
- **Use case:** UC-DES-09 (future): Create a toolset, generate tools, test them in a harness, refine, generate a server implementation in a connected repository.
- **Functional requirements (future):** FR-DES-09-1: Toolset structure and tool design; FR-DES-09-2: generate tools with AI; FR-DES-09-3: review and refine a tool; test tool behaviour in a harness; FR-DES-09-4: connect a repository and generate a server implementation; register the server; audit existing tools.

---

## 22. Documentation

### F-DOC-01 Author documentation

- **Status:** In scope
- **Postman reference:** `docs/publishing-your-api/postman-documentation-overview`, `api-documentation-overview`, `documenting-your-api`, `document-a-collection`, `authoring-your-documentation`.
- **Business purpose:** Documentation is how other people learn to use an API. Writing it next to the requests and examples keeps it accurate.
- **Users:** P6, P1, P5.
- **User stories:**
  - US-DOC-01-1: As a technical writer, I want to write Markdown descriptions for the collection, folders and requests, with images and links.
  - US-DOC-01-2: As a writer, I want auth details and examples included in the documentation automatically.
- **Use case:** UC-DOC-01: Document a request. Main flow: 1) Open the request's documentation pane. 2) Write a Markdown description with a table and an image. 3) Save an example. 4) The collection documentation shows the description, auth and example. Result: self-explanatory API.
- **Functional requirements:**
  - FR-DOC-01-1: Descriptions in Markdown (or a rich text editor, per the default editor setting) on collections, folders, requests, parameters, headers, body fields, examples, variables.
  - FR-DOC-01-2: Include authorization details; include examples (choose which); add links (to other requests and external), images (embedded or by URL), and embedded videos (by URL).
  - FR-DOC-01-3: Associate an environment with documentation so that variables are shown resolved (initial values only, never secrets).

### F-DOC-02 View documentation

- **Status:** In scope
- **Postman reference:** `docs/publishing-your-api/viewing-documentation`.
- **Business purpose:** Readers need a single, navigable view of an API's documentation with ready-to-copy code.
- **Users:** P6, P2, P7.
- **User stories:**
  - US-DOC-02-1: As an API consumer, I want to browse all endpoints with examples and code snippets in my language.
- **Use case:** UC-DOC-02: Read documentation. Main flow: 1) Collection > View documentation. 2) Navigate the table of contents. 3) Switch code language to Python. 4) Open a request from the page. Result: the API understood and tried.
- **Functional requirements:**
  - FR-DOC-02-1: Documentation view of a collection: table of contents, each request with method, URL, description, parameters, headers, body, auth, examples, and code snippets in a chosen language.
  - FR-DOC-02-2: Link to a request's section; open the request from the documentation.

### F-DOC-03 Export documentation as a static site

- **Status:** In scope (local equivalent of publishing)
- **Postman reference:** `docs/publishing-your-api/publishing-your-docs` (the local equivalent of publishing), `docs/publish/overview`.
- **Business purpose:** Without a cloud, documentation is shared by hosting static files anywhere (internal web server, Git pages).
- **Users:** P6, P1.
- **User stories:**
  - US-DOC-03-1: As a writer, I want a static HTML site of my collection's documentation to host on our intranet.
- **Use case:** UC-DOC-03: Export a site. Main flow: 1) Documentation > Export as HTML. 2) Choose environment and languages. 3) Save the folder; host it anywhere. Result: shareable documentation without a cloud.
- **Functional requirements:**
  - FR-DOC-03-1: Export documentation of a collection or specification as a static HTML site (single file or folder), with a style choice (light/dark), the chosen environment, and code snippet languages.
  - FR-DOC-03-2: Export as Markdown.
  - FR-DOC-03-3: CLI command to export documentation (F-CLI-06).

### F-DOC-04 Published documentation, custom domains, Run button, Fern

- **Status:** Deferred (cloud)
- **Postman reference:** `docs/publishing-your-api/publishing-your-docs`, `custom-doc-domains`, `run-in-postman/introduction-run-button`, `creating-run-button`, `customize-run-button`, `docs/fern/overview`, `docs/fern/document-a-collection`.
- **Business purpose:** In Postman, documentation is published at a public URL (optionally a custom domain), and a "Run in Postman" button lets readers import the collection in one click; Fern produces documentation sites from collections.
- **Users:** API publishers (P6) — future.
- **User stories:**
  - US-DOC-04-1: As an API provider, I want public documentation on my own domain with a button that imports the collection.
- **Use case:** UC-DOC-04 (future): Publish documentation, verify a custom domain by DNS, add a Run button to the developer portal.
- **Functional requirements (future):**
  - FR-DOC-04-1: Make documentation public; update and change publication settings; share; unpublish.
  - FR-DOC-04-2: Custom domain: add, verify by DNS, troubleshoot DNS, publish to the domain.
  - FR-DOC-04-3: "Run in API Client" button: create, customise with environments (create, edit, replace, remove), pass sign-in credentials, multiple buttons on one page.
  - FR-DOC-04-4: Documentation site generation with a third-party documentation service (Fern): claim a site, publish a collection, manage, edit published documentation.

---

## 23. Import, export and Git

### F-IO-01 Import

- **Status:** In scope (import into a cloud workspace by ID: Deferred (cloud); import with a coding agent: Deferred (AI))
- **Postman reference:** `docs/getting-started/importing-and-exporting/importing-and-exporting-overview`, `importing-data`, `migrate-from-other-clients`, `migrate-from-load-testing-tools`; `docs/postman-cli/postman-cli-collections` (`collection import`, `collection migrate`).
- **Business purpose:** Users arrive with existing work in other tools and formats. If moving it in is easy and lossless, they adopt API Client; if not, they leave.
- **Users:** All.
- **User stories:**
  - US-IO-01-1: As a Postman user, I want to import my collections, environments and globals, or a full data dump, without losing scripts and examples.
  - US-IO-01-2: As an Insomnia, Hoppscotch, Thunder Client, SoapUI or ReadyAPI user, I want my data migrated.
  - US-IO-01-3: As a designer, I want to import an OpenAPI file and get a specification and a collection.
  - US-IO-01-4: As a developer, I want to drag a folder of files into the app and import everything.
- **Use case UC-IO-01: Import a file**
  - Main flow: 1) Import (sidebar button, Ctrl/Cmd+O, or drag and drop onto the window). 2) The Import dialog offers: Files, Folder, Link (URL), Raw text, Code repository. 3) The user drops a file. 4) API Client detects the format and shows what will be imported (elements and counts) and options (for specifications: import as collection, or as specification with collection; generation options F-DES-04). 5) Import. 6) A summary lists created elements, warnings (unsupported features) and errors.
  - Alternative: 4a) The format is unknown or invalid: error with the parser message. 4b) The file is a collection v1: rejected with the instruction to convert it to v2 (Postman rule).
- **Functional requirements:**
  - FR-IO-01-1: Sources: files (multiple), folders (recursive), URL, raw text (JSON, YAML, cURL), local Git repository, remote repository (GitHub, GitLab, Bitbucket, Azure DevOps) with branch selection.
  - FR-IO-01-2: API Client and Postman formats: collection v2.0, v2.1 (JSON), v3 (YAML folder format), environments, globals, data dump (ZIP with collections, environments, globals), Postman v12 workspace folders (`.postman` with `resources.yaml`).
  - FR-IO-01-3: Specifications: OpenAPI 2.0/3.0/3.1/3.2 (single and multi-file), AsyncAPI 2.0/3.0, protobuf 2/3, GraphQL SDL and introspection JSON, RAML 1.0, Smithy 2.0, WSDL (F-PROT-07).
  - FR-IO-01-4: cURL commands (F-REQ-11).
  - FR-IO-01-5: Other clients: Insomnia (detect default data directory or select files), Hoppscotch, Thunder Client (detect default directory or select files), SoapUI and ReadyAPI XML projects (with conversion of test steps and scripts, conversion summary); HAR files (Postman's CLI imports HAR).
  - FR-IO-01-6: Load-test tools: JMeter test plans into collections ready for performance tests.
  - FR-IO-01-7: Import conflicts: same element ID already exists: keep both, replace, skip.
  - FR-IO-01-8: Large imports run in the background with progress; no rate limit (Postman limits the Free plan to five collections per minute over 500 KB; API Client has no such limit, PR-02).
  - FR-IO-01-9: Migration wizard ("Migrate to API Client") that guides the user from another client step by step.

### F-IO-02 Export

- **Status:** In scope
- **Postman reference:** `docs/getting-started/importing-and-exporting/exporting-data` (Export collections, environments, Postman data, with Native Git), `docs/getting-started/installation/settings/data-settings`.
- **Business purpose:** Users must be able to take their data anywhere, at any time, in standard formats (no lock-in), including as guests (GR-08).
- **Users:** All.
- **User stories:**
  - US-IO-02-1: As a user, I want to export a collection as Postman v2.1 JSON so that a Postman user can import it.
  - US-IO-02-2: As a user, I want a full backup of all my data as one archive.
- **Use case:** UC-IO-02: Export for a Postman user. Main flow: 1) Collection > Export. 2) Format v2.1 JSON, exclude secrets. 3) Save. 4) The colleague imports it into Postman. Result: interoperability without lock-in.
- **Functional requirements:**
  - FR-IO-02-1: Export a collection: Postman v2.1 JSON (default), v2.0 JSON, v3 YAML folder; option to include or exclude secret values and current values.
  - FR-IO-02-2: Export environments and globals (JSON), with the same secret options.
  - FR-IO-02-3: Export a specification (YAML or JSON, single or bundled).
  - FR-IO-02-4: Export all data of the profile or session: data dump ZIP (collections, environments, globals, specifications, mocks, flows, datasets definitions, packages; vault excluded unless explicitly included and encrypted).
  - FR-IO-02-5: Export from the CLI (F-CLI-06).

### F-IO-03 Share by file

- **Status:** In scope
- **Postman reference:** `docs/collaborating-in-postman/sharing/sharing-overview`, `share-elements` (local equivalents of share).
- **Business purpose:** Without a cloud, sharing an element means giving someone a file or a link to a repository.
- **Users:** All.
- **User stories:**
  - US-IO-03-1: As a user, I want to send a colleague a request by copying it as JSON or cURL.
- **Use case:** UC-IO-03: Share by file. Main flow: 1) Request > Share > Copy as cURL. 2) Paste into a chat. Alternative: Export to file. Result: work shared without a cloud.
- **Functional requirements:**
  - FR-IO-03-1: "Share" menu on elements offers: export to file, copy as JSON to clipboard, copy as cURL (requests), export documentation (F-DOC-03), and, when the workspace is synced to Git, "copy path in repository".

### F-IO-04 Folder sync and Git

- **Status:** In scope (push/pull to a Postman-like cloud: Deferred (cloud); generate artifacts with AI: Deferred (AI))
- **Postman reference:** `docs/use/native-git/overview`, `setup`, `sync`, `develop-locally`, `automation`; `docs/getting-started/basics/navigating-postman` (Local View, Connect to Git, Terminal, Git branch); `docs/flows/get-started/flows-native-git`; `docs/use/use-collections/collections-schemas`.
- **Business purpose:** Teams version API assets next to the code that implements them, review changes in pull requests, and run them in CI. Syncing a workspace with a folder of readable files gives that without any cloud.
- **Users:** P1, P4, P5.
- **User stories:**
  - US-IO-04-1: As a developer, I want my workspace mirrored into `.apiclient/` in my service repository, so that collection changes go through code review.
  - US-IO-04-2: As a developer, I want changes pulled from Git (after `git pull`) to appear in the app.
  - US-IO-04-3: As a developer in a monorepo, I want one workspace folder per service.
  - US-IO-04-4: As a developer, I want invalid files reported with clear codes.
- **Use case UC-IO-04: Connect a workspace to a repository folder**
  - Main flow: 1) Sidebar > Local Files > Open Folder. 2) The user selects the repository root (or a service folder in a monorepo). 3) API Client creates the workspace folder with a manifest file listing elements and their paths, and writes every element as files (F-COL-06). 4) From now on, saves write files; external file changes are detected and offered for reload. 5) The footer shows the Git branch; a built-in terminal opens in the folder.
  - Alternative: 2a) The folder already contains a workspace folder: API Client offers to create a workspace from it or connect it to an existing workspace. 4a) The file changed on disk and in the app: conflict resolution (keep app, keep disk, compare). 4b) Folder and workspace mismatch: explain and offer fixes (open the matching folder, disconnect).
- **Functional requirements:**
  - FR-IO-04-1: Manifest file (equivalent to Postman's `resources.yaml`) maps local paths to element IDs and lists local resources to sync.
  - FR-IO-04-2: Element types synced: collections, environments (without current values or secrets), globals, specifications, mocks, simulations, datasets definitions, flows, workspace documents.
  - FR-IO-04-3: Switch between "Database view" and "Local files view" of the workspace; disconnect a folder.
  - FR-IO-04-4: Linting with the FMT codes (FR-COL-06-4) and workspace/environment/globals configuration checks; problems listed in Local Files and by the CLI.
  - FR-IO-04-5: Built-in terminal in the folder; Git branch indicator; the app does not run Git commands itself except on explicit user action (initialise repository, show status).
  - FR-IO-04-6: CI automation guidance: lint on pull request, publish on merge (CLI, F-CLI-13).
  - FR-IO-04-7: Interoperability: a folder written by Postman v12 Native Git (`.postman/`) can be opened and converted.

---

## 23a. Ready-made collections of real APIs

### F-DEMO-01 Library of ready-made collections

- **Status:** In scope
- **Postman reference:** `docs/postman-api-network/overview` and `explore/*` (public collections that users fork: its local, offline equivalent), `docs/getting-started/quick-start` (first request and collection), `docs/publishing-your-api/run-in-postman/*` (import a collection in one click: the Deferred cloud counterpart).
- **Business purpose:** A new user learns the tool fastest on APIs they really use. Ready-made collections for popular services remove the work of reading documentation and building requests, prove the product against real APIs, and give every user a working example of auth, variables, scripts, tests and the runner.
- **Users:** P1, P2, P3, P7, P9.
- **User stories:**
  - US-DEMO-01-1: As a new user, I want ready collections for the APIs I use (AI providers, Google Drive, OneDrive, Slack), so that I can send a real request within minutes.
  - US-DEMO-01-2: As a developer, I want to check that my key or sign-in works with one action, so that I know the setup is right before I build anything.
  - US-DEMO-01-3: As a cautious user, I want requests that change data or cost money to be labelled and skipped in runs by default, so that a run never surprises me.
  - US-DEMO-01-4: As a team lead, I want the collections to follow the vendors' published specifications, so that I can trust them.
- **Use case UC-DEMO-01: Start with a real API**
  - Actor: any user, guest or signed in. Main flow: 1) The user opens Library from Home. 2) Picks "Anthropic Claude" and reads the setup guide. 3) Installs it into the workspace. 4) Stores the API key in the vault as the guide says. 5) Runs "Check my credentials" and sees it pass. 6) Sends "Create message" and reads the response. Alternative: 5a) The check fails (401): the vendor's error is explained and the guide step to fix it is shown. 4a) The collection uses OAuth (Google Drive, OneDrive): the user creates their own OAuth client as the guide says and gets a token in the token manager. Result: a working request against the real API.
- **Functional requirements:**
  - FR-DEMO-01-1: A Library, reachable from Home, the New dialog and the Import dialog, lists the shipped collections with provider, description, last verified date and the vendor specification revision; it works offline and in a guest session; installing creates ordinary, editable elements and offers keep both, replace or skip on a conflict; a newer shipped version is offered as an update that keeps the user's own changes.
  - FR-DEMO-01-2: Every shipped collection has one folder per resource, an environment template (base URL and credential variable names only), request documentation with a link to the vendor's page, at least one example per request, tests for status and response shape on every request that can run read-only, and a setup guide for getting credentials.
  - FR-DEMO-01-3: The Library ships collections for: OpenAI (the public API and the Codex models through the Responses API, plus the Agents API marked beta; ChatGPT has no separate public API, so its entry explains that); Anthropic Claude; xAI Grok; OpenCode (local server); Google Drive; Microsoft OneDrive through Microsoft Graph; Slack Web API; and the owner's own platform XCrawler (the JavMeta application: API v1 with API keys and MCP over HTTP, and the API v2 of its web application). CrawlerX is a PHP library without an HTTP API, so it has no collection.
  - FR-DEMO-01-4: Credentials are always the user's own: stored in the vault or typed, never bundled; for OAuth providers the user registers their own application and no client secret is shipped; default scopes are the least privileged that allow the read-only requests; the shipped catalogue contains no credential and no personal data.
  - FR-DEMO-01-5: Every request is validated automatically against the vendor's machine-readable specification when one is published (pinned snapshot in the repository), otherwise against a recorded snapshot of the vendor's official documentation with its URL and retrieval date; a request that does not exist in the source fails the build.
  - FR-DEMO-01-6: "Check my credentials" (app) and `apiclient library verify <provider>` (CLI) run the collection's read-only requests with the user's credentials, show a pass/fail table with the vendor's errors explained, and never run labelled requests; a monthly job compares the pinned sources with the vendors' latest and reports drift as an issue without changing collections.
  - FR-DEMO-01-7: Requests that write data or may incur cost are labelled in the UI and excluded by default from collection runs and from the CLI run command.
  - FR-DEMO-01-8: Each Library entry shows the date and specification revision it was last verified against.
  - FR-DEMO-01-9: OpenCode runs on the user's computer: its collection includes the steps to start `opencode serve` with a server password, uses basic authentication, and can generate its requests from the OpenAPI document that the user's own server serves at `/doc`.
  - FR-DEMO-01-10: Apart from sending a request, the Library needs no network.
  - FR-DEMO-01-11: Every collection has end-to-end tests at the strongest level its API allows, and the Library states which level each collection reached: (a) contract level, every request validated against the vendor source (FR-DEMO-01-5); (b) a real running instance, for APIs that can be self-hosted (OpenCode, XCrawler/JavMeta): CI starts the vendor's released software with deterministic fixtures and runs the whole collection against it over real HTTP, asserting status, response schema and business behaviour across requests (for example create an API key, authenticate with it, revoke it, see 401); (c) live, for hosted APIs (OpenAI, Anthropic, xAI, Google Drive, OneDrive, Slack): a manually triggered and scheduled workflow that uses credentials the owner stores as repository secrets and runs only the read-only requests.
  - FR-DEMO-01-12: Collections for the owner's own platform default to a local instance; a production or staging address is entered by the user as a variable and is never a default; requests that change data or call an administration route are labelled; end-to-end tests never target a production system.

---

## 23b. End-user refinements, production protection and response comparison

These features come from the end-user review of the interface prototype (owner decision 2026-11-28).

### F-UX-01 End-user refinements

- **Status:** In scope
- **Postman reference:** none; derived from the end-user review of the prototype and the observed behaviour of Postman 12.37.3 (which has none of these refinements in this form).
- **Business purpose:** Small touches decide whether a tool feels easy: a first run with something to press, warnings where the eye already is, fewer buttons to remember, and a way back after a mistake.
- **Users:** All, especially P9 and new users.
- **User stories:**
  - US-UX-01-1: As a new user, I want a ready first collection, so that I know what to do on the first minute.
  - US-UX-01-2: As a developer, I want undefined variables flagged under the URL, so that I do not send a broken request.
  - US-UX-01-3: As a user, I want to see which authorization a request really uses, so that I do not guess.
  - US-UX-01-4: As a user, I want to undo a delete at once, so that a slip costs nothing.
  - US-UX-01-5: As a tester, I want to see how far a run has gone and how long it will take.
- **Use case UC-UX-01: Delete and undo**
  - Actor: any user. Main flow: 1) The user deletes a request from the sidebar. 2) A message "Deleted Refund charge" with Undo appears for 8 seconds. 3) The user clicks Undo. 4) The request returns to its place. Alternative: 3a) The message disappears; the element is in the Trash (collections) or can be restored through the changelog. Result: no data lost by a slip.
- **Functional requirements:**
  - FR-UX-01-1: A "Getting started" collection of four steps (send a first request, send JSON, use a variable, write a test) runs against the bundled local echo server; a guest session opens on it; it can be deleted and restored from the Library.
  - FR-UX-01-2: Variables used by a request that are undefined or empty are listed in a warning line under the URL bar with the actions Create variable and Remove from URL; sending stays possible.
  - FR-UX-01-3: The request header line shows the effective authorization type and the element it comes from (for example "Bearer Token from Payments API").
  - FR-UX-01-4: The footer shows Console, Runner, Vault and Cookies; a Tools menu holds Globals, Capture traffic, Find and replace, Terminal, Trash and Troubleshooting; every item is also reachable from the command palette.
  - FR-UX-01-5: In a guest session a compact chip in the header shows "Guest" and the number of unsaved items; its popover offers Create profile, Sign in and Export; closing the app still shows the dialog of GR-05.
  - FR-UX-01-6: The response viewer has a Tree view with collapsible nodes; hovering a node offers Copy JSONPath, Set as variable and Add test.
  - FR-UX-01-7: After deleting an element, a message with Undo is shown for 8 seconds.
  - FR-UX-01-8: Settings has a search box that filters tabs and options.
  - FR-UX-01-9: A running collection shows a progress bar, "iteration x of y, request n of m", live passed, failed and error counts, elapsed time and the estimated remaining time.
  - FR-UX-01-10: Every button tooltip shows its shortcut; at the first start a coach mark points to Ctrl/Cmd+K.

### F-SAFE-01 Production protection

- **Status:** In scope
- **Postman reference:** none; new in API Client (owner decision 2026-11-28).
- **Business purpose:** The most costly mistake with an API client is a write request sent to the wrong environment. Marking an environment as protected and asking before writes removes that mistake.
- **Users:** All, P1, P3, P4.
- **User stories:**
  - US-SAFE-01-1: As a developer, I want Production to look different and ask before I send a write, so that I never change production by accident.
  - US-SAFE-01-2: As a DevOps engineer, I want runs against a protected environment to refuse writes unless I allow them explicitly, so that a pipeline cannot change production by accident.
- **Use case UC-SAFE-01: Send a DELETE to Production**
  - Actor: developer. Main flow: 1) The user selects the environment "Production (protected)". 2) The workbench gets a red frame and a bar. 3) The user sends a DELETE. 4) A dialog names the method, the URL and the environment and asks for confirmation. 5) The user confirms; the request is sent. Alternative: 5a) The user cancels; nothing is sent. Result: no write reaches production without a deliberate action.
- **Functional requirements:**
  - FR-SAFE-01-1: An environment can be marked protected (set in the environment editor); a protected environment is shown with a red colour accent.
  - FR-SAFE-01-2: While a protected environment is active, the window has a red frame and a bar saying so.
  - FR-SAFE-01-3: A request with method POST, PUT, PATCH or DELETE, or any request labelled "writes data", asks for confirmation naming the method, URL and environment; the user may skip the question for that request for the rest of the day.
  - FR-SAFE-01-4: In the Collection Runner and the CLI, such requests are refused against a protected environment unless the user turns on "Allow writes to protected environments" for that run (CLI option `--allow-protected`).
  - FR-SAFE-01-5: Requests sent from scripts (`pm.sendRequest`, `pm.execution.runRequest`) follow the same rule.

### F-RES-07 Compare with previous response

- **Status:** In scope
- **Postman reference:** `docs/use/send-requests/response-data/troubleshooting-api-requests` (Comparing your request's history) is the closest feature; this one compares the responses.
- **Business purpose:** After a deployment, the first question is what changed in the response. Comparing with the previous response of the same request answers it at once.
- **Users:** P1, P3, P5.
- **User stories:**
  - US-RES-07-1: As a developer, I want to compare this response with the previous one, so that I see what my change did to the API.
  - US-RES-07-2: As a tester, I want volatile headers ignored, so that the comparison shows real differences.
- **Use case UC-RES-07: Compare responses after a deployment**
  - Actor: developer. Main flow: 1) The user sends the request. 2) Clicks "Compare with previous". 3) A side-by-side view shows removed and added lines, status and time changes. Alternative: 3a) There is no previous response: a message explains that history with saved responses is needed. Result: the change in the API is visible at once.
- **Functional requirements:**
  - FR-RES-07-1: "Compare with previous" opens a side-by-side comparison of the previous and the current response of the same request, taken from history.
  - FR-RES-07-2: A summary shows counts of removed and added lines and the change of status and time.
  - FR-RES-07-3: An option "Ignore volatile headers" (default on) ignores Date, ETag and similar headers.
  - FR-RES-07-4: When no previous response exists, a message names the setting "save responses in history".

---

## 24. Capture traffic

### F-CAP-01 Built-in capture proxy

- **Status:** In scope
- **Postman reference:** `docs/use/capturing-request-data/capture-overview`, `capture-with-proxy`, `capturing-http-requests`, `capturing-https-traffic`.
- **Business purpose:** To test or document an existing application (mobile app, single-page app, legacy client), the developer needs the API calls it really makes. A capture proxy records them and turns them into requests.
- **Users:** P2, P8, P1.
- **User stories:**
  - US-CAP-01-1: As a mobile developer, I want to point my phone's proxy at API Client and capture the app's API calls, including HTTPS.
  - US-CAP-01-2: As a tester, I want to filter captured traffic by host, method, status and type, and save selected requests into a collection.
- **Use case UC-CAP-01: Capture HTTPS traffic from a phone**
  - Main flow: 1) Footer > Capture > Proxy. 2) Port (default 5559, as in Postman; changeable), target: save to history or to a collection, capture cookies option. 3) Start session. 4) Install API Client's root certificate on the device (instructions per platform) and set the device's Wi-Fi proxy to the computer's IP and port. 5) Use the app; captured requests list live. 6) Stop; select requests; save to a collection.
- **Functional requirements:**
  - FR-CAP-01-1: Proxy session: start, pause, stop; port; capture requests and/or responses; capture cookies into the cookie jar ("Add to Cookie Jar").
  - FR-CAP-01-2: Filters during capture: URL must contain / must not contain (text or regex), methods, status codes, content types, exclude images/JS/CSS resources.
  - FR-CAP-01-3: Session results: table of requests (time, method, URL, status, type, size, duration), group by domain or endpoint, search; open a request; save selected to a collection or history; export session.
  - FR-CAP-01-4: HTTPS: generate a root certificate on first use (stored in the profile's proxy folder per OS); installation instructions for Windows (including OpenSSL), macOS, CentOS/RHEL, Ubuntu (system, Chrome, Firefox), iOS, Android; certificate troubleshooting.
  - FR-CAP-01-5: Previous sessions listed and reopenable.

### F-CAP-02 Browser capture extension (Interceptor)

- **Status:** In scope
- **Postman reference:** `docs/use/capturing-request-data/interceptor`, `syncing-cookies`; `docs/getting-started/basics/about-postman-agent` (Interceptor Agent).
- **Business purpose:** Capturing a web application's API calls and its logged-in cookies is easiest from the browser itself, without proxy and certificate setup.
- **Users:** P2, P8.
- **User stories:**
  - US-CAP-02-1: As a front-end developer, I want to capture the requests of a site I am logged into and replay them in API Client with my session cookies.
- **Use case:** UC-CAP-02: Capture a logged-in site. Main flow: 1) Install the extension and bridge. 2) Start an interceptor session filtered to `api.example.com`, with cookie sync. 3) Use the site. 4) Captured requests appear in API Client; cookies are in the jar. 5) Save requests to a collection and resend them. Result: real browser traffic reproduced.
- **Functional requirements:**
  - FR-CAP-02-1: A browser extension for Google Chrome, Microsoft Edge, Mozilla Firefox and Apple Safari (the browsers Postman Interceptor lists), plus a native bridge to the desktop app.
  - FR-CAP-02-2: Capture session with filters (methods, domains and URL patterns), results in the app, save to collection.
  - FR-CAP-02-3: Cookie sync: choose domains; cookies flow from the browser into the cookie jar continuously during the session.
  - FR-CAP-02-4: Install guide for the extension and the bridge per operating system.

### F-CAP-03 Embedded browser tool

- **Status:** In scope (Agent Mode driving the browser and generating tests: Deferred (AI))
- **Postman reference:** `docs/use/capturing-request-data/browser-tool/overview`, `inspect-traffic`, `agent-mode-web-apps`.
- **Business purpose:** Opening a web page inside the API client and seeing its network calls next to the page removes the switch between browser developer tools and the client.
- **Users:** P2, P8.
- **User stories:**
  - US-CAP-03-1: As a front-end developer, I want to open my web app inside API Client and turn any of its network calls into a request.
- **Use case:** UC-CAP-03: Inspect a page. Main flow: 1) Open the browser tool with a URL. 2) Interact with the page. 3) The network panel lists calls. 4) Open one as a request and save it. Result: no switching between browser and client.
- **Functional requirements:**
  - FR-CAP-03-1: Open a URL in an embedded browser; network panel lists requests; open any as a request; save to collection.
  - FR-CAP-03-2: Interaction log: source (user or agent), action (navigated, clicked), locator (Playwright-style), time since previous.
  - FR-CAP-03-3: Developer tools for the embedded page.
  - FR-CAP-03-4: Agent Mode uses (generate Playwright tests, API tests, documentation from user flows, debug, explore dashboards): Deferred (AI).

### F-CAP-04 Request agents (where requests are sent from)

- **Status:** In scope for the desktop agent; Deferred (cloud) for a cloud agent
- **Postman reference:** `docs/getting-started/basics/about-postman-agent` (Desktop, Cloud, Interceptor, Browser agents; select an agent).
- **Business purpose:** In Postman's web app, requests must be sent through an agent to avoid browser CORS limits. API Client is a desktop app and sends requests directly; the concept matters only for the deferred cloud.
- **Users:** All.
- **User stories:**
  - US-CAP-04-1: As a user, I want requests sent directly from the desktop app with no browser CORS limit.
- **Use case:** UC-CAP-04: Send without CORS issues. Main flow: 1) The user sends a request to an API without CORS headers. 2) The desktop engine sends it natively. 3) The response arrives. Result: no CORS failure.
- **Functional requirements:**
  - FR-CAP-04-1: API Client desktop sends requests natively (no CORS restriction).
  - FR-CAP-04-2: Sending through the browser extension (to use the browser's network identity) is available as an option.
  - FR-CAP-04-3: Cloud agent: Deferred (cloud).

---

## 25. Flows

### F-FLOW-01 Flow editor and local execution

- **Status:** In scope (deploy, share and embed, credits: Deferred (cloud); AI blocks and evals: Deferred (AI))
- **Postman reference:** `flows/overview`, `flows/get-started/*`, `flows/build-flows/*` (create, structure, organize, configure, analyze, troubleshoot), `flows/reference/*` (blocks, TypeScript, Flows Query Language), `flows/cookbook/*`, `flows/tutorials/*`; `docs/postman-cli/postman-cli-flows`; `docs/billing/flows-usage`.
- **Business purpose:** Many API tasks are workflows (call A, transform, branch, loop, call B) that non-programmers also need to build. A visual editor with blocks makes them buildable, runnable and understandable without writing a script.
- **Users:** P7, P3, P6, P1.
- **User stories:**
  - US-FLOW-01-1: As an integration engineer, I want to chain requests visually, passing data from one response into the next.
  - US-FLOW-01-2: As a tester, I want loops over a list, pagination and polling without code.
  - US-FLOW-01-3: As an analyst, I want to visualise the result of a flow as a table or chart.
  - US-FLOW-01-4: As a user, I want to run a flow on a schedule.
- **Use case UC-FLOW-01: Build and run a flow**
  - Main flow: 1) New > Flow. 2) The canvas shows a Start block. 3) The user adds blocks from the block list or by dragging from a block output; connects outputs to inputs. 4) Configures each block (request from a collection, values, expressions in FQL or TypeScript). 5) Runs the flow; each block shows its output; logs appear in the console. 6) Saves a snapshot.
- **Functional requirements:**
  - FR-FLOW-01-1: Canvas: add, move, delete, clone blocks; create connections; zoom, pan, fit; comments; group and organise; undo/redo.
  - FR-FLOW-01-2: Trigger blocks: Start, Schedule, Request (incoming request when deployed — deployment Deferred (cloud)).
  - FR-FLOW-01-3: Action blocks: HTTP Request, API Request (saved request from a collection), GraphQL Request, gRPC Request, Connector (third-party action), MCP, Flow Module (call another flow), Output Module, Response.
  - FR-FLOW-01-4: Logic blocks: Condition, If, Validate, Evaluate (FQL or TypeScript), Delay, Or.
  - FR-FLOW-01-5: Looping blocks: Repeat, For, Collect; patterns for external data, pagination and polling.
  - FR-FLOW-01-6: Visualize blocks: Output Display (table, chart, text, JSON), Log.
  - FR-FLOW-01-7: Data blocks: String, Bool, Number, Null, Select, Now, Date, Date and Time, List, Record, Create Variable, Get Variable, Template, Get Configuration.
  - FR-FLOW-01-8: AI blocks: AI Agent, AI Media, Create with AI, AI Request; evals: Deferred (AI).
  - FR-FLOW-01-9: Flows Query Language (FQL): basic value selection, conditional selection, structured results, data manipulation, function reference; TypeScript in Evaluate blocks.
  - FR-FLOW-01-10: Configuration: requests and variables used by a flow; snapshots (save and restore versions); scenarios (sets of input values); configure values of actions.
  - FR-FLOW-01-11: Date and time handling, find and filter data, form-data actions.
  - FR-FLOW-01-12: Analyze: visualize data, run analytics, slides (present results); credits report: Deferred (cloud).
  - FR-FLOW-01-13: Connectors catalogue of third-party actions (each needs the user's own credentials for that service).
  - FR-FLOW-01-14: Run locally in the app and from the CLI (`flows run`, `flows list`, `flows list-runs`, `flows get-run`).
  - FR-FLOW-01-15: Deploy, trigger by URL, share and embed flows: Deferred (cloud).
  - FR-FLOW-01-16: Flows are synced as files with folder sync (F-IO-04).
  - FR-FLOW-01-17: Troubleshooting help, cookbook examples and beginner/advanced tutorials available from the app's help.
  - FR-FLOW-01-18: MCP server flows (expose a flow as an MCP server): Deferred (AI).

---

## 26. Command-line interface (CLI)

The CLI is part of API Client (BR-06). It reads and writes the same SQLite database (GR-15), uses the same request engine, script sandbox, variable resolution and runner as the app (PR-03), and can also work on files directly (collection files, folder-synced workspaces) without a database.

### F-CLI-01 CLI basics

- **Status:** In scope
- **Postman reference:** `docs/postman-cli/postman-cli-overview`, `postman-cli-installation`, `postman-cli-basic` (`postman`, `update`, `status`, `feedback`), `postman-cli-options` (global options, exit codes), `postman-cli-agents-and-ci` (non-interactive use, machine-readable output, exit codes), `postman-cli-troubleshooting`; `docs/reference/newman-cli/migrate-to-postman-cli`.
- **Business purpose:** Automation (CI/CD, scripts, coding agents) needs a predictable command-line tool with stable output and exit codes.
- **Users:** P4, P3, P1.
- **User stories:**
  - US-CLI-01-1: As a DevOps engineer, I want to install the CLI with one command on Linux, macOS and Windows, including in a container.
  - US-CLI-01-2: As a DevOps engineer, I want JSON output and documented exit codes, so that pipelines can react.
  - US-CLI-01-3: As a Newman user, I want my existing Newman commands to keep working with minimal changes.
- **Use case:** UC-CLI-01: Install and check. Main flow: 1) The engineer installs the CLI in a CI image. 2) Runs `apiclient --version` and `apiclient status --json`. 3) Parses the JSON. Result: the tool is ready for the pipeline.
- **Functional requirements:**
  - FR-CLI-01-1: Install methods: bundled with the app (Add-ons), npm package, standalone binaries for Windows, macOS, Linux (x64, arm64), container image; uninstall instructions.
  - FR-CLI-01-2: `apiclient` (help), `apiclient --version`, `apiclient update`, `apiclient status` (version, database location, signed-in profile, lock state).
  - FR-CLI-01-3: Global options: `--json` (machine-readable output), `-y/--yes` (skip confirmations), `--db <path>` (database file), `--profile <name>`, `--guest`, `--workspace <id|name>`, `--no-color`, `--quiet`, `--verbose`.
  - FR-CLI-01-4: Exit codes: 0 success; non-zero on failure; documented per command; `request` and `collection run` exit with a failure code when any test fails.
  - FR-CLI-01-5: Non-interactive mode: never prompts when stdin is not a terminal or `--yes` is set; secrets come from environment variables or a profile unlocked with a key from an environment variable.
  - FR-CLI-01-6: Newman compatibility: a `newman`-compatible command alias accepting Newman's main options; a migration guide mapping Newman options to API Client options.
  - FR-CLI-01-7: Shell completion scripts for bash, zsh, fish, PowerShell.
  - FR-CLI-01-8: Troubleshooting guide (authentication, proxy, certificates, file access).

### F-CLI-02 Profiles and sessions in the CLI

- **Status:** In scope
- **Postman reference:** `docs/postman-cli/postman-cli-auth` (`login`, `signup`, `logout`, `whoami`, keep your work when you sign in), `postman-cli-authenticate-and-configure` (credential precedence, login and temporary sessions, local project layout, local and cloud mode).
- **Business purpose:** The CLI must respect the same profile separation as the app and offer the guest model for throw-away use in CI.
- **Users:** P4, P1.
- **User stories:**
  - US-CLI-02-1: As a DevOps engineer, I want CI runs to use a throw-away guest session.
  - US-CLI-02-2: As a developer, I want the CLI to use my profile's collections and unlocked vault.
- **Use case:** UC-CLI-02: Use a profile in a script. Main flow: 1) `apiclient login --profile dev` (password prompt). 2) `apiclient collection run Orders -e Staging`. 3) `apiclient logout`. Alternative: in CI, `--guest` with collection files. Result: same data and separation as the app.
- **Functional requirements:**
  - FR-CLI-02-1: `apiclient login [--profile name]` (password prompt, or `APICLIENT_PASSWORD` / key file in non-interactive mode), `logout`, `whoami`, `profile create`, `profile list`.
  - FR-CLI-02-2: Guest mode: `--guest` runs a command in a temporary session (GR-04); `--save-to-profile <name>` saves the session into a profile at the end (GR-07).
  - FR-CLI-02-3: Credential precedence documented: command option > environment variable > signed-in session.
  - FR-CLI-02-4: File mode: commands that accept a path (collection file or folder-synced workspace) work without any database.

### F-CLI-03 Run collections

- **Status:** In scope (uploading run results to a cloud: Deferred (cloud))
- **Postman reference:** `docs/postman-cli/postman-cli-run-collection`, `postman-cli-collections` (`collection run`), `postman-cli-reporters`; `docs/tests-and-scripts/run-tests/run-tests-with-ci-cd`; `docs/tests-and-scripts/running-collections/multi-protocol-runs` (Run in CI).
- **Business purpose:** The same collection that is run by hand must run in CI with the same result and produce reports CI systems understand.
- **Users:** P4, P3.
- **User stories:**
  - US-CLI-03-1: As a DevOps engineer, I want `apiclient collection run ./api.json -e staging.json --reporters cli,junit` in my pipeline.
  - US-CLI-03-2: As a tester, I want to run only one folder with a data file and 5 iterations.
- **Use case UC-CLI-03: Run in CI**
  - Main flow: 1) The pipeline installs the CLI. 2) Runs `apiclient collection run <collection> -e <environment> -d data.csv -n 5 --reporters cli,junit --reporter-junit-export results.xml --bail`. 3) The CLI prints progress and a summary table. 4) Exit code 0 if all tests pass; non-zero otherwise. 5) The CI publishes the JUnit file.
- **Functional requirements:**
  - FR-CLI-03-1: Collection source: database ID or name, collection file (v2.0, v2.1, v3), folder-synced workspace path, URL.
  - FR-CLI-03-2: Options: `-e/--environment` (ID or file), `-g/--globals` (ID or file), `--env-var name=value` (repeatable), `--global-var name=value` (repeatable), `-i` (request or folder by name, ID or path, repeatable), `-n/--iteration-count`, `-d/--iteration-data` (CSV/JSON), `--iteration-data-dataset` and `--iteration-data-view`, `--dataset`, `--delay-request <ms>`, `--timeout <ms>` (whole run), `--timeout-request <ms>`, `--timeout-script <ms>`, `--bail [failure|folder]`, `--ignore-redirects`, `-k/--insecure`, `--cookie-jar <path>`, `--export-cookie-jar <path>`, `--working-dir <path>`, `--no-insecure-file-read`, `--disable-unicode`, `--allow-stdio` (MCP STDIO servers), `--color on|off|auto`, `--ssl-client-cert`, `--ssl-client-key`, `--ssl-client-passphrase`, `--ssl-extra-ca-certs`, `--export-environment <path>`, `--export-globals <path>`, `--mock <mock>` (run with a mock).
  - FR-CLI-03-3: Reporters: `cli` (default), `json`, `junit`, `html`, selectable together with `--reporters cli,json,junit,html`; export paths per reporter (`--reporter-<name>-export`).
  - FR-CLI-03-4: CLI reporter options: `--reporter-cli-silent`, `--reporter-cli-show-timestamps`, `--reporter-cli-no-summary`, `--reporter-cli-no-failures`, `--reporter-cli-no-assertions`, `--reporter-cli-no-success-assertions`, `--reporter-cli-no-console`, `--reporter-cli-no-banner`.
  - FR-CLI-03-5: All runner-supported protocols (HTTP, GraphQL, gRPC unary, SOAP, Kafka, MCP) run in the CLI with no plan restriction (Postman restricts gRPC, GraphQL and Kafka CLI runs to paid plans; API Client does not, PR-02).
  - FR-CLI-03-6: Kafka runs produce reports with the documented Kafka-specific content.
  - FR-CLI-03-7: Secrets in reports and logs are masked (GR-28).
  - FR-CLI-03-8: Results are optionally stored in the profile's run history (`--save-run`), visible in the app.

### F-CLI-04 Manage elements from the CLI

- **Status:** In scope
- **Postman reference:** `docs/postman-cli/postman-cli-collections` (new, folder add/get/update/rm, get, delete, list, request add/get/update/rm, example add/get/list/update/rm), `postman-cli-environments` (new, list, get, delete, var set/get/unset), `postman-cli-globals` (get, var get/set/unset), `postman-cli-requests` (`postman request`), `postman-cli-workspace`, `postman-cli-describe`.
- **Business purpose:** Coding agents and scripts must create and change API assets without the GUI.
- **Users:** P4, P1, coding agents.
- **User stories:**
  - US-CLI-04-1: As an automation script, I want to add a request to a collection without the GUI.
  - US-CLI-04-2: As a developer, I want to send one quick request from the terminal with tests.
- **Use case:** UC-CLI-04: Add a request. Main flow: 1) `apiclient collection request add Orders --name 'Get order' --method GET --url '{{baseUrl}}/orders/:id'`. 2) The app shows the new request. Result: assets managed from code.
- **Functional requirements:**
  - FR-CLI-04-1: `collection new|get|list|delete`; `collection folder add|get|update|rm`; `collection request add|get|update|rm`; `collection example add|get|list|update|rm`.
  - FR-CLI-04-2: `environment new|list|get|delete`; `environment var set|get|unset`; `globals get`; `globals var get|set|unset`.
  - FR-CLI-04-3: `request <url> [options]`: send one ad-hoc request with method, headers, body, auth, tests from a file; exit code is the number of failed tests (0 = success, 2xx–3xx response and all tests passed), as Postman documents for `postman request`.
  - FR-CLI-04-4: `workspace list|get|new|delete|use`.
  - FR-CLI-04-5: `describe` prints a machine-readable description of the commands for coding agents.

### F-CLI-05 Lint, migrate, convert

- **Status:** In scope
- **Postman reference:** `docs/postman-cli/postman-cli-collections` (`collection lint`, `collection migrate`, `collection import`), `postman-cli-environments` (`environment lint`), `postman-cli-globals` (`globals lint`), `postman-cli-governance`, `postman-cli-publish-api-versions`.
- **Business purpose:** Collection files in Git must be validated and converted automatically, like source code.
- **Users:** P4, P1.
- **User stories:**
  - US-CLI-05-1: As a DevOps engineer, I want pull requests that break collection files to fail lint.
- **Use case:** UC-CLI-05: Lint in CI. Main flow: 1) The pipeline runs `apiclient collection lint ./.apiclient`. 2) An FMT error exits non-zero with file and code. Result: invalid files never merge.
- **Functional requirements:**
  - FR-CLI-05-1: `collection lint`, `environment lint`, `globals lint`: FMT rules (FR-COL-06-4) with severity and exit codes.
  - FR-CLI-05-2: `collection migrate`: v2.1 JSON to v3 YAML folder format and back.
  - FR-CLI-05-3: `collection import --type curl|har|jmeter|readyapi|openapi|insomnia|hoppscotch|thunder-client`.

### F-CLI-06 Import, export, documentation, backup

- **Status:** In scope
- **Postman reference:** `docs/getting-started/importing-and-exporting/*` (CLI equivalents), `docs/postman-cli/postman-cli-collections` (`collection generate spec`, `collection sync spec`).
- **Business purpose:** Automation needs import, export, documentation export and backups without the GUI.
- **Users:** P4, P6.
- **User stories:**
  - US-CLI-06-1: As a DevOps engineer, I want a nightly backup of the database.
  - US-CLI-06-2: As a writer, I want documentation exported in the build.
- **Use case:** UC-CLI-06: Nightly backup. Main flow: 1) A scheduled job runs `apiclient db backup ~/backups/apiclient-$(date +%F).db`. 2) The backup is consistent while the app runs. Result: recoverable data.
- **Functional requirements:**
  - FR-CLI-06-1: `import <source>` and `export <element> --format ...` mirroring F-IO-01 and F-IO-02.
  - FR-CLI-06-2: `docs export <collection|spec> --format html|markdown --out <path>` (F-DOC-03).
  - FR-CLI-06-3: `db backup <path>`, `db restore <path>`, `db info`, `db migrate` (GR-18, GR-20).
  - FR-CLI-06-4: `collection generate spec`, `collection sync spec` (F-DES-05).

### F-CLI-07 Specifications in the CLI

- **Status:** In scope (publishing to a cloud catalog: Deferred (cloud))
- **Postman reference:** `docs/postman-cli/postman-cli-governance` (`spec lint`, `spec list`, `spec get`, `spec create`, `spec delete`, `spec file add|update|rm|get`, `spec generate collection`, `spec sync collection`, `api lint`); `docs/postman-cli/postman-cli-github-actions` (Validate specifications).
- **Business purpose:** Specification quality gates belong in CI.
- **Users:** P4, P5.
- **User stories:**
  - US-CLI-07-1: As an architect, I want every specification change linted in CI with our rules.
- **Use case:** UC-CLI-07: Lint a specification. Main flow: 1) `apiclient spec lint openapi.yaml --rules .spectral.yaml`. 2) Violations printed; exit non-zero on errors. Result: rule compliance enforced.
- **Functional requirements:**
  - FR-CLI-07-1: `spec lint <file|id>` with rule sets and custom Spectral rules, output and exit codes for CI.
  - FR-CLI-07-2: `spec list|get|create|delete`; `spec file add|update|rm|get`.
  - FR-CLI-07-3: `spec generate collection`, `spec sync collection`.

### F-CLI-08 Mocks and simulations in the CLI

- **Status:** In scope (deploy and push to cloud: Deferred (cloud))
- **Postman reference:** `docs/postman-cli/postman-cli-mock` (`mock run`, `generate`, `get`, `list`, `delete`, `stop`, `push`, `deploy`, `log`; forward requests to the origin; request body size), `postman-cli-simulator`.
- **Business purpose:** Mocks are needed in CI and in local development scripts where no GUI runs.
- **Users:** P4, P2, P3.
- **User stories:**
  - US-CLI-08-1: As a tester, I want CI to start a mock, run tests against it, and stop it.
- **Use case:** UC-CLI-08: Mock in CI. Main flow: 1) `apiclient mock run payments --port 4010 &`. 2) Run the tests. 3) `apiclient mock stop payments`. 4) `apiclient mock log` for diagnostics. Result: hermetic CI tests.
- **Functional requirements:**
  - FR-CLI-08-1: `mock run <mock|collection> [--port] [--forward-to-origin] [--max-body-size]`, `mock stop`, `mock list`, `mock get`, `mock delete`, `mock log [--follow]`, `mock generate --from <collection|spec>`.
  - FR-CLI-08-2: `simulation run|stop|list|log` and calls through a simulation.

### F-CLI-09 Datasets in the CLI

- **Status:** In scope
- **Postman reference:** `docs/postman-cli/postman-cli-datasets` (`dataset create`, `list`, `get`, `query`, `jdbc inspect`, `source list|add|update|remove|test`, `view list|create|update|delete|run`, `delete`).
- **Business purpose:** Test data must be prepared and queried in pipelines too.
- **Users:** P3, P4.
- **User stories:**
  - US-CLI-09-1: As a tester, I want to run a dataset view from the CLI to check the data before a run.
- **Use case:** UC-CLI-09: Query data. Main flow: 1) `apiclient dataset view run users active`. 2) Rows printed as a table or JSON. Result: data checked in automation.
- **Functional requirements:** FR-CLI-09-1: All dataset, source and view operations of F-DATA-01, plus `dataset query <sql>` and `dataset jdbc inspect <driver>`.

### F-CLI-10 MCP in the CLI

- **Status:** In scope
- **Postman reference:** `docs/postman-cli/postman-cli-mcp` (`mcp inspect`, `tools list`, `tools call`, `resources list`, `resources templates list`, `resources read`, `prompts list`, `prompts get`, `login`, `logout`, `credentials`; scripts on a saved MCP request).
- **Business purpose:** MCP servers are tested in CI and by coding agents from the terminal.
- **Users:** P1, P4.
- **User stories:**
  - US-CLI-10-1: As an MCP server developer, I want CI to list my tools and call one with arguments.
- **Use case:** UC-CLI-10: Test an MCP server. Main flow: 1) `apiclient mcp tools list --command node --args server.js`. 2) `apiclient mcp tools call search --args '{"q":"x"}'`. 3) Output JSON; scripts of the saved request run. Result: MCP server verified in CI.
- **Functional requirements:**
  - FR-CLI-10-1: Target options: a saved MCP request, or `--url`/`--header` (HTTP) or `--command`/`--args`/`--env` (STDIO).
  - FR-CLI-10-2: Commands: `mcp inspect`, `mcp tools list`, `mcp tools call <name> --args <json>`, `mcp resources list`, `mcp resources templates list`, `mcp resources read <uri>`, `mcp prompts list`, `mcp prompts get <name>`, `mcp login`, `mcp logout`, `mcp credentials`.
  - FR-CLI-10-3: OAuth 2.1 login for MCP servers answering 401/403, with credentials stored as profile secrets.
  - FR-CLI-10-4: Scripts and tests of a saved MCP request run in the CLI.

### F-CLI-11 Performance tests in the CLI

- **Status:** In scope
- **Postman reference:** `docs/postman-cli/postman-cli-run-performance-test`, `docs/tests-and-scripts/performance-testing/testing-api-performance` (Automate performance tests in CI/CD).
- **Business purpose:** Performance gates in CI catch latency regressions before release.
- **Users:** P3, P4.
- **User stories:**
  - US-CLI-11-1: As a QA engineer, I want CI to fail when p95 exceeds 300 ms under 50 users.
- **Use case:** UC-CLI-11: Performance gate. Main flow: 1) `apiclient performance run Checkout --vus 50 --duration 5m --assert 'p95<300'`. 2) Exit non-zero when the condition fails. Result: performance regression blocked.
- **Functional requirements:** FR-CLI-11-1: `performance run <collection>` with virtual users, duration, load profile, data, pass/fail conditions; summary output, JSON output and exit code by pass/fail.

### F-CLI-12 Secrets in the CLI

- **Status:** In scope (shared vault commands: Deferred (cloud))
- **Postman reference:** `docs/postman-cli/postman-cli-secrets` (`postman secret`).
- **Business purpose:** Automation must read and rotate secrets without exposing them.
- **Users:** P4.
- **User stories:**
  - US-CLI-12-1: As a DevOps engineer, I want to set a secret from a pipeline variable without printing it.
- **Use case:** UC-CLI-12: Set a secret. Main flow: 1) `apiclient vault unlock` with a key from an environment variable. 2) `apiclient secret set api-token --from-env TOKEN`. 3) Output masked. Result: secret stored safely.
- **Functional requirements:** FR-CLI-12-1: `vault unlock`, `vault lock`, `secret list|get|set|unset` for the local vault, masked output unless `--reveal`.

### F-CLI-13 CI/CD integration

- **Status:** In scope
- **Postman reference:** `docs/postman-cli/postman-cli-github-actions` (run collections, run monitors, validate specifications), `docs/integrations/ci-integrations`, `docs/use/native-git/automation`.
- **Business purpose:** Teams adopt API testing in CI only when it is one copy-paste step.
- **Users:** P4.
- **User stories:**
  - US-CLI-13-1: As a DevOps engineer, I want a ready GitHub Action that runs my collection and publishes the JUnit report.
- **Use case:** UC-CLI-13: Add API tests to GitHub Actions. Main flow: 1) Copy the command from Runner > Automate in CLI. 2) Add the official action step with it. 3) The workflow runs on each push and uploads the report. Result: API tests in CI in minutes.
- **Functional requirements:**
  - FR-CLI-13-1: Official GitHub Action and documented examples for GitHub Actions, GitLab CI, Jenkins, Azure Pipelines, Bitbucket Pipelines, CircleCI, Travis CI.
  - FR-CLI-13-2: Runner "Automate in CLI" tab generates the exact command for the current runner configuration.
  - FR-CLI-13-3: Recipes: lint collection files on pull request; run collections on merge; validate specifications.

### F-CLI-14 Flows, flows runs and application tests in the CLI

- **Status:** In scope for local flow runs; Deferred (cloud) for create/deploy/trigger on a cloud; application capture: Deferred (cloud)
- **Postman reference:** `docs/postman-cli/postman-cli-flows` (`list`, `create`, `trigger`, `deploy`, `run`, `update`, `delete`, `list-runs`, `get-run`), `postman-cli-application` (`app test`, `app setup-capture`, `app init`).
- **Business purpose:** Flows are run from automation as well as from the app.
- **Users:** P4, P7.
- **User stories:**
  - US-CLI-14-1: As an integration engineer, I want a cron job to run a flow locally.
- **Use case:** UC-CLI-14: Run a flow. Main flow: 1) `apiclient flows run sync-customers`. 2) `apiclient flows get-run <id>` shows outputs. Result: flows automated without the GUI.
- **Functional requirements:** FR-CLI-14-1: `flows list|run|list-runs|get-run` locally; `flows create|update|delete` on the local database; `flows deploy|trigger`: Deferred (cloud). FR-CLI-14-2: `app test`, `app setup-capture`, `app init` (Application Inventory): Deferred (cloud).

### F-CLI-15 Cloud-only CLI commands

- **Status:** Deferred (cloud) / Deferred (AI)
- **Postman reference:** `docs/postman-cli/postman-cli-workspace` (push/pull), `postman-cli-teams`, `postman-cli-search`, `postman-cli-monitoring`, `postman-cli-run-monitor`, `postman-cli-publish-api-versions`, `postman-cli-sdk-gen`, `postman-cli-webhooks`, `postman-cli-dependencies`, `postman-cli-context-graph`, `postman-cli-init` (agent skills), `postman-cli-skills`, `postman-cli-collections` (`collection publish`, `collection share`), `postman-cli-environments` (`environment share`), `postman-cli-auth` (`signup`).
- **Business purpose:** In Postman these commands act on the Postman cloud: sync workspaces, search the API Network, manage teams, run cloud monitors, publish API versions, generate SDKs in the cloud, manage webhooks and dependencies, query the Context Graph with AI, install agent skills.
- **Users:** Teams using cloud features (future).
- **User stories:**
  - US-CLI-15-1: As a DevOps engineer, I want to push the repository's workspace to the team cloud on merge.
- **Use case:** UC-CLI-15 (future): On merge, CI runs `workspace push`; monitors are run with `monitor run`; SDKs regenerated with `sdk generate`.
- **Functional requirements (future):** FR-CLI-15-1: `workspace push|pull`, `team list|use`, `search`, `monitor run|list|get`, `api publish`, `sdk generate`, `webhook list|create|delete`, `dependency add|list|get|install|update|remove`, `collection publish|share`, `environment share`; FR-CLI-15-2 (AI): `context-graph ask|status|ingest git|ingest workspaces|ingest status`, `init` with agent skills, `skills status|update`, `describe` for agents.

---

## 27. Platform REST API

### F-PAPI-01 Programmatic API to the API Client data

- **Status:** Deferred (cloud)
- **Postman reference:** the 283 pages under `https://learning.postman.com/api-docs/` (Postman API reference: analytics, APIs, audit logs, billing, collections, comments, environments, forks, mocks, monitors, private API network, pull requests, secret scanner, SCIM, specifications, tags, users, webhooks, workspaces, and others); `docs/reference/postman-api/*`; `docs/administration/service-accounts`.
- **Business purpose:** In Postman, a REST API lets programs and integrations read and change everything in the Postman cloud with an API key.
- **Users:** Platform engineers, tool builders (future).
- **User stories:** US-PAPI-01-1: As a platform engineer, I want to create and update collections and environments from my own tools through a REST API.
- **Use case:** UC-PAPI-01 (future): A tool calls the REST API with an API key to create a collection and read run results.
- **Functional requirements (future):** FR-PAPI-01-1: A REST API with API keys and service accounts covering every element type, run results and administration; rate limits; webhooks.
- **Local equivalent in scope:** the CLI with `--json` output (Section 26) provides programmatic access to the local database.

---

## 28. Collaboration (deferred)

All features of this section are `Deferred (cloud)`. They need a shared service through which several users see the same elements. The local equivalents in scope are export/import files (F-IO-02, F-IO-03) and folder sync with Git (F-IO-04).

### F-COLLAB-01 Share elements with people

- **Status:** Deferred (cloud)
- **Postman reference:** `docs/collaborating-in-postman/collaborate-in-postman-overview`, `collaboration-concepts`, `api-collaboration-features`, `sharing/sharing-overview`, `sharing/share-elements`, `sharing/share-with-guests`, `requesting-access-to-elements`.
- **Business purpose:** Teams work on the same API assets; sharing with roles avoids copies drifting apart.
- **Users:** Teams (future).
- **User stories:** US-COLLAB-01-1: As a team lead, I want to share a collection with a teammate as Editor and with a stakeholder as Viewer. US-COLLAB-01-2: As a user without access, I want to request Editor access and be approved.
- **Use case:** UC-COLLAB-01 (future): The owner shares a collection with a teammate as Editor; a viewer requests edit access; the owner approves.
- **Functional requirements (future):** FR-COLLAB-01-1: Share an element with specific users, groups or the whole team; roles Viewer and Editor; link sharing. FR-COLLAB-01-2: Share with Guests (non-team users) under the documented rules; change guest access. FR-COLLAB-01-3: Request Editor access; approve or deny; manage team access through shared resources.

### F-COLLAB-02 Share a request with its response

- **Status:** Deferred (cloud)
- **Postman reference:** `docs/collaborating-in-postman/sharing/share-responses`.
- **Business purpose:** Asking a colleague for help is faster with a link that shows exactly what was sent and received.
- **Users:** Teams (future).
- **User stories:**
  - US-COLLAB-02-1: As a developer asking for help, I want to share a link showing my request and its response.
- **Use case:** UC-COLLAB-02 (future): Share a request with its response; the colleague opens the link and sees both.
- **Functional requirements (future):** FR-COLLAB-02-1: Share a request together with a response; view a shared request and response; manage (unshare) shared requests. Local equivalent: export the request with its response as an example (F-EX-01).

### F-COLLAB-03 Comments

- **Status:** Deferred (cloud)
- **Postman reference:** `docs/collaborating-in-postman/comments`; `docs/use/use-collections/collaborate-with-collections` (Add comments); `docs/use/send-requests/response-data/examples` (Add comments to an example).
- **Business purpose:** Discussion attached to the exact request, line of script or field reduces miscommunication.
- **Users:** Teams (future).
- **User stories:**
  - US-COLLAB-03-1: As a reviewer, I want to comment on a specific header of a request and mention its author.
- **Use case:** UC-COLLAB-03 (future): Select text in a request, add an inline comment with @mention, the author replies and resolves it.
- **Functional requirements (future):** FR-COLLAB-03-1: Global comments on collections, folders, requests, examples, specifications, pull requests, with Markdown formatting and @mentions. FR-COLLAB-03-2: Inline comments on part of a request, example or script. FR-COLLAB-03-3: Share a link to a comment; reply; resolve; edit; delete. FR-COLLAB-03-4: Commenting best practices shown in help.

### F-COLLAB-04 Live sessions

- **Status:** Deferred (cloud)
- **Postman reference:** `docs/collaborating-in-postman/live-sessions`.
- **Business purpose:** Pair-debugging an API in real time.
- **Users:** Teams (future).
- **User stories:**
  - US-COLLAB-04-1: As two developers debugging together remotely, we want to see each other's edits live.
- **Use case:** UC-COLLAB-04 (future): Start a live session on a collection, share the link, edit together, end the session.
- **Functional requirements (future):** FR-COLLAB-04-1: Start a live session on an element; collaborators see each other's edits and responses in real time; share a session link; end or leave a session.

### F-COLLAB-05 Version control between users (fork, pull request, watch)

- **Status:** Deferred (cloud)
- **Postman reference:** see F-COL-07.
- **Business purpose:** Several people changing the same assets need review and merge, as with code.
- **Users:** Teams (future).
- **User stories:**
  - US-COLLAB-05-1: As a contributor, I want my changes reviewed before they reach the team's collection.
- **Use case:** UC-COLLAB-05 (future): Fork, change, open a pull request, review, merge (as UC-COL-07).
- **Functional requirements (future):** FR-COLLAB-05-1: Fork, pull request (create, review with diff, comment, approve, decline, merge), watch and dependency management as specified in FR-COL-07-1 to FR-COL-07-3, applied to collections, environments, specifications and flows.

### F-COLLAB-06 Workspace updates and notifications

- **Status:** Deferred (cloud)
- **Postman reference:** `docs/collaborating-in-postman/using-workspaces/internal-workspaces/workspace-updates`; `docs/getting-started/basics/navigating-postman` (Notifications); `docs/integrations/available-integrations/slack/personal-notification-types`.
- **Business purpose:** Teams must learn about changes and requests that concern them without checking every element.
- **Users:** Teams (future).
- **User stories:**
  - US-COLLAB-06-1: As an API owner, I want to announce a breaking change to everyone using my workspace.
- **Use case:** UC-COLLAB-06 (future): Post a workspace update; members are notified and reply.
- **Functional requirements (future):** FR-COLLAB-06-1: Post, edit, delete workspace updates; respond. FR-COLLAB-06-2: In-app notification centre (mentions, access requests, pull requests, monitor failures); notification badge on the app icon.

### F-COLLAB-07 Teams and organisations

- **Status:** Deferred (cloud)
- **Postman reference:** `docs/collaborating-in-postman/use-teams`; `docs/administration/managing-your-team/*` (team settings, invites, groups, member management, team profile); `docs/administration/enterprise/organizations`, `migrate-to-orgs`; `docs/administration/team-merge`.
- **Business purpose:** Organisations group people into teams with membership, invitations and structure.
- **Users:** Team admins (future).
- **User stories:**
  - US-COLLAB-07-1: As an admin, I want to invite people to a team and organise them in groups.
- **Use case:** UC-COLLAB-07 (future): Create a team, invite members, create groups, assign roles.
- **Functional requirements (future):** FR-COLLAB-07-1: Create a team; invite members; join requests; groups; team profile; leave a team; switch teams. FR-COLLAB-07-2: Organisations containing several teams; migrate a team into an organisation; merge teams.

### F-COLLAB-08 Private API Network

- **Status:** Deferred (cloud)
- **Postman reference:** `docs/collaborating-in-postman/private-api-network/overview`, `explore`, `manage`, `migrate`.
- **Business purpose:** An internal catalogue where an organisation's teams discover each other's APIs.
- **Users:** Organisations (future).
- **User stories:**
  - US-COLLAB-08-1: As a developer in a large company, I want to find which team owns an internal API.
- **Use case:** UC-COLLAB-08 (future): Search the Private API Network, open the owning workspace, request access.
- **Functional requirements (future):** FR-COLLAB-08-1: Search and browse the network; request to add a workspace; manage team and organisation workspaces in the network; migrate the network.

### F-COLLAB-09 Public elements management

- **Status:** Deferred (cloud)
- **Postman reference:** `docs/collaborating-in-postman/manage-public-elements` (public workspaces, public documentation, collection access keys, collection JSON links).
- **Business purpose:** Anything made public must be inventoried and revocable to avoid accidental exposure.
- **Users:** Admins (future).
- **User stories:**
  - US-COLLAB-09-1: As an admin, I want a list of everything my team made public and to revoke a link.
- **Use case:** UC-COLLAB-09 (future): Open public elements management, find a collection JSON link, revoke it.
- **Functional requirements (future):** FR-COLLAB-09-1: List and manage everything a team has made public; revoke collection access keys and JSON links.

### F-COLLAB-10 Public API Network

- **Status:** Deferred (cloud)
- **Postman reference:** `docs/postman-api-network/overview`, `explore/*`, `showcase/*` (15 pages: team profiles, verified teams, publishing workspaces, listing APIs, analytics for publishers); app 12.37.3 Explore and search of the Public API Network.
- **Business purpose:** A public directory where API providers publish and consumers discover APIs, collections and teams.
- **Users:** API publishers and consumers (future).
- **User stories:**
  - US-COLLAB-10-1: As a developer, I want to find a public API's ready-made collection and fork it.
- **Use case:** UC-COLLAB-10 (future): Search the public network, open a provider's workspace, fork its collection.
- **Functional requirements (future):** FR-COLLAB-10-1: Explore and search public APIs, collections, workspaces and teams. FR-COLLAB-10-2: Publisher showcase: team profile, verification, listing, categories, analytics. FR-COLLAB-10-3: Fork public collections into a workspace.

---

## 29. AI features (deferred)

All features of this section are `Deferred (AI)`. When built, they must let the user bring their own model provider and API key (Postman offers this in "Use your own API key"), so that API Client stays free (PR-02).

### F-AI-01 Agent Mode

- **Status:** Deferred (AI)
- **Postman reference:** `docs/getting-started/basics/about-agent-mode`, `about-ai`; `docs/use/agent-mode/overview`, `get-started`, `recipes`, `skills`, `enterprise`, `troubleshoot`, `use-your-own-api-key`; `docs/billing/agent-mode-usage`; `docs/reports/agent-mode-usage-reports`; `docs/getting-started/installation/settings/ai-settings`.
- **Business purpose:** An AI assistant inside the client that can read and change the workspace (create requests, write tests, debug failures, document collections, generate mocks) from natural-language instructions saves time on repetitive work and helps beginners.
- **Users:** All.
- **User stories:**
  - US-AI-01-1: As a developer, I want to ask "write tests for every request in this collection" and review the changes before they apply.
  - US-AI-01-2: As a developer, I want the assistant to explain a failing response and propose a fix.
  - US-AI-01-3: As a user, I want to use my own model API key and see my usage.
- **Use case:** UC-AI-01 (future): Generate tests. Main flow: 1) Open AI panel. 2) '@' select a collection, ask to write tests for every request. 3) The assistant proposes script changes as diffs. 4) The user approves some and rejects others. Result: tests added faster, under user control.
- **Functional requirements (future):**
  - FR-AI-01-1: Chat panel (right sidebar "AI" and Home) with suggestions for blank conversations, "@" to pick context (collections, requests, environments, specifications, files), natural-language tasks.
  - FR-AI-01-2: Options: model selection, web search on/off, show AI suggestions in the status bar, show error diagnosis next to errors, code autocomplete in script editors.
  - FR-AI-01-3: Changes proposed by the assistant are shown as diffs and applied only after approval.
  - FR-AI-01-4: Recipes (prepared multi-step prompts) and skills (automated tasks).
  - FR-AI-01-5: MCP servers as tools for the assistant, including servers not listed by default.
  - FR-AI-01-6: Use your own API key: add, use, control costs, replace, remove; data handling statement.
  - FR-AI-01-7: Enterprise controls: fine-grained user access, security guardrails, MCP governance; usage reports.
  - FR-AI-01-8: Troubleshooting help.

### F-AI-02 Agent Mode on cloud and automations

- **Status:** Deferred (AI) and Deferred (cloud)
- **Postman reference:** `docs/use/agent-mode-cloud/overview`, `get-started`, `automations`.
- **Business purpose:** In Postman, the assistant runs on a cloud and can be invoked from Slack or Microsoft Teams, or run on triggers (automations) with delivery targets.
- **Users:** Teams (future).
- **User stories:**
  - US-AI-02-1: As a developer, I want to ask the assistant from Slack to check whether an endpoint is healthy.
- **Use case:** UC-AI-02 (future): Mention the agent in a chat channel; it runs in an isolated cloud environment and posts the answer.
- **Functional requirements (future):** FR-AI-02-1: Invoke from chat tools after authorising them and a Git host. FR-AI-02-2: Automations: create from a template, triggers, delivery targets, manage. FR-AI-02-3: Run securely in isolation; discover APIs.

### F-AI-03 Context Graph

- **Status:** Deferred (AI)
- **Postman reference:** `docs/use/context-graph/get-started`, `cli-query`, `mcp-query`; `docs/postman-cli/postman-cli-context-graph`.
- **Business purpose:** A knowledge graph of an organisation's APIs, repositories and workspaces that agents query to answer questions about dependencies.
- **Users:** Architects, developers in large organisations (future).
- **User stories:**
  - US-AI-03-1: As an architect, I want to ask which services call the payments API.
- **Use case:** UC-AI-03 (future): Ingest repositories and workspaces, then ask a natural-language question from the CLI and get an answer with sources.
- **Functional requirements (future):** FR-AI-03-1: Data model of services, APIs, operations and their relations; ingest from Git and workspaces; query by natural language from the CLI and through an MCP toolset; status of asks; telemetry statement.

### F-AI-04 Plugin for coding agents

- **Status:** Deferred (AI)
- **Postman reference:** `docs/postman-plugin/overview`, `skills`, `work-with-postman`, `install/overview`, `install/desktop-app`, `install/detected-agents`, `install/per-agent`, `install/load-skills`; `docs/postman-cli/postman-cli-init`, `postman-cli-skills`, `postman-cli-describe`; `docs/getting-started/overview` (For coding agents).
- **Business purpose:** Coding agents (Claude Code, Codex, Copilot CLI, Cursor, OpenCode and others) become able to build, test and mock APIs through the client when it ships instructions ("skills") and machine-readable commands for them.
- **Users:** Developers using coding agents (future).
- **User stories:**
  - US-AI-04-1: As a developer using a coding agent, I want the agent to create and run API tests through API Client.
- **Use case:** UC-AI-04 (future): Install skills into the coding agent; the agent uses the CLI with machine-readable output to build and run a collection.
- **Functional requirements (future):** FR-AI-04-1: Install skills into detected agents, from the app or for a specific agent; load skills with `init`; skill list; work-with-the-client guides (build and test APIs, migrate load tests, simulate dependencies, investigate dependencies). FR-AI-04-2: `describe` output and per-page Markdown help for agents.
- **Note:** the CLI's machine-readable output (F-CLI-01) is in scope now and is the basis for this feature.

### F-AI-05 Postman MCP server equivalent

- **Status:** Deferred (AI)
- **Postman reference:** `docs/reference/postman-api/postman-mcp-server/overview`, `postman-mcp-local-server`, `postman-mcp-remote-server`, `postman-mcp-server-tips`; `docs/reference/vs-code-extension/postman-mcp-server`; `docs/use/context-graph/mcp-query`.
- **Business purpose:** Expose the client's own data (collections, environments, runs) as an MCP server so AI agents can use it.
- **Users:** Developers using AI assistants (future).
- **User stories:**
  - US-AI-05-1: As a developer, I want my AI assistant to read my collections through MCP.
- **Use case:** UC-AI-05 (future): Start the local MCP server, connect an AI host, grant read permission, the assistant lists collections.
- **Functional requirements (future):** FR-AI-05-1: An MCP server, local, exposing read and write tools over the profile's data, with explicit per-tool permission.

### F-AI-06 AI gateway and identity for agents

- **Status:** Deferred (AI) and Deferred (cloud)
- **Postman reference:** `docs/getting-started/basics/fabric-gateway`, `docs/getting-started/basics/passport`.
- **Business purpose:** In Postman, Fabric AI Gateway manages AI and API gateway traffic, and Passport manages secure API access for coding agents.
- **Users:** Organisations using AI agents (future).
- **User stories:**
  - US-AI-06-1: As a security lead, I want agents to call APIs through a gateway that holds the credentials.
- **Use case:** UC-AI-06 (future): Route an agent's API calls through the gateway, which injects credentials and logs usage.
- **Functional requirements (future):** FR-AI-06-1: Gateway for routing and observing AI model traffic. FR-AI-06-2: Agent identity and credential brokering so agents call APIs without seeing raw secrets.

### F-AI-07 Other AI-assisted features

- **Status:** Deferred (AI)
- **Postman reference:** pages listed with each feature; `docs/getting-started/basics/about-ai` (Postman Flows AI, demos).
- **Use case:** UC-AI-07 (future): A request fails; an error diagnosis appears next to the error with a suggested fix; the user applies it.
- **Business purpose and requirements (future):** AI visualization of responses (F-RES-02, F-RES-06), test writing (F-SCR-01), error diagnosis (F-RES-01), mock creation (F-MOCK-03), dataset source setup and "Ask AI" on views (F-DATA-01), generate API artifacts in folder sync (F-IO-04), fix lint issues with AI (FR-COL-06-4), AI requests (F-PROT-12), MCP toolsets (F-DES-09), Flows AI blocks and evals and MCP server flows (F-FLOW-01), Agent Mode in the embedded browser (F-CAP-03), Generated CLI skills for agents (F-PUB-02).
- **Users:** All (future).
- **User stories:**
  - US-AI-07-1: As a user, I want AI help in the places I already work (scripts, errors, mocks, datasets) rather than only in a chat.

---

## 30. Governance, observability, publishing, monitoring, administration, integrations (deferred unless stated)

### F-MON-01 Monitors

- **Status:** Deferred (cloud) — the local equivalent is scheduled runs (F-RUN-05)
- **Postman reference:** `docs/monitoring-your-api/intro-monitors`, `setting-up-monitor`, `viewing-monitor-results`, `monitor-reports/*`, `monitor-usage`, `runners/*` (private API monitoring runners, proxy, scaling, troubleshooting), `test-data/*`, `using-static-IPs-to-monitor`, `troubleshooting-monitors`, `faqs-monitors`; `docs/tests-and-scripts/run-tests/test-with-monitors`; `docs/postman-cli/postman-cli-monitoring`, `postman-cli-run-monitor`.
- **Business purpose:** Continuous checks of API health and performance from several regions, with alerts, around the clock, independent of any user's computer.
- **Users:** P4 (SRE), P3 (future cloud users).
- **User stories:** US-MON-01-1: As an SRE, I want my health-check collection run every 5 minutes from three regions and to be paged when it fails. US-MON-01-2: As an SRE, I want to monitor internal APIs from a runner inside my network.
- **Use case:** UC-MON-01 (future): Create a monitor for a collection, every 5 minutes from two regions, with Slack and PagerDuty notifications; on failure, investigate in the results with time traverse.
- **Functional requirements (future):**
  - FR-MON-01-1: Create a monitor for a collection or specification: name, environment, schedule, regions, runners, run now on create.
  - FR-MON-01-2: Advanced: retry on failure, request timeout, delay before requests, follow redirects, SSL validation.
  - FR-MON-01-3: Choose which requests run, use the latest collection, customise run order, review collection changes (banner, run order tab, email).
  - FR-MON-01-4: Notifications: email; integrations Slack, Microsoft Teams, PagerDuty, Splunk On-Call, Splunk, Datadog, New Relic, Jira Cloud.
  - FR-MON-01-5: Results: statuses, summary, filters, time traverse, test results (passed, failed, errors), console log, history, details.
  - FR-MON-01-6: Work with monitors: run, share, pause, rename, edit, run with the CLI, connect integrations, roles, delete.
  - FR-MON-01-7: Private API monitoring runners in restricted networks: configure, set up with the CLI, proxy (external or built-in), custom CA certificates, scale and autoscale, reset runner key, troubleshoot.
  - FR-MON-01-8: Data files and datasets for monitors with iteration strategies; static IPs (US and EU); monitor reports (publish, update, unpublish, review requests); usage, overages, monitoring blocks.

### F-GOV-01 API Catalog, governance groups and scorecards

- **Status:** Deferred (cloud)
- **Postman reference:** `docs/api-catalog/overview`, `explore`, `connect/*` (cloud gateways, code repositories, Insights agent, Cluster Watcher), `governance-groups/*` (groups, rulesets library, reports), `scorecards`, `security` (Wiz), `cli-reporting`; `docs/api-governance/*` (team-level configuration).
- **Business purpose:** Large organisations need an inventory of all APIs (discovered from gateways, code and traffic), rules applied by group, and scorecards showing compliance and security posture.
- **Users:** Architects, platform teams (future).
- **User stories:**
  - US-GOV-01-1: As a platform lead, I want all APIs discovered from our gateways and scored against our rules.
- **Use case:** UC-GOV-01 (future): Connect gateways and repositories, define governance groups with rulesets, read scorecards and reports.
- **Functional requirements (future):** FR-GOV-01-1: Connect AWS, Google Cloud, Azure, IBM API Connect gateways; GitHub, GitLab, Bitbucket, Azure DevOps repositories; Insights agent discovery; Cluster Watcher. FR-GOV-01-2: Explore services: summary stats, pinned scorecards, search, filter, service details. FR-GOV-01-3: Governance groups with multiple rulesets; built-in and custom rulesets and functions; validate rulesets; governance reports with filters. FR-GOV-01-4: Custom scorecards filtered by environment. FR-GOV-01-5: Security findings from Wiz. FR-GOV-01-6: CLI reporting of lint and run results into the catalog.
- **Local equivalent in scope:** specification validation and Spectral rules (F-DES-03), CLI lint (F-CLI-07).

### F-INS-01 Insights (traffic observability)

- **Status:** Deferred (cloud)
- **Postman reference:** `docs/insights/overview`, `get-started/*` (EC2, ECS, Elastic Beanstalk, Kubernetes DaemonSet and sidecar, local demo), `data/*`, `customize`, `debug`, `reference/*` (18 pages), `troubleshoot/*`, `faq`, `uninstall`; `docs/observe/overview`.
- **Business purpose:** An agent deployed next to services observes real traffic, discovers endpoints, measures errors and latency, and lets developers reproduce failing calls ("Repro Mode").
- **Users:** P1, P4 (future).
- **User stories:**
  - US-INS-01-1: As an SRE, I want to see real error rates per endpoint and reproduce a failing call.
- **Use case:** UC-INS-01 (future): Install the agent as a Kubernetes sidecar, wait for traffic, view endpoints and errors, use Repro Mode to replay a call.
- **Functional requirements (future):** FR-INS-01-1: Agent installation on the listed platforms; project creation; onboarding of services. FR-INS-01-2: Endpoint discovery, error and latency metrics, customised views, debugging, Repro Mode, data handling and redaction, uninstall.

### F-REP-01 Reports

- **Status:** Deferred (cloud)
- **Postman reference:** `docs/reports/reports-overview`, `api-lifecycle-reports`, `api-governance-specifications-reports`, `team-and-organization-reports`, `workspaces-reports`, `secret-scanner-reports`, `agent-mode-usage-reports`.
- **Business purpose:** Managers see API activity across the lifecycle, governance compliance, team activity, workspace use, leaked secrets and AI usage.
- **Users:** Managers, admins (future).
- **User stories:**
  - US-REP-01-1: As an engineering manager, I want a report of API testing activity across teams.
- **Use case:** UC-REP-01 (future): Open reports, filter by team and period, read lifecycle and governance metrics.
- **Functional requirements (future):** FR-REP-01-1: Report dashboards with permissions and filters for each report type listed in the reference.
- **Local equivalent in scope:** run results and run history (F-RUN-02), performance metrics (F-PERF-01).

### F-SEC-01 Secret scanning

- **Status:** In scope for local detection; Deferred (cloud) for team-wide cloud detection and reports
- **Postman reference:** `docs/reports/secret-scanner-reports` (Local Secret Protection, Cloud Secret Detection), `docs/administration/security/team-security` (Token scanning with custom alerts), `developer-security`.
- **Business purpose:** Prevent API keys and tokens from being saved in plain text into collections, environments or exported files.
- **Users:** All, P8.
- **User stories:** US-SEC-01-1: As a developer, I want a warning when I paste something that looks like a secret into a non-secret field, with a one-click move to the vault.
- **Use case:** UC-SEC-01: Catch a pasted key. Main flow: 1) The user pastes an AWS key into a plain environment variable. 2) API Client warns that it looks like a secret. 3) The user clicks Move to vault. Alternative: Ignore always for this value. Result: secret not stored in plain text.
- **Functional requirements:**
  - FR-SEC-01-1: Local detection of known secret patterns (cloud provider keys, tokens, private keys) in requests, variables, scripts and exports.
  - FR-SEC-01-2: Warning with actions: mark the variable as secret, move to vault, ignore once, ignore always for this value.
  - FR-SEC-01-3: Export check: exporting an element with detected secrets asks for confirmation.
  - FR-SEC-01-4: Team reports and custom alerts: Deferred (cloud).

### F-PUB-01 SDK generator

- **Status:** Deferred (cloud)
- **Postman reference:** `docs/sdk-generator/overview`, `configure/*`, `generate/*` (from collections and specifications, from the CLI, locally with GitHub sync), `guides/*`, `use/*`, `publish/*` (19 pages: package registries), `troubleshoot`, `migrate-to-fern`; `docs/postman-cli/postman-cli-sdk-gen`.
- **Business purpose:** API providers give consumers typed client libraries in their language, generated from the collection or specification and published to package registries.
- **Users:** API providers (future).
- **User stories:**
  - US-PUB-01-1: As an API provider, I want a Python SDK generated from my specification and published to PyPI.
- **Use case:** UC-PUB-01 (future): Configure the SDK generator, generate TypeScript and Python SDKs, publish to registries.
- **Functional requirements (future):** FR-PUB-01-1: Generate SDKs in TypeScript, Python, Java, Go, Kotlin, PHP, Ruby (the languages named on Postman's overview) from collections and specifications; configure naming, authentication, retries, pagination. FR-PUB-01-2: Regenerate from the CLI; local generation synced with GitHub. FR-PUB-01-3: Publish to registries; usage guides; troubleshooting.

### F-PUB-02 CLI generator

- **Status:** Deferred (cloud)
- **Postman reference:** `docs/cli-generator/overview`, `generated-cli`, `cli-ai`.
- **Business purpose:** Give API consumers a ready command-line tool for the API, generated from a collection or specification, usable by humans and AI agents.
- **Users:** API providers (future).
- **User stories:**
  - US-PUB-02-1: As an API provider, I want a CLI for my API generated so customers can script it.
- **Use case:** UC-PUB-02 (future): Generate a CLI from a collection, distribute it, customers authenticate and run commands.
- **Functional requirements (future):** FR-PUB-02-1: Generate a CLI; installation, help files, authentication, configuration, command usage, naming; AI agent skills file for the generated CLI.

### F-ADM-01 Administration, security and enterprise

- **Status:** Deferred (cloud)
- **Postman reference:** `docs/administration/*` (admin overview, onboarding checklist, roles and permissions, SSO with Microsoft Entra ID, Okta, OneLogin, Duo, Google Workspace, Microsoft AD FS, Ping Identity, custom SAML, SSO FAQs; SCIM with Entra, Okta, OneLogin; domain verification and capture; security; service accounts; team merge; free and solo plans; enterprise: EU data residency, private cloud, account discovery, enterprise deployment, sandbox, organizations); `docs/getting-started/postman-trials/*`.
- **Business purpose:** Organisations need central identity, provisioning, roles, auditing, data residency and deployment control.
- **Users:** Admins of organisations (future).
- **User stories:**
  - US-ADM-01-1: As an IT admin, I want users provisioned from our identity provider with SSO.
- **Use case:** UC-ADM-01 (future): Configure SAML SSO with Okta, enable SCIM, verify the domain, assign roles to groups.
- **Functional requirements (future):** FR-ADM-01-1: Roles at organisation, team, workspace and element level (collection, environment, mock server, monitor, flow). FR-ADM-01-2: SAML SSO with the listed identity providers; SCIM provisioning. FR-ADM-01-3: Domain verification and capture; account discovery and control. FR-ADM-01-4: Audit log; token scanning; public element management. FR-ADM-01-5: Service accounts with API keys for automation. FR-ADM-01-6: Enterprise deployment (managed installer, version pinning), sandbox team, EU data residency, private cloud.
- **Local equivalent in scope:** local profiles with passwords and encryption (Section 7); an administrator can preconfigure settings for a managed install (Section 31, NFR-OPS-03).

### F-BILL-01 Billing and plans

- **Status:** Not applicable (PR-02: API Client is free)
- **Postman reference:** `docs/billing/*` (about plans, billing overview, billing, buying, buying through AWS, resource usage, Flows usage, Agent Mode usage).
- **Business purpose in Postman:** Selling plans, seats, add-ons and usage-based resources.
- **Users:** Everyone (by absence of billing).
- **User stories:**
  - US-BILL-01-1: As a user, I want every feature without a plan, quota or payment.
- **Use case:** UC-BILL-01: Use any feature. Main flow: 1) The user runs 10,000 collection runs, imports 100 collections at once, and uses external vault integrations. 2) No limit, prompt or upgrade message appears. Result: PR-02 holds.
- **Requirement:** FR-BILL-01-1: API Client has no plans, quotas, seats, trials or billing; every Postman resource limit (monitor calls, mock calls, collection runs, imports per minute, Flows credits, AI credits) is absent locally. If cloud or AI services are built later, their cost model is a separate owner decision.

### F-INT-01 Third-party integrations

- **Status:** Deferred (cloud), except the generic outgoing webhook notification of scheduled runs (FR-RUN-05-4) which is in scope
- **Postman reference:** `docs/integrations/intro-integrations`, `installed-apps`, `webhooks`, `ci-integrations`, `available-integrations/*` (Datadog; Jira: connect, create issue, integrate, view issues; Microsoft Teams: app, monitor notifications, notifications; New Relic; PagerDuty; Postman-built integrations; Slack: app, personal notification types, monitor results, notifications; Splunk On-Call; Splunk; Statuspage; OpenAPI integration).
- **Business purpose:** Send results and events to the tools teams already use: chat, incident management, observability, issue tracking, status pages.
- **Users:** P4, teams (future).
- **User stories:**
  - US-INT-01-1: As an SRE, I want failed checks posted to Slack and opened as PagerDuty incidents.
- **Use case:** UC-INT-01 (future): Install the Slack integration, link it to a monitor, receive notifications on failure.
- **Functional requirements (future):** FR-INT-01-1: Integration catalogue with installed apps; configure each integration with its credentials. FR-INT-01-2: Slack and Microsoft Teams apps and notifications; PagerDuty and Splunk On-Call incidents; Datadog, New Relic, Splunk metrics; Statuspage updates; Jira issue creation and viewing from a request or failed run; OpenAPI sync with repositories. FR-INT-01-3: Outgoing webhooks for events.

### F-INT-02 Code editor extension

- **Status:** In scope
- **Postman reference:** `docs/reference/vs-code-extension/*` (overview, install, send requests, use collections, manage environments, import data, tests and scripts, collection runner, packages, document, share, certificates, MCP server, feedback); `docs/getting-started/installation/install-app` (Use the VS Code extension).
- **Business purpose:** Developers spend their day in the code editor; sending requests and running collections there, against the same data as the app, avoids switching windows.
- **Users:** P1, P2.
- **User stories:** US-INT-02-1: As a developer, I want to send a request from my collection inside VS Code. US-INT-02-2: As a developer, I want to edit a request's script as a JavaScript file in my editor.
- **Use case:** UC-INT-02: Send from the editor. Main flow: 1) Open the extension in VS Code. 2) Sign in to the local profile. 3) Open a request and send. 4) Edit its post-response script as a JavaScript file. 5) Run the collection. Result: API work without leaving the editor.
- **Functional requirements:**
  - FR-INT-02-1: Extension for VS Code (and compatible editors) that signs in to a local profile or opens a folder-synced workspace.
  - FR-INT-02-2: Send HTTP and multi-protocol requests; create and manage collections and environments; import data and environment variables (including from `.env` files).
  - FR-INT-02-3: Scripts and tests, edit scripts as JavaScript files, package library, Collection Runner.
  - FR-INT-02-4: Documentation writing and viewing; certificates; share via export.
  - FR-INT-02-5: Shortcuts: open the extension, create a collection, create an environment, open a new request tab, open the Console (chord shortcuts as in Postman's extension).
  - FR-INT-02-6: MCP server integration: Deferred (AI).

### F-REF-01 Developer resources

- **Status:** In scope (help content)
- **Postman reference:** `docs/reference/overview`, `docs/reference/developer-resources/resources-intro`, `code-generators`, `collection-conversion`, `collection-sdk`, `runtime-library`, `echo-api`.
- **Business purpose:** Power users and tool builders need the formats and libraries documented.
- **Users:** Tool builders, power users (P1, P4).
- **User stories:**
  - US-REF-01-1: As a tool builder, I want the collection format and runtime documented so that I can generate collections from my code.
- **Use case:** UC-REF-01: Build a generator. Main flow: 1) The developer reads the collection format reference. 2) Uses the collection library to generate a collection. 3) Imports it into API Client. Result: ecosystem tools possible.
- **Functional requirements:** FR-REF-01-1: Published reference for the collection formats, the environment format, the script sandbox API, the CLI, and the folder-sync manifest; the reference is versioned with the app. FR-REF-01-2: The code generators, format conversion library, collection SDK and runtime library used by API Client are available as libraries for tool builders. FR-REF-01-3: An echo test service usable from examples and tutorials (local echo server bundled with the app, since a hosted echo API is a cloud service).

---

## 31. Non-functional requirements

### 31.1 Platforms

| ID | Requirement |
|---|---|
| NFR-PLT-01 | The desktop app runs on Windows, macOS and Linux with the same features. Platform differences are limited to native conventions (menus, shortcuts' modifier keys, file dialogs, keychain, installer format). |
| NFR-PLT-02 | The CLI runs on the same three operating systems and in Linux containers. |
| NFR-PLT-03 | Supported versions: the operating system versions still supported by their vendors at release time; the exact list is published with each release (F-APP-08). |
| NFR-PLT-04 | CPU architectures: x64 and arm64 on every operating system where the vendor supports arm64. |
| NFR-PLT-05 | No web version is provided. |

### 31.2 Performance

| ID | Requirement |
|---|---|
| NFR-PERF-01 | Cold start to a usable window in under 3 seconds on a typical developer laptop with a database of 10,000 requests. |
| NFR-PERF-02 | Opening a request tab, switching tabs and switching environments respond in under 100 ms. |
| NFR-PERF-03 | The overhead added by API Client to a request (building, scripts excluded) is under 10 ms. |
| NFR-PERF-04 | The response viewer stays responsive with a 10 MB JSON body (pretty view virtualised) and can save responses up to the configured maximum size. |
| NFR-PERF-05 | Search returns first results within 200 ms for 10,000 elements. |
| NFR-PERF-06 | A collection run of 10,000 requests completes with bounded memory (results streamed, FR-RUN-01-8). |
| NFR-PERF-07 | Performance tests report the generating machine's resource use and warn before the machine becomes the bottleneck (FR-PERF-01-12). |

### 31.3 Reliability and data integrity

| ID | Requirement |
|---|---|
| NFR-REL-01 | No data loss on crash: saved elements are durable (GR-17); unsaved tab content is recoverable after a crash for profiles. |
| NFR-REL-02 | Database migrations are automatic, backed up first and reversible by restoring the backup (GR-18). |
| NFR-REL-03 | Concurrent use of the same database by the app (several windows) and the CLI is safe; writers never corrupt each other; the UI refreshes on external changes (FR-APP-11-2). |
| NFR-REL-04 | Import and export round-trip: exporting a Postman v2.1 collection and importing it back yields an equivalent collection (same requests, scripts, examples, variables, auth). |

### 31.4 Security and privacy

| ID | Requirement |
|---|---|
| NFR-SEC-01 | Passwords stored as slow salted hashes; secrets encrypted at rest with keys derived from the profile password (GR-12, GR-13). |
| NFR-SEC-02 | Scripts, visualizers, HTML previews and documentation previews run sandboxed with no access to the database, file system or processes (GR-29). |
| NFR-SEC-03 | Secrets are masked in UI, Console, logs, reports, code snippets and exports by default (GR-28). |
| NFR-SEC-04 | Vault secrets are only sent to allowed domains (FR-VLT-02-2). |
| NFR-SEC-05 | No telemetry without opt-in (GR-27); no network calls other than those caused by user actions and the optional update check (GR-26). |
| NFR-SEC-06 | TLS verification is on by default; turning it off is visible on the request. |
| NFR-SEC-07 | The capture proxy root certificate is unique per installation and never shared. |
| NFR-SEC-08 | Third-party collections cannot read files outside the working directory unless the user allows it (FR-REQ-09-3). |
| NFR-SEC-09 | Signed installers and binaries on every platform. |

### 31.5 Usability and accessibility

| ID | Requirement |
|---|---|
| NFR-UX-01 | Every action reachable by keyboard; full shortcut list (F-APP-05); command palette (F-APP-04). |
| NFR-UX-02 | Screen-reader labels for controls; focus order follows layout; colour is never the only carrier of meaning (method badges have text, variable states have icons). |
| NFR-UX-03 | Light and dark themes meet WCAG 2.2 AA contrast for text and controls. |
| NFR-UX-04 | Interface zoom from 50 to 200 percent without loss of function. |
| NFR-UX-05 | Empty states explain what to do next; errors explain the cause and the fix (F-RES-01). |
| NFR-UX-06 | Layout adapts to small windows (collapsing tabs into dropdowns, FR-APP-02-9). |

### 31.6 Localisation

| ID | Requirement |
|---|---|
| NFR-L10N-01 | The interface language is selectable (FR-APP-07-6); English is the source language; the text is externalised for translation. |
| NFR-L10N-02 | Dates, times and numbers follow the selected locale; request data is never altered by locale. |

### 31.7 Compatibility

| ID | Requirement |
|---|---|
| NFR-COMP-01 | Postman collections v2.0, v2.1 and v3, environments, globals and data dumps import without loss of supported features; unsupported items are listed (FR-IO-01). |
| NFR-COMP-02 | Scripts written for Postman's `pm` API run unchanged (FR-SCR-02-7). |
| NFR-COMP-03 | The CLI accepts Newman's main options (FR-CLI-01-6). |
| NFR-COMP-04 | Exported collections import into Postman. |

### 31.8 Operations

| ID | Requirement |
|---|---|
| NFR-OPS-01 | Logs rotate, contain no secrets, and are reachable from the Help menu (F-APP-09). |
| NFR-OPS-02 | Updates never require deleting user data. |
| NFR-OPS-03 | A managed installation can ship default settings (proxy, certificates, update policy, telemetry off) through a configuration file. |
| NFR-OPS-04 | The database file can be placed on any local path; network file systems are not supported for concurrent use and the app warns when it detects one. |

### 31.9 Quality of the product

| ID | Requirement |
|---|---|
| NFR-Q-01 | Each feature of this document has acceptance tests derived from its use cases and functional requirements before it is considered done. |
| NFR-Q-02 | Behaviour shared by app and CLI (request building, scripts, variables, runner, reporters) is covered by the same tests run against both (PR-03). |

---

## 32. Open decisions for the owner

These points are not settled by the owner's instructions or by Postman's documented behaviour. They are listed so that nothing is decided silently.

| ID | Question | Where it matters | Options |
|---|---|---|---|
| OD-01 | Should the vault need its own vault key in addition to the profile password? | F-VLT-01 | (a) Profile password unlocks the vault (simpler); (b) separate vault key as in Postman (extra protection). |
| OD-02 | Password recovery: is a one-time recovery key acceptable, given that encrypted data cannot otherwise be recovered? | FR-ACC-02-3 | (a) Recovery key; (b) no recovery: forgotten password means the profile's encrypted data is lost. |
| OD-03 | Should a guest session be recoverable after a crash? | FR-ACC-01-3 | (a) Offer recovery once (as written); (b) delete always. |
| OD-04 | Inactivity auto-lock of a profile: default off (as written) or on? | FR-ACC-03-3 | (a) Off; (b) on after N minutes. |
| OD-05 | Should API Client keep the libraries Postman deprecated (atob, btoa, crypto-js, tv4 packages) for old collections? | FR-SCR-02-5 | (a) Keep for compatibility; (b) follow Postman and drop them. |
| OD-06 | Should the pre-`pm` script syntax (`postman.*`, `tests[]`, `responseBody`) be supported? | FR-SCR-02-7, FR-SCR-03-16 | (a) Support for old collections; (b) do not support. |
| OD-07 | Image dynamic variables point to external image services; keep them as URLs or generate data URIs locally? | FR-VAR-06-19 | (a) URLs as in Postman; (b) local data URIs (offline). |
| OD-08 | Product name, CLI command name (written here as `apiclient`), folder-sync folder name (written here as `.apiclient/`). | Whole document | Owner to choose. |
| OD-09 | Anonymous usage statistics: off by default (as written in GR-27)? | GR-27 | (a) Off by default; (b) ask at first start. |
| OD-10 | Trash retention period default (written as 30 days). | FR-COL-04-3 | Any number of days, or forever. |
| OD-11 | Should cloud features ever be offered through a self-hosted server the user runs, instead of a central cloud? | Sections 28–30 | To be decided when cloud work starts. |

---

## 33. Glossary

| Term | Meaning |
|---|---|
| API | Application programming interface: a contract by which one program calls another. |
| Collection | A saved group of requests with shared auth, scripts and variables (Section 15). |
| Environment | A named set of variable values for one stage or context (F-VAR-02). |
| Example | A saved request/response pair (F-EX-01). |
| Guest session | Temporary work without a profile (F-ACC-01). |
| Iteration | One pass of a collection run, often with one row of data. |
| Mock | A simulated API that answers calls without the real back end (Section 20). |
| MCP | Model Context Protocol, a protocol through which AI applications call tools, prompts and resources on servers. |
| Profile | A local user account in the API Client database (F-ACC-02). |
| Runner | The component that runs collections (Section 18). |
| Sandbox | The restricted JavaScript environment in which scripts run (F-SCR-02). |
| Specification | A machine-readable API description such as OpenAPI (Section 21). |
| Vault | Encrypted storage for secrets (Section 14). |
| Workspace | A container that separates unrelated work (F-WS-01). |

---

## Appendix A. Traceability: every Postman documentation page to a feature

Source: `https://learning.postman.com/sitemap.xml`, fetched 2026-11-28. Pages under `docs/` and `flows/` of the current version (Latest, v12): 795. Every page is listed with its title and the feature(s) of this document that cover it. The 283 Postman REST API reference pages under `api-docs/` are covered as a group by F-PAPI-01; the 103 pages under `v11/` are an older version of the same documentation and are not listed separately.

| # | Postman page (path under learning.postman.com) | Title | Covered by |
|---|---|---|---|
| 1 | `docs/administration/admin-faqs` | Admin FAQs | F-ADM-01 |
| 2 | `docs/administration/admin-overview` | Administer Postman | F-ADM-01 |
| 3 | `docs/administration/domain-verification-and-capture/add-and-verify-a-domain` | Verify your organization's domain in Postman | F-ADM-01 |
| 4 | `docs/administration/domain-verification-and-capture/domain-capture-faqs` | Domain capture FAQs | F-ADM-01 |
| 5 | `docs/administration/domain-verification-and-capture/domain-capture-overview` | Configure domain verification and account capture in Postman | F-ADM-01 |
| 6 | `docs/administration/domain-verification-and-capture/enable-domain-capture` | Enable domain capture in Postman | F-ADM-01 |
| 7 | `docs/administration/enterprise/about-eu-data-residency` | Postman EU Data Residency | F-ADM-01 |
| 8 | `docs/administration/enterprise/about-postman-enterprise` | Postman Enterprise plans | F-ADM-01 |
| 9 | `docs/administration/enterprise/about-postman-private-cloud` | Postman Private Cloud | F-ADM-01 |
| 10 | `docs/administration/enterprise/account-discovery` | Account discovery and control | F-ADM-01 |
| 11 | `docs/administration/enterprise/enterprise-onboarding` | Enterprise onboarding checklist | F-ADM-01 |
| 12 | `docs/administration/enterprise/enterprise-overview` | Postman Enterprise overview | F-ADM-01 |
| 13 | `docs/administration/enterprise/managing-enterprise-deployment` | Enterprise deployment | F-ADM-01 |
| 14 | `docs/administration/enterprise/migrate-to-orgs` | Migrate your Enterprise team to an organization | F-COLLAB-07, F-ADM-01 |
| 15 | `docs/administration/enterprise/organizations` | Organize Postman users and data into Organizations and Teams | F-COLLAB-07, F-ADM-01 |
| 16 | `docs/administration/enterprise/postman-sandbox` | Set up and manage a Postman Sandbox | F-ADM-01 |
| 17 | `docs/administration/free-and-solo` | Free and Solo experience | F-BILL-01 |
| 18 | `docs/administration/managing-your-team/audit-logs` | Audit logs | F-COLLAB-07, F-ADM-01 |
| 19 | `docs/administration/managing-your-team/byok-encryption` | BYOK Encryption | F-COLLAB-07, F-ADM-01 |
| 20 | `docs/administration/managing-your-team/create-org` | Create an organization in Postman | F-COLLAB-07, F-ADM-01 |
| 21 | `docs/administration/managing-your-team/create-teams` | Create a team in Postman | F-COLLAB-07, F-ADM-01 |
| 22 | `docs/administration/managing-your-team/manage-team-product-access` | Manage product access | F-COLLAB-07, F-ADM-01 |
| 23 | `docs/administration/managing-your-team/manage-team-workspaces` | Manage organization and team resources in Postman | F-COLLAB-07, F-ADM-01 |
| 24 | `docs/administration/managing-your-team/managing-api-keys` | Manage API keys | F-COLLAB-07, F-ADM-01 |
| 25 | `docs/administration/managing-your-team/overview` | Organization and team management overview | F-COLLAB-07, F-ADM-01 |
| 26 | `docs/administration/managing-your-team/secret-scanner/dashboard/cloud-detection-dashboard` | Manage Cloud Secret Detection findings | F-COLLAB-07, F-ADM-01 |
| 27 | `docs/administration/managing-your-team/secret-scanner/dashboard/local-protection-dashboard` | Manage Local Secret Protection policies | F-COLLAB-07, F-ADM-01 |
| 28 | `docs/administration/managing-your-team/secret-scanner/dashboard/overview` | Manage secrets with the Secret Scanner dashboard | F-COLLAB-07, F-ADM-01 |
| 29 | `docs/administration/managing-your-team/secret-scanner/how-secret-scanner-works` | How the Secret Scanner works | F-COLLAB-07, F-ADM-01 |
| 30 | `docs/administration/managing-your-team/secret-scanner/overview` | Postman Secret Scanner | F-COLLAB-07, F-ADM-01 |
| 31 | `docs/administration/managing-your-team/secret-scanner/secret-scanner-patterns` | Secret Scanner patterns | F-COLLAB-07, F-ADM-01 |
| 32 | `docs/administration/managing-your-team/team-members/invite-members` | Invite members to your Postman team | F-COLLAB-07, F-ADM-01 |
| 33 | `docs/administration/managing-your-team/team-members/manage-org` | Manage your organization in Postman | F-COLLAB-07, F-ADM-01 |
| 34 | `docs/administration/managing-your-team/team-members/manage-roles` | Manage roles in Postman | F-COLLAB-07, F-ADM-01 |
| 35 | `docs/administration/managing-your-team/team-members/overview` | Membership overview | F-COLLAB-07, F-ADM-01 |
| 36 | `docs/administration/managing-your-team/team-members/scale-team` | Scale your Postman organization or team | F-COLLAB-07, F-ADM-01 |
| 37 | `docs/administration/managing-your-team/team-settings` | Configure Organization or Team settings | F-COLLAB-07, F-ADM-01 |
| 38 | `docs/administration/managing-your-team/user-groups` | Organize users into Postman groups | F-COLLAB-07, F-ADM-01 |
| 39 | `docs/administration/onboarding-checklist` | Onboarding checklist | F-ADM-01 |
| 40 | `docs/administration/roles-and-permissions` | Define roles and permissions within Postman | F-ADM-01 |
| 41 | `docs/administration/scim-provisioning/configuring-scim-with-azure-ad` | Configure SCIM with Microsoft Entra ID | F-ADM-01 |
| 42 | `docs/administration/scim-provisioning/configuring-scim-with-okta` | Configure SCIM with Okta | F-ADM-01 |
| 43 | `docs/administration/scim-provisioning/configuring-scim-with-onelogin` | Configure SCIM with OneLogin | F-ADM-01 |
| 44 | `docs/administration/scim-provisioning/scim-provisioning-overview` | SCIM provisioning overview | F-ADM-01 |
| 45 | `docs/administration/security/developer-security` | Security for Postman developers | F-ADM-01, F-SEC-01 |
| 46 | `docs/administration/security/overview` | Postman security features | F-ADM-01, F-SEC-01 |
| 47 | `docs/administration/security/team-security` | Security for Postman teams | F-ADM-01, F-SEC-01 |
| 48 | `docs/administration/service-accounts` | Manage service account identities for automation and integrations | F-ADM-01, F-PAPI-01 |
| 49 | `docs/administration/sso/admin-sso` | Configure SSO | F-ADM-01 |
| 50 | `docs/administration/sso/azure-ad` | Microsoft Entra ID | F-ADM-01 |
| 51 | `docs/administration/sso/custom-saml` | Custom SAML | F-ADM-01 |
| 52 | `docs/administration/sso/duo` | Duo | F-ADM-01 |
| 53 | `docs/administration/sso/google-workspace` | Google Workspace | F-ADM-01 |
| 54 | `docs/administration/sso/intro-sso` | Intro to SSO | F-ADM-01 |
| 55 | `docs/administration/sso/microsoft-adfs` | Microsoft AD FS | F-ADM-01 |
| 56 | `docs/administration/sso/okta` | Okta | F-ADM-01 |
| 57 | `docs/administration/sso/onelogin` | OneLogin | F-ADM-01 |
| 58 | `docs/administration/sso/ping-identity` | Ping Identity | F-ADM-01 |
| 59 | `docs/administration/sso/sso-faqs` | SSO and SCIM FAQs | F-ADM-01 |
| 60 | `docs/administration/sso/user-sso` | Sign in to SSO | F-ADM-01 |
| 61 | `docs/administration/team-merge` | Migrate data between teams | F-COLLAB-07, F-ADM-01 |
| 62 | `docs/api-catalog/cli-reporting` | Set up CLI reporting in the API Catalog | F-GOV-01 |
| 63 | `docs/api-catalog/connect/cloud` | Connect your API gateway to the API Catalog | F-GOV-01 |
| 64 | `docs/api-catalog/connect/code` | Discover APIs and services through code connection | F-GOV-01 |
| 65 | `docs/api-catalog/connect/insights` | Connect with the API Catalog using Postman Insights Agent | F-GOV-01 |
| 66 | `docs/api-catalog/connect/overview` | Connect API Catalog to your services | F-GOV-01 |
| 67 | `docs/api-catalog/connect/watcher` | Connect with Cluster Watcher | F-GOV-01 |
| 68 | `docs/api-catalog/explore` | Explore your services in the API Catalog | F-GOV-01 |
| 69 | `docs/api-catalog/governance-groups/governance-groups` | Manage your team's API governance groups | F-GOV-01 |
| 70 | `docs/api-catalog/governance-groups/overview` | Define and enforce API standards with governance groups in Postman | F-GOV-01 |
| 71 | `docs/api-catalog/governance-groups/reports` | Monitor API governance with reports | F-GOV-01 |
| 72 | `docs/api-catalog/governance-groups/ruleset-library` | Manage your API governance rulesets and functions | F-GOV-01 |
| 73 | `docs/api-catalog/overview` | About the API Catalog | F-GOV-01 |
| 74 | `docs/api-catalog/scorecards` | Create and manage API scorecards | F-GOV-01 |
| 75 | `docs/api-catalog/security` | Monitor security findings across your API catalog | F-GOV-01 |
| 76 | `docs/api-governance/api-definition/api-definition-warnings` | Track governance violations in the API specification | F-DES-03, F-GOV-01 |
| 77 | `docs/api-governance/api-definition/openapi2` | OpenAPI 2 security and formatting warnings | F-DES-03, F-GOV-01 |
| 78 | `docs/api-governance/api-definition/openapi3` | OpenAPI 3 security and formatting warnings | F-DES-03, F-GOV-01 |
| 79 | `docs/api-governance/api-governance-overview` | API Governance in Postman | F-DES-03, F-GOV-01 |
| 80 | `docs/api-governance/configurable-rules/configurable-rules-overview` | Enforce API governance rules for your team in Postman | F-DES-03, F-GOV-01 |
| 81 | `docs/api-governance/configurable-rules/configuring-api-governance-rules` | Configure API Governance rules in Postman | F-DES-03, F-GOV-01 |
| 82 | `docs/api-governance/configurable-rules/configuring-custom-governance-functions` | Create custom governance functions in Postman | F-DES-03, F-GOV-01 |
| 83 | `docs/api-governance/configurable-rules/spectral` | Define custom governance rules using Spectral | F-DES-03, F-GOV-01 |
| 84 | `docs/billing/about-plans` | About plans | F-BILL-01 |
| 85 | `docs/billing/agent-mode-usage` | Manage your Postman AI credits | F-BILL-01, F-AI-01 |
| 86 | `docs/billing/billing` | Manage billing | F-BILL-01 |
| 87 | `docs/billing/billing-overview` | Billing overview | F-BILL-01 |
| 88 | `docs/billing/buying` | Purchase Postman | F-BILL-01 |
| 89 | `docs/billing/buying-aws` | Purchase Postman from AWS Marketplace | F-BILL-01 |
| 90 | `docs/billing/flows-usage` | Manage your team's Postman Flows credit usage | F-BILL-01, F-FLOW-01 |
| 91 | `docs/billing/resource-usage` | About resource usage | F-BILL-01 |
| 92 | `docs/cli-generator/cli-ai` | Use generated CLIs with AI agents | F-PUB-02 |
| 93 | `docs/cli-generator/generated-cli` | Use generated CLIs | F-PUB-02 |
| 94 | `docs/cli-generator/overview` | Generate a CLI from your collection or specification | F-PUB-02 |
| 95 | `docs/collaborating-in-postman/api-collaboration-features` | API collaboration features in Postman | F-COLLAB-01 |
| 96 | `docs/collaborating-in-postman/collaborate-in-postman-overview` | Collaborate in Postman | F-COLLAB-01 |
| 97 | `docs/collaborating-in-postman/collaboration-concepts` | Collaboration concepts | F-COLLAB-01 |
| 98 | `docs/collaborating-in-postman/comments` | Collaborate in Postman using comments | F-COLLAB-03 |
| 99 | `docs/collaborating-in-postman/live-sessions` | Collaborate in Postman with Live Sessions | F-COLLAB-04 |
| 100 | `docs/collaborating-in-postman/manage-public-elements` | Manage public elements in Postman | F-COLLAB-09 |
| 101 | `docs/collaborating-in-postman/private-api-network/explore` | Explore your organization's Private API Network | F-COLLAB-08 |
| 102 | `docs/collaborating-in-postman/private-api-network/manage` | Manage your organization's Private API Network | F-COLLAB-08 |
| 103 | `docs/collaborating-in-postman/private-api-network/migrate` | Migrate your organization's Private API Network | F-COLLAB-08 |
| 104 | `docs/collaborating-in-postman/private-api-network/overview` | Discover your organization's internal APIs with your Private API Network | F-COLLAB-08 |
| 105 | `docs/collaborating-in-postman/requesting-access-to-elements` | Request and approve access to Postman resources | F-COLLAB-01 |
| 106 | `docs/collaborating-in-postman/sharing/share-elements` | Share collections and other elements | F-COLLAB-01, F-IO-03 |
| 107 | `docs/collaborating-in-postman/sharing/share-responses` | Share a request with its response | F-COLLAB-02 |
| 108 | `docs/collaborating-in-postman/sharing/share-with-guests` | Share collections with Guests | F-COLLAB-01, F-IO-03 |
| 109 | `docs/collaborating-in-postman/sharing/sharing-overview` | Share your work in Postman | F-COLLAB-01, F-IO-03 |
| 110 | `docs/collaborating-in-postman/use-teams` | Collaborate with your team in Postman | F-COLLAB-07 |
| 111 | `docs/collaborating-in-postman/using-version-control/creating-pull-requests` | Create a pull request to contribute to an element you forked | F-COL-07, F-COLLAB-05 |
| 112 | `docs/collaborating-in-postman/using-version-control/dependencies` | Use Postman elements as dependencies | F-COL-07, F-COLLAB-05 |
| 113 | `docs/collaborating-in-postman/using-version-control/forking-elements` | Fork elements in Postman | F-COL-07, F-COLLAB-05 |
| 114 | `docs/collaborating-in-postman/using-version-control/reviewing-pull-requests` | Review pull requests in Postman | F-COL-07, F-COLLAB-05 |
| 115 | `docs/collaborating-in-postman/using-version-control/version-control-overview` | Version control for Postman elements | F-COL-07, F-COLLAB-05 |
| 116 | `docs/collaborating-in-postman/using-version-control/watching-pull-requests` | Watch pull requests in Postman | F-COL-07, F-COLLAB-05 |
| 117 | `docs/collaborating-in-postman/using-workspaces/create-workspaces` | Create a workspace in Postman | F-WS-01 |
| 118 | `docs/collaborating-in-postman/using-workspaces/internal-workspaces/manage-workspaces` | Manage Postman workspaces | F-WS-01, F-WS-02 |
| 119 | `docs/collaborating-in-postman/using-workspaces/internal-workspaces/overview` | Collaborate with your team in Postman | F-WS-02 |
| 120 | `docs/collaborating-in-postman/using-workspaces/internal-workspaces/use-workspaces` | Use Postman workspaces | F-WS-01, F-WS-02 |
| 121 | `docs/collaborating-in-postman/using-workspaces/internal-workspaces/workspace-updates` | Communicate API changes using workspace updates | F-COLLAB-06 |
| 122 | `docs/collaborating-in-postman/using-workspaces/overview` | Workspaces overview | F-WS-01 |
| 123 | `docs/collaborating-in-postman/using-workspaces/partner-workspaces/collaborate` | Collaborate in a Partner Workspace | F-WS-02 |
| 124 | `docs/collaborating-in-postman/using-workspaces/partner-workspaces/faq` | Team-to-team Partner Workspaces FAQ | F-WS-02 |
| 125 | `docs/collaborating-in-postman/using-workspaces/partner-workspaces/manage` | Manage Partner Workspaces in Postman | F-WS-02 |
| 126 | `docs/collaborating-in-postman/using-workspaces/partner-workspaces/multipartner-workspaces` | Collaborate with multiple partners using multi-partner mode | F-WS-02 |
| 127 | `docs/collaborating-in-postman/using-workspaces/partner-workspaces/overview` | Collaborate with external partners in Postman using Partner Workspaces | F-WS-02 |
| 128 | `docs/collaborating-in-postman/using-workspaces/partner-workspaces/setup` | Set up a Partner Workspace | F-WS-02 |
| 129 | `docs/collaborating-in-postman/using-workspaces/public-workspaces` | Collaborate with the Postman community using public workspaces | F-WS-02 |
| 130 | `docs/collaborating-in-postman/using-workspaces/workspace-documents` | Workspace documents in Postman | F-WS-01 |
| 131 | `docs/design-apis/api-builder/overview` | Develop APIs with the API Builder in Postman | F-DES-01 |
| 132 | `docs/design-apis/collections/add-properties-to-body-data` | Add types to body data with an API collection | F-DES-06 |
| 133 | `docs/design-apis/collections/add-properties-to-parameters-and-headers` | Add types to parameters and headers with an API collection | F-DES-06 |
| 134 | `docs/design-apis/collections/generate-specifications` | Generate an API specification from your collection | F-DES-05 |
| 135 | `docs/design-apis/collections/overview` | Design your APIs with Postman Collections | F-DES-06 |
| 136 | `docs/design-apis/collections/view-properties-and-documentation` | View types and documentation for an API collection | F-DES-06 |
| 137 | `docs/design-apis/migrate-to-spec-hub` | Migrate your API specifications from the API Builder to Spec Hub | F-DES-01 |
| 138 | `docs/design-apis/mock-apis/mock-servers/from-a-collection` | Create a mock server from a collection in Postman | F-MOCK-01, F-MOCK-07 |
| 139 | `docs/design-apis/mock-apis/mock-servers/from-a-mock` | Deploy a mock as a mock server in Postman | F-MOCK-07 |
| 140 | `docs/design-apis/mock-apis/mock-servers/generate-dynamic-responses` | Generate dynamic mock server responses with variables | F-MOCK-01, F-MOCK-07 |
| 141 | `docs/design-apis/mock-apis/mock-servers/matching-algorithm` | How a Postman mock server matches requests to saved examples | F-MOCK-02 |
| 142 | `docs/design-apis/mock-apis/mock-servers/overview` | Create a Postman mock server from a mock or a collection | F-MOCK-01, F-MOCK-07 |
| 143 | `docs/design-apis/mock-apis/mocks/create-a-mock` | Create a code-based API mock in Postman | F-MOCK-03 |
| 144 | `docs/design-apis/mock-apis/mocks/customize-a-mock` | Customize a mock's responses with JavaScript and pm methods | F-MOCK-03 |
| 145 | `docs/design-apis/mock-apis/mocks/overview` | Create API mocks with JavaScript in Postman | F-MOCK-03 |
| 146 | `docs/design-apis/mock-apis/mocks/run-a-mock` | Run a mock locally and inspect its logs and state | F-MOCK-03 |
| 147 | `docs/design-apis/mock-apis/mocks/scenarios-and-behaviors` | Apply behaviors to mocks that mimic slow or failing dependencies | F-MOCK-04 |
| 148 | `docs/design-apis/mock-apis/overview` | Mock APIs and their dependencies in Postman | F-MOCK-01, F-MOCK-03 |
| 149 | `docs/design-apis/mock-apis/tutorials/mock-with-api` | Create and use a mock server using the Postman API | F-MOCK-01, F-MOCK-02, F-PAPI-01 |
| 150 | `docs/design-apis/mock-apis/tutorials/mock-with-examples` | Mock APIs with response examples | F-MOCK-01, F-MOCK-03 |
| 151 | `docs/design-apis/mock-apis/tutorials/overview` | Collection-based mock server tutorials | F-MOCK-01, F-MOCK-03 |
| 152 | `docs/design-apis/overview` | Design and build your APIs in Postman | Section 21 |
| 153 | `docs/design-apis/simulate-conditions/apply-scenarios-to-a-simulation` | Apply scenarios and behaviors to a simulation | F-MOCK-05 |
| 154 | `docs/design-apis/simulate-conditions/create-a-simulation` | Create and run a simulation in Postman Simulator | F-MOCK-05 |
| 155 | `docs/design-apis/simulate-conditions/make-calls-to-a-simulation` | Make calls to a simulation | F-MOCK-05 |
| 156 | `docs/design-apis/simulate-conditions/overview` | Simulate API conditions with Postman Simulator | F-MOCK-05 |
| 157 | `docs/design-apis/simulate-conditions/view-simulation-logs-and-history` | View simulation logs and history | F-MOCK-05 |
| 158 | `docs/design-apis/specifications/add-files-to-a-specification` | Manage a multi-file API specification | F-DES-01 |
| 159 | `docs/design-apis/specifications/collaborate-with-specifications` | Collaborate with specifications in Postman | F-DES-01 |
| 160 | `docs/design-apis/specifications/component-library` | Reuse specification components with the Component Library in Postman | F-DES-07 |
| 161 | `docs/design-apis/specifications/create-a-specification` | Create a new API specification | F-DES-01 |
| 162 | `docs/design-apis/specifications/edit-a-specification` | Edit your API specification | F-DES-01 |
| 163 | `docs/design-apis/specifications/generate-collections` | Generate collections from your API specification | F-DES-04 |
| 164 | `docs/design-apis/specifications/generate-kafka-collection-from-asyncapi` | Generate a Kafka collection from an AsyncAPI specification | F-DES-04 |
| 165 | `docs/design-apis/specifications/import-a-specification` | Import an API specification | F-DES-01 |
| 166 | `docs/design-apis/specifications/overview` | Design API specifications in Postman | F-DES-01 |
| 167 | `docs/design-apis/specifications/spec-hub-visual-editor` | Edit an OpenAPI specification with the Visual editor | F-DES-02 |
| 168 | `docs/design-apis/specifications/validate-a-specification` | Validate an API specification | F-DES-03 |
| 169 | `docs/design-apis/specifications/view-live-documentation` | View live documentation for your API specification | F-DES-08 |
| 170 | `docs/design-apis/sync-specifications-reference` | Sync collections and specifications reference | F-DES-04, F-DES-05 |
| 171 | `docs/design-apis/toolsets/generate-toolsets` | Generate and implement MCP tools in Postman | F-DES-09 |
| 172 | `docs/design-apis/toolsets/overview` | About MCP toolsets in Postman | F-DES-09 |
| 173 | `docs/fern/document-a-collection` | Document a collection with Fern | F-DOC-04 |
| 174 | `docs/fern/overview` | Document your APIs with Fern | F-DOC-04 |
| 175 | `docs/getting-started/basics/about-agent-mode` | About Agent Mode | F-AI-01 |
| 176 | `docs/getting-started/basics/about-ai` | About Postman AI features | F-AI-01, F-AI-07 |
| 177 | `docs/getting-started/basics/about-postman-agent` | About the Postman Agent | F-CAP-04 |
| 178 | `docs/getting-started/basics/fabric-gateway` | Fabric AI Gateway | F-AI-06 |
| 179 | `docs/getting-started/basics/navigating-postman` | Navigating Postman | F-APP-02, F-APP-03, F-APP-04, F-APP-10, F-APP-11 |
| 180 | `docs/getting-started/basics/passport` | Passport | F-AI-06 |
| 181 | `docs/getting-started/basics/postman-basics` | Postman basics overview | F-APP-02, Section 5 |
| 182 | `docs/getting-started/basics/postman-elements` | About Postman elements | F-APP-02, Section 5 |
| 183 | `docs/getting-started/basics/syncing` | Sync your changes across devices | F-ACC-06 |
| 184 | `docs/getting-started/basics/using-api-client` | Build and send requests offline using the lightweight Postman API Client | F-ACC-01, F-ACC-04 |
| 185 | `docs/getting-started/basics/using-scratch-pad` | Build and send requests offline using the Scratch Pad | F-ACC-01, F-ACC-04 |
| 186 | `docs/getting-started/importing-and-exporting/exporting-data` | Export data from Postman | F-IO-02 |
| 187 | `docs/getting-started/importing-and-exporting/importing-and-exporting-overview` | Data import and export in Postman | F-IO-01 |
| 188 | `docs/getting-started/importing-and-exporting/importing-data` | Import data into Postman | F-IO-01, F-REQ-11 |
| 189 | `docs/getting-started/importing-and-exporting/migrate-from-load-testing-tools` | Migrate from load testing tools | F-IO-01 |
| 190 | `docs/getting-started/importing-and-exporting/migrate-from-other-clients` | Migrate from other API clients | F-IO-01 |
| 191 | `docs/getting-started/installation/account/manage` | Manage your Postman account | F-ACC-03, F-ACC-05 |
| 192 | `docs/getting-started/installation/account/overview` | About Postman accounts | F-ACC-03, F-ACC-05 |
| 193 | `docs/getting-started/installation/account/settings` | Manage your Postman account settings | F-ACC-05, F-ACC-06 |
| 194 | `docs/getting-started/installation/account/sign-up-for-postman` | Sign up for Postman | F-APP-01, F-ACC-02, F-ACC-06 |
| 195 | `docs/getting-started/installation/firewall` | Use Postman behind a firewall | F-APP-08 |
| 196 | `docs/getting-started/installation/install-app` | Install Postman | F-APP-08 |
| 197 | `docs/getting-started/installation/overview` | Postman installation overview | F-APP-08 |
| 198 | `docs/getting-started/installation/postman-profile` | Customize your Postman profile | F-ACC-05 |
| 199 | `docs/getting-started/installation/proxy` | Configure Postman to use a proxy server | F-NET-02 |
| 200 | `docs/getting-started/installation/settings/add-ons` | Install Postman add-ons | F-APP-07 |
| 201 | `docs/getting-started/installation/settings/ai-settings` | Enable AI features | F-AI-01 |
| 202 | `docs/getting-started/installation/settings/certificates` | Certificate settings | F-NET-03 |
| 203 | `docs/getting-started/installation/settings/connected-accounts` | Connected accounts | F-ACC-06 |
| 204 | `docs/getting-started/installation/settings/data-settings` | Data | F-APP-07 |
| 205 | `docs/getting-started/installation/settings/general-settings` | General settings | F-APP-07 |
| 206 | `docs/getting-started/installation/settings/proxy-settings` | Proxy | F-NET-02 |
| 207 | `docs/getting-started/installation/settings/settings-overview` | Customize Postman app settings | F-APP-07 |
| 208 | `docs/getting-started/installation/settings/shortcut-settings` | Shortcuts | F-APP-05 |
| 209 | `docs/getting-started/installation/settings/theme-settings` | Change the Postman app theme | F-APP-06 |
| 210 | `docs/getting-started/installation/settings/working-directory` | Set working directory | F-REQ-09 |
| 211 | `docs/getting-started/installation/system-requirements` | Postman system requirements | F-APP-08 |
| 212 | `docs/getting-started/installation/troubleshoot` | Troubleshoot your Postman installation | F-APP-08 |
| 213 | `docs/getting-started/installation/update` | Update Postman | F-APP-08 |
| 214 | `docs/getting-started/overview` | Get started in Postman | F-APP-01, F-REQ-01, F-COL-01, F-SCR-04 |
| 215 | `docs/getting-started/postman-trials/enterprise-trial-faq` | Postman Enterprise Trial FAQs | F-ACC-06, F-BILL-01 |
| 216 | `docs/getting-started/postman-trials/overview` | Try Postman Enterprise features | F-ACC-06, F-BILL-01 |
| 217 | `docs/getting-started/quick-start` | Postman quick start | F-APP-01, F-REQ-01, F-COL-01, F-SCR-04 |
| 218 | `docs/getting-started/troubleshooting-inapp` | Troubleshoot issues with the Postman app | F-APP-09 |
| 219 | `docs/insights/customize` | Customize your Postman Insights | F-INS-01 |
| 220 | `docs/insights/data/access` | Data access and handling | F-INS-01 |
| 221 | `docs/insights/data/daemonset-security` | DaemonSet security considerations | F-INS-01 |
| 222 | `docs/insights/data/overview` | Postman Insights data access and storage | F-INS-01 |
| 223 | `docs/insights/data/redactions` | Repro mode data redactions | F-INS-01 |
| 224 | `docs/insights/data/repro-mode-security` | Repro Mode security considerations | F-INS-01 |
| 225 | `docs/insights/debug` | Debug with Insights | F-INS-01 |
| 226 | `docs/insights/faq` | Frequently asked questions about Postman Insights | F-INS-01 |
| 227 | `docs/insights/get-started/beanstalk` | Install Postman Insights Agent on AWS Elastic Beanstalk | F-INS-01 |
| 228 | `docs/insights/get-started/demo` | Try a local Insights demo | F-INS-01 |
| 229 | `docs/insights/get-started/ec2` | Install Postman Insights Agent on EC2 | F-INS-01 |
| 230 | `docs/insights/get-started/ecs` | Install Postman Insights Agent on AWS ECS | F-INS-01 |
| 231 | `docs/insights/get-started/kubernetes/daemonset` | Install Postman Insights Agent as a DaemonSet | F-INS-01 |
| 232 | `docs/insights/get-started/kubernetes/overview` | Install Postman Insights Agent on Kubernetes | F-INS-01 |
| 233 | `docs/insights/get-started/kubernetes/sidecar` | Install Postman Insights Agent as a sidecar | F-INS-01 |
| 234 | `docs/insights/get-started/overview` | Get started with Postman Insights | F-INS-01 |
| 235 | `docs/insights/overview` | About Postman Insights | F-INS-01 |
| 236 | `docs/insights/reference/agent/api-catalog` | Insights Agent deployment modes for the API Catalog | F-INS-01 |
| 237 | `docs/insights/reference/agent/apidump` | apidump command reference | F-INS-01 |
| 238 | `docs/insights/reference/agent/completion` | completion command reference | F-INS-01 |
| 239 | `docs/insights/reference/agent/ecs-add` | ecs add command reference | F-INS-01 |
| 240 | `docs/insights/reference/agent/ecs-cf-fragment` | ecs cf-fragment command reference | F-INS-01 |
| 241 | `docs/insights/reference/agent/ecs-task-def` | ecs task-def command reference | F-INS-01 |
| 242 | `docs/insights/reference/agent/kube-helm-fragment` | kube helm-fragment command reference | F-INS-01 |
| 243 | `docs/insights/reference/agent/kube-inject` | kube inject command reference | F-INS-01 |
| 244 | `docs/insights/reference/agent/kube-tf-fragment` | kube helm-fragment command reference | F-INS-01 |
| 245 | `docs/insights/reference/agent/overview` | apidump command reference | F-INS-01 |
| 246 | `docs/insights/reference/app/diagnostics-tab` | Insights Diagnostics | F-INS-01 |
| 247 | `docs/insights/reference/app/endpoints-tab` | Insights Endpoints | F-INS-01 |
| 248 | `docs/insights/reference/app/errors-tab` | Insights Errors tab | F-INS-01 |
| 249 | `docs/insights/reference/app/latency-tab` | Insights Latency | F-INS-01 |
| 250 | `docs/insights/reference/app/overview` | Postman Insights interface | F-INS-01 |
| 251 | `docs/insights/reference/app/overview-tab` | Insights Overview | F-INS-01 |
| 252 | `docs/insights/reference/app/settings-tab` | Insights Settings | F-INS-01 |
| 253 | `docs/insights/reference/overview` | Postman Insights reference | F-INS-01 |
| 254 | `docs/insights/troubleshoot/memory` | ECS memory issues | F-INS-01 |
| 255 | `docs/insights/troubleshoot/overview` | Diagnose and troubleshoot Insights errors | F-INS-01 |
| 256 | `docs/insights/troubleshoot/traffic` | Troubleshoot traffic issues | F-INS-01 |
| 257 | `docs/insights/uninstall` | Uninstall the Postman Insights Agent | F-INS-01 |
| 258 | `docs/integrations/available-integrations/datadog` | Integrate Postman with Datadog | F-INT-01 |
| 259 | `docs/integrations/available-integrations/jira/connect` | Connect your Jira account to Postman | F-INT-01 |
| 260 | `docs/integrations/available-integrations/jira/create-issue` | Create a Jira issue from Postman | F-INT-01 |
| 261 | `docs/integrations/available-integrations/jira/overview` | Integrate Jira with Postman | F-INT-01 |
| 262 | `docs/integrations/available-integrations/jira/view-issues` | View your Jira issues from Postman | F-INT-01 |
| 263 | `docs/integrations/available-integrations/microsoft-teams` | Integrate Postman with Microsoft Teams | F-INT-01 |
| 264 | `docs/integrations/available-integrations/new-relic` | Integrate Postman with New Relic | F-INT-01 |
| 265 | `docs/integrations/available-integrations/pagerduty` | Integrate Postman with PagerDuty | F-INT-01 |
| 266 | `docs/integrations/available-integrations/postman-integrations` | Postman-built integrations | F-INT-01 |
| 267 | `docs/integrations/available-integrations/slack` | Integrate Postman with Slack | F-INT-01 |
| 268 | `docs/integrations/available-integrations/slack/personal-notifications` | Personal notification types | F-INT-01 |
| 269 | `docs/integrations/available-integrations/slack/slack-application` | Postman app for Slack | F-INT-01 |
| 270 | `docs/integrations/available-integrations/slack/slack-monitoring` | Send Postman Monitor results to Slack | F-INT-01 |
| 271 | `docs/integrations/available-integrations/slack/slack-notifications` | Get notifications in Slack | F-INT-01 |
| 272 | `docs/integrations/available-integrations/splunk` | Integrate Postman with Splunk | F-INT-01 |
| 273 | `docs/integrations/available-integrations/splunk-on-call` | Integrate Postman with Splunk On-Call | F-INT-01 |
| 274 | `docs/integrations/available-integrations/statuspage` | Integrate Postman with Statuspage | F-INT-01 |
| 275 | `docs/integrations/available-integrations/teams/teams-application` | Postman app for Microsoft Teams | F-INT-01 |
| 276 | `docs/integrations/available-integrations/teams/teams-monitoring` | Send Postman Monitor notifications to your Microsoft Teams channels | F-INT-01 |
| 277 | `docs/integrations/available-integrations/teams/teams-notifications` | Get notifications in Microsoft Teams | F-INT-01 |
| 278 | `docs/integrations/available-integrations/working-with-openAPI` | Integrate Postman with OpenAPI | F-INT-01 |
| 279 | `docs/integrations/ci-integrations` | Integrate CI tools in Postman | F-CLI-13 |
| 280 | `docs/integrations/installed-apps` | Add new integrations using installed apps in Postman | F-INT-01 |
| 281 | `docs/integrations/intro-integrations` | Integrate Postman with third-party solutions | F-INT-01 |
| 282 | `docs/integrations/webhooks` | Configure custom webhooks in Postman | F-INT-01 |
| 283 | `docs/monitoring-your-api/faqs-monitors` | Postman Monitors frequently asked questions | F-MON-01 |
| 284 | `docs/monitoring-your-api/intro-monitors` | Monitor health and performance of your APIs in Postman | F-MON-01 |
| 285 | `docs/monitoring-your-api/monitor-reports/overview` | Share API health using monitor reports in Postman | F-MON-01 |
| 286 | `docs/monitoring-your-api/monitor-reports/publish-monitor-reports` | Publish monitor reports in Postman | F-MON-01 |
| 287 | `docs/monitoring-your-api/monitor-reports/update-monitor-reports` | Update monitor reports in Postman | F-MON-01 |
| 288 | `docs/monitoring-your-api/monitor-usage` | Manage monitor usage in Postman | F-MON-01 |
| 289 | `docs/monitoring-your-api/runners/configure-a-runner` | Configure runners for internal APIs | F-MON-01 |
| 290 | `docs/monitoring-your-api/runners/manage-runners` | Manage runners for internal APIs | F-MON-01 |
| 291 | `docs/monitoring-your-api/runners/overview` | Monitor internal APIs with runners | F-MON-01 |
| 292 | `docs/monitoring-your-api/runners/proxy-server/overview` | Set up a runner to use a proxy server | F-MON-01 |
| 293 | `docs/monitoring-your-api/runners/proxy-server/runners-proxy-server` | Set up a runner to use a proxy server | F-MON-01 |
| 294 | `docs/monitoring-your-api/runners/proxy-server/use-built-in-proxy-server` | Start a runner with the built-in proxy server | F-MON-01 |
| 295 | `docs/monitoring-your-api/runners/scale-runners` | Scale runners in your restricted network | F-MON-01 |
| 296 | `docs/monitoring-your-api/runners/set-up-a-runner-in-your-network` | Set up a runner in your restricted network | F-MON-01 |
| 297 | `docs/monitoring-your-api/runners/troubleshoot-runners` | Troubleshoot runners in Postman | F-MON-01 |
| 298 | `docs/monitoring-your-api/setting-up-monitor` | Set up a monitor in Postman | F-MON-01 |
| 299 | `docs/monitoring-your-api/test-data/monitors-data-files` | Use a data file with a monitor | F-MON-01 |
| 300 | `docs/monitoring-your-api/test-data/monitors-datasets` | Use a dataset with a monitor | F-MON-01 |
| 301 | `docs/monitoring-your-api/test-data/overview` | Test data for monitors | F-MON-01 |
| 302 | `docs/monitoring-your-api/troubleshooting-monitors` | Troubleshoot monitors in Postman | F-MON-01 |
| 303 | `docs/monitoring-your-api/using-static-IPs-to-monitor` | Configure Postman Monitors to run from static IPs | F-MON-01 |
| 304 | `docs/monitoring-your-api/viewing-monitor-results` | View monitor results | F-MON-01 |
| 305 | `docs/observe/overview` | Observe your APIs in Postman | F-GOV-01, F-INS-01, F-REP-01 |
| 306 | `docs/postman-api-network/explore/consume` | Consume public APIs from the Postman API Network | F-COLLAB-10 |
| 307 | `docs/postman-api-network/explore/find/browse` | Browse public APIs on the Postman API Network | F-COLLAB-10 |
| 308 | `docs/postman-api-network/explore/find/overview` | Find public APIs on the Postman API Network | F-COLLAB-10 |
| 309 | `docs/postman-api-network/explore/overview` | Explore public APIs on the Postman API Network | F-COLLAB-10 |
| 310 | `docs/postman-api-network/overview` | Explore and Publish to the Postman API Network | F-COLLAB-10 |
| 311 | `docs/postman-api-network/showcase/analyze-developer-engagement` | Analyze developer engagement across your public APIs | F-COLLAB-10 |
| 312 | `docs/postman-api-network/showcase/explore-publisher-tools` | Explore your Postman API Network publisher tools | F-COLLAB-10 |
| 313 | `docs/postman-api-network/showcase/maintain-public-apis` | Maintain your public APIs for the Postman API Network | F-COLLAB-10 |
| 314 | `docs/postman-api-network/showcase/overview` | Showcase your public APIs on the Postman API Network | F-COLLAB-10 |
| 315 | `docs/postman-api-network/showcase/prepare/curate` | Curate your public collections for the Postman API Network | F-COLLAB-10 |
| 316 | `docs/postman-api-network/showcase/prepare/overview` | Prepare your public APIs for the Postman API Network | F-COLLAB-10 |
| 317 | `docs/postman-api-network/showcase/prepare/public-collections` | Prepare your public workspace and collections for the Postman API Network | F-COLLAB-10 |
| 318 | `docs/postman-api-network/showcase/prepare/team-workspace` | Prepare your internal workspace for team collaboration | F-COLLAB-10 |
| 319 | `docs/postman-api-network/showcase/prepare/verify-publisher-team` | Become a verified publisher on the Postman API Network | F-COLLAB-10 |
| 320 | `docs/postman-api-network/showcase/publish/mcp-servers/generate` | Generate an MCP server with public APIs from the Postman API Network | F-COLLAB-10 |
| 321 | `docs/postman-api-network/showcase/publish/mcp-servers/interact` | Use Postman to interact with your generated MCP server and an AI model | F-COLLAB-10 |
| 322 | `docs/postman-api-network/showcase/publish/mcp-servers/overview` | Create MCP servers with the Postman API Network | F-COLLAB-10 |
| 323 | `docs/postman-api-network/showcase/publish/mcp-servers/promote` | Promote your MCP server on the Postman API Network | F-COLLAB-10 |
| 324 | `docs/postman-api-network/showcase/publish/mcp-servers/set-up-start` | Set up and start your generated MCP server locally | F-COLLAB-10 |
| 325 | `docs/postman-api-network/showcase/publish/overview` | Publish your public APIs to the Postman API Network | F-COLLAB-10 |
| 326 | `docs/postman-cli/postman-cli-agents-and-ci` | Use the Postman CLI with AI agents and CI/CD | F-CLI-01 |
| 327 | `docs/postman-cli/postman-cli-application` | Postman CLI app commands `(postman app)` | F-CLI-14 |
| 328 | `docs/postman-cli/postman-cli-auth` | Postman CLI authentication commands | F-CLI-02, F-CLI-15 |
| 329 | `docs/postman-cli/postman-cli-authenticate-and-configure` | Postman CLI authentication and configuration | F-CLI-02, F-CLI-15 |
| 330 | `docs/postman-cli/postman-cli-basic` | Postman CLI basic commands | F-CLI-01 |
| 331 | `docs/postman-cli/postman-cli-collections` | Postman CLI collection commands `(postman collection)` | F-CLI-03, F-CLI-04, F-CLI-05, F-CLI-06, F-CLI-15 |
| 332 | `docs/postman-cli/postman-cli-context-graph` | Postman CLI context-graph commands `(postman context-graph)` | F-CLI-15 |
| 333 | `docs/postman-cli/postman-cli-datasets` | Postman CLI dataset commands `(postman dataset)` | F-CLI-09 |
| 334 | `docs/postman-cli/postman-cli-dependencies` | Postman CLI dependency commands `(postman dependency)` | F-CLI-15 |
| 335 | `docs/postman-cli/postman-cli-describe` | Postman CLI describe commands `(postman describe)` | F-CLI-04, F-CLI-15 |
| 336 | `docs/postman-cli/postman-cli-environments` | Postman CLI environment commands `(postman environment)` | F-CLI-04, F-CLI-05, F-CLI-15 |
| 337 | `docs/postman-cli/postman-cli-flows` | Postman CLI flows commands `(postman flows)` | F-CLI-14 |
| 338 | `docs/postman-cli/postman-cli-github-actions` | Run Postman CLI commands in your CI/CD workflows using GitHub Actions | F-CLI-13 |
| 339 | `docs/postman-cli/postman-cli-globals` | Postman CLI globals commands `(postman globals)` | F-CLI-04, F-CLI-05, F-CLI-15 |
| 340 | `docs/postman-cli/postman-cli-governance` | Postman CLI spec commands `(postman spec)` | F-CLI-07 |
| 341 | `docs/postman-cli/postman-cli-init` | Postman CLI init command `(postman init)` | F-CLI-15 |
| 342 | `docs/postman-cli/postman-cli-installation` | Install the Postman CLI | F-CLI-01 |
| 343 | `docs/postman-cli/postman-cli-mcp` | Postman CLI MCP commands `(postman mcp)` | F-CLI-10 |
| 344 | `docs/postman-cli/postman-cli-mock` | Postman CLI mock commands `(postman mock)` | F-CLI-08 |
| 345 | `docs/postman-cli/postman-cli-monitoring` | Postman CLI monitoring and performance commands | F-CLI-15 |
| 346 | `docs/postman-cli/postman-cli-options` | Postman CLI commands and options overview | F-CLI-01 |
| 347 | `docs/postman-cli/postman-cli-overview` | Postman CLI overview | F-CLI-01 |
| 348 | `docs/postman-cli/postman-cli-publish-api-versions` | Postman CLI API publish commands `(postman api publish)` | F-CLI-15 |
| 349 | `docs/postman-cli/postman-cli-reporters` | Generate collection run reports using the Postman CLI | F-CLI-03 |
| 350 | `docs/postman-cli/postman-cli-requests` | Postman CLI request commands `(postman request)` | F-CLI-04, F-CLI-15 |
| 351 | `docs/postman-cli/postman-cli-run-collection` | Run a collection using the Postman CLI | F-CLI-03 |
| 352 | `docs/postman-cli/postman-cli-run-monitor` | Run a monitor using the Postman CLI | F-CLI-15 |
| 353 | `docs/postman-cli/postman-cli-run-performance-test` | Configure and validate performance tests using the Postman CLI | F-CLI-11 |
| 354 | `docs/postman-cli/postman-cli-sdk-gen` | Postman CLI SDK commands `(postman sdk)` | F-CLI-15 |
| 355 | `docs/postman-cli/postman-cli-search` | Postman CLI search commands `(postman search)` | F-CLI-15 |
| 356 | `docs/postman-cli/postman-cli-secrets` | Postman CLI secret commands `(postman secret)` | F-CLI-12 |
| 357 | `docs/postman-cli/postman-cli-simulator` | Postman CLI simulation commands `(postman simulation)` | F-CLI-08 |
| 358 | `docs/postman-cli/postman-cli-skills` | Postman CLI skills commands `(postman skills)` | F-CLI-15 |
| 359 | `docs/postman-cli/postman-cli-teams` | Postman CLI team commands `(postman team)` | F-CLI-15 |
| 360 | `docs/postman-cli/postman-cli-troubleshooting` | Postman CLI troubleshooting and FAQ | F-CLI-01 |
| 361 | `docs/postman-cli/postman-cli-webhooks` | Postman CLI webhook commands `(postman webhook)` | F-CLI-15 |
| 362 | `docs/postman-cli/postman-cli-workspace` | Postman CLI workspace commands `(postman workspace)` | F-CLI-04, F-CLI-15 |
| 363 | `docs/postman-plugin/install/desktop-app` | Install the Postman plugin from the Postman desktop app | F-AI-04 |
| 364 | `docs/postman-plugin/install/detected-agents` | Install the Postman plugin into detected agents | F-AI-04 |
| 365 | `docs/postman-plugin/install/load-skills` | Load skills with the Postman CLI | F-AI-04 |
| 366 | `docs/postman-plugin/install/overview` | Install the Postman plugin | F-AI-04 |
| 367 | `docs/postman-plugin/install/per-agent` | Install the Postman plugin for a specific agent | F-AI-04 |
| 368 | `docs/postman-plugin/overview` | Postman plugin for coding agents | F-AI-04 |
| 369 | `docs/postman-plugin/skills` | Postman plugin skills | F-AI-04 |
| 370 | `docs/postman-plugin/work-with-postman` | Work with Postman from your agent | F-AI-04 |
| 371 | `docs/publish/overview` | Publish APIs with Postman | F-DOC-03, F-COLLAB-10, F-PUB-01, F-PUB-02 |
| 372 | `docs/publishing-your-api/api-documentation-overview` | Document your APIs | F-DOC-01 |
| 373 | `docs/publishing-your-api/authoring-your-documentation` | Write documentation in Postman | F-DOC-01 |
| 374 | `docs/publishing-your-api/custom-doc-domains` | Host API documentation with a custom domain | F-DOC-04, F-DOC-03 |
| 375 | `docs/publishing-your-api/document-a-collection` | Document a collection in Postman | F-DOC-01 |
| 376 | `docs/publishing-your-api/documenting-your-api` | Add API documentation in Postman | F-DOC-01 |
| 377 | `docs/publishing-your-api/postman-documentation-overview` | Document your APIs in Postman | F-DOC-01 |
| 378 | `docs/publishing-your-api/publishing-your-docs` | Publish documentation in Postman | F-DOC-04, F-DOC-03 |
| 379 | `docs/publishing-your-api/run-in-postman/creating-run-button` | Create a Run in Postman button for your API consumers | F-DOC-04, F-DOC-03 |
| 380 | `docs/publishing-your-api/run-in-postman/customize-run-button` | Customize your Run in Postman button | F-DOC-04, F-DOC-03 |
| 381 | `docs/publishing-your-api/run-in-postman/introduction-run-button` | Streamline the developer onboarding experience with the Run in Postman button | F-DOC-04, F-DOC-03 |
| 382 | `docs/publishing-your-api/setting-up-authentication-for-public-apis` | Set up Guided Auth for public APIs in Postman | F-AUTH-14 |
| 383 | `docs/publishing-your-api/viewing-documentation` | View documentation in Postman | F-DOC-02 |
| 384 | `docs/reference/developer-resources/code-generators` | Generate client code for your API collections | F-REF-01 |
| 385 | `docs/reference/developer-resources/collection-conversion` | Convert API formats into Postman Collections | F-REF-01 |
| 386 | `docs/reference/developer-resources/collection-sdk` | Create and manage collections using the Collection SDK | F-REF-01 |
| 387 | `docs/reference/developer-resources/echo-api` | Test requests in Postman using the Echo API | F-REF-01 |
| 388 | `docs/reference/developer-resources/resources-intro` | Postman developer resources | F-REF-01 |
| 389 | `docs/reference/developer-resources/runtime-library` | Configure request and collection runs using the Postman Runtime library | F-REF-01 |
| 390 | `docs/reference/newman-cli/migrate-to-postman-cli` | Migrate scripts from Newman to the Postman CLI | F-CLI-01 |
| 391 | `docs/reference/overview` | Reference overview | F-REF-01 |
| 392 | `docs/reference/postman-api/authentication` | Generate and use Postman API keys | F-PAPI-01 |
| 393 | `docs/reference/postman-api/intro-api` | Integrate Postman into your development toolchain | F-PAPI-01 |
| 394 | `docs/reference/postman-api/make-postman-api-call` | Access Postman data programmatically | F-PAPI-01 |
| 395 | `docs/reference/postman-api/postman-api-rate-limits` | Track Postman API call limits | F-PAPI-01 |
| 396 | `docs/reference/postman-api/postman-mcp-server/overview` | Postman MCP server overview | F-AI-05 |
| 397 | `docs/reference/postman-api/postman-mcp-server/postman-mcp-local-server` | Set up a local Postman MCP server | F-AI-05 |
| 398 | `docs/reference/postman-api/postman-mcp-server/postman-mcp-remote-server` | Set up a remote Postman MCP server | F-AI-05 |
| 399 | `docs/reference/postman-api/postman-mcp-server/postman-mcp-server-tips` | Tips and best practices for using the Postman MCP server | F-AI-05 |
| 400 | `docs/reference/vs-code-extension/certificates` | Add and manage CA and client certificates in the Postman VS Code extension | F-INT-02 |
| 401 | `docs/reference/vs-code-extension/document` | Document your APIs from the Postman VS Code extension | F-INT-02 |
| 402 | `docs/reference/vs-code-extension/feedback` | Give feedback about the Postman VS Code extension | F-INT-02 |
| 403 | `docs/reference/vs-code-extension/import-data/import-environment-variables` | Import environment variables using the Postman VS Code extension | F-INT-02 |
| 404 | `docs/reference/vs-code-extension/import-data/import-postman-data` | Import Postman data using the Postman VS Code extension | F-INT-02 |
| 405 | `docs/reference/vs-code-extension/import-data/overview` | Import data using the Postman VS Code extension | F-INT-02 |
| 406 | `docs/reference/vs-code-extension/install` | Install the Postman VS Code extension | F-INT-02 |
| 407 | `docs/reference/vs-code-extension/manage-environments` | Create and manage environments from the Postman VS Code extension | F-INT-02 |
| 408 | `docs/reference/vs-code-extension/overview` | Develop APIs with the Postman VS Code extension | F-INT-02 |
| 409 | `docs/reference/vs-code-extension/postman-mcp-server` | Add the Postman MCP server from the VS Code extension | F-INT-02, F-AI-05 |
| 410 | `docs/reference/vs-code-extension/send-requests` | Send API requests from the Postman VS Code extension | F-INT-02 |
| 411 | `docs/reference/vs-code-extension/share` | Share your work from the Postman VS Code extension | F-INT-02 |
| 412 | `docs/reference/vs-code-extension/tests-and-scripts/collection-runner` | Use the Collection Runner from the Postman VS Code extension | F-INT-02 |
| 413 | `docs/reference/vs-code-extension/tests-and-scripts/overview` | Test APIs using the Postman VS Code extension | F-INT-02 |
| 414 | `docs/reference/vs-code-extension/tests-and-scripts/packages` | Reuse packages from the Postman VS Code extension | F-INT-02 |
| 415 | `docs/reference/vs-code-extension/tests-and-scripts/test` | Test APIs using the Postman VS Code extension | F-INT-02 |
| 416 | `docs/reference/vs-code-extension/use-collections` | Create and manage collections from the Postman VS Code extension | F-INT-02 |
| 417 | `docs/reports/agent-mode-usage-reports` | View reports about Agent Mode usage across workspaces | F-REP-01, F-AI-01 |
| 418 | `docs/reports/api-governance-specifications-reports` | View reports about API rule compliance in API specifications | F-REP-01 |
| 419 | `docs/reports/api-lifecycle-reports` | View reports about API activity across the API lifecycle | F-REP-01 |
| 420 | `docs/reports/reports-overview` | View reports in Postman | F-REP-01 |
| 421 | `docs/reports/secret-scanner-reports` | View Secret Scanner reports | F-REP-01, F-SEC-01 |
| 422 | `docs/reports/team-and-organization-reports` | View reports about team invites, member activity, and role distribution | F-REP-01 |
| 423 | `docs/reports/workspaces-reports` | View reports about workspaces | F-REP-01 |
| 424 | `docs/sdk-generator/configure/core-options` | Postman SDK core configuration options | F-PUB-01 |
| 425 | `docs/sdk-generator/configure/customization-options` | Postman SDK customization options | F-PUB-01 |
| 426 | `docs/sdk-generator/configure/language-options` | Postman SDK language options | F-PUB-01 |
| 427 | `docs/sdk-generator/configure/overview` | Configure SDK generation in Postman | F-PUB-01 |
| 428 | `docs/sdk-generator/generate/generate-sdks` | Generate SDKs from collections and API specifications | F-PUB-01 |
| 429 | `docs/sdk-generator/generate/generate-sdks-locally` | Generate SDKs locally and sync with GitHub | F-PUB-01 |
| 430 | `docs/sdk-generator/generate/overview` | Generate SDKs in Postman | F-PUB-01 |
| 431 | `docs/sdk-generator/guides/auto-pr` | Automate SDK updates with Postman and GitHub | F-PUB-01 |
| 432 | `docs/sdk-generator/guides/custom-code` | Generate an SDK with custom code using the Postman CLI | F-PUB-01 |
| 433 | `docs/sdk-generator/guides/overview` | SDK generator guides | F-PUB-01 |
| 434 | `docs/sdk-generator/migrate-to-fern` | Migrate from Postman SDK Generator to Fern | F-PUB-01 |
| 435 | `docs/sdk-generator/overview` | About Postman SDK Generator | F-PUB-01 |
| 436 | `docs/sdk-generator/publish/csharp-auto` | Publish C# SDKs automatically | F-PUB-01 |
| 437 | `docs/sdk-generator/publish/csharp-manual` | Publish C# SDKs generated in Postman | F-PUB-01 |
| 438 | `docs/sdk-generator/publish/go-auto` | Publish Go SDKs automatically | F-PUB-01 |
| 439 | `docs/sdk-generator/publish/go-manual` | Publish Go SDKs generated in Postman | F-PUB-01 |
| 440 | `docs/sdk-generator/publish/java-auto` | Publish Java SDKs automatically | F-PUB-01 |
| 441 | `docs/sdk-generator/publish/java-manual` | Publish Java SDKs manually | F-PUB-01 |
| 442 | `docs/sdk-generator/publish/kotlin-auto` | Publish Kotlin SDKs automatically | F-PUB-01 |
| 443 | `docs/sdk-generator/publish/kotlin-manual` | Publish Kotlin SDKs manually | F-PUB-01 |
| 444 | `docs/sdk-generator/publish/overview` | Publish SDKs generated in Postman | F-PUB-01 |
| 445 | `docs/sdk-generator/publish/php-auto` | Publish PHP SDKs automatically | F-PUB-01 |
| 446 | `docs/sdk-generator/publish/php-manual` | Publish PHP SDKs manually | F-PUB-01 |
| 447 | `docs/sdk-generator/publish/python-auto` | Publish Python SDKs automatically | F-PUB-01 |
| 448 | `docs/sdk-generator/publish/python-manual` | Publish Python SDKs manually | F-PUB-01 |
| 449 | `docs/sdk-generator/publish/ruby-auto` | Publish Ruby SDKs automatically | F-PUB-01 |
| 450 | `docs/sdk-generator/publish/ruby-manual` | Publish Ruby SDKs manually | F-PUB-01 |
| 451 | `docs/sdk-generator/publish/rust-auto` | Publish Rust SDKs automatically | F-PUB-01 |
| 452 | `docs/sdk-generator/publish/rust-manual` | Publish Rust SDKs manually | F-PUB-01 |
| 453 | `docs/sdk-generator/publish/typescript-auto` | Publish TypeScript SDKs automatically | F-PUB-01 |
| 454 | `docs/sdk-generator/publish/typescript-manual` | Publish TypeScript SDKs manually | F-PUB-01 |
| 455 | `docs/sdk-generator/troubleshoot` | Troubleshoot SDK errors in Postman | F-PUB-01 |
| 456 | `docs/sdk-generator/use/csharp-sdk` | Use C# SDKs generated in Postman | F-PUB-01 |
| 457 | `docs/sdk-generator/use/go-sdk` | Use Go SDKs generated in Postman | F-PUB-01 |
| 458 | `docs/sdk-generator/use/java-sdk` | Use Java SDKs generated in Postman | F-PUB-01 |
| 459 | `docs/sdk-generator/use/kotlin-sdk` | Use Kotlin SDKs generated in Postman | F-PUB-01 |
| 460 | `docs/sdk-generator/use/overview` | Use SDKs generated in Postman | F-PUB-01 |
| 461 | `docs/sdk-generator/use/php-sdk` | Use PHP SDKs generated in Postman | F-PUB-01 |
| 462 | `docs/sdk-generator/use/python-sdk` | Use Python SDKs generated in Postman | F-PUB-01 |
| 463 | `docs/sdk-generator/use/ruby-sdk` | Use Ruby SDKs generated in Postman | F-PUB-01 |
| 464 | `docs/sdk-generator/use/rust-sdk` | Use Rust SDKs generated in Postman | F-PUB-01 |
| 465 | `docs/sdk-generator/use/typescript-sdk` | Use TypeScript SDKs generated in Postman | F-PUB-01 |
| 466 | `docs/tests-and-scripts/datasets/create-datasets` | Create datasets in Postman | F-DATA-01 |
| 467 | `docs/tests-and-scripts/datasets/example-dataset-views` | Query datasets with SQL in Postman | F-DATA-01 |
| 468 | `docs/tests-and-scripts/datasets/manage-datasets` | Manage datasets in Postman | F-DATA-01 |
| 469 | `docs/tests-and-scripts/datasets/overview` | Test APIs with datasets in Postman | F-DATA-01 |
| 470 | `docs/tests-and-scripts/datasets/query-datasets-in-scripts` | Query datasets from scripts and mocks in Postman | F-DATA-01 |
| 471 | `docs/tests-and-scripts/datasets/use-datasets` | Use datasets in Postman | F-DATA-01 |
| 472 | `docs/tests-and-scripts/performance-testing/performance-test-configuration` | Configure and run performance tests in Postman | F-PERF-01 |
| 473 | `docs/tests-and-scripts/performance-testing/performance-test-errors` | View error details for performance tests | F-PERF-01 |
| 474 | `docs/tests-and-scripts/performance-testing/performance-test-metrics` | View metrics for performance tests | F-PERF-01 |
| 475 | `docs/tests-and-scripts/performance-testing/performance-test-timeline` | View run timeline in performance tests | F-PERF-01 |
| 476 | `docs/tests-and-scripts/performance-testing/run-performance-test-with-mock` | Run a performance test with a mock | F-PERF-01 |
| 477 | `docs/tests-and-scripts/performance-testing/test-assertions/overview` | View failed test assertions for performance tests | F-PERF-01 |
| 478 | `docs/tests-and-scripts/performance-testing/test-assertions/performance-test-failures` | View test assertion failure trends in performance tests | F-PERF-01 |
| 479 | `docs/tests-and-scripts/performance-testing/test-assertions/performance-test-virtual-user-load` | View test assertions by virtual user load in performance tests | F-PERF-01 |
| 480 | `docs/tests-and-scripts/performance-testing/test-data/overview` | Test data overview | F-PERF-01, F-DATA-02 |
| 481 | `docs/tests-and-scripts/performance-testing/test-data/performance-test-data-files` | Use a data file to simulate virtual users | F-PERF-01, F-DATA-02 |
| 482 | `docs/tests-and-scripts/performance-testing/test-data/performance-test-dataset` | Use a dataset to simulate virtual users | F-PERF-01, F-DATA-02 |
| 483 | `docs/tests-and-scripts/performance-testing/testing-api-performance` | Simulate user traffic to test your API performance | F-PERF-01 |
| 484 | `docs/tests-and-scripts/performance-testing/troubleshoot-performance-tests` | Troubleshoot performance tests in Postman | F-PERF-01 |
| 485 | `docs/tests-and-scripts/run-tests/run-tests` | Run and automate API tests in Postman | F-RUN-01 |
| 486 | `docs/tests-and-scripts/run-tests/run-tests-manually` | Run API tests manually in Postman | F-RUN-01 |
| 487 | `docs/tests-and-scripts/run-tests/run-tests-on-schedule` | Run API tests on a schedule in Postman | F-RUN-05 |
| 488 | `docs/tests-and-scripts/run-tests/run-tests-with-ci-cd` | Run API tests in your CI/CD pipeline using Postman | F-CLI-03, F-CLI-13 |
| 489 | `docs/tests-and-scripts/run-tests/test-with-monitors` | Run API tests using Postman Monitors | F-MON-01 |
| 490 | `docs/tests-and-scripts/running-collections/building-workflows` | Customize request order in a collection run | F-RUN-04, F-SCR-06 |
| 491 | `docs/tests-and-scripts/running-collections/collection-webhooks` | Trigger collection runs using webhooks | F-RUN-08, F-PROT-10 |
| 492 | `docs/tests-and-scripts/running-collections/intro-to-collection-runs/configure-collection-run` | Configure and start a collection run | F-RUN-01 |
| 493 | `docs/tests-and-scripts/running-collections/intro-to-collection-runs/debug-run-results` | Debug collection run results | F-RUN-02 |
| 494 | `docs/tests-and-scripts/running-collections/intro-to-collection-runs/export-collection-runs` | Export collection run results | F-RUN-02 |
| 495 | `docs/tests-and-scripts/running-collections/intro-to-collection-runs/intro-to-collection-runs-overview` | Test your API using the Collection Runner | F-RUN-01 |
| 496 | `docs/tests-and-scripts/running-collections/intro-to-collection-runs/run-collection-again` | Run a collection again | F-RUN-01 |
| 497 | `docs/tests-and-scripts/running-collections/intro-to-collection-runs/troubleshoot-large-runs` | Troubleshoot large collection runs | F-RUN-01 |
| 498 | `docs/tests-and-scripts/running-collections/intro-to-collection-runs/view-run-history` | View collection run history | F-RUN-02 |
| 499 | `docs/tests-and-scripts/running-collections/multi-protocol-runs` | Run mixed HTTP and Kafka collections | F-RUN-07 |
| 500 | `docs/tests-and-scripts/running-collections/run-collection-with-mock` | Run a collection with a mock | F-RUN-06 |
| 501 | `docs/tests-and-scripts/running-collections/running-collections-overview` | Test your API functionality | F-RUN-01 |
| 502 | `docs/tests-and-scripts/running-collections/scheduling-collection-runs` | Automate collection runs on a schedule | F-RUN-05 |
| 503 | `docs/tests-and-scripts/running-collections/scheduling-collection-runs-monitors` | Automate collection runs using Postman Monitors | F-RUN-05, F-MON-01 |
| 504 | `docs/tests-and-scripts/running-collections/test-data/collection-run-datasets` | Use a dataset with a collection run | F-DATA-02, F-RUN-01 |
| 505 | `docs/tests-and-scripts/running-collections/test-data/overview` | Test data for collection runs | F-RUN-03 |
| 506 | `docs/tests-and-scripts/running-collections/test-data/working-with-data-files` | Run collections using imported data | F-RUN-03 |
| 507 | `docs/tests-and-scripts/running-collections/viewing-scheduled-collection-runs` | View scheduled collection runs in Postman | F-RUN-05 |
| 508 | `docs/tests-and-scripts/test-apis/end-to-end-testing` | Test end-to-end API workflows in Postman | F-RUN-01, F-SCR-04 |
| 509 | `docs/tests-and-scripts/test-apis/integration-testing` | Test API integrations and data flow in Postman | F-RUN-01, F-SCR-04 |
| 510 | `docs/tests-and-scripts/test-apis/performance-testing` | Test your API's performance in Postman | F-PERF-01 |
| 511 | `docs/tests-and-scripts/test-apis/regression-testing` | Test your APIs for regressions in Postman | F-RUN-01, F-SCR-04 |
| 512 | `docs/tests-and-scripts/test-apis/test-apis` | Test API functionality and performance in Postman | F-RUN-01, F-SCR-04 |
| 513 | `docs/tests-and-scripts/test-applications/application-testing-faqs` | Application Inventory FAQs | F-CLI-14 (Application Inventory, Deferred (cloud)) |
| 514 | `docs/tests-and-scripts/test-applications/overview` | Application Inventory overview | F-CLI-14 (Application Inventory, Deferred (cloud)) |
| 515 | `docs/tests-and-scripts/test-applications/test` | Integrate your test suite with the Application Inventory | F-CLI-14 (Application Inventory, Deferred (cloud)) |
| 516 | `docs/tests-and-scripts/tests-and-scripts` | Test APIs and write scripts in Postman | Sections 17-20 |
| 517 | `docs/tests-and-scripts/write-scripts/intro-to-scripts` | Use scripts to add logic and tests to Postman requests | F-SCR-01, F-SCR-02 |
| 518 | `docs/tests-and-scripts/write-scripts/packages/external-package-registries` | Import packages from external registries in Postman | F-SCR-07 |
| 519 | `docs/tests-and-scripts/write-scripts/packages/overview` | Import packages into Postman | F-SCR-07 |
| 520 | `docs/tests-and-scripts/write-scripts/packages/package-library` | Add internal scripts to the Package Library in Postman | F-SCR-07 |
| 521 | `docs/tests-and-scripts/write-scripts/postman-sandbox-reference/overview` | Postman Sandbox API reference | F-SCR-02, F-SCR-03 |
| 522 | `docs/tests-and-scripts/write-scripts/postman-sandbox-reference/pm-cookies` | Access cookies in Postman scripts | F-SCR-03, F-NET-01 |
| 523 | `docs/tests-and-scripts/write-scripts/postman-sandbox-reference/pm-datasets` | Manage and use datasets in scripts | F-SCR-03, F-DATA-01 |
| 524 | `docs/tests-and-scripts/write-scripts/postman-sandbox-reference/pm-execution` | Use scripts in collection runs | F-SCR-03, F-SCR-05, F-SCR-06 |
| 525 | `docs/tests-and-scripts/write-scripts/postman-sandbox-reference/pm-info` | Reference request metadata in scripts | F-SCR-02, F-SCR-03 |
| 526 | `docs/tests-and-scripts/write-scripts/postman-sandbox-reference/pm-message` | Reference message data in scripts | F-SCR-02, F-SCR-03 |
| 527 | `docs/tests-and-scripts/write-scripts/postman-sandbox-reference/pm-mock` | Reference requests and examples in mocks | F-SCR-03, F-MOCK-03 |
| 528 | `docs/tests-and-scripts/write-scripts/postman-sandbox-reference/pm-request` | Reference Postman requests in scripts | F-SCR-02, F-SCR-03 |
| 529 | `docs/tests-and-scripts/write-scripts/postman-sandbox-reference/pm-require` | Import packages into your scripts | F-SCR-02, F-SCR-03, F-SCR-07 |
| 530 | `docs/tests-and-scripts/write-scripts/postman-sandbox-reference/pm-response` | Reference Postman responses in scripts | F-SCR-02, F-SCR-03 |
| 531 | `docs/tests-and-scripts/write-scripts/postman-sandbox-reference/pm-send-request` | Use scripts to send requests in Postman | F-SCR-03, F-SCR-05 |
| 532 | `docs/tests-and-scripts/write-scripts/postman-sandbox-reference/pm-state` | Persist state across requests in mocks | F-SCR-03, F-MOCK-03 |
| 533 | `docs/tests-and-scripts/write-scripts/postman-sandbox-reference/pm-test-expect` | Writing tests and assertions in scripts | F-SCR-03, F-SCR-04 |
| 534 | `docs/tests-and-scripts/write-scripts/postman-sandbox-reference/pm-variables` | Reference variables in Postman scripts | F-SCR-02, F-SCR-03 |
| 535 | `docs/tests-and-scripts/write-scripts/postman-sandbox-reference/pm-vault` | Reference vault secrets in Postman scripts | F-SCR-03, F-VLT-02 |
| 536 | `docs/tests-and-scripts/write-scripts/postman-sandbox-reference/pm-visualizer` | Script Postman Visualizations | F-SCR-03, F-RES-06 |
| 537 | `docs/tests-and-scripts/write-scripts/pre-request-scripts` | Write pre-request scripts to add dynamic behavior in Postman | F-SCR-01, F-SCR-02 |
| 538 | `docs/tests-and-scripts/write-scripts/test-examples` | Postman test script examples | F-SCR-01, F-SCR-04 |
| 539 | `docs/tests-and-scripts/write-scripts/test-scripts` | Write scripts to test API response data in Postman | F-SCR-01, F-SCR-04 |
| 540 | `docs/tests-and-scripts/write-scripts/troubleshoot-tests` | Troubleshoot common test errors | F-SCR-01, F-SCR-04 |
| 541 | `docs/tests-and-scripts/write-scripts/variables-list` | Use dynamic variables to return randomly generated data | F-VAR-06 |
| 542 | `docs/use/agent-mode-cloud/automations` | Use Agent Automations | F-AI-02 |
| 543 | `docs/use/agent-mode-cloud/get-started` | Get started with the Postman Agent Mode on Cloud | F-AI-02 |
| 544 | `docs/use/agent-mode-cloud/overview` | About Postman Agent Mode on Cloud | F-AI-02 |
| 545 | `docs/use/agent-mode/enterprise` | Agent Mode Enterprise features | F-AI-01 |
| 546 | `docs/use/agent-mode/get-started` | Get started | F-AI-01 |
| 547 | `docs/use/agent-mode/overview` | Agent Mode | F-AI-01 |
| 548 | `docs/use/agent-mode/recipes` | Use Postman AI Recipes | F-AI-01 |
| 549 | `docs/use/agent-mode/skills` | Run automated tasks with Agent Mode skills | F-AI-01 |
| 550 | `docs/use/agent-mode/troubleshoot` | Troubleshoot Agent Mode | F-AI-01 |
| 551 | `docs/use/agent-mode/use-your-own-api-key` | Use your own API key with Agent Mode | F-AI-01 |
| 552 | `docs/use/capturing-request-data/browser-tool/agent-mode-web-apps` | Use Agent Mode to interact with web applications | F-CAP-03 |
| 553 | `docs/use/capturing-request-data/browser-tool/inspect-traffic` | Inspect network traffic with the Postman Browser Tool | F-CAP-03 |
| 554 | `docs/use/capturing-request-data/browser-tool/overview` | Capture traffic with the Postman Browser Tool | F-CAP-03 |
| 555 | `docs/use/capturing-request-data/capture-overview` | Capture HTTP traffic and sync cookies in Postman | F-CAP-01 |
| 556 | `docs/use/capturing-request-data/capture-with-proxy` | Capture traffic using the Postman built-in proxy | F-CAP-01 |
| 557 | `docs/use/capturing-request-data/capturing-http-requests` | Capture HTTP requests in Postman | F-CAP-01 |
| 558 | `docs/use/capturing-request-data/capturing-https-traffic` | Capture HTTPS traffic using the Postman built-in proxy | F-CAP-01 |
| 559 | `docs/use/capturing-request-data/interceptor` | Capture traffic from a web browser using Postman Interceptor | F-CAP-02 |
| 560 | `docs/use/capturing-request-data/syncing-cookies` | Sync cookies using Postman Interceptor and the Postman proxy | F-CAP-02, F-NET-01 |
| 561 | `docs/use/context-graph/cli-query` | Query Context Graph with the Postman CLI | F-AI-03 |
| 562 | `docs/use/context-graph/get-started` | About Postman Context Graph | F-AI-03 |
| 563 | `docs/use/context-graph/mcp-query` | Query Context Graph with an MCP client | F-AI-03 |
| 564 | `docs/use/native-git/automation` | Automate Native Git with CI/CD | F-IO-04 |
| 565 | `docs/use/native-git/develop-locally` | Develop locally with Native Git | F-IO-04 |
| 566 | `docs/use/native-git/overview` | About Native Git | F-IO-04 |
| 567 | `docs/use/native-git/setup` | Set up Native Git | F-IO-04 |
| 568 | `docs/use/native-git/sync` | Sync local and cloud elements with Native Git | F-IO-04 |
| 569 | `docs/use/overview` | Use Postman | Sections 8-14, 23-24 |
| 570 | `docs/use/postman-vault/1password` | Integrate Postman Local Vault with 1Password | F-VLT-04 |
| 571 | `docs/use/postman-vault/aws-secrets-manager` | Integrate Postman Local Vault with AWS Secrets Manager | F-VLT-04 |
| 572 | `docs/use/postman-vault/azure-key-vault` | Integrate Postman Local Vault with Azure Key Vault | F-VLT-04 |
| 573 | `docs/use/postman-vault/hashicorp-vault` | Integrate Postman Local Vault with HashiCorp Vault | F-VLT-04 |
| 574 | `docs/use/postman-vault/import-export-vault-secrets` | Export and import vault secrets from your Postman Local Vault | F-VLT-03 |
| 575 | `docs/use/postman-vault/manage-postman-vault-integrations` | Manage Local Vault integrations | F-VLT-04 |
| 576 | `docs/use/postman-vault/manage-vault-secrets` | Create and manage vault secrets in Postman Vault | F-VLT-01, F-VLT-05 |
| 577 | `docs/use/postman-vault/postman-vault-integrations` | Integrate Postman Local Vault with external vaults | F-VLT-04 |
| 578 | `docs/use/postman-vault/postman-vault-key` | Access Postman Vault | F-VLT-01, F-VLT-05 |
| 579 | `docs/use/postman-vault/postman-vault-secrets` | Store secrets in Postman Vault | F-VLT-01 |
| 580 | `docs/use/postman-vault/shared-vault-azure-key-vault` | Integrate Postman Shared Vault with Azure Key Vault | F-VLT-05 |
| 581 | `docs/use/postman-vault/shared-vault-hashicorp-vault` | Integrate Postman Shared Vault with HashiCorp Vault | F-VLT-05 |
| 582 | `docs/use/postman-vault/shared-vault-integrations` | Integrate Postman Shared Vault with external vaults | F-VLT-05 |
| 583 | `docs/use/postman-vault/shared-vault-manage-integrations` | Manage Shared Vault integrations | F-VLT-05 |
| 584 | `docs/use/postman-vault/troubleshoot-vault-secrets` | Troubleshoot vault secrets | F-VLT-01 |
| 585 | `docs/use/postman-vault/use-vault-secrets` | Use vault secrets in Postman | F-VLT-02 |
| 586 | `docs/use/send-requests/authorization/akamai-edgegrid` | Authenticate with Akamai EdgeGrid authentication in Postman | F-AUTH-12 |
| 587 | `docs/use/send-requests/authorization/atlassian` | Authenticate with Atlassian ASAP Service Authentication Protocol in Postman | F-AUTH-13 |
| 588 | `docs/use/send-requests/authorization/authentication-for-public-apis` | Set up authorization for public APIs using Guided Auth | F-AUTH-14 |
| 589 | `docs/use/send-requests/authorization/authorization` | API authentication and authorization in Postman | F-AUTH-01 |
| 590 | `docs/use/send-requests/authorization/authorization-types` | Authorization types supported by Postman | F-AUTH-01, F-AUTH-02, F-AUTH-03, F-AUTH-04, F-AUTH-05 |
| 591 | `docs/use/send-requests/authorization/aws-signature` | Authenticate with AWS Signature authentication workflow in Postman | F-AUTH-10 |
| 592 | `docs/use/send-requests/authorization/certificates` | Add and manage CA and client certificates in Postman | F-NET-03 |
| 593 | `docs/use/send-requests/authorization/digest-auth` | Authenticate with Digest access authentication in Postman | F-AUTH-06 |
| 594 | `docs/use/send-requests/authorization/hawk-authentication` | Authenticate with Hawk access authentication in Postman | F-AUTH-09 |
| 595 | `docs/use/send-requests/authorization/ntlm-authentication` | Authenticate with Windows NTLM authentication in Postman | F-AUTH-11 |
| 596 | `docs/use/send-requests/authorization/oauth-10` | Authenticate with OAuth 1.0 authentication in Postman | F-AUTH-07 |
| 597 | `docs/use/send-requests/authorization/oauth-20` | Authenticate with OAuth 2.0 authentication in Postman | F-AUTH-08 |
| 598 | `docs/use/send-requests/authorization/specifying-authorization-details` | Add API authorization details to requests in Postman | F-AUTH-01 |
| 599 | `docs/use/send-requests/create-requests/create-requests` | Create and send API requests in Postman | F-REQ-01 |
| 600 | `docs/use/send-requests/create-requests/generate-code-snippets` | Generate code snippets from API requests | F-REQ-10 |
| 601 | `docs/use/send-requests/create-requests/headers` | Configure headers for API requests in Postman | F-REQ-04 |
| 602 | `docs/use/send-requests/create-requests/intro-to-collections` | Group API requests with Postman Collections | F-COL-01 |
| 603 | `docs/use/send-requests/create-requests/parameters` | Send parameters and body data with API requests in Postman | F-REQ-03, F-REQ-05 |
| 604 | `docs/use/send-requests/create-requests/request-basics` | Send a request with the Postman API client | F-REQ-01, F-REQ-02, F-REQ-07, F-REQ-08 |
| 605 | `docs/use/send-requests/create-requests/request-settings` | Select custom settings for API requests in Postman | F-REQ-02, F-REQ-06 |
| 606 | `docs/use/send-requests/create-requests/test-data` | Upload files for shared requests and cloud runs | F-REQ-09 |
| 607 | `docs/use/send-requests/protocols/ai-requests/add-mcp-servers` | Add an MCP server to your AI request | F-PROT-12 |
| 608 | `docs/use/send-requests/protocols/ai-requests/create` | Create an AI request for your collection | F-PROT-12 |
| 609 | `docs/use/send-requests/protocols/ai-requests/interact` | Use your AI request to interact with an AI model | F-PROT-12 |
| 610 | `docs/use/send-requests/protocols/ai-requests/manage` | Manage how you interact with an AI model | F-PROT-12 |
| 611 | `docs/use/send-requests/protocols/ai-requests/overview` | Create AI requests and add them to your collections | F-PROT-12 |
| 612 | `docs/use/send-requests/protocols/data/create-data-request` | Create a data request in Postman | F-PROT-13 |
| 613 | `docs/use/send-requests/protocols/data/data-overview` | Data requests in Postman | F-PROT-13 |
| 614 | `docs/use/send-requests/protocols/graphql/graphql-client-first-request` | Create GraphQL requests in Postman | F-PROT-01 |
| 615 | `docs/use/send-requests/protocols/graphql/graphql-client-interface` | The GraphQL client interface | F-PROT-01 |
| 616 | `docs/use/send-requests/protocols/graphql/graphql-http` | Make a GraphQL call with an HTTP request | F-PROT-01 |
| 617 | `docs/use/send-requests/protocols/graphql/graphql-overview` | GraphQL in Postman | F-PROT-01 |
| 618 | `docs/use/send-requests/protocols/grpc/first-grpc-request` | Invoke a gRPC request in Postman | F-PROT-02 |
| 619 | `docs/use/send-requests/protocols/grpc/grpc-client-overview` | Manage gRPC APIs using Postman | F-PROT-02 |
| 620 | `docs/use/send-requests/protocols/grpc/grpc-request-interface` | The gRPC client interface | F-PROT-02 |
| 621 | `docs/use/send-requests/protocols/grpc/scripting-in-grpc-request` | Test and debug values in gRPC requests using JavaScript in Postman | F-PROT-02 |
| 622 | `docs/use/send-requests/protocols/grpc/test-examples` | Write tests for gRPC requests using JavaScript assertions in Postman | F-PROT-02 |
| 623 | `docs/use/send-requests/protocols/grpc/understanding-grpc-types` | Read and write gRPC data using the Postman JSON interface | F-PROT-02 |
| 624 | `docs/use/send-requests/protocols/grpc/using-grpc-examples` | Save, edit, and share gRPC request-response examples | F-PROT-02 |
| 625 | `docs/use/send-requests/protocols/grpc/using-grpc-mock` | Create and use gRPC mock servers | F-PROT-02, F-MOCK-06 |
| 626 | `docs/use/send-requests/protocols/grpc/using-service-definition` | Manage service definitions for gRPC requests in Postman | F-PROT-02 |
| 627 | `docs/use/send-requests/protocols/kafka/kafka-client-overview` | Manage Kafka APIs using Postman | F-PROT-06 |
| 628 | `docs/use/send-requests/protocols/kafka/kafka-request-interface` | Create and configure a Kafka request | F-PROT-06 |
| 629 | `docs/use/send-requests/protocols/kafka/kafka-schema-registry` | Validate Kafka messages against a schema in Postman | F-PROT-06 |
| 630 | `docs/use/send-requests/protocols/kafka/scripting-in-kafka-request` | Test and debug values in Kafka requests using JavaScript in Postman | F-PROT-06 |
| 631 | `docs/use/send-requests/protocols/mcp-requests/create` | Create an MCP request for your collection | F-PROT-11 |
| 632 | `docs/use/send-requests/protocols/mcp-requests/export-mcp-server-config` | Add an MCP server to your MCP host | F-PROT-11 |
| 633 | `docs/use/send-requests/protocols/mcp-requests/interact` | Use your MCP request to interact with an MCP server | F-PROT-11 |
| 634 | `docs/use/send-requests/protocols/mcp-requests/manage` | Manage how you interact with an MCP server | F-PROT-11 |
| 635 | `docs/use/send-requests/protocols/mcp-requests/oauth-debugger` | Debug OAuth 2.1 for MCP servers | F-PROT-11 |
| 636 | `docs/use/send-requests/protocols/mcp-requests/overview` | Create MCP requests and add them to your collections | F-PROT-11 |
| 637 | `docs/use/send-requests/protocols/mcp-requests/scripts-and-tests` | Write scripts and tests for MCP requests | F-PROT-11 |
| 638 | `docs/use/send-requests/protocols/mqtt-client/first-mqtt-request` | Creating your first MQTT request | F-PROT-05 |
| 639 | `docs/use/send-requests/protocols/mqtt-client/mqtt-client-overview` | MQTT overview | F-PROT-05 |
| 640 | `docs/use/send-requests/protocols/mqtt-client/mqtt-request-interface` | Using the MQTT request interface | F-PROT-05 |
| 641 | `docs/use/send-requests/protocols/protocols` | Other API protocols in Postman | F-REQ-01, Section 10 |
| 642 | `docs/use/send-requests/protocols/soap/making-soap-requests` | Make HTTP calls using the SOAP protocol | F-PROT-07 |
| 643 | `docs/use/send-requests/protocols/uds-named-pipes/send-uds-named-pipes-requests` | Send requests over Unix sockets or named pipes | F-PROT-08 |
| 644 | `docs/use/send-requests/protocols/webhooks` | Webhooks in Postman | F-PROT-10 |
| 645 | `docs/use/send-requests/protocols/websocket/add-details-websocket` | Add details to a WebSocket or Socket.IO request | F-PROT-03, F-PROT-04 |
| 646 | `docs/use/send-requests/protocols/websocket/create-a-socketio-request` | Create a Socket.IO request | F-PROT-04 |
| 647 | `docs/use/send-requests/protocols/websocket/create-a-websocket-request` | Create a WebSocket Request | F-PROT-03, F-PROT-04 |
| 648 | `docs/use/send-requests/protocols/websocket/listen-to-socketio-events` | Listen to Socket.IO events | F-PROT-04 |
| 649 | `docs/use/send-requests/protocols/websocket/save-websocket-requests` | Save WebSocket requests | F-PROT-03, F-PROT-04 |
| 650 | `docs/use/send-requests/protocols/websocket/troubleshoot-websocket-requests` | Troubleshoot WebSocket requests | F-PROT-03, F-PROT-04 |
| 651 | `docs/use/send-requests/protocols/websocket/use-variables-with-websocket` | Use variables in WebSocket requests | F-PROT-03, F-PROT-04 |
| 652 | `docs/use/send-requests/protocols/websocket/websocket-overview` | Send WebSocket requests with Postman | F-PROT-03, F-PROT-04 |
| 653 | `docs/use/send-requests/protocols/websocket/work-with-websocket-messages` | Work with WebSocket messages | F-PROT-03, F-PROT-04 |
| 654 | `docs/use/send-requests/requests` | Send API requests and get response data in Postman | F-REQ-01, F-RES-01 |
| 655 | `docs/use/send-requests/response-data/cookies` | Create and capture cookies using Postman's cookie manager | F-NET-01 |
| 656 | `docs/use/send-requests/response-data/examples` | Create examples of request responses to illustrate API use cases | F-EX-01 |
| 657 | `docs/use/send-requests/response-data/response-data` | Work with API response data and cookies in Postman | F-RES-01, F-EX-01, F-NET-01 |
| 658 | `docs/use/send-requests/response-data/responses` | API response structure in Postman | F-RES-01, F-RES-02, F-RES-03, F-RES-04, F-RES-05, F-PROT-09 |
| 659 | `docs/use/send-requests/response-data/troubleshooting-api-requests` | Debug API requests in Postman | F-RES-01, F-SCR-08, F-HIS-01 |
| 660 | `docs/use/send-requests/response-data/visualizer` | Visualize request responses using Postman Visualizer | F-RES-06 |
| 661 | `docs/use/send-requests/variables/define-variables` | Define variables in Postman | F-VAR-01, F-VAR-03, F-VAR-04, F-VAR-07 |
| 662 | `docs/use/send-requests/variables/environment-colors` | Organize your workspace environments with colors | F-VAR-02 |
| 663 | `docs/use/send-requests/variables/environment-variables` | Edit and set environment variables in Postman | F-VAR-02 |
| 664 | `docs/use/send-requests/variables/managing-environments` | Group sets of variables in Postman using environments | F-VAR-02 |
| 665 | `docs/use/send-requests/variables/pinned-environments` | Pin environments to collections | F-VAR-02 |
| 666 | `docs/use/send-requests/variables/share-variables` | Share variables in Postman | F-VAR-09 |
| 667 | `docs/use/send-requests/variables/team-environments` | Work with environments as a team in Postman | F-VAR-02 |
| 668 | `docs/use/send-requests/variables/use-variables` | Use variables | F-VAR-01, F-VAR-06, F-VAR-08 |
| 669 | `docs/use/send-requests/variables/variables` | Store and reuse values using variables | F-VAR-01 |
| 670 | `docs/use/send-requests/variables/variables-intro` | Reuse data with variables and environments in Postman | F-VAR-01 |
| 671 | `docs/use/send-requests/variables/view-variables` | View and edit variables | F-VAR-05 |
| 672 | `docs/use/use-collections/add-requests-to-collections` | Add API requests to Postman Collections | F-REQ-08, F-COL-02 |
| 673 | `docs/use/use-collections/collaborate-with-collections` | Share and collaborate on Postman Collections | F-COL-05, F-COL-07, F-COLLAB-01, F-COLLAB-03 |
| 674 | `docs/use/use-collections/collection-overview-tab` | View collection activity and elements with the Overview tab | F-COL-03 |
| 675 | `docs/use/use-collections/collections-schemas` | Postman Collections schemas | F-COL-06 |
| 676 | `docs/use/use-collections/create-collections` | Create collections of API requests in Postman | F-COL-01 |
| 677 | `docs/use/use-collections/manage-collections` | Manage and organize Postman Collections | F-COL-02, F-COL-04 |
| 678 | `docs/use/use-collections/overview` | Create and manage request collections in Postman | F-COL-01 |
| 679 | `flows/build-flows/ai/add-evals-to-a-flow` | Add evals to a flow in Postman Flows | F-FLOW-01 (AI blocks, Deferred (AI)) |
| 680 | `flows/build-flows/ai/ai-request-blocks/create` | Create an AI request block for your flow | F-FLOW-01 (AI blocks, Deferred (AI)) |
| 681 | `flows/build-flows/ai/ai-request-blocks/interact` | Use your AI request block to interact with an AI model | F-FLOW-01 (AI blocks, Deferred (AI)) |
| 682 | `flows/build-flows/ai/ai-request-blocks/overview` | Create AI request blocks and add them to your flows | F-FLOW-01 (AI blocks, Deferred (AI)) |
| 683 | `flows/build-flows/ai/evals` | Evaluate AI output with evals | F-FLOW-01 (AI blocks, Deferred (AI)) |
| 684 | `flows/build-flows/ai/mcp-server-flows/create-mcp-server-flow` | Create an MCP server with Postman Flows | F-FLOW-01 (AI blocks, Deferred (AI)) |
| 685 | `flows/build-flows/ai/mcp-server-flows/mcp-server-flows` | MCP servers in Postman Flows | F-FLOW-01 (AI blocks, Deferred (AI)) |
| 686 | `flows/build-flows/ai/mcp-server-flows/overview` | Create MCP servers with Postman Flows | F-FLOW-01 (AI blocks, Deferred (AI)) |
| 687 | `flows/build-flows/ai/overview` | Use AI in Postman Flows | F-FLOW-01 (AI blocks, Deferred (AI)) |
| 688 | `flows/build-flows/analyze/analytics` | Check flow health and run history | F-FLOW-01 |
| 689 | `flows/build-flows/analyze/credits-report` | View Flows credits reports | F-FLOW-01 |
| 690 | `flows/build-flows/analyze/slides` | Demo your flows with slides | F-FLOW-01 |
| 691 | `flows/build-flows/analyze/visualize-data` | Visualize data in Postman Flows | F-FLOW-01 |
| 692 | `flows/build-flows/configure/configure-values-actions` | Configure values for flows | F-FLOW-01 |
| 693 | `flows/build-flows/configure/requests-and-variables` | Create Postman requests and variables using Postman Flow blocks | F-FLOW-01 |
| 694 | `flows/build-flows/configure/scenarios` | Assign input values with scenarios | F-FLOW-01 |
| 695 | `flows/build-flows/configure/snapshots` | Version flows with snapshots | F-FLOW-01 |
| 696 | `flows/build-flows/create/clone-flows` | Create copies of flows with clones | F-FLOW-01 |
| 697 | `flows/build-flows/create/create-blocks` | Create blocks in Postman Flows | F-FLOW-01 |
| 698 | `flows/build-flows/create/create-connections` | Connect blocks in Postman Flows | F-FLOW-01 |
| 699 | `flows/build-flows/flows-connectors/flows-connectors` | Connect third-party services to flows | F-FLOW-01 |
| 700 | `flows/build-flows/organize/organize-flows` | Organize flows with color, annotations, and groups | F-FLOW-01 |
| 701 | `flows/build-flows/organize/share-and-embed-flows` | Share links to flows and embed flows in websites | F-FLOW-01 |
| 702 | `flows/build-flows/overview` | Build flows overview | F-FLOW-01 |
| 703 | `flows/build-flows/structure/actions` | Deploy flows to the Postman Cloud | F-FLOW-01 |
| 704 | `flows/build-flows/structure/actions-form-data` | Send URL-encoded or form data to flows | F-FLOW-01 |
| 705 | `flows/build-flows/structure/date-and-time` | Work with date and time formats in Postman Flows | F-FLOW-01 |
| 706 | `flows/build-flows/structure/find-and-filter-data` | Find and filter data in Postman Flows | F-FLOW-01 |
| 707 | `flows/build-flows/structure/loops/loops-external-data` | Loops with external data | F-FLOW-01 |
| 708 | `flows/build-flows/structure/loops/loops-pagination` | Loops for pagination | F-FLOW-01 |
| 709 | `flows/build-flows/structure/loops/loops-polling` | Loops for polling | F-FLOW-01 |
| 710 | `flows/build-flows/structure/loops/overview` | Loops overview | F-FLOW-01 |
| 711 | `flows/build-flows/troubleshoot/troubleshoot` | Troubleshoot Postman Flows | F-FLOW-01 |
| 712 | `flows/cookbook/ai-agent-as-logic` | Use the AI Agent block as logic for a flow | F-FLOW-01 |
| 713 | `flows/cookbook/iterate-list-for-block` | Iterate through a list using a For loop | F-FLOW-01 |
| 714 | `flows/cookbook/overview` | Postman Flows Cookbook overview | F-FLOW-01 |
| 715 | `flows/cookbook/persist-data-outside-flow` | Persist data outside a flow | F-FLOW-01 |
| 716 | `flows/cookbook/select-data-from-complex-json` | Select data from a complex JSON response | F-FLOW-01 |
| 717 | `flows/cookbook/use-typescript-in-evaluate` | Use TypeScript in an Evaluate block | F-FLOW-01 |
| 718 | `flows/get-started/build-your-first-flow` | Build and deploy your first flow | F-FLOW-01 |
| 719 | `flows/get-started/flows-native-git` | Manage flows with Native Git | F-FLOW-01 |
| 720 | `flows/get-started/overview` | Get started with your Postman Flows API journey | F-FLOW-01 |
| 721 | `flows/overview` | Build API-first apps with Postman Flows—a visual, low-code editor | F-FLOW-01 |
| 722 | `flows/reference/blocks/ai-agent` | The AI Agent block | F-FLOW-01 |
| 723 | `flows/reference/blocks/ai-media` | The AI Media block | F-FLOW-01 |
| 724 | `flows/reference/blocks/ai-request` | The AI Request block | F-FLOW-01 |
| 725 | `flows/reference/blocks/api-request` | The API Request block | F-FLOW-01 |
| 726 | `flows/reference/blocks/bool` | The Bool block | F-FLOW-01 |
| 727 | `flows/reference/blocks/collect` | The Collect block | F-FLOW-01 |
| 728 | `flows/reference/blocks/condition` | The Condition block | F-FLOW-01 |
| 729 | `flows/reference/blocks/connector` | Connector blocks | F-FLOW-01 |
| 730 | `flows/reference/blocks/create-variable` | The Create Variable block | F-FLOW-01 |
| 731 | `flows/reference/blocks/create-with-ai` | The Create with AI block | F-FLOW-01 |
| 732 | `flows/reference/blocks/date` | The Date block | F-FLOW-01 |
| 733 | `flows/reference/blocks/date-and-time` | The Date & Time block | F-FLOW-01 |
| 734 | `flows/reference/blocks/delay` | The Delay block | F-FLOW-01 |
| 735 | `flows/reference/blocks/evaluate` | The Evaluate block | F-FLOW-01 |
| 736 | `flows/reference/blocks/flow-module` | The Flow block | F-FLOW-01 |
| 737 | `flows/reference/blocks/for` | The For block | F-FLOW-01 |
| 738 | `flows/reference/blocks/get-configuration` | The Get Configuration block | F-FLOW-01 |
| 739 | `flows/reference/blocks/get-variable` | The Get Variable block | F-FLOW-01 |
| 740 | `flows/reference/blocks/graphql-request` | The GraphQL Request block | F-FLOW-01 |
| 741 | `flows/reference/blocks/grpc-request` | The gRPC Request block | F-FLOW-01 |
| 742 | `flows/reference/blocks/http-request` | The HTTP Request block | F-FLOW-01 |
| 743 | `flows/reference/blocks/if` | The If block | F-FLOW-01 |
| 744 | `flows/reference/blocks/list` | The List block | F-FLOW-01 |
| 745 | `flows/reference/blocks/log` | The Log block | F-FLOW-01 |
| 746 | `flows/reference/blocks/mcp` | The MCP block | F-FLOW-01 |
| 747 | `flows/reference/blocks/now` | The Now block | F-FLOW-01 |
| 748 | `flows/reference/blocks/null` | The Null block | F-FLOW-01 |
| 749 | `flows/reference/blocks/number` | The Number block | F-FLOW-01 |
| 750 | `flows/reference/blocks/or` | The OR block | F-FLOW-01 |
| 751 | `flows/reference/blocks/output-display` | The Display block | F-FLOW-01 |
| 752 | `flows/reference/blocks/output-module` | The Output block | F-FLOW-01 |
| 753 | `flows/reference/blocks/overview` | Blocks reference | F-FLOW-01 |
| 754 | `flows/reference/blocks/overview-action-blocks` | Action blocks overview | F-FLOW-01 |
| 755 | `flows/reference/blocks/overview-ai-blocks` | AI blocks overview | F-FLOW-01 |
| 756 | `flows/reference/blocks/overview-data-blocks` | Data blocks overview | F-FLOW-01 |
| 757 | `flows/reference/blocks/overview-logic-blocks` | Logic blocks overview | F-FLOW-01 |
| 758 | `flows/reference/blocks/overview-looping-blocks` | Looping blocks overview | F-FLOW-01 |
| 759 | `flows/reference/blocks/overview-trigger-blocks` | Trigger blocks overview | F-FLOW-01 |
| 760 | `flows/reference/blocks/overview-visualize-blocks` | Visualize blocks overview | F-FLOW-01 |
| 761 | `flows/reference/blocks/record` | The Record block | F-FLOW-01 |
| 762 | `flows/reference/blocks/repeat` | The Repeat block | F-FLOW-01 |
| 763 | `flows/reference/blocks/request` | The Request block | F-FLOW-01 |
| 764 | `flows/reference/blocks/response` | The Response block | F-FLOW-01 |
| 765 | `flows/reference/blocks/schedule` | The Schedule block | F-FLOW-01 |
| 766 | `flows/reference/blocks/select` | The Select block | F-FLOW-01 |
| 767 | `flows/reference/blocks/start` | The Start block | F-FLOW-01 |
| 768 | `flows/reference/blocks/string` | The String block | F-FLOW-01 |
| 769 | `flows/reference/blocks/template` | The Template block | F-FLOW-01 |
| 770 | `flows/reference/blocks/validate` | The Validate block | F-FLOW-01 |
| 771 | `flows/reference/flows-actions-overview` | Deployed flows overview | F-FLOW-01 |
| 772 | `flows/reference/flows-query-language/conditional-data-selection` | Use FQL conditional logic to select data | F-FLOW-01 |
| 773 | `flows/reference/flows-query-language/data-manipulation` | Manipulate data in FQL | F-FLOW-01 |
| 774 | `flows/reference/flows-query-language/function-reference` | FQL function reference | F-FLOW-01 |
| 775 | `flows/reference/flows-query-language/get-basic-values` | Get basic values in FQL | F-FLOW-01 |
| 776 | `flows/reference/flows-query-language/introduction-to-fql` | Introduction to Flows Query Language | F-FLOW-01 |
| 777 | `flows/reference/flows-query-language/return-structured-results` | Return structured data in FQL | F-FLOW-01 |
| 778 | `flows/reference/overview` | Flows reference | F-FLOW-01 |
| 779 | `flows/reference/overview-connector-blocks` | Connector blocks overview | F-FLOW-01 |
| 780 | `flows/reference/typescript/typescript-check-for-session-cookie` | Detect a session ID cookie with TypeScript in Flows | F-FLOW-01 |
| 781 | `flows/reference/typescript/typescript-health-performance-routing` | Route response data with TypeScript in Flows | F-FLOW-01 |
| 782 | `flows/reference/typescript/typescript-overview` | Use TypeScript in Postman Flows | F-FLOW-01 |
| 783 | `flows/reference/typescript/typescript-rename-headers` | Rename headers with TypeScript in Flows | F-FLOW-01 |
| 784 | `flows/tutorials/advanced/automate-repetitive-tasks` | Automate repetitive tasks using Postman Flows | F-FLOW-01 |
| 785 | `flows/tutorials/advanced/create-a-dashboard-in-flows` | Create a dashboard using Postman Flows | F-FLOW-01 |
| 786 | `flows/tutorials/advanced/overview` | Go further with advanced Flows tutorials | F-FLOW-01 |
| 787 | `flows/tutorials/advanced/run-requests-in-sequence` | Run requests in sequence using Postman Flows | F-FLOW-01 |
| 788 | `flows/tutorials/advanced/send-information-from-one-system-to-another` | Send information from one system to another using Postman Flows | F-FLOW-01 |
| 789 | `flows/tutorials/beginner/calculate-years-since-milestone` | Calculate the years since a milestone | F-FLOW-01 |
| 790 | `flows/tutorials/beginner/create-count-based-loop` | Create a count-based loop with the Repeat block | F-FLOW-01 |
| 791 | `flows/tutorials/beginner/create-list-based-loop` | Create a list-based loop with the For block | F-FLOW-01 |
| 792 | `flows/tutorials/beginner/overview` | Get started with beginner Flows tutorials | F-FLOW-01 |
| 793 | `flows/tutorials/beginner/send-request` | Send a request with the HTTP Request block | F-FLOW-01 |
| 794 | `flows/tutorials/overview` | Learn how to use Postman Flows with tutorials | F-FLOW-01 |
| 795 | `flows/v11/get-started/flows-catalog` | Explore ready-to-use Flows in the Postman Flows Catalog | F-FLOW-01 |

---

## Appendix B. Feature index


Totals by primary status: Deferred (AI): 9, Deferred (cloud): 28, In scope: 144, Not applicable: 1. A status that names both an in-scope part and a deferred part counts under its first part.

| ID | Feature | Status |
|---|---|---|
| F-APP-01 | Start screen and entry modes | In scope |
| F-APP-02 | Main window layout | In scope |
| F-APP-03 | Tabs | In scope |
| F-APP-04 | Search, command palette, find and replace | In scope (search of public API Network: Deferred (cloud), F-COLLAB-10) |
| F-APP-05 | Keyboard shortcuts | In scope |
| F-APP-06 | Themes and appearance | In scope |
| F-APP-07 | Application settings | In scope (Connected accounts, AI settings: Deferred) |
| F-APP-08 | Installation, update and system requirements | In scope |
| F-APP-09 | Troubleshooting and diagnostics | In scope |
| F-APP-10 | Home and recent work | In scope (team widgets: Deferred (cloud)) |
| F-APP-11 | Multiple windows | In scope |
| F-ACC-01 | Guest session | In scope |
| F-ACC-02 | Create a profile | In scope |
| F-ACC-03 | Sign in, sign out, switch profile | In scope |
| F-ACC-04 | Save the guest session into a profile | In scope |
| F-ACC-05 | Manage a profile | In scope |
| F-ACC-06 | Cloud accounts, sync across devices, two-factor authentication | Deferred (cloud) |
| F-WS-01 | Local workspaces | In scope |
| F-WS-02 | Team, partner and public workspaces | Deferred (cloud) |
| F-REQ-01 | Create a request and choose its protocol | In scope (AI request: Deferred (AI), F-PROT-12) |
| F-REQ-02 | URL and method | In scope |
| F-REQ-03 | Query and path parameters | In scope |
| F-REQ-04 | Headers | In scope |
| F-REQ-05 | Request body | In scope |
| F-REQ-06 | Request settings | In scope |
| F-REQ-07 | Send, cancel and download | In scope |
| F-REQ-08 | Save, organise and reuse requests | In scope |
| F-REQ-09 | Working directory and file references | In scope |
| F-REQ-10 | Code snippets | In scope |
| F-REQ-11 | cURL import and export | In scope |
| F-AUTH-01 | Authorization framework | In scope |
| F-AUTH-02 | API Key | In scope |
| F-AUTH-03 | Basic Auth | In scope |
| F-AUTH-04 | Bearer Token | In scope |
| F-AUTH-05 | JWT Bearer | In scope |
| F-AUTH-06 | Digest Auth | In scope |
| F-AUTH-07 | OAuth 1.0 | In scope |
| F-AUTH-08 | OAuth 2.0 | In scope (sharing tokens with a team: Deferred (cloud)) |
| F-AUTH-09 | Hawk Authentication | In scope |
| F-AUTH-10 | AWS Signature | In scope |
| F-AUTH-11 | NTLM Authentication | In scope |
| F-AUTH-12 | Akamai EdgeGrid | In scope |
| F-AUTH-13 | ASAP (Atlassian) | In scope |
| F-AUTH-14 | Guided Auth for public APIs | Deferred (cloud) |
| F-NET-03 | Certificates (CA and client) | In scope |
| F-PROT-01 | GraphQL client | In scope |
| F-PROT-02 | gRPC client | In scope |
| F-PROT-03 | WebSocket client | In scope |
| F-PROT-04 | Socket.IO client | In scope |
| F-PROT-05 | MQTT client | In scope |
| F-PROT-06 | Kafka client | In scope |
| F-PROT-07 | SOAP requests | In scope |
| F-PROT-08 | Unix domain sockets and Windows named pipes | In scope |
| F-PROT-09 | Server-sent events | In scope |
| F-PROT-10 | Webhook listener | In scope for a local listener; Deferred (cloud) for a public internet endpoint |
| F-PROT-11 | MCP requests | In scope (sending MCP results to an AI model and Agent Mode integration: Deferred (AI)) |
| F-PROT-12 | AI requests | Deferred (AI) |
| F-PROT-13 | Data requests | In scope (Postman Cloud Store source: Deferred (cloud); "Add with AI": Deferred (AI)) |
| F-RES-01 | Response pane and status | In scope (debugging with Agent Mode: Deferred (AI)) |
| F-RES-02 | Response body viewer | In scope (AI-powered visualization: Deferred (AI)) |
| F-RES-03 | Response headers and cookies | In scope |
| F-RES-04 | Test results tab | In scope |
| F-RES-05 | Save and clear responses | In scope |
| F-RES-06 | Visualizer | In scope (generate visualization with AI: Deferred (AI)) |
| F-EX-01 | Examples | In scope (share and comment: Deferred (cloud)) |
| F-NET-01 | Cookie manager | In scope |
| F-NET-02 | Proxy for outgoing requests | In scope |
| F-VAR-01 | Variable scopes and resolution | In scope |
| F-VAR-02 | Environments | In scope (team sharing, fork, pull request of environments: Deferred (cloud)) |
| F-VAR-03 | Globals | In scope |
| F-VAR-04 | Collection variables | In scope |
| F-VAR-05 | Variable editing experience | In scope |
| F-VAR-06 | Dynamic variables | In scope |
| F-VAR-07 | Secure variables | In scope (move to Shared Vault and team policies: Deferred (cloud)) |
| F-VAR-08 | Data variables | In scope |
| F-VAR-09 | Shared values | Deferred (cloud) |
| F-VLT-01 | Local vault | In scope |
| F-VLT-02 | Use vault secrets | In scope |
| F-VLT-03 | Import and export vault secrets | In scope |
| F-VLT-04 | External vault integrations (local vault) | In scope |
| F-VLT-05 | Shared vault | Deferred (cloud) |
| F-COL-01 | Create and configure a collection | In scope |
| F-COL-02 | Folders and organisation | In scope |
| F-COL-03 | Collection overview | In scope (activity of teammates and forks: Deferred (cloud)) |
| F-COL-04 | Changelog, revert, trash and recovery | In scope |
| F-COL-05 | Tags and status | In scope (watch notifications: Deferred (cloud)) |
| F-COL-06 | Collection format on disk | In scope |
| F-COL-07 | Fork, pull request, merge, dependencies | Deferred (cloud) |
| F-HIS-01 | Request history | In scope |
| F-SCR-01 | Script editor | In scope (AI code autocomplete and "write tests with Agent Mode": Deferred (AI)) |
| F-SCR-02 | Script execution model | In scope |
| F-SCR-03 | The `pm` scripting API | In scope |
| F-SCR-04 | Test assertions | In scope |
| F-SCR-05 | Requests from scripts | In scope |
| F-SCR-06 | Execution control | In scope |
| F-SCR-07 | Packages | In scope |
| F-SCR-08 | Console | In scope |
| F-RUN-01 | Collection Runner | In scope |
| F-RUN-02 | Run results and history | In scope (share run and comment: Deferred (cloud)) |
| F-RUN-03 | Data files | In scope (uploaded team data files: replaced by embedded files, FR-REQ-09-4) |
| F-RUN-04 | Request workflows | In scope |
| F-RUN-05 | Scheduled runs | In scope as local schedules; Deferred (cloud) for schedules executed on servers while the user's computer is off |
| F-RUN-06 | Run with a mock | In scope |
| F-RUN-07 | Mixed-protocol runs | In scope |
| F-RUN-08 | Webhook-triggered runs | In scope via the local webhook listener (F-PROT-10); Deferred (cloud) for hosted webhook URLs |
| F-PERF-01 | Performance tests | In scope for local runs (app and CLI); Deferred (cloud) for cloud runs and static IPs |
| F-DATA-01 | Datasets | In scope (Postman Cloud Store source, sharing: Deferred (cloud); Add with AI, Ask AI: Deferred (AI)) |
| F-DATA-02 | Iteration strategies | In scope |
| F-MOCK-01 | Collection-based mock server | In scope as a local mock server; Deferred (cloud) for hosted public or private mock URLs |
| F-MOCK-02 | Example matching | In scope |
| F-MOCK-03 | Code-based mocks | In scope (create a mock with Agent Mode: Deferred (AI); deploy to cloud: Deferred (cloud)) |
| F-MOCK-04 | Scenarios and behaviors | In scope |
| F-MOCK-05 | Simulator | In scope (deploying a simulation to the cloud: Deferred (cloud)) |
| F-MOCK-06 | gRPC mock server | In scope |
| F-MOCK-07 | Hosted mock servers | Deferred (cloud) |
| F-DES-01 | Specification editor | In scope (generate with AI: Deferred (AI); collaboration features: Deferred (cloud)) |
| F-DES-02 | Visual editor for OpenAPI | In scope |
| F-DES-03 | Validation and governance rules | In scope (team-wide governance groups, reports and scorecards: Deferred (cloud), F-GOV-01) |
| F-DES-04 | Generate collections from a specification and keep them in sync | In scope |
| F-DES-05 | Generate a specification from a collection | In scope |
| F-DES-06 | Typed collections | In scope |
| F-DES-07 | Component library | In scope (team sharing: Deferred (cloud)) |
| F-DES-08 | Live documentation of a specification | In scope |
| F-DES-09 | MCP toolsets | Deferred (AI) |
| F-DOC-01 | Author documentation | In scope |
| F-DOC-02 | View documentation | In scope |
| F-DOC-03 | Export documentation as a static site | In scope (local equivalent of publishing) |
| F-DOC-04 | Published documentation, custom domains, Run button, Fern | Deferred (cloud) |
| F-IO-01 | Import | In scope (import into a cloud workspace by ID: Deferred (cloud); import with a coding agent: Deferred (AI)) |
| F-IO-02 | Export | In scope |
| F-IO-03 | Share by file | In scope |
| F-IO-04 | Folder sync and Git | In scope (push/pull to a Postman-like cloud: Deferred (cloud); generate artifacts with AI: Deferred (AI)) |
| F-CAP-01 | Built-in capture proxy | In scope |
| F-CAP-02 | Browser capture extension (Interceptor) | In scope |
| F-CAP-03 | Embedded browser tool | In scope (Agent Mode driving the browser and generating tests: Deferred (AI)) |
| F-CAP-04 | Request agents (where requests are sent from) | In scope for the desktop agent; Deferred (cloud) for a cloud agent |
| F-FLOW-01 | Flow editor and local execution | In scope (deploy, share and embed, credits: Deferred (cloud); AI blocks and evals: Deferred (AI)) |
| F-CLI-01 | CLI basics | In scope |
| F-CLI-02 | Profiles and sessions in the CLI | In scope |
| F-CLI-03 | Run collections | In scope (uploading run results to a cloud: Deferred (cloud)) |
| F-CLI-04 | Manage elements from the CLI | In scope |
| F-CLI-05 | Lint, migrate, convert | In scope |
| F-CLI-06 | Import, export, documentation, backup | In scope |
| F-CLI-07 | Specifications in the CLI | In scope (publishing to a cloud catalog: Deferred (cloud)) |
| F-CLI-08 | Mocks and simulations in the CLI | In scope (deploy and push to cloud: Deferred (cloud)) |
| F-CLI-09 | Datasets in the CLI | In scope |
| F-CLI-10 | MCP in the CLI | In scope |
| F-CLI-11 | Performance tests in the CLI | In scope |
| F-CLI-12 | Secrets in the CLI | In scope (shared vault commands: Deferred (cloud)) |
| F-CLI-13 | CI/CD integration | In scope |
| F-CLI-14 | Flows, flows runs and application tests in the CLI | In scope for local flow runs; Deferred (cloud) for create/deploy/trigger on a cloud; application capture: Deferred (cloud) |
| F-CLI-15 | Cloud-only CLI commands | Deferred (cloud) / Deferred (AI) |
| F-PAPI-01 | Programmatic API to the API Client data | Deferred (cloud) |
| F-COLLAB-01 | Share elements with people | Deferred (cloud) |
| F-COLLAB-02 | Share a request with its response | Deferred (cloud) |
| F-COLLAB-03 | Comments | Deferred (cloud) |
| F-COLLAB-04 | Live sessions | Deferred (cloud) |
| F-COLLAB-05 | Version control between users (fork, pull request, watch) | Deferred (cloud) |
| F-COLLAB-06 | Workspace updates and notifications | Deferred (cloud) |
| F-COLLAB-07 | Teams and organisations | Deferred (cloud) |
| F-COLLAB-08 | Private API Network | Deferred (cloud) |
| F-COLLAB-09 | Public elements management | Deferred (cloud) |
| F-COLLAB-10 | Public API Network | Deferred (cloud) |
| F-AI-01 | Agent Mode | Deferred (AI) |
| F-AI-02 | Agent Mode on cloud and automations | Deferred (AI) and Deferred (cloud) |
| F-AI-03 | Context Graph | Deferred (AI) |
| F-AI-04 | Plugin for coding agents | Deferred (AI) |
| F-AI-05 | Postman MCP server equivalent | Deferred (AI) |
| F-AI-06 | AI gateway and identity for agents | Deferred (AI) and Deferred (cloud) |
| F-AI-07 | Other AI-assisted features | Deferred (AI) |
| F-MON-01 | Monitors | Deferred (cloud) — the local equivalent is scheduled runs (F-RUN-05) |
| F-GOV-01 | API Catalog, governance groups and scorecards | Deferred (cloud) |
| F-INS-01 | Insights (traffic observability) | Deferred (cloud) |
| F-REP-01 | Reports | Deferred (cloud) |
| F-SEC-01 | Secret scanning | In scope for local detection; Deferred (cloud) for team-wide cloud detection and reports |
| F-PUB-01 | SDK generator | Deferred (cloud) |
| F-PUB-02 | CLI generator | Deferred (cloud) |
| F-ADM-01 | Administration, security and enterprise | Deferred (cloud) |
| F-BILL-01 | Billing and plans | Not applicable (PR-02: API Client is free) |
| F-INT-01 | Third-party integrations | Deferred (cloud), except the generic outgoing webhook notification of scheduled runs (FR-RUN-05-4) which is in scope |
| F-INT-02 | Code editor extension | In scope |
| F-REF-01 | Developer resources | In scope (help content) |
| F-DEMO-01 | Library of ready-made collections | In scope |
| F-UX-01 | End-user refinements | In scope |
| F-SAFE-01 | Production protection | In scope |
| F-RES-07 | Compare with previous response | In scope |
