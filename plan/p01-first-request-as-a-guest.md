# P01 — First request as a guest

| Item | Value |
|---|---|
| Jira type | Epic |
| Goal | A person opens API Client without an account and sends real HTTP requests with every body type, reads the response, and finds earlier requests in history. |
| Visible and usable at the end | Start screen with "Continue as guest"; guest banner; request builder (method, URL, params, headers, body); Send/Cancel/Send and Download; response viewer (status, time, size, pretty/raw/preview, search, filter, headers, cookies); tabs; history; Console. |
| Real test that closes the phase | As a guest the owner sends GET https://postman-echo.com/get?foo=bar, a POST with JSON, a multipart upload and a binary upload; filters the JSON with JSONPath; cancels a slow request; reopens a request from History; closes the app and is warned that the session will be deleted. |
| Depends on | P00 |
| Stories and tasks | 14 |

Read the plan rules in `README.md` first. The Definition of Done of `README.md` Section 4 applies to every item below in addition to its own criteria.

## Contents

- Story P01-S01 — Start screen and guest session
- Story P01-S02 — Main window layout and tabs
- Story P01-S03 — HTTP request: create, method, URL and parameters
- Story P01-S04 — Request headers
- Story P01-S05 — Request body
- Story P01-S06 — Execution core: HTTP pipeline, send, cancel, download
- Story P01-S07 — Response pane and body viewer
- Story P01-S08 — Response headers, cookies, save and clear
- Story P01-S09 — Request history
- Story P01-S10 — Console (network level)
- Task P01-S11 — Accessibility and localisation baseline
- Story P01-S12 — Guest chip and footer Tools menu
- Story P01-S13 — Response tree view
- Story P01-S14 — Compare with previous response

---

## Story P01-S01 — Start screen and guest session

**Jira type:** Story (parent: Epic P01)

**BR features:** F-ACC-01 Guest session, F-APP-01 Start screen and entry modes

**Functional requirements covered:**

- FR-APP-01-2: "Continue as guest" must be available on the start screen and after signing out.
- FR-APP-01-3: The start screen must state in one sentence what a guest session keeps and loses.
- FR-ACC-01-1: A guest session is a temporary profile stored in the same SQLite database file as the real profiles (owner decision 2026-11-28). Its data is deleted when the session ends (GR-04); deleted content is overwritten on disk (
- FR-ACC-01-2: The guest banner (GR-06) is shown at all times.
- FR-ACC-01-3: Crash recovery as described in the alternative flow.

**Global rules applied:** GR-01 When API Client starts and no profile is signed in, it opens a guest session. The start screen offers: continue as guest, sign in to a profi; GR-03 Everything created in a guest session belongs to that session only. It is kept while the session exists.; GR-04 The guest session ends when the user closes the application, explicitly discards the session, or quits the CLI command that created it. When; GR-05 Before a guest session that contains unsaved work ends by user action (closing the app, discarding the session), API Client must warn the us; GR-06 A persistent banner tells a guest that their work is temporary, with actions to sign in or create a profile. The banner can be collapsed but; GR-26 API Client sends no data anywhere except where the user's action requires it (sending a request, importing from a URL, checking for updates 

**User stories (from the BR):**

- US-ACC-01-1: As a guest, I want to use every feature, so that I can evaluate the product completely.
- US-ACC-01-2: As a guest, I want to be warned before my work disappears, so that I can keep it.
- US-ACC-01-3: As a guest, I want to export my collections to files, so that I can keep them without a profile.
- US-APP-01-1: As a first-time user, I want to start sending requests without creating anything, so that I can evaluate the tool immediately.
- US-APP-01-2: As a returning user, I want to sign in to my profile, so that my saved work is available.
- US-APP-01-3: As a new user who wants to keep my work, I want to create a profile from the start screen.

**Use cases (from the BR):** UC-ACC-01, UC-APP-01

**Acceptance criteria:**

1. AC-P01-S01-01: [e2e] Given no profile is signed in, when the app starts, then the start screen shows Continue as guest, Sign in, Create profile, and one sentence explaining that guest work is deleted when the session ends.
2. AC-P01-S01-02: [e2e] Given the user clicks Continue as guest, then the main window opens with one new HTTP request tab and a guest banner with Sign in and Create profile actions; collapsing the banner hides it until the next start.
3. AC-P01-S01-03: Given a guest session, when its storage is inspected, then it is a profile row with `is_temporary = 1` and an in-memory data key that is never written to disk.
4. AC-P01-S01-04: [e2e] Given a guest session with unsaved or saved work, when the user closes the window, then a dialog offers Sign in, Create profile, Export, Discard and Cancel; Discard deletes the session and closes the app; Cancel keeps it open.
5. AC-P01-S01-05: Given a guest session was discarded, when the database file is scanned, then no plaintext of the session content remains (secure_delete) and the temporary profile rows are gone.
6. AC-P01-S01-06: Given the app crashed with a guest session, when it starts again, then it offers once to recover the last guest session; declining deletes it.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P01-S01-01 | e2e | Verifies AC-P01-S01-01. [e2e] Given no profile is signed in, when the app starts, then the start screen shows Continue as guest, Sign in, Create profile, and one sentence explaining that guest work is deleted when the session ends. |
| TC-P01-S01-02 | e2e | Verifies AC-P01-S01-02. [e2e] Given the user clicks Continue as guest, then the main window opens with one new HTTP request tab and a guest banner with Sign in and Create profile actions; collapsing the banner hides it until the next start. |
| TC-P01-S01-03 | integration | Verifies AC-P01-S01-03. Given a guest session, when its storage is inspected, then it is a profile row with `is_temporary = 1` and an in-memory data key that is never written to disk. |
| TC-P01-S01-04 | e2e | Verifies AC-P01-S01-04. [e2e] Given a guest session with unsaved or saved work, when the user closes the window, then a dialog offers Sign in, Create profile, Export, Discard and Cancel; Discard deletes the session and closes the app; Cancel keeps it open. |
| TC-P01-S01-05 | integration | Verifies AC-P01-S01-05. Given a guest session was discarded, when the database file is scanned, then no plaintext of the session content remains (secure_delete) and the temporary profile rows are gone. |
| TC-P01-S01-06 | integration | Verifies AC-P01-S01-06. Given the app crashed with a guest session, when it starts again, then it offers once to recover the last guest session; declining deletes it. |
| TC-P01-S01-07 | unit | Session state machine: start -> guest -> (sign-in \| discard \| crash-recovered) transitions, invalid transitions rejected. |
| TC-P01-S01-08 | unit | Startup cleanup lists temporary profiles older than the current process. |
| TC-P01-S01-09 | unit | [a11y] Start screen and dialog are keyboard navigable with accessible names. |

**Code structure:**

- `modules/profiles/domain`: Profile aggregate with temporary flag; SessionLifecycle state machine (guest, signed-in, locked, ending).
- `modules/profiles/application`: StartGuestSession, EndGuestSession, RecoverGuestSession use cases; ports ProfileRepository, KeyStore.
- `modules/profiles/adapters`: SQLite ProfileRepository (temporary profiles, cascade delete), in-memory key store for guests.
- `apps/desktop/renderer/features/start`: start screen and close dialog driven by an XState machine; guest banner component in `ui/`.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P01-S01-T01 | Domain | Profile with temporary flag and SessionLifecycle state machine. |
| P01-S01-T02 | Migration | profile and profile_key tables; repository with cascade delete. |
| P01-S01-T03 | Use cases | start, end, recover guest session; startup cleanup. |
| P01-S01-T04 | UI | start screen, guest banner, close-with-guest-work dialog (Export opens the export dialog stub that P07 completes). |
| P01-S01-T05 | Tests | unit, integration (secure delete check), e2e, accessibility. |

**Dependencies:** P00-S05

**Out of scope:** Sign in and Create profile (P02-S01, P02-S02); saving the session into a profile (P02-S03); export (P07).

**Demo (what the owner does to see it):** Start the app, continue as guest, close the window, choose Discard.

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P01-S02 — Main window layout and tabs

**Jira type:** Story (parent: Epic P01)

**BR features:** F-APP-02 Main window layout, F-APP-03 Tabs

**Functional requirements covered:**

- FR-APP-02-1: Header: navigation back and forward; Home; workspace switcher; global search box (F-APP-04); profile menu (avatar, profile settings, sign out, switch profile); settings menu (Settings, release notes, help, about).
- FR-APP-02-2: Left sidebar with element-type tabs: Collections, Environments, Specifications, Mocks, Flows, Datasets, History, Local Files (folder sync, F-IO-04). The list of shown tabs is configurable; hidden types are reachable from
- FR-APP-02-3: Each sidebar list has: New (+) button, filter box, sort and view options ("..." menu), and per-element context menu.
- FR-APP-02-4: Workbench with tabs (F-APP-03); an empty workbench shows quick actions: new request, import, recent elements.
- FR-APP-02-6: Right sidebar tools for the active element: Variables in request, Code snippet, Info (ID, created, modified), Documentation, Changelog, and, for deferred features, AI and Comments.
- FR-APP-02-7: Footer: toggle left sidebar, Console (F-SCR-09), Terminal for folder sync (F-IO-04), current folder branch indicator when synced to Git, Globals, Vault, Runner, Proxy/Capture, Cookies, Find and replace (F-APP-04), Trash 
- FR-APP-02-8: Sidebar widths and the request/response split are resizable by dragging and are remembered per profile.
- FR-APP-02-9: When a panel is too narrow, request tabs and response tabs collapse into a dropdown instead of wrapping (observed behaviour in Postman 12.37.3).
- FR-APP-02-10: A guest session shows the guest banner (GR-06) under the header.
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

**Global rules applied:** GR-25 Unsaved changes in an open tab are shown with a marker; autosave (Settings) saves them automatically.

**Non-functional requirements:** NFR-UX-06 Layout adapts to small windows (collapsing tabs into dropdowns, FR-APP-02-9).; NFR-PERF-02 Opening a request tab, switching tabs and switching environments respond in under 100 ms.; NFR-UX-04 Interface zoom from 50 to 200 percent without loss of function.

**User stories (from the BR):**

- US-APP-02-1: As a developer, I want my collections, environments and history in a sidebar, so that I can open any element in one click.
- US-APP-02-2: As a user on a small screen, I want to hide the sidebars, so that the request and response get the space.
- US-APP-02-3: As a user, I want context tools (code snippet, variables, info) next to the request, so that I do not leave the request to use them.
- US-APP-03-1: As a developer, I want to keep many requests open in tabs, so that I can switch between them.
- US-APP-03-2: As a user browsing elements, I want a preview tab that is replaced when I open the next element, so that I do not accumulate tabs I never edited.
- US-APP-03-3: As a user, I want to see which tabs have unsaved changes, so that I do not lose work.
- US-APP-03-4: As a user, I want to reopen a tab I closed by mistake.

**Use cases (from the BR):** UC-APP-02, UC-APP-03

**Acceptance criteria:**

1. AC-P01-S02-01: [e2e] Given the main window, then it shows the header (back/forward, Home, workspace switcher, search box, profile menu, settings menu), the left sidebar with element-type tabs and a "more" control, the workbench, the right sidebar rail and the footer (sidebar toggle, Console, and slots for later tools).
2. AC-P01-S02-02: [e2e] Given the user clicks + in the tab bar or presses Ctrl/Cmd+T, then a new HTTP request tab opens; clicking a sidebar item opens it in the italic preview tab, which becomes permanent on edit.
3. AC-P01-S02-03: [e2e] Given a tab with unsaved edits, then it shows the unsaved marker; closing it asks Save / Don't save / Cancel unless the setting says otherwise; Force Close closes without asking.
4. AC-P01-S02-04: [e2e] Given the tab overflow menu, then it offers Recently Closed Tabs, Duplicate, Close (Ctrl/Cmd+W), Force Close (Ctrl/Cmd+Alt+W), Close All but Selected, Close All, Force Close All; the tab context menu offers Duplicate, Close, Close others, Close to the right, Close all, Copy link, Reveal in sidebar.
5. AC-P01-S02-05: [e2e] Given tabs, when the user drags one, then the order changes; the tab search shortcut lists open tabs; tab method badges are colour-coded with text.
6. AC-P01-S02-06: [e2e] Given the window is narrowed, then request and response tab rows collapse into dropdowns instead of wrapping.
7. AC-P01-S02-07: [e2e] Given sidebars and split, when resized by dragging, then sizes persist for the profile (for a guest, within the session).
8. AC-P01-S02-08: Given an element open in a tab is changed elsewhere while the tab has unsaved edits, then the conflict marker offers keep mine, take theirs, compare.
9. AC-P01-S02-09: Given 50 open tabs, when switching tabs, then the switch renders in under 100 ms.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P01-S02-01 | e2e | Verifies AC-P01-S02-01. [e2e] Given the main window, then it shows the header (back/forward, Home, workspace switcher, search box, profile menu, settings menu), the left sidebar with element-type tabs and a "more" control, the workbench, the right sidebar rail and the footer (sidebar toggle, Console, and slots for later tools). |
| TC-P01-S02-02 | e2e | Verifies AC-P01-S02-02. [e2e] Given the user clicks + in the tab bar or presses Ctrl/Cmd+T, then a new HTTP request tab opens; clicking a sidebar item opens it in the italic preview tab, which becomes permanent on edit. |
| TC-P01-S02-03 | e2e | Verifies AC-P01-S02-03. [e2e] Given a tab with unsaved edits, then it shows the unsaved marker; closing it asks Save / Don't save / Cancel unless the setting says otherwise; Force Close closes without asking. |
| TC-P01-S02-04 | e2e | Verifies AC-P01-S02-04. [e2e] Given the tab overflow menu, then it offers Recently Closed Tabs, Duplicate, Close (Ctrl/Cmd+W), Force Close (Ctrl/Cmd+Alt+W), Close All but Selected, Close All, Force Close All; the tab context menu offers Duplicate, Close, Close others, Close to the right, Close all, Copy link, Reveal in sidebar. |
| TC-P01-S02-05 | e2e | Verifies AC-P01-S02-05. [e2e] Given tabs, when the user drags one, then the order changes; the tab search shortcut lists open tabs; tab method badges are colour-coded with text. |
| TC-P01-S02-06 | e2e | Verifies AC-P01-S02-06. [e2e] Given the window is narrowed, then request and response tab rows collapse into dropdowns instead of wrapping. |
| TC-P01-S02-07 | e2e | Verifies AC-P01-S02-07. [e2e] Given sidebars and split, when resized by dragging, then sizes persist for the profile (for a guest, within the session). |
| TC-P01-S02-08 | integration | Verifies AC-P01-S02-08. Given an element open in a tab is changed elsewhere while the tab has unsaved edits, then the conflict marker offers keep mine, take theirs, compare. |
| TC-P01-S02-09 | perf | Verifies AC-P01-S02-09. Given 50 open tabs, when switching tabs, then the switch renders in under 100 ms. |
| TC-P01-S02-10 | unit | Tab store: open, preview replacement, permanent on edit, close with/without save, recently closed stack, restore order. |
| TC-P01-S02-11 | unit | [a11y] Tabs and sidebars follow the WAI-ARIA tabs pattern; focus order follows layout. |
| TC-P01-S02-12 | unit | [e2e] Interface zoom 50 to 200 percent keeps every control reachable (NFR-UX-04). |

**Code structure:**

- `ui/`: AppShell layout (header, sidebars, workbench, footer), Tabs component with overflow-to-dropdown behaviour, resizable panes.
- `apps/desktop/renderer/shell`: tab store (Zustand), command registry entries for tab actions, preview-tab rules.
- `modules/workspaces/application`: OpenElementQuery used by tabs; change notices drive the conflict marker.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P01-S02-T01 | AppShell layout and resizable panes with persisted sizes. |  |
| P01-S02-T02 | Tabs component | preview tabs, unsaved marker, drag reorder, overflow-to-dropdown. |
| P01-S02-T03 | Tab menus and shortcuts through the command registry. |  |
| P01-S02-T04 | Recently closed tabs, restore on start, tab search. |  |
| P01-S02-T05 | Conflict marker on external change. |  |
| P01-S02-T06 | Tests | unit, e2e, accessibility, performance. |

**Dependencies:** P01-S01

**Out of scope:** Settings that control tab behaviour are added in P03-S06 (defaults apply now).

**Demo (what the owner does to see it):** Open several tabs, drag them, narrow the window, use the tab menu.

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P01-S03 — HTTP request: create, method, URL and parameters

**Jira type:** Story (parent: Epic P01)

**BR features:** F-REQ-01 Create a request and choose its protocol, F-REQ-02 URL and method, F-REQ-03 Query and path parameters

**Functional requirements covered:**

- FR-REQ-01-1: New dialog with the protocols and element types listed above, keyboard navigable, with a description of the selected item.
- FR-REQ-01-3: Request header line: protocol icon, editable name (breadcrumb collection / folder / request when saved), Save button with dropdown (Save, Save As), Share/Export menu.
- FR-REQ-01-4: Switch request type before first save.
- FR-REQ-01-5: A request created from history, from a captured request, from an example or from a code import opens prefilled.
- FR-REQ-02-1: Method dropdown with GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS, each in its own colour; "Type a new method" for custom methods (any token), remembered in the list.
- FR-REQ-02-2: URL box with autocomplete of previously used URLs and of variable names after `{{`.
- FR-REQ-02-3: Two-way sync between URL query string and Params table.
- FR-REQ-02-4: Path variables `:name` with a value and description table.
- FR-REQ-02-5: Automatic URL encoding per component (path, query, userinfo) with a per-request switch "Encode URL automatically"; right-click "EncodeURIComponent" and "DecodeURIComponent" on selected text.
- FR-REQ-02-6: Missing scheme defaults to `http://` and is shown.
- FR-REQ-03-1: Query Params table: enable checkbox, Key, Value, Description, row actions (delete, duplicate, move); a new empty row is always present.
- FR-REQ-03-2: Bulk Edit toggle: edit as `key:value` lines, with `//` to disable a line; switch back to table view.
- FR-REQ-03-3: Column visibility and width controls ("..." menu): show/hide Description.
- FR-REQ-03-4: Parameters are not auto-encoded beyond FR-REQ-02-5; the user encodes manually with the right-click action.
- FR-REQ-03-5: The Params tab title shows an indicator when any parameter is set.

**User stories (from the BR):**

- US-REQ-01-1: As a developer, I want to open a new HTTP request in one click.
- US-REQ-01-2: As a developer of event-driven systems, I want to create WebSocket, Socket.IO, MQTT, Kafka or gRPC requests from the same dialog.
- US-REQ-01-3: As a user, I want to change the type of a request I have not saved yet.
- US-REQ-02-1: As a developer, I want to type a URL with variables like `{{baseUrl}}/users/:id` and see variables highlighted.
- US-REQ-02-2: As a developer, I want to paste a cURL command into the URL box and get a complete request.
- US-REQ-02-3: As a developer of a non-standard API, I want to type a custom HTTP method.
- US-REQ-03-1: As a tester, I want to switch a query parameter off without deleting it.
- US-REQ-03-2: As a user with many parameters, I want to edit them as plain text.

**Use cases (from the BR):** UC-REQ-01, UC-REQ-02, UC-REQ-03

**Acceptance criteria:**

1. AC-P01-S03-01: [e2e] Given the New dialog, then it shows a keyboard-navigable grid of request types and element types with a description of the highlighted item; HTTP creates an "Untitled Request" tab with GET and an empty URL.
2. AC-P01-S03-02: [e2e] Given the method dropdown, then it lists GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS with colours and text, and "Type a new method" adds a custom method that is remembered.
3. AC-P01-S03-03: [e2e] Given the user types `https://postman-echo.com/get?foo=bar`, then the Params table shows foo=bar; editing the table updates the URL; path variables `:id` appear in a Path Variables table.
4. AC-P01-S03-04: [e2e] Given a parameter row, when its checkbox is cleared, then it is removed from the URL but kept in the table; Bulk Edit shows `key:value` lines and `//` disables a line.
5. AC-P01-S03-05: Given URL components, when encoding is automatic, then path, query and userinfo characters are encoded per BR FR-REQ-02-5 tables; right-click EncodeURIComponent/DecodeURIComponent works on a selection.
6. AC-P01-S03-06: Given a URL without scheme, then `http://` is assumed and shown.
7. AC-P01-S03-07: [e2e] Given an unsaved request, then "Switch request type" changes its protocol; after the first save the protocol is fixed.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P01-S03-01 | e2e | Verifies AC-P01-S03-01. [e2e] Given the New dialog, then it shows a keyboard-navigable grid of request types and element types with a description of the highlighted item; HTTP creates an "Untitled Request" tab with GET and an empty URL. |
| TC-P01-S03-02 | e2e | Verifies AC-P01-S03-02. [e2e] Given the method dropdown, then it lists GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS with colours and text, and "Type a new method" adds a custom method that is remembered. |
| TC-P01-S03-03 | e2e | Verifies AC-P01-S03-03. [e2e] Given the user types `https://postman-echo.com/get?foo=bar`, then the Params table shows foo=bar; editing the table updates the URL; path variables `:id` appear in a Path Variables table. |
| TC-P01-S03-04 | e2e | Verifies AC-P01-S03-04. [e2e] Given a parameter row, when its checkbox is cleared, then it is removed from the URL but kept in the table; Bulk Edit shows `key:value` lines and `//` disables a line. |
| TC-P01-S03-05 | unit | Verifies AC-P01-S03-05. Given URL components, when encoding is automatic, then path, query and userinfo characters are encoded per BR FR-REQ-02-5 tables; right-click EncodeURIComponent/DecodeURIComponent works on a selection. |
| TC-P01-S03-06 | unit | Verifies AC-P01-S03-06. Given a URL without scheme, then `http://` is assumed and shown. |
| TC-P01-S03-07 | e2e | Verifies AC-P01-S03-07. [e2e] Given an unsaved request, then "Switch request type" changes its protocol; after the first save the protocol is fixed. |
| TC-P01-S03-08 | unit | URL parser/serializer round-trips query, path variables, fragments and encoded characters. |
| TC-P01-S03-09 | unit | Params table <-> URL synchronisation with disabled rows and duplicates. |
| TC-P01-S03-10 | unit | Bulk edit parser and serializer. |

**Code structure:**

- `modules/requests/domain`: HttpRequest model (method, URL parts, params, path variables), URL encoding rules, ProtocolType fixed after save.
- `modules/requests/application`: CreateRequest, UpdateRequestDraft, SwitchRequestType.
- `apps/desktop/renderer/features/request`: New dialog, method selector, URL editor (CodeMirror single line), key-value table component (shared by params, headers, form data — DRY), bulk edit.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P01-S03-T01 | Domain URL model, encoding rules and parser/serializer. |  |
| P01-S03-T02 | Shared key-value table component with enable checkbox, description column, bulk edit, column visibility. |  |
| P01-S03-T03 | New dialog and Switch request type. |  |
| P01-S03-T04 | Method selector with custom methods. |  |
| P01-S03-T05 | URL editor with two-way params sync and path variables. |  |
| P01-S03-T06 | Tests. |  |

**Dependencies:** P01-S02

**Out of scope:** Variable highlighting and hover (P03-S03), typed parameters (P14-S06), saving (P02-S05).

**Demo (what the owner does to see it):** Type a URL with a query, edit the table, add a custom method.

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P01-S04 — Request headers

**Jira type:** Story (parent: Epic P01)

**BR features:** F-REQ-04 Headers

**Functional requirements covered:**

- FR-REQ-04-1: Headers table with enable checkbox, Key, Value, Description, Bulk Edit, count in the tab title.
- FR-REQ-04-2: Autocomplete of standard header names and common values (for example `Content-Type` values).
- FR-REQ-04-3: Presets dropdown: apply a preset; Manage Presets: add, edit, delete presets (name + key/value list). Presets belong to the profile.
- FR-REQ-04-4: Hidden (autogenerated) headers view, each with its origin and how to change it.
- FR-REQ-04-5: Duplicate header entries: an indicator shows which one wins (user-added headers take priority).
- FR-REQ-04-6: Content-Length and Content-Type are calculated from the body at send time unless overridden.

**User stories (from the BR):**

- US-REQ-04-1: As a developer, I want header names and common values to autocomplete.
- US-REQ-04-2: As a developer, I want to save a group of headers as a preset and apply it to any request.
- US-REQ-04-3: As a developer, I want to see the headers API Client adds automatically and override or disable them.

**Use cases (from the BR):** UC-REQ-04

**Acceptance criteria:**

1. AC-P01-S04-01: [e2e] Given the Headers tab, then it shows a key-value table with count in the tab title and autocompletes standard header names and common values (for example Content-Type values).
2. AC-P01-S04-02: [e2e] Given "hidden headers" is shown, then autogenerated headers (User-Agent, Accept, Accept-Encoding, Connection, Host, Content-Type, Content-Length, Cache-Control, client token, Cookie, Authorization) are listed with their origin on hover and a link to where they are set.
3. AC-P01-S04-03: [e2e] Given the user clears an autogenerated header and adds the same header, then the request is sent with the user value, and duplicate entries show which one wins.
4. AC-P01-S04-04: [e2e] Given Presets > Manage Presets, when the user creates a preset with three headers and applies it, then the three headers are added; presets belong to the profile (guest: session).
5. AC-P01-S04-05: Given a body, when sending, then Content-Length and Content-Type are computed from the body unless overridden.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P01-S04-01 | e2e | Verifies AC-P01-S04-01. [e2e] Given the Headers tab, then it shows a key-value table with count in the tab title and autocompletes standard header names and common values (for example Content-Type values). |
| TC-P01-S04-02 | e2e | Verifies AC-P01-S04-02. [e2e] Given "hidden headers" is shown, then autogenerated headers (User-Agent, Accept, Accept-Encoding, Connection, Host, Content-Type, Content-Length, Cache-Control, client token, Cookie, Authorization) are listed with their origin on hover and a link to where they are set. |
| TC-P01-S04-03 | e2e | Verifies AC-P01-S04-03. [e2e] Given the user clears an autogenerated header and adds the same header, then the request is sent with the user value, and duplicate entries show which one wins. |
| TC-P01-S04-04 | e2e | Verifies AC-P01-S04-04. [e2e] Given Presets > Manage Presets, when the user creates a preset with three headers and applies it, then the three headers are added; presets belong to the profile (guest: session). |
| TC-P01-S04-05 | integration | Verifies AC-P01-S04-05. Given a body, when sending, then Content-Length and Content-Type are computed from the body unless overridden. |
| TC-P01-S04-06 | unit | Header merge order: user headers over generated; disabled generated headers removed; case-insensitive names. |
| TC-P01-S04-07 | unit | Preset CRUD and apply. |

**Code structure:**

- `modules/requests/domain`: HeaderSet with origin tags (user, body, auth, cookie, settings, client).
- `modules/network/application`: HeaderPreset CRUD use cases; repository adapter.
- Renderer: headers tab using the shared key-value table; hidden headers view; presets menu.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P01-S04-T01 | HeaderSet model and merge rules with origins. |  |
| P01-S04-T02 | Header presets storage and use cases. |  |
| P01-S04-T03 | Headers tab with autocomplete, hidden headers and override indicator. |  |
| P01-S04-T04 | Tests. |  |

**Dependencies:** P01-S03

**Out of scope:** anything not listed in the acceptance criteria

**Demo (what the owner does to see it):** Apply a preset, disable User-Agent, override it, send to echo and see the result.

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P01-S05 — Request body

**Jira type:** Story (parent: Epic P01)

**BR features:** F-REQ-05 Request body

**Functional requirements covered:**

- FR-REQ-05-1: Body modes: none (default), form-data, x-www-form-urlencoded, raw, binary, GraphQL.
- FR-REQ-05-2: form-data rows: enable, key, type (Text or File), value or file(s) (multiple files per key allowed), content type per row (optional), description; bulk edit.
- FR-REQ-05-3: x-www-form-urlencoded rows: enable, key, value, description; bulk edit; values encoded at send.
- FR-REQ-05-4: raw with a language selector: Text, JavaScript, JSON, HTML, XML; the selection sets Content-Type unless overridden; editor with syntax highlighting, folding, bracket matching, Beautify, and JSON validation with comments-
- FR-REQ-05-5: binary: select one file; no Content-Type is set automatically.
- FR-REQ-05-6: GraphQL body: Query editor and Variables (JSON) editor, schema-based autocomplete when a schema is fetched by introspection or linked.
- FR-REQ-05-7: "This request does not have a body" hint for mode none.
- FR-REQ-05-8: Variables are resolved inside every body mode, including file paths.

**User stories (from the BR):**

- US-REQ-05-1: As a developer, I want to send JSON with syntax highlighting and validation.
- US-REQ-05-2: As a developer, I want to upload a file as multipart form data.
- US-REQ-05-3: As a developer, I want to send a raw binary file.
- US-REQ-05-4: As a developer, I want to send a GraphQL query and variables over HTTP.

**Use cases (from the BR):** UC-REQ-05

**Acceptance criteria:**

1. AC-P01-S05-01: [e2e] Given the Body tab, then the modes none (default, with "This request does not have a body"), form-data, x-www-form-urlencoded, raw, binary and GraphQL are selectable.
2. AC-P01-S05-02: Given form-data with a text row and a file row (multiple files allowed per key, optional per-row content type), when sent to the echo server, then the server receives multipart data with the boundary header set automatically.
3. AC-P01-S05-03: Given x-www-form-urlencoded rows, when sent, then values are encoded and Content-Type is set.
4. AC-P01-S05-04: [e2e] Given raw mode, then Text, JavaScript, JSON, HTML and XML are selectable; JSON shows validation errors (comments allowed in comment mode); Beautify formats; the choice sets Content-Type unless overridden.
5. AC-P01-S05-05: Given binary mode with a file, when sent, then the exact bytes are sent and no Content-Type is set automatically.
6. AC-P01-S05-06: [e2e] Given GraphQL body mode, then a Query editor and a Variables (JSON) editor are shown and the request is sent as GraphQL over HTTP.
7. AC-P01-S05-07: Given variables in body fields and file paths, when sending, then they are resolved (resolution engine from P03 is used once available; until then literal values).

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P01-S05-01 | e2e | Verifies AC-P01-S05-01. [e2e] Given the Body tab, then the modes none (default, with "This request does not have a body"), form-data, x-www-form-urlencoded, raw, binary and GraphQL are selectable. |
| TC-P01-S05-02 | integration | Verifies AC-P01-S05-02. Given form-data with a text row and a file row (multiple files allowed per key, optional per-row content type), when sent to the echo server, then the server receives multipart data with the boundary header set automatically. |
| TC-P01-S05-03 | integration | Verifies AC-P01-S05-03. Given x-www-form-urlencoded rows, when sent, then values are encoded and Content-Type is set. |
| TC-P01-S05-04 | e2e | Verifies AC-P01-S05-04. [e2e] Given raw mode, then Text, JavaScript, JSON, HTML and XML are selectable; JSON shows validation errors (comments allowed in comment mode); Beautify formats; the choice sets Content-Type unless overridden. |
| TC-P01-S05-05 | integration | Verifies AC-P01-S05-05. Given binary mode with a file, when sent, then the exact bytes are sent and no Content-Type is set automatically. |
| TC-P01-S05-06 | e2e | Verifies AC-P01-S05-06. [e2e] Given GraphQL body mode, then a Query editor and a Variables (JSON) editor are shown and the request is sent as GraphQL over HTTP. |
| TC-P01-S05-07 | integration | Verifies AC-P01-S05-07. Given variables in body fields and file paths, when sending, then they are resolved (resolution engine from P03 is used once available; until then literal values). |
| TC-P01-S05-08 | unit | Body model per mode with serialization rules. |
| TC-P01-S05-09 | unit | JSON-with-comments validation and Beautify. |
| TC-P01-S05-10 | perf | A 10 MB raw JSON body edits without blocking input (CodeMirror viewport rendering). |

**Code structure:**

- `modules/requests/domain`: Body discriminated union (none, formData, urlEncoded, raw{language}, binary, graphql) with schema_version.
- Renderer: body tab, form-data table with file pickers (via IPC file dialog), raw editor (CodeMirror with language modes), binary picker, GraphQL editors.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P01-S05-T01 | Body domain model and validation. |  |
| P01-S05-T02 | Form-data and urlencoded tables (shared key-value component with type column). |  |
| P01-S05-T03 | Raw editor with language modes, validation, Beautify. |  |
| P01-S05-T04 | Binary file selection through IPC. |  |
| P01-S05-T05 | GraphQL body editors (schema autocomplete added in P09-S01). |  |
| P01-S05-T06 | Tests including integration against a local echo server. |  |

**Dependencies:** P01-S03

**Out of scope:** Typed body properties (P14-S06); working-directory rules (P04-S12).

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P01-S06 — Execution core: HTTP pipeline, send, cancel, download

**Jira type:** Story (parent: Epic P01)

**BR features:** F-REQ-07 Send, cancel and download

**Functional requirements covered:**

- FR-REQ-07-1: Send button with split menu: Send, Send and Download.
- FR-REQ-07-2: Cancel while in flight.
- FR-REQ-07-3: Send shortcut (Ctrl/Cmd+Enter).
- FR-REQ-07-4: Requests can be sent while other requests are in flight in other tabs.

**Non-functional requirements:** NFR-PERF-03 The overhead added by API Client to a request (building, scripts excluded) is under 10 ms.; NFR-SEC-06 TLS verification is on by default; turning it off is visible on the request.

**User stories (from the BR):**

- US-REQ-07-1: As a user, I want to cancel a request that is taking too long.
- US-REQ-07-2: As a user downloading a large file, I want to send and save the response directly to a file.

**Use cases (from the BR):** UC-REQ-07

**Acceptance criteria:**

1. AC-P01-S06-01: Given a request, when Send is clicked, then the pipeline runs snapshot, scope resolution, value resolution, network policy, execute (postman-runtime HTTP adapter in the executor utility process), record and present, and the response is returned.
2. AC-P01-S06-02: [e2e] Given a request in flight, then Send becomes Cancel; cancelling aborts the network call and shows "Request cancelled".
3. AC-P01-S06-03: [e2e] Given Send and Download, when the response arrives, then a save dialog stores the body to a file.
4. AC-P01-S06-04: [e2e] Given Ctrl/Cmd+Enter, then the request is sent; requests in different tabs can be in flight at the same time.
5. AC-P01-S06-05: Given DNS failure, refused connection, timeout or a TLS error, then the result carries a typed error for the response pane.
6. AC-P01-S06-06: Given a request without scripts, then API Client overhead before the socket write is under 10 ms (median of 100 runs).

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P01-S06-01 | integration | Verifies AC-P01-S06-01. Given a request, when Send is clicked, then the pipeline runs snapshot, scope resolution, value resolution, network policy, execute (postman-runtime HTTP adapter in the executor utility process), record and present, and the response is returned. |
| TC-P01-S06-02 | e2e | Verifies AC-P01-S06-02. [e2e] Given a request in flight, then Send becomes Cancel; cancelling aborts the network call and shows "Request cancelled". |
| TC-P01-S06-03 | e2e | Verifies AC-P01-S06-03. [e2e] Given Send and Download, when the response arrives, then a save dialog stores the body to a file. |
| TC-P01-S06-04 | e2e | Verifies AC-P01-S06-04. [e2e] Given Ctrl/Cmd+Enter, then the request is sent; requests in different tabs can be in flight at the same time. |
| TC-P01-S06-05 | integration | Verifies AC-P01-S06-05. Given DNS failure, refused connection, timeout or a TLS error, then the result carries a typed error for the response pane. |
| TC-P01-S06-06 | perf | Verifies AC-P01-S06-06. Given a request without scripts, then API Client overhead before the socket write is under 10 ms (median of 100 runs). |
| TC-P01-S06-07 | contract | HTTP adapter passes the protocol contract suite: cancellation, timeouts, error mapping, streaming events, secret masking in events, bounded memory with a 200 MB response streamed to a temporary file. |
| TC-P01-S06-08 | unit | Pipeline stages are composed in the documented order and each stage is independently testable. |
| TC-P01-S06-09 | compat | Corpus requests for plain HTTP produce the same request bytes as Postman 12 (recorded fixtures). |

**Code structure:**

- `modules/execution/domain`: ExecutionContext, ExecutionEvent union (started, timing, headers, chunk, completed, error, cancelled).
- `modules/execution/application`: RequestPipeline (ordered stages), ProtocolRegistry, SendRequest use case; port ProtocolAdapter.
- `modules/protocols/http`: adapter wrapping postman-runtime (anti-corruption mapping to and from the domain model).
- Executor utility process entry; IPC streaming of events to the renderer.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P01-S06-T01 | Execution domain | events, context, errors. |
| P01-S06-T02 | Pipeline and registry with stage tests. |  |
| P01-S06-T03 | HTTP adapter on postman-runtime with anti-corruption mapping. |  |
| P01-S06-T04 | Executor utility process and event streaming over IPC. |  |
| P01-S06-T05 | Send, Cancel, Send and Download UI wiring. |  |
| P01-S06-T06 | Protocol contract suite (reused by every protocol later). |  |

**Dependencies:** P01-S03, P00-S06

**Risks and spikes:** S-02 must be done.

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P01-S07 — Response pane and body viewer

**Jira type:** Story (parent: Epic P01)

**BR features:** F-RES-01 Response pane and status, F-RES-02 Response body viewer

**Functional requirements covered:**

- FR-RES-01-1: Status code and reason phrase, colour by class; hover shows the standard meaning and any custom message from the server.
- FR-RES-01-2: Response time in ms; hover shows a graph of how long each event of the request took (such as socket initialisation, DNS lookup, TCP handshake, TLS handshake, waiting for the first byte, download, processing).
- FR-RES-01-3: Response size; hover shows headers and body sizes, compressed and uncompressed.
- FR-RES-01-4: Network information: HTTP version, local and remote address, TLS protocol, cipher, certificate (subject, issuer, validity); for errors, the certificate error detail.
- FR-RES-01-5: Errors explained (could not resolve host, connection refused, timeout, TLS error, self-signed certificate) with actions: Disable SSL verification for this request, open Settings, open Console, view troubleshooting help (
- FR-RES-01-6: Response pane collapsible; position below or beside the request (two-pane view).
- FR-RES-01-7: Empty state "Enter the URL and click Send to get a response".
- FR-RES-02-1: Views: Pretty, Raw, Preview, Visualize.
- FR-RES-02-2: Format selector: JSON, XML, HTML, JavaScript, Text, Base64 (and Auto); setting to force JSON (FR-APP-07-1).
- FR-RES-02-3: Pretty view: syntax highlighting, line numbers, folding, bracket matching, clickable links (clicking a URL opens a new GET request; FR-APP-07-3 decides whether headers are retained).
- FR-RES-02-4: Wrap lines toggle; copy body; search in body with regex and case options.
- FR-RES-02-5: Filter: JSONPath for JSON; XPath for XML and HTML; the filtered result replaces the view until cleared.
- FR-RES-02-6: Preview: render HTML in a sandboxed frame (no scripts), images (PNG, JPEG, GIF, SVG, WebP), PDF, audio and video; binary types offer Save to file.
- FR-RES-02-7: Large responses beyond the max response size prompt: increase limit for this request, download to file, or cancel.
- FR-RES-02-8: Character encoding detection from Content-Type and BOM, with manual override.

**Non-functional requirements:** NFR-PERF-04 The response viewer stays responsive with a 10 MB JSON body (pretty view virtualised) and can save responses up to the configured maximum si; NFR-UX-05 Empty states explain what to do next; errors explain the cause and the fix (F-RES-01).

**User stories (from the BR):**

- US-RES-01-1: As a developer, I want status code with its meaning, time and size visible at once.
- US-RES-01-2: As a developer, I want a breakdown of the time (DNS, TCP, TLS, first byte, download).
- US-RES-01-3: As a developer, I want clear explanations for network and certificate errors, with one-click fixes such as disabling SSL verification for this request.
- US-RES-02-1: As a developer, I want JSON pretty-printed with folding.
- US-RES-02-2: As a developer, I want to filter a large JSON response with a JSONPath expression.
- US-RES-02-3: As a developer, I want to preview HTML and images, and download binary responses.

**Use cases (from the BR):** UC-RES-01, UC-RES-02

**Acceptance criteria:**

1. AC-P01-S07-01: [e2e] Given a response, then status code and reason are shown with colour by class and hover meaning; time with a hover graph of phases; size with headers/body and compressed/uncompressed breakdown; network information (HTTP version, addresses, TLS protocol, cipher, certificate).
2. AC-P01-S07-02: [e2e] Given a TLS certificate error, then the pane explains it and offers "Disable SSL verification for this request", Settings, Console and troubleshooting help; the disabled state is visible on the request.
3. AC-P01-S07-03: [e2e] Given a body, then Pretty, Raw, Preview and Visualize views exist; the format selector offers Auto, JSON, XML, HTML, JavaScript, Text, Base64; Pretty has line numbers, folding, bracket matching, clickable links that open a new GET request.
4. AC-P01-S07-04: [e2e] Given a JSON body, when the user filters with `$.args.foo`, then only the result is shown until cleared; XML and HTML filter with XPath.
5. AC-P01-S07-05: [e2e] Given Preview, then HTML renders in a sandboxed frame without scripts, images and PDF render, and binary types offer Save to file.
6. AC-P01-S07-06: [e2e] Given a body over the maximum response size, then the user can raise the limit for this request, download to file, or cancel.
7. AC-P01-S07-07: [e2e] Given wrap, copy and search controls, then they work with regex and case options; encoding is detected from Content-Type and BOM with a manual override.
8. AC-P01-S07-08: Given a 10 MB JSON response, then opening Pretty view, scrolling and folding stay responsive (no frame over 100 ms).
9. AC-P01-S07-09: [e2e] Given no response yet, then the empty state says "Enter the URL and click Send to get a response"; the pane collapses and can be placed beside the request (two-pane view).

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P01-S07-01 | e2e | Verifies AC-P01-S07-01. [e2e] Given a response, then status code and reason are shown with colour by class and hover meaning; time with a hover graph of phases; size with headers/body and compressed/uncompressed breakdown; network information (HTTP version, addresses, TLS protocol, cipher, certificate). |
| TC-P01-S07-02 | e2e | Verifies AC-P01-S07-02. [e2e] Given a TLS certificate error, then the pane explains it and offers "Disable SSL verification for this request", Settings, Console and troubleshooting help; the disabled state is visible on the request. |
| TC-P01-S07-03 | e2e | Verifies AC-P01-S07-03. [e2e] Given a body, then Pretty, Raw, Preview and Visualize views exist; the format selector offers Auto, JSON, XML, HTML, JavaScript, Text, Base64; Pretty has line numbers, folding, bracket matching, clickable links that open a new GET request. |
| TC-P01-S07-04 | e2e | Verifies AC-P01-S07-04. [e2e] Given a JSON body, when the user filters with `$.args.foo`, then only the result is shown until cleared; XML and HTML filter with XPath. |
| TC-P01-S07-05 | e2e | Verifies AC-P01-S07-05. [e2e] Given Preview, then HTML renders in a sandboxed frame without scripts, images and PDF render, and binary types offer Save to file. |
| TC-P01-S07-06 | e2e | Verifies AC-P01-S07-06. [e2e] Given a body over the maximum response size, then the user can raise the limit for this request, download to file, or cancel. |
| TC-P01-S07-07 | e2e | Verifies AC-P01-S07-07. [e2e] Given wrap, copy and search controls, then they work with regex and case options; encoding is detected from Content-Type and BOM with a manual override. |
| TC-P01-S07-08 | perf | Verifies AC-P01-S07-08. Given a 10 MB JSON response, then opening Pretty view, scrolling and folding stay responsive (no frame over 100 ms). |
| TC-P01-S07-09 | e2e | Verifies AC-P01-S07-09. [e2e] Given no response yet, then the empty state says "Enter the URL and click Send to get a response"; the pane collapses and can be placed beside the request (two-pane view). |
| TC-P01-S07-10 | unit | Format detection from Content-Type and content sniffing. |
| TC-P01-S07-11 | unit | JSONPath and XPath filter functions in a worker with error messages. |
| TC-P01-S07-12 | security | HTML preview cannot run scripts or reach IPC (untrusted view, architecture 14.3). |

**Code structure:**

- `apps/desktop/renderer/features/response`: ResponsePane, status bar, timing popover, network info popover, body viewer (CodeMirror read-only with viewport rendering), filter bar, preview host.
- `ui/`: untrusted preview frame component (sandboxed, separate partition).
- Worker for JSONPath (jsonpath-plus 11.3.0) and XPath filtering.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P01-S07-T01 | Status, time, size and network information components. |  |
| P01-S07-T02 | Error explanations with actions (SSL disable per request). |  |
| P01-S07-T03 | Body viewer | views, format selector, folding, links, wrap, copy, search, encoding override. |
| P01-S07-T04 | Filter worker for JSONPath and XPath. |  |
| P01-S07-T05 | Untrusted preview frame for HTML, images, PDF, media; save binary. |  |
| P01-S07-T06 | Max-size handling; empty state; two-pane placement. |  |
| P01-S07-T07 | Tests including performance and security. |  |

**Dependencies:** P01-S06

**Out of scope:** Visualize content (P05-S06); test results tab (P05-S04).

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P01-S08 — Response headers, cookies, save and clear

**Jira type:** Story (parent: Epic P01)

**BR features:** F-RES-03 Response headers and cookies, F-RES-05 Save and clear responses

**Functional requirements covered:**

- FR-RES-03-1: Headers tab: key/value table with count in the tab title; hover info icon explains standard headers; copy all.
- FR-RES-03-2: Cookies tab: name, value, domain, path, expires, HttpOnly, Secure, SameSite, count in the tab title.
- FR-RES-03-3: "No Headers Available" and "No Cookies" empty states.
- FR-RES-05-2: Save response to file (body as-is, with suggested extension).
- FR-RES-05-3: Clear response.
- FR-RES-05-4: Copy response (body, headers, or full raw HTTP message).
- FR-RES-05-5: The last response of each request tab is kept while the tab is open; optionally persisted with the request (setting).

**User stories (from the BR):**

- US-RES-03-1: As a developer, I want to see the rate-limit headers of a response.
- US-RES-03-2: As a developer, I want to see which cookies the server set and with which attributes.
- US-RES-05-1: As a developer, I want to save a response as an example.
- US-RES-05-2: As a developer, I want to save a binary response to a file.

**Use cases (from the BR):** UC-RES-03, UC-RES-05

**Acceptance criteria:**

1. AC-P01-S08-01: [e2e] Given a response, then the Headers tab shows a key/value table with count and hover explanations, with copy all; the Cookies tab shows name, value, domain, path, expires, HttpOnly, Secure, SameSite with count; empty states say "No Headers Available" and "No Cookies".
2. AC-P01-S08-02: [e2e] Given Save Response > Save response to file, then the body is saved as-is with a suggested extension; Clear response empties the pane; Copy offers body, headers or full raw HTTP message.
3. AC-P01-S08-03: [e2e] Given a tab, then its last response is kept while the tab is open, and the setting "persist last response with the request" stores it with the request.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P01-S08-01 | e2e | Verifies AC-P01-S08-01. [e2e] Given a response, then the Headers tab shows a key/value table with count and hover explanations, with copy all; the Cookies tab shows name, value, domain, path, expires, HttpOnly, Secure, SameSite with count; empty states say "No Headers Available" and "No Cookies". |
| TC-P01-S08-02 | e2e | Verifies AC-P01-S08-02. [e2e] Given Save Response > Save response to file, then the body is saved as-is with a suggested extension; Clear response empties the pane; Copy offers body, headers or full raw HTTP message. |
| TC-P01-S08-03 | e2e | Verifies AC-P01-S08-03. [e2e] Given a tab, then its last response is kept while the tab is open, and the setting "persist last response with the request" stores it with the request. |
| TC-P01-S08-04 | unit | Raw HTTP message serializer for copy. |

**Code structure:**

- Renderer: headers and cookies tabs, Save Response menu; `modules/requests/application`: PersistLastResponse option.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P01-S08-T01 | Headers and cookies tabs. |  |
| P01-S08-T02 | Save to file, clear, copy variants. |  |
| P01-S08-T03 | Persist last response option. |  |
| P01-S08-T04 | Tests. |  |

**Dependencies:** P01-S07

**Out of scope:** Save as example (P02-S07).

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P01-S09 — Request history

**Jira type:** Story (parent: Epic P01)

**BR features:** F-HIS-01 Request history

**Functional requirements covered:**

- FR-HIS-01-1: History records requests of every protocol, collection runs, mock runs and simulation runs.
- FR-HIS-01-2: Filter by text, method, status class, protocol, date range.
- FR-HIS-01-3: Multi-select: save to collection, delete; Clear all history.
- FR-HIS-01-4: Settings: save responses in history (on/off), maximum number of entries or age.
- FR-HIS-01-5: Compare two history entries (request and response diff).
- FR-HIS-01-6: History is per profile (guest: per session) and per workspace.

**User stories (from the BR):**

- US-HIS-01-1: As a user, I want every sent request recorded with its response status and time, grouped by day.
- US-HIS-01-2: As a user, I want to save a history entry into a collection.
- US-HIS-01-3: As a user, I want to compare the current request with a past one to see what changed.

**Use cases (from the BR):** UC-HIS-01

**Acceptance criteria:**

1. AC-P01-S09-01: [e2e] Given sent requests, then the History sidebar groups entries by day (Today, Yesterday, dates), newest first, with method, URL, status and time.
2. AC-P01-S09-02: [e2e] Given an entry, when clicked, then it opens in a new tab with the request as sent and its stored response; hover actions save to collection (enabled after P02) and delete.
3. AC-P01-S09-03: [e2e] Given filters, then text, method, status class, protocol and date range narrow the list; multi-select delete and Clear all work.
4. AC-P01-S09-04: [e2e] Given two entries, when Compare is chosen, then a request and response diff is shown.
5. AC-P01-S09-05: Given the settings "save responses in history" and a maximum count/age, then storage follows them and old entries are pruned.
6. AC-P01-S09-06: Given two profiles (P02) or a guest session, then each sees only its own history per workspace.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P01-S09-01 | e2e | Verifies AC-P01-S09-01. [e2e] Given sent requests, then the History sidebar groups entries by day (Today, Yesterday, dates), newest first, with method, URL, status and time. |
| TC-P01-S09-02 | e2e | Verifies AC-P01-S09-02. [e2e] Given an entry, when clicked, then it opens in a new tab with the request as sent and its stored response; hover actions save to collection (enabled after P02) and delete. |
| TC-P01-S09-03 | e2e | Verifies AC-P01-S09-03. [e2e] Given filters, then text, method, status class, protocol and date range narrow the list; multi-select delete and Clear all work. |
| TC-P01-S09-04 | e2e | Verifies AC-P01-S09-04. [e2e] Given two entries, when Compare is chosen, then a request and response diff is shown. |
| TC-P01-S09-05 | integration | Verifies AC-P01-S09-05. Given the settings "save responses in history" and a maximum count/age, then storage follows them and old entries are pruned. |
| TC-P01-S09-06 | integration | Verifies AC-P01-S09-06. Given two profiles (P02) or a guest session, then each sees only its own history per workspace. |
| TC-P01-S09-07 | unit | Retention policy pruning. |
| TC-P01-S09-08 | unit | Diff of two request snapshots. |

**Code structure:**

- `modules/requests/domain`: HistoryEntry (request snapshot, response metadata, optional body reference).
- `modules/requests/application`: RecordHistory (subscribes to request-completed events), ListHistory, DeleteHistory, CompareHistory; repository with profile scope.
- Renderer: history sidebar list (virtualised with @tanstack/react-virtual), filters, compare view.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P01-S09-T01 | History storage and retention. |  |
| P01-S09-T02 | Recording from pipeline events. |  |
| P01-S09-T03 | Sidebar list with filters and multi-select. |  |
| P01-S09-T04 | Compare view. |  |
| P01-S09-T05 | Tests. |  |

**Dependencies:** P01-S06

**Out of scope:** Collection runs, mock runs and simulation runs in history arrive with their epics (P06, P13).

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P01-S10 — Console (network level)

**Jira type:** Story (parent: Epic P01)

**BR features:** F-SCR-08 Console

**Functional requirements covered:**

- FR-SCR-08-1: Console as a bottom drawer (footer button) or separate window; rows per request with method, URL, status and time; expandable to network details, request headers and body, response headers and body, and the raw request.
- FR-SCR-08-3: Filter "All Logs" by level and by type (requests, scripts, errors); search; Clear; copy; show timestamps; hide network.
- FR-SCR-08-4: Secrets masked (GR-28); setting to show raw (unmasked) values with a warning.

**Non-functional requirements:** NFR-SEC-03 Secrets are masked in UI, Console, logs, reports, code snippets and exports by default (GR-28).

**User stories (from the BR):**

- US-SCR-08-1: As a developer, I want to see the raw request and response of every call, including redirects and script requests.
- US-SCR-08-2: As a developer, I want `console.log` output from my scripts.

**Use cases (from the BR):** UC-SCR-08

**Acceptance criteria:**

1. AC-P01-S10-01: [e2e] Given the footer Console button, then a bottom drawer opens (or a separate window) listing each request with method, URL, status and time, expandable to network details, request headers and body, response headers and body, and the raw request.
2. AC-P01-S10-02: [e2e] Given the Console, then filters by level and type, search, Clear, copy, timestamps toggle and hide-network work.
3. AC-P01-S10-03: Given a request with a secret header value, then the Console shows it masked; "show raw values" reveals it after a warning.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P01-S10-01 | e2e | Verifies AC-P01-S10-01. [e2e] Given the footer Console button, then a bottom drawer opens (or a separate window) listing each request with method, URL, status and time, expandable to network details, request headers and body, response headers and body, and the raw request. |
| TC-P01-S10-02 | e2e | Verifies AC-P01-S10-02. [e2e] Given the Console, then filters by level and type, search, Clear, copy, timestamps toggle and hide-network work. |
| TC-P01-S10-03 | security | Verifies AC-P01-S10-03. Given a request with a secret header value, then the Console shows it masked; "show raw values" reveals it after a warning. |
| TC-P01-S10-04 | unit | Console event buffer is bounded and drops oldest entries with a counter. |

**Code structure:**

- `modules/scripting/application`: ConsoleService collecting execution and script events with masking (script log entries arrive in P05-S07).
- Renderer: console drawer and window.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P01-S10-T01 | Console event model and bounded buffer. |  |
| P01-S10-T02 | Drawer and detached window UI. |  |
| P01-S10-T03 | Masking with the shared redaction list. |  |
| P01-S10-T04 | Tests. |  |

**Dependencies:** P01-S06

**Out of scope:** Script `console.*` output (P05-S07).

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Task P01-S11 — Accessibility and localisation baseline

**Jira type:** Task (parent: Epic P01)

**Non-functional requirements:** NFR-UX-01 Every action reachable by keyboard; full shortcut list (F-APP-05); command palette (F-APP-04).; NFR-UX-02 Screen-reader labels for controls; focus order follows layout; colour is never the only carrier of meaning (method badges have text, variabl; NFR-UX-03 Light and dark themes meet WCAG 2.2 AA contrast for text and controls.; NFR-L10N-01 The interface language is selectable (FR-APP-07-6); English is the source language; the text is externalised for translation.; NFR-L10N-02 Dates, times and numbers follow the selected locale; request data is never altered by locale.

**Acceptance criteria:**

1. AC-P01-S11-01: [a11y] Given the screens of P01, when the automated accessibility check (axe) runs in e2e, then there are no violations of serious or critical impact.
2. AC-P01-S11-02: [a11y] Given light and dark tokens, then text and control contrast meets WCAG 2.2 AA (automated token check).
3. AC-P01-S11-03: Given the code base, then no user-visible string is hard-coded (lint rule) and every message key exists in the English catalogue.
4. AC-P01-S11-04: Given a non-English locale, then dates, times and numbers in the UI follow the locale while request data is unchanged.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P01-S11-01 | e2e | Verifies AC-P01-S11-01. [a11y] Given the screens of P01, when the automated accessibility check (axe) runs in e2e, then there are no violations of serious or critical impact. |
| TC-P01-S11-02 | e2e | Verifies AC-P01-S11-02. [a11y] Given light and dark tokens, then text and control contrast meets WCAG 2.2 AA (automated token check). |
| TC-P01-S11-03 | unit | Verifies AC-P01-S11-03. Given the code base, then no user-visible string is hard-coded (lint rule) and every message key exists in the English catalogue. |
| TC-P01-S11-04 | unit | Verifies AC-P01-S11-04. Given a non-English locale, then dates, times and numbers in the UI follow the locale while request data is unchanged. |
| TC-P01-S11-05 | unit | [a11y] Keyboard-only walkthrough of the real test of this epic. |

**Code structure:**

- ESLint rule for literal strings in JSX; token contrast checker in `tools/`; axe checks in the Playwright harness.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P01-S11-T01 | Add axe checks to e2e. |  |
| P01-S11-T02 | Token contrast checker. |  |
| P01-S11-T03 | Literal-string lint rule and catalogue check. |  |
| P01-S11-T04 | Locale formatting helpers in platform/i18n. |  |

**Dependencies:** P01-S02

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P01-S12 — Guest chip and footer Tools menu

**Jira type:** Story (parent: Epic P01)

**BR features:** F-UX-01 End-user refinements

**Functional requirements covered:**

- FR-UX-01-4: The footer shows Console, Runner, Vault and Cookies; a Tools menu holds Globals, Capture traffic, Find and replace, Terminal, Trash and Troubleshooting; every item is also reachable from the command palette.
- FR-UX-01-5: In a guest session a compact chip in the header shows "Guest" and the number of unsaved items; its popover offers Create profile, Sign in and Export; closing the app still shows the dialog of GR-05.

**User stories (from the BR):**

- US-UX-01-1: As a new user, I want a ready first collection, so that I know what to do on the first minute.
- US-UX-01-2: As a developer, I want undefined variables flagged under the URL, so that I do not send a broken request.
- US-UX-01-3: As a user, I want to see which authorization a request really uses, so that I do not guess.
- US-UX-01-4: As a user, I want to undo a delete at once, so that a slip costs nothing.
- US-UX-01-5: As a tester, I want to see how far a run has gone and how long it will take.

**Use cases (from the BR):** UC-UX-01

**Acceptance criteria:**

1. AC-P01-S12-01: [e2e] Given a guest session, then the header shows the chip "Guest · N unsaved items"; its popover offers Create profile, Sign in and Export, and the number follows the work done.
2. AC-P01-S12-02: [e2e] Given the guest session ends by closing the window, then the dialog of the guest rules still appears with Sign in, Create profile, Export, Discard and Cancel.
3. AC-P01-S12-03: [e2e] Given the footer, then it shows Console, Runner, Vault and Cookies and a Tools menu listing Globals, Capture traffic, Find and replace, Terminal, Trash and Troubleshooting; items of epics not yet delivered are hidden.
4. AC-P01-S12-04: [e2e] Given the command palette, then every footer item is reachable from it.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P01-S12-01 | e2e | Verifies AC-P01-S12-01. [e2e] Given a guest session, then the header shows the chip "Guest · N unsaved items"; its popover offers Create profile, Sign in and Export, and the number follows the work done. |
| TC-P01-S12-02 | e2e | Verifies AC-P01-S12-02. [e2e] Given the guest session ends by closing the window, then the dialog of the guest rules still appears with Sign in, Create profile, Export, Discard and Cancel. |
| TC-P01-S12-03 | e2e | Verifies AC-P01-S12-03. [e2e] Given the footer, then it shows Console, Runner, Vault and Cookies and a Tools menu listing Globals, Capture traffic, Find and replace, Terminal, Trash and Troubleshooting; items of epics not yet delivered are hidden. |
| TC-P01-S12-04 | e2e | Verifies AC-P01-S12-04. [e2e] Given the command palette, then every footer item is reachable from it. |
| TC-P01-S12-05 | unit | [a11y] Chip, popover and menu are keyboard operable with accessible names. |

**Code structure:**

- `ui/`: GuestChip and PopoverMenu components; footer built from the command registry so each item is one registry entry (DRY).
- `modules/profiles/application`: UnsavedItemsQuery for the count.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P01-S12-T01 | GuestChip with popover and count. |  |
| P01-S12-T02 | Footer from the command registry with the Tools menu. |  |
| P01-S12-T03 | Palette entries for footer items. |  |
| P01-S12-T04 | Tests. |  |

**Dependencies:** P01-S01, P01-S02

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P01-S13 — Response tree view

**Jira type:** Story (parent: Epic P01)

**BR features:** F-UX-01 End-user refinements

**Functional requirements covered:**

- FR-UX-01-6: The response viewer has a Tree view with collapsible nodes; hovering a node offers Copy JSONPath, Set as variable and Add test.

**User stories (from the BR):**

- US-UX-01-1: As a new user, I want a ready first collection, so that I know what to do on the first minute.
- US-UX-01-2: As a developer, I want undefined variables flagged under the URL, so that I do not send a broken request.
- US-UX-01-3: As a user, I want to see which authorization a request really uses, so that I do not guess.
- US-UX-01-4: As a user, I want to undo a delete at once, so that a slip costs nothing.
- US-UX-01-5: As a tester, I want to see how far a run has gone and how long it will take.

**Use cases (from the BR):** UC-UX-01

**Acceptance criteria:**

1. AC-P01-S13-01: [e2e] Given a JSON response, then a Tree view shows collapsible nodes with types and counts; expand all and collapse all work.
2. AC-P01-S13-02: [e2e] Given a node hovered or focused, then Copy JSONPath copies its path; Set as variable (available once variables exist) and Add test (available once scripts exist) appear when those features are delivered.
3. AC-P01-S13-03: Given a 10 MB response, then the Tree view opens lazily and stays responsive.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P01-S13-01 | e2e | Verifies AC-P01-S13-01. [e2e] Given a JSON response, then a Tree view shows collapsible nodes with types and counts; expand all and collapse all work. |
| TC-P01-S13-02 | e2e | Verifies AC-P01-S13-02. [e2e] Given a node hovered or focused, then Copy JSONPath copies its path; Set as variable (available once variables exist) and Add test (available once scripts exist) appear when those features are delivered. |
| TC-P01-S13-03 | perf | Verifies AC-P01-S13-03. Given a 10 MB response, then the Tree view opens lazily and stays responsive. |
| TC-P01-S13-04 | unit | JSONPath generation for keys with spaces, dots and array indices. |

**Code structure:**

- Renderer: ResponseTree component with lazy children; path builder in `modules/requests/domain`.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P01-S13-T01 | Path builder. |  |
| P01-S13-T02 | Lazy tree component. |  |
| P01-S13-T03 | Hover actions. |  |
| P01-S13-T04 | Tests. |  |

**Dependencies:** P01-S07

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P01-S14 — Compare with previous response

**Jira type:** Story (parent: Epic P01)

**BR features:** F-RES-07 Compare with previous response

**Functional requirements covered:**

- FR-RES-07-1: "Compare with previous" opens a side-by-side comparison of the previous and the current response of the same request, taken from history.
- FR-RES-07-2: A summary shows counts of removed and added lines and the change of status and time.
- FR-RES-07-3: An option "Ignore volatile headers" (default on) ignores Date, ETag and similar headers.
- FR-RES-07-4: When no previous response exists, a message names the setting "save responses in history".

**User stories (from the BR):**

- US-RES-07-1: As a developer, I want to compare this response with the previous one, so that I see what my change did to the API.
- US-RES-07-2: As a tester, I want volatile headers ignored, so that the comparison shows real differences.

**Use cases (from the BR):** UC-RES-07

**Acceptance criteria:**

1. AC-P01-S14-01: [e2e] Given a request sent twice with responses saved in history, then Compare with previous opens side by side the previous and current response with removed and added lines marked.
2. AC-P01-S14-02: [e2e] Given the comparison, then a summary shows counts of removed and added lines and the change of status and time.
3. AC-P01-S14-03: Given volatile headers such as Date and ETag, then they are ignored by default and can be included.
4. AC-P01-S14-04: [e2e] Given no previous response, then a message names the setting "save responses in history".

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P01-S14-01 | e2e | Verifies AC-P01-S14-01. [e2e] Given a request sent twice with responses saved in history, then Compare with previous opens side by side the previous and current response with removed and added lines marked. |
| TC-P01-S14-02 | e2e | Verifies AC-P01-S14-02. [e2e] Given the comparison, then a summary shows counts of removed and added lines and the change of status and time. |
| TC-P01-S14-03 | unit | Verifies AC-P01-S14-03. Given volatile headers such as Date and ETag, then they are ignored by default and can be included. |
| TC-P01-S14-04 | e2e | Verifies AC-P01-S14-04. [e2e] Given no previous response, then a message names the setting "save responses in history". |
| TC-P01-S14-05 | unit | Diff of two JSON bodies keeps key order stable and handles arrays and non-JSON text. |

**Code structure:**

- `modules/requests/domain`: ResponseDiff (pure); renderer comparison view reusing the diff component of history compare (DRY).

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P01-S14-T01 | ResponseDiff with volatile header rules. |  |
| P01-S14-T02 | Comparison view and summary. |  |
| P01-S14-T03 | Empty state. |  |
| P01-S14-T04 | Tests. |  |

**Dependencies:** P01-S09

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.

